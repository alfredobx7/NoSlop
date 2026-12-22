import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir, userInfo } from 'node:os';
import { dirname, join, relative } from 'node:path';

const AGENT_FOLDERS = ['.agents', '.claude', '.cursor', '.grok', '.opencode'];
const SKILL = join('skills', 'poteto-mode', 'SKILL.md');
const TEXT_FILE = /\.(md|mdx|txt|rst)$/i;
const PR_COMMAND = /\bgh(?:\.exe)?(?:\s+-\S+(?:\s+[^-\s]\S*)?)*\s+pr(?:\s+-\S+(?:\s+[^-\s]\S*)?)*\s+(create|new|edit|merge)\b/;

const skillIn = (folder) => AGENT_FOLDERS.map((agent) => join(folder, agent, SKILL)).find(existsSync) ?? null;

function folderWithSkill(folder) {
  if (relative(homedir(), folder) === '') {
    return null;
  }
  if (skillIn(folder)) {
    return folder;
  }
  return dirname(folder) === folder ? null : folderWithSkill(dirname(folder));
}

export class Project {
  constructor(folder) {
    this.root = folderWithSkill(folder) ?? folder;
    this.skill = skillIn(this.root) ?? skillIn(homedir());
  }

  get readCommand() {
    return `cat "${this.skill.replaceAll('\\', '/')}"`;
  }

  get hasPrCommand() {
    return existsSync(join(this.root, 'checks', 'pr.mjs'));
  }
}

function ownFolder() {
  const folder = join(tmpdir(), `noslop-sessions-${userInfo().username.replace(/[^\w-]/g, '_')}`);
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const { uid } = lstatSync(folder);
  if (process.getuid && uid !== process.getuid()) {
    throw new Error(`${folder} belongs to another user, so the session cannot be kept safely.`);
  }
  return folder;
}

export class Session {
  constructor(project, id) {
    if (!id) {
      throw new Error('The agent sent no session id.');
    }
    const projectKey = createHash('sha256').update(project.root).digest('hex').slice(0, 16);
    this.file = join(ownFolder(), projectKey, `${String(id).replace(/[^\w-]/g, '_')}.json`);
  }

  get hasRead() {
    return existsSync(this.file) && JSON.parse(readFileSync(this.file, 'utf8')).hasRead === true;
  }

  remember(hasRead) {
    mkdirSync(dirname(this.file), { recursive: true, mode: 0o700 });
    writeFileSync(this.file, `${JSON.stringify({ hasRead })}\n`, { mode: 0o600 });
  }
}

const plainText = (text) => String(text ?? '').replaceAll('\r\n', '\n').replace(/[^\n\x20-\x7e]/g, '').trim();

export const showsWholeSkill = (output, skill) => plainText(output).includes(plainText(readFileSync(skill, 'utf8')));

export const namesSkill = (prompt) => /(^|\s)[/$]poteto-mode\b/.test(prompt ?? '');

export const isSkillFile = (path) => /[\\/]poteto-mode[\\/]SKILL\.md$/i.test(path ?? '');

export const isTextFile = (path) => TEXT_FILE.test(path);

export function pullRequestRule(command, project) {
  const [, action] = PR_COMMAND.exec(command ?? '') ?? [];
  if (action === 'merge') {
    return 'Only the user merges pull requests. Give them the link instead.';
  }
  if (action && project.hasPrCommand) {
    return 'Use node checks/pr.mjs instead. It checks the description, fills in the test results and adds the images.';
  }
  return null;
}
