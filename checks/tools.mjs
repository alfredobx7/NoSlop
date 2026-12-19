import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPOSITORY_ROOT = fileURLToPath(new URL('..', import.meta.url));
const EXECUTABLE_SUFFIX = process.platform === 'win32' ? '.exe' : '';
const packageFolder = (name) => dirname(createRequire(import.meta.url).resolve(`${name}/package.json`));

export const TEMPLATES = join(REPOSITORY_ROOT, 'skills', 'noslop-setup', 'templates');
const PACKAGE = JSON.parse(readFileSync(join(REPOSITORY_ROOT, 'package.json'), 'utf8'));
export const VERSIONS = PACKAGE.devDependencies;
export const SETUP_RUFF = PACKAGE.scripts['setup:ruff'];

export function copyTemplates(project) {
  for (const group of readdirSync(TEMPLATES, { withFileTypes: true })) {
    if (group.isDirectory()) {
      cpSync(join(TEMPLATES, group.name), project, { recursive: true });
    }
  }
}

function run(command, args, project, installHint) {
  const result = spawnSync(command, args, { cwd: project, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (result.error) {
    throw new Error(`${command} could not start (${result.error.code}). ${installHint}`);
  }
  return result;
}

const NODE_HINT = 'Run pnpm install first.';
const RUFF_HINT = 'Run pnpm setup:ruff first. It installs the pinned version into .tools/.';
const GITLEAKS_HINT = 'Install gitleaks first: scoop install gitleaks, winget install gitleaks.gitleaks or brew install gitleaks.';

function parseJson(result, tool) {
  const start = result.stdout.search(/[[{]/);
  if (start < 0) {
    throw new Error(`${tool} gave no result (exit code ${result.status}): ${result.stderr || result.stdout}`);
  }
  return JSON.parse(result.stdout.slice(start));
}

const normalize = (file, project) => relative(project, resolve(project, file)).replaceAll('\\', '/');

export function biome(project) {
  const result = run(process.execPath, [join(packageFolder('@biomejs/biome'), 'bin', 'biome'), 'lint', '--reporter=json', '--max-diagnostics=none', '.'], project, NODE_HINT);
  return parseJson(result, 'Biome').diagnostics.map((diagnostic) => ({
    file: normalize(diagnostic.location.path, project),
    rule: diagnostic.category,
    message: diagnostic.message,
    stops: diagnostic.severity === 'error',
  }));
}

export function astGrep(project) {
  const binary = join(packageFolder('@ast-grep/cli'), `ast-grep${EXECUTABLE_SUFFIX}`);
  return parseJson(run(binary, ['scan', '--json=compact', '.'], project, NODE_HINT), 'ast-grep').map((finding) => ({
    file: normalize(finding.file, project),
    rule: finding.ruleId,
    message: finding.message,
    stops: finding.severity === 'error',
  }));
}

export function typescript(project) {
  const result = run(process.execPath, [join(packageFolder('typescript'), 'bin', 'tsc'), '--noEmit', '--pretty', 'false'], project, NODE_HINT);
  const found = [...result.stdout.matchAll(/^(.+?)\(\d+,\d+\): error (TS\d+): (.+)$/gm)].map(([, file, rule, message]) => ({ file: normalize(file, project), rule, message, stops: true }));
  const settingsErrors = result.stdout.match(/^error TS\d+: .+$/gm) ?? [];
  if (settingsErrors.length > 0 || (result.status !== 0 && found.length === 0)) {
    throw new Error(`TypeScript could not check the project: ${settingsErrors.join(' ') || result.stdout || result.stderr}`);
  }
  return found;
}

export function pyright(project) {
  const result = run(process.execPath, [join(packageFolder('pyright'), 'index.js'), '--outputjson'], project, NODE_HINT);
  return parseJson(result, 'Pyright').generalDiagnostics.map((diagnostic) => ({
    file: normalize(diagnostic.file, project),
    rule: diagnostic.rule ?? 'syntax',
    message: diagnostic.message,
    stops: diagnostic.severity === 'error',
  }));
}

export function ruffBinary() {
  const local = join(REPOSITORY_ROOT, '.tools', 'ruff', 'bin', `ruff${EXECUTABLE_SUFFIX}`);
  return existsSync(local) ? local : 'ruff';
}

export const ruffVersion = () => run(ruffBinary(), ['--version'], REPOSITORY_ROOT, RUFF_HINT).stdout.trim();

export function ruff(project) {
  const result = run(ruffBinary(), ['check', '--ignore-noqa', '--no-cache', '--output-format', 'json', '.'], project, RUFF_HINT);
  return parseJson(result, 'Ruff').map((finding) => ({ file: normalize(finding.filename, project), rule: finding.code ?? 'syntax', message: finding.message, stops: true }));
}

export function gitleaks(project) {
  const result = run('gitleaks', ['dir', '.', '--config', 'gitleaks.toml', '--no-banner', '--redact', '--ignore-gitleaks-allow', '--report-format', 'json', '--report-path', '-'], project, GITLEAKS_HINT);
  return parseJson(result, 'gitleaks').map((finding) => ({ file: normalize(finding.File, project), rule: finding.RuleID, message: finding.Description, stops: true }));
}
