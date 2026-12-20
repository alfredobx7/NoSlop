import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addClaudeSettings, addLines, addPackages, addRules } from './merge.mjs';

const TEMPLATES = fileURLToPath(new URL('../templates', import.meta.url));
const TOOLS = { web: ['biome'], typescript: ['biome', 'typescript'], python: ['ruff', 'pyright'] };
const FOLDERS = { web: ['web'], typescript: ['web', 'typescript'], python: ['python'] };
const PACKAGES = { biome: '@biomejs/biome', 'ast-grep': '@ast-grep/cli', typescript: 'typescript', pyright: 'pyright' };
const IGNORED = ['node_modules/', '.tools/', '.env', '.venv/', '__pycache__/'];

const readTemplate = (...path) => readFileSync(join(TEMPLATES, ...path), 'utf8');

function filesIn(folder) {
  const root = join(TEMPLATES, folder);
  const paths = readdirSync(root, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath ?? entry.path, entry.name));
  return paths.map((path) => ({ file: relative(root, path).replaceAll('\\', '/'), change: () => readFileSync(path, 'utf8'), isWhole: true }));
}

function settingsFor({ kinds, tests, 'test-file': testFile, build, base, screenshots }) {
  const tools = [...new Set([...kinds.flatMap((kind) => TOOLS[kind]), 'ast-grep', 'gitleaks'])];
  return { base, tools, tests: { all: tests, file: testFile.split(' ') }, ...(build ? { build } : {}), screenshots: Boolean(screenshots) };
}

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

export function planFiles(options) {
  const settings = settingsFor(options);
  const versions = JSON.parse(readTemplate('versions.json')).npm;
  const packages = Object.fromEntries(settings.tools.filter((tool) => PACKAGES[tool]).map((tool) => [PACKAGES[tool], versions[PACKAGES[tool]]]));
  const folders = [...new Set(['shared', ...options.kinds.flatMap((kind) => FOLDERS[kind])])];
  return [
    ...folders.flatMap(filesIn),
    { file: 'checks/settings.json', change: () => `${JSON.stringify(settings, null, 2)}\n`, isWhole: true },
    { file: 'package.json', change: (text) => addPackages(text, packages) },
    { file: 'pnpm-workspace.yaml', change: () => readTemplate('pnpm', 'pnpm-workspace.yaml'), isWhole: true },
    { file: '.gitignore', change: (text) => addLines(text, IGNORED) },
    { file: 'AGENTS.md', change: (text) => addRules(text, readTemplate('rules', 'AGENTS.md')) },
    ...(options.claude ? [
      { file: '.claude/settings.json', change: (text) => addClaudeSettings(text, readTemplate('claude', '.claude', 'settings.json')) },
      ...(isSameFile(options.project, 'CLAUDE.md', 'AGENTS.md') ? [] : [{ file: 'CLAUDE.md', change: (text) => addLines(text, ['@AGENTS.md']) }]),
    ] : []),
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

export function writeFiles(project, files) {
  checkFolders(project, files);
  const planned = files.map(({ file, change, isWhole }) => {
    const path = join(project, file);
    const old = existsSync(path) ? readFileSync(path, 'utf8') : null;
    const text = change(old);
    return { file, path, text, isSame: old !== null && sameText(old, text), isKept: Boolean(isWhole) && old !== null && !sameText(old, text) };
  });
  const toWrite = planned.filter(({ isSame, isKept }) => !isSame && !isKept);
  for (const { path, text } of toWrite) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  }
  return { written: toWrite.map(({ file }) => file), kept: planned.filter(({ isKept }) => isKept).map(({ file }) => file) };
}
