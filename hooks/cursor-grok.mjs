import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { isSkillFile, isTextFile, namesSkill, Project, pullRequestRule, Session, showsWholeSkill } from './pstack-gate.mjs';

const READS = /read/i;
const WINDOWS_ROOT = /^\/(?=[a-z]:)/i;

const deny = (reason) => ({ permission: 'deny', user_message: reason, agent_message: reason, decision: 'deny', reason });

function folderAt(text) {
  const path = resolve(text.replace(WINDOWS_ROOT, ''));
  return existsSync(path) ? realpathSync.native(path) : path;
}

function foldersIn({ workspace_roots: roots, workspaceRoot, cwd }) {
  const named = [...(roots ?? []), workspaceRoot].filter(Boolean);
  return (named.length > 0 ? named : [cwd || process.cwd()]).map(folderAt);
}

function understand(input) {
  const isGrok = 'hookEventName' in input;
  const event = String(input.hook_event_name ?? input.hookEventName ?? '');
  const tool = input.tool_input ?? input.toolInput ?? {};
  return {
    isGrok,
    event: event.charAt(0).toLowerCase() + event.slice(1),
    session: input.conversation_id || input.session_id || input.sessionId,
    folders: foldersIn(input),
    toolName: String(input.tool_name ?? input.toolName ?? ''),
    command: tool.command,
    file: input.file_path ?? tool.file_path ?? tool.target_file ?? tool.path ?? tool.notebook_path,
    offset: tool.offset ?? 0,
    limit: tool.limit ?? Infinity,
    content: input.content,
    output: input.tool_output ?? input.toolResponse ?? input.toolOutput,
    prompt: input.prompt,
  };
}

function projectIn(folders) {
  const projects = folders.map((folder) => new Project(folder));
  return projects.find(({ root, skill }) => skill?.startsWith(root + sep)) ?? projects[0];
}

const linesIn = (path) => readFileSync(path, 'utf8').split('\n').length;

function textIn(value) {
  if (typeof value === 'string') {
    try {
      return `${value}\n${textIn(JSON.parse(value))}`;
    } catch {
      return value;
    }
  }
  return value && typeof value === 'object' ? Object.values(value).map(textIn).join('\n') : '';
}

const adviceFor = (skill) => `Read pstack in full first: read ${skill.replaceAll('\\', '/')} with the read tool, all of it, without an offset or a limit, or ask the user to type /poteto-mode.`;

function onStart({ skill, session }) {
  return !skill || session().hasRead ? {} : { additional_context: `Before you change any code in this project: ${adviceFor(skill)} Code edits are stopped until then.` };
}

function onPrompt({ prompt, session }) {
  if (namesSkill(prompt)) {
    session().remember(true);
  }
  return { continue: true };
}

function beforeTool({ command, project, skill, toolName, file, session }) {
  if (typeof command === 'string') {
    const reason = pullRequestRule(command, project);
    return reason ? deny(reason) : { permission: 'allow' };
  }
  const mayPass = !skill || READS.test(toolName) || (file && isTextFile(file)) || session().hasRead;
  return mayPass ? { permission: 'allow' } : deny(`This edit is stopped, because pstack has not been read in this session. ${adviceFor(skill)} Then make the edit again.`);
}

function onRead({ file, content, skill, session }) {
  if (skill && isSkillFile(file) && showsWholeSkill(content, skill)) {
    session().remember(true);
  }
  return { permission: 'allow' };
}

function afterTool({ command, file, offset, limit, output, skill, toolName, session }) {
  const isRead = typeof command !== 'string' && READS.test(toolName) && isSkillFile(file);
  if (skill && ((isRead && offset <= 1 && limit >= linesIn(skill)) || showsWholeSkill(textIn(output), skill))) {
    session().remember(true);
  }
  return {};
}

function onShorter({ session }) {
  session().remember(false);
  return {};
}

const EVENTS = { sessionStart: onStart, beforeSubmitPrompt: onPrompt, userPromptSubmit: onPrompt, preToolUse: beforeTool, beforeReadFile: onRead, postToolUse: afterTool, preCompact: onShorter };

function answerTo(text) {
  try {
    const input = understand(JSON.parse(text));
    const project = projectIn(input.folders);
    const answer = EVENTS[input.event]?.({ ...input, project, skill: project.skill, session: () => new Session(project, input.session) }) ?? null;
    return input.isGrok && answer?.decision !== 'deny' ? null : answer;
  } catch (error) {
    console.error(error.message);
    return /preToolUse/i.test(text) ? deny(`The pstack check could not run, so the edit is stopped. Tell the user: ${error.message}`) : null;
  }
}

const answer = answerTo(readFileSync(0, 'utf8'));
if (answer) {
  console.log(JSON.stringify(answer));
}
