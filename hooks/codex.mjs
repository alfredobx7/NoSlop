import { readFileSync } from 'node:fs';
import { isTextFile, namesSkill, Project, pullRequestRule, Session, showsWholeSkill } from './pstack-gate.mjs';

const FORGETS = ['compact', 'clear'];
const PATCH_START = '*** Begin Patch';
const PATCHED_FILE = /^\*\*\* (?:Add File|Update File|Delete File|Move to): (.+)$/gm;

const deny = (reason) => ({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } });

const advice = (project) => `Read pstack in full first: run ${project.readCommand} and read all of it, or ask the user to type $poteto-mode.`;

const sessionOf = ({ project, input }) => new Session(project, input.session_id);

function onStart(context) {
  const session = sessionOf(context);
  if (FORGETS.includes(context.input.source)) {
    session.remember(false);
  }
  if (!context.project.skill || session.hasRead) {
    return null;
  }
  return { hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: `Before you change any code in this project: ${advice(context.project)} Code edits are stopped until then.` } };
}

function onPrompt(context) {
  if (namesSkill(context.input.prompt)) {
    sessionOf(context).remember(true);
  }
  return null;
}

function beforePatch(context, patch) {
  const files = [...patch.matchAll(PATCHED_FILE)].map(([, file]) => file.trim());
  if (files.length === 0) {
    return deny('This edit is stopped, because the files in the patch could not be read. Write the patch in the normal apply_patch form and try again.');
  }
  if (!context.project.skill || files.every(isTextFile) || sessionOf(context).hasRead) {
    return null;
  }
  return deny(`This edit is stopped, because pstack has not been read in this session. ${advice(context.project)} Then make the edit again.`);
}

function beforeTool(context) {
  const command = String(context.input.tool_input?.command ?? '');
  if (context.input.tool_name === 'apply_patch' || command.includes(PATCH_START)) {
    return beforePatch(context, command);
  }
  const reason = pullRequestRule(command, context.project);
  return reason ? deny(reason) : null;
}

function afterTool(context) {
  const { project, input } = context;
  if (project.skill && input.tool_name !== 'apply_patch' && showsWholeSkill(input.tool_response, project.skill)) {
    sessionOf(context).remember(true);
  }
  return null;
}

const EVENTS = { SessionStart: onStart, UserPromptSubmit: onPrompt, PreToolUse: beforeTool, PostToolUse: afterTool };

function answerTo(text) {
  try {
    const input = JSON.parse(text);
    return EVENTS[input.hook_event_name]?.({ input, project: new Project(input.cwd ?? process.cwd()) }) ?? null;
  } catch (error) {
    console.error(error.message);
    return /apply_patch|\*\*\* Begin Patch/.test(text) ? deny(`The pstack check could not run, so the edit is stopped. Tell the user: ${error.message}`) : null;
  }
}

const answer = answerTo(readFileSync(0, 'utf8'));
if (answer) {
  console.log(JSON.stringify(answer));
}
