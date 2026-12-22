import { existsSync, lstatSync, readdirSync, readFileSync, readlinkSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { agentsToSetUp, hookFiles } from './agent-hooks.mjs';
import { githubChecks } from './github-checks.mjs';
import { checkPlaces, writeInside } from './stay-inside.mjs';
import { addLines, addPackages, addRules, parse } from './merge.mjs';

const TEMPLATES = fileURLToPath(new URL('../templates', import.meta.url));
const TOOLS = { web: ['biome'], typescript: ['biome', 'typescript'], python: ['ruff', 'pyright'] };
const FOLDERS = { web: ['web'], typescript: ['web', 'typescript'], python: ['python'] };
const PACKAGES = { biome: '@biomejs/biome', 'ast-grep': '@ast-grep/cli', typescript: 'typescript', pyright: 'pyright' };
const SETTINGS_OF = { biome: /^(biome\.json$|checks\/biome\/)/, typescript: /^tsconfig\.json$/, ruff: /^ruff\.toml$/, pyright: /^pyrightconfig\.json$/, 'ast-grep': /^sgconfig\.yml$/, gitleaks: /^gitleaks\.toml$/ };
const COMMENT_RULE = /^- No comments in code.*\n/m;

export const TOOL_NAMES = Object.keys(SETTINGS_OF);

const IGNORED = ['node_modules/', '.tools/', '.env', '.venv/', '__pycache__/'];

export const readTemplate = (...path) => readFileSync(join(TEMPLATES, ...path), 'utf8');

function filesIn(folder) {
  const root = join(TEMPLATES, folder);
  const paths = readdirSync(root, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath ?? entry.path, entry.name));
  return paths.map((path) => ({ file: relative(root, path).replaceAll('\\', '/'), change: () => readFileSync(path, 'utf8'), isWhole: true }));
}

export const newestVersions = () => JSON.parse(readTemplate('versions.json'));

export function checkFiles(isThere) {
  const ours = ['shared', 'web', 'typescript', 'python'].flatMap((folder) => filesIn(folder).map(({ file, change }) => ({ file, change, isShared: folder === 'shared' })));
  return ours.filter(({ file, isShared }) => file.startsWith('checks/') && (isShared || isThere(file))).map(({ file, change }) => ({ file, text: change() }));
}

function readOwnCheck(text) {
  const [name, ...command] = text.split('=');
  if (!name.trim() || command.join('=').trim() === '') {
    throw new Error('Write --own-check "<name>=<command>", such as "Project lint=npm run lint".');
  }
  return { name: name.trim(), command: command.join('=').trim() };
}

export const toolsFor = ({ kinds, without }) => [...new Set([...kinds.flatMap((kind) => TOOLS[kind]), 'ast-grep', 'gitleaks'])].filter((tool) => !without.includes(tool));

function settingsFor({ 'own-check': ownChecks, 'own-hooks': ownHooks, kinds, without, tests, 'test-file': testFile, build, base, screenshots }) {
  const tools = toolsFor({ kinds, without });
  return { base, tools, ...(without.length > 0 ? { leftOut: without } : {}), tests: { all: tests, file: testFile.split(' ') }, ...(build ? { build } : {}), ...(ownHooks ? { ownHooks } : {}), ...(ownChecks.length > 0 ? { ownChecks: ownChecks.map(readOwnCheck) } : {}), screenshots: Boolean(screenshots) };
}

const has = ({ project }, file) => existsSync(join(project, file));

export const agentsIn = (options) => agentsToSetUp(options, (file) => has(options, file));

const GITHUB_CHECKS = '.github/workflows/pull-request.yml';

const PYTHON_LOCKS = ['uv.lock', 'poetry.lock'];
const NODE_LOCKS = ['package-lock.json', 'yarn.lock', 'bun.lock', 'bun.lockb'];

export const needsOwnRuff = (options) => toolsFor(options).includes('ruff') && !PYTHON_LOCKS.some((file) => has(options, file));

export const hasPrivateTools = (options) => !has(options, 'package.json') || needsOwnRuff(options);

function targetOf(path) {
  const isLink = lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink();
  return isLink ? resolve(dirname(path), readlinkSync(path)) : path;
}

function isSameFile(project, ...names) {
  const [target, otherTarget] = names.map((name) => targetOf(join(project, name)));
  if (target === otherTarget) {
    return true;
  }
  const [one, two] = names.map((name) => statSync(join(project, name), { bigint: true, throwIfNoEntry: false }));
  return Boolean(one && two) && one.ino === two.ino && one.dev === two.dev;
}

const SAME_SETTINGS = {
  'ruff.toml': [['.ruff.toml'], ['pyproject.toml', /^\[tool\.ruff/m]],
  'biome.json': [['biome.jsonc'], ['.biome.json'], ['.biome.jsonc']],
  'pyrightconfig.json': [['pyproject.toml', /^\[tool\.pyright/m]],
};

function ownSettingsFor(options, file) {
  const isOwn = ([name, pattern]) => has(options, name) && (!pattern || pattern.test(readFileSync(join(options.project, name), 'utf8')));
  return (SAME_SETTINGS[file] ?? []).find(isOwn)?.[0] ?? null;
}

export const settingsElsewhere = (options) => Object.keys(SAME_SETTINGS).map((file) => ({ file, own: ownSettingsFor(options, file) })).filter(({ own }) => own !== null);

function leaveOut(text, without) {
  const old = parse(text, 'checks/settings.json');
  return `${JSON.stringify({ ...old, tools: (old.tools ?? []).filter((tool) => !without.includes(tool)), leftOut: without }, null, 2)}\n`;
}

function addTools(text, own) {
  const old = text ? parse(text, 'checks/tools.json') : {};
  const merged = Object.fromEntries(Object.entries(own).map(([kind, versions]) => [kind, { ...versions, ...old[kind] }]));
  return `${JSON.stringify({ ...old, ...merged }, null, 2)}\n`;
}

export function planFiles(options) {
  const settings = settingsFor(options);
  const { npm: versions, python } = JSON.parse(readTemplate('versions.json'));
  const packages = Object.fromEntries(settings.tools.filter((tool) => PACKAGES[tool]).map((tool) => [PACKAGES[tool], versions[PACKAGES[tool]]]));
  const own = { ...(has(options, 'package.json') ? {} : { npm: packages }), ...(needsOwnRuff(options) ? { python } : {}) };
  const agents = agentsIn(options);
  const isNewNo = options.without.some((tool) => !options.leftOut.includes(tool));
  const folders = [...new Set(['shared', ...options.kinds.flatMap((kind) => FOLDERS[kind])])];
  return [
    ...folders.flatMap(filesIn).filter(({ file }) => ownSettingsFor(options, file) === null && !options.without.some((tool) => SETTINGS_OF[tool].test(file))),
    { file: 'checks/settings.json', change: (text) => (text && isNewNo ? leaveOut(text, options.without) : `${JSON.stringify(settings, null, 2)}\n`), isWhole: !isNewNo },
    ...(own.npm ? [] : [
      { file: 'package.json', change: (text) => addPackages(text, packages) },
      ...(NODE_LOCKS.some((file) => has(options, file)) ? [] : [{ file: 'pnpm-workspace.yaml', change: () => readTemplate('pnpm', 'pnpm-workspace.yaml'), isWhole: true }]),
    ]),
    ...(hasPrivateTools(options) ? [{ file: 'checks/tools.json', change: (text) => addTools(text, own) }] : []),
    { file: '.gitignore', change: (text) => addLines(text, IGNORED) },
    { file: '.gitattributes', change: (text) => addLines(text, ['/checks/** text eol=lf']) },
    { file: 'AGENTS.md', change: (text) => addRules(text, options.without.includes('ast-grep') ? readTemplate('rules', 'AGENTS.md').replace(COMMENT_RULE, '') : readTemplate('rules', 'AGENTS.md')) },
    ...(options.github ? [{ file: GITHUB_CHECKS, change: () => githubChecks(readTemplate('github', GITHUB_CHECKS), (file) => has(options, file), hasPrivateTools(options), settings.tools), isWhole: true }] : []),
    ...hookFiles(agents, readTemplate),
    ...(agents.some(({ name }) => name === 'Claude Code') && !isSameFile(options.project, 'CLAUDE.md', 'AGENTS.md') ? [{ file: 'CLAUDE.md', change: (text) => addLines(text, ['@AGENTS.md']) }] : []),
  ];
}

const sameText = (a, b) => a.replaceAll('\r\n', '\n') === b.replaceAll('\r\n', '\n');

function checkFolders(project, files) {
  for (const { file } of files) {
    const parts = file.split('/');
    const blocked = parts.map((_, index) => parts.slice(0, index + 1).join('/')).find((path) => {
      const found = statSync(join(project, path), { throwIfNoEntry: false });
      return found && found.isDirectory() !== (path !== file);
    });
    if (blocked) {
      throw new Error(`${blocked} is ${blocked === file ? 'a folder, but a file' : 'a file, but a folder'} is needed there. Nothing was changed. Ask the user.`);
    }
  }
}

export function writeFiles(project, files, onlyList = false) {
  checkFolders(project, files);
  const planned = files.map(({ file, change, isWhole }) => {
    const path = join(project, file);
    const old = existsSync(path) ? readFileSync(path, 'utf8') : null;
    const text = change(old);
    return { file, text, isNew: old === null, isSame: old !== null && sameText(old, text), isKept: Boolean(isWhole) && old !== null && !sameText(old, text) };
  });
  const toWrite = planned.filter(({ isSame, isKept }) => !isSame && !isKept);
  if (onlyList) {
    checkPlaces(project, toWrite.map(({ file }) => file));
  } else {
    writeInside(project, toWrite);
  }
  return { added: toWrite.filter(({ isNew }) => isNew).map(({ file }) => file), extended: toWrite.filter(({ isNew }) => !isNew).map(({ file }) => file), kept: planned.filter(({ isKept }) => isKept).map(({ file }) => file) };
}
