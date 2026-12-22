import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { partsOf, settingsInside } from './project-parts.mjs';

const AGENT_FOLDERS = /^\.(claude|agents|cursor|grok|opencode)\//;
const CODE = { 'JavaScript, CSS or HTML (web)': /\.([cm]?jsx?|css|html)$/, 'TypeScript (typescript)': /(?<!\.d)\.([cm]?ts|tsx)$/, 'Python (python)': /\.py$/ };
const MOST_NAMES = 12;

const { values } = parseArgs({ options: { project: { type: 'string', default: '.' } } });
const project = resolve(values.project);
const git = (...args) => {
  try {
    return execFileSync('git', args, { cwd: project, encoding: 'utf8', env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' }, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 2 ** 28 }).trim();
  } catch {
    return '';
  }
};

const show = (names) => (names.length === 0 ? 'none' : `${names.slice(0, MOST_NAMES).join(', ')}${names.length > MOST_NAMES ? ` and ${names.length - MOST_NAMES} more` : ''}`);
const hooksIn = (folder) => (existsSync(folder) ? readdirSync(folder).filter((name) => /^(pre|post|commit|prepare)-/.test(name) && !name.endsWith('.sample')) : []);

function describeHooks() {
  const turnedOn = git('config', 'core.hooksPath');
  const active = resolve(project, turnedOn || join(git('rev-parse', '--git-common-dir') || '.git', 'hooks'));
  const folders = ['.githooks', '.husky', 'hooks', 'git-hooks'].filter((folder) => hooksIn(join(project, folder)).length > 0);
  return [
    `  Git reads hooks from: ${turnedOn || '.git/hooks'} (${show(hooksIn(active))})`,
    ...folders.map((folder) => `  ${folder}: ${show(hooksIn(join(project, folder)))}${`${active}${sep}`.startsWith(`${resolve(project, folder)}${sep}`) ? '' : ', but NOT turned on'}`),
  ];
}

function describeScripts(files) {
  return files.filter((file) => /(^|\/)package\.json$/.test(file)).flatMap((file) => {
    try {
      return Object.entries(JSON.parse(readFileSync(join(project, file), 'utf8')).scripts ?? {}).map(([name, command]) => `  ${file} ${name}: ${command}`);
    } catch {
      return [`  ${file} could not be read`];
    }
  });
}

const read = (file) => (existsSync(join(project, file)) ? readFileSync(join(project, file), 'utf8') : '');

function describeParts(files) {
  const parts = partsOf(files, read);
  const has = parts.filter(({ found }) => found.length > 0).map(({ name, found }) => `  ${name}: ${show(found)}`);
  const missing = parts.filter(({ found, isOnlyShownWhenFound }) => found.length === 0 && !isOnlyShownWhenFound).map(({ name, why, tool }) => `  ${name}: ${why}. ${tool.charAt(0).toUpperCase()}${tool.slice(1)}`);
  return ['The project already has:', ...(has.length > 0 ? has : ['  nothing of what is checked here']), '', 'Missing:', ...(missing.length > 0 ? missing : ['  nothing'])];
}

function describeSettingsInside(files) {
  const places = settingsInside(files, read).map(({ place }) => place);
  return places.length > 0 ? [`Settings inside other files: ${places.join(', ')}`, ''] : [];
}

if (!git('rev-parse', '--show-toplevel')) {
  console.error(`${project} is not a git repository.`);
  process.exitCode = 1;
} else {
  const files = git('-c', 'core.quotePath=false', 'ls-files').split('\n').filter((file) => file && !AGENT_FOLDERS.test(file));
  const matching = (pattern) => files.filter((file) => pattern.test(file));
  const waiting = git('status', '--porcelain').split('\n').filter(Boolean).length;
  console.log([
    `Branch ${git('branch', '--show-current') || '(none)'}, ${waiting} uncommitted files${waiting > 0 ? '. Ask the user to commit or save them first.' : ''}`,
    '', 'Code:', ...Object.entries(CODE).map(([name, pattern]) => `  ${name}: ${matching(pattern).length} files`),
    '', 'Git hooks:', ...describeHooks(),
    '', 'Commands in package.json:', ...(describeScripts(files).length > 0 ? describeScripts(files) : ['  none']),
    '', ...describeSettingsInside(files), `Packages installed: ${['node_modules', '.venv', 'venv'].filter((folder) => existsSync(join(project, folder))).join(', ') || 'no. Install them before the checks, or types give false errors.'}`,
    '', ...describeParts(files),
  ].join('\n'));
}
