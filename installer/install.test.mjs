import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { runInstaller } from './install.mjs';
import { AGENT_NAMES } from './targets.mjs';
import { UsageError } from './usage-error.mjs';

const REPOSITORY_ROOT = fileURLToPath(new URL('..', import.meta.url));
let project;
let output;

function install(...argv) {
  output = [];
  runInstaller({ argv, currentFolder: project, repositoryRoot: REPOSITORY_ROOT, log: (line) => output.push(line) });
}

function projectFile(...segments) {
  return join(project, ...segments);
}

beforeEach(() => {
  project = mkdtempSync(join(tmpdir(), 'noslop-install-'));
});

afterEach(() => {
  rmSync(project, { recursive: true, force: true });
});

test('installs skills, subagents and docs for one agent without touching anything else', () => {
  install('claude');
  assert.ok(existsSync(projectFile('.claude', 'skills', 'poteto-mode', 'SKILL.md')));
  assert.ok(existsSync(projectFile('.claude', 'agents', 'poteto-agent.md')));
  assert.ok(existsSync(projectFile('.claude', 'docs', 'harness', 'claude-code.md')));
  assert.ok(!existsSync(projectFile('.claude', 'rules', 'personal-instructions.md')));
  assert.ok(!existsSync(projectFile('.agents')));
});

test('leaves AGENTS.md and opencode config alone unless instructions are requested', () => {
  install('codex', 'opencode');
  assert.ok(existsSync(projectFile('.agents', 'skills', 'poteto-mode', 'SKILL.md')));
  assert.ok(existsSync(projectFile('.opencode', 'skills', 'poteto-mode', 'SKILL.md')));
  assert.ok(!existsSync(projectFile('AGENTS.md')));
  assert.ok(!existsSync(projectFile('.opencode', 'opencode.json')));
  assert.ok(!existsSync(projectFile('.agents', 'personal-instructions.md')));
});

test('installs every agent folder for all, and accepts comma lists', () => {
  install('all');
  for (const folder of ['.claude', '.agents', '.cursor', '.grok', '.opencode']) {
    assert.ok(existsSync(projectFile(folder, 'skills', 'poteto-mode', 'SKILL.md')), folder);
  }
  rmSync(project, { recursive: true, force: true });
  mkdirSync(project);
  install('claude,cursor');
  assert.ok(existsSync(projectFile('.cursor', 'skills')));
  assert.ok(!existsSync(projectFile('.grok')));
});

test('installs personal instructions where each agent loads them', () => {
  install('all', '--with-instructions');
  assert.ok(existsSync(projectFile('.claude', 'rules', 'personal-instructions.md')));
  assert.ok(existsSync(projectFile('.grok', 'rules', 'personal-instructions.md')));
  const cursorRule = readFileSync(projectFile('.cursor', 'rules', 'personal-instructions.mdc'), 'utf8');
  assert.match(cursorRule, /^---\ndescription: .+\nalwaysApply: true\n---\n\n# Personal instructions/);
  assert.match(readFileSync(projectFile('AGENTS.md'), 'utf8'), /Always read and follow \.agents\/personal-instructions\.md/);
  const config = JSON.parse(readFileSync(projectFile('.opencode', 'opencode.json'), 'utf8'));
  assert.deepEqual(config.instructions, ['.opencode/personal-instructions.md']);
});

test('adds the AGENTS.md line once and keeps the file\'s line endings', () => {
  writeFileSync(projectFile('AGENTS.md'), '# Project rules\r\nBe kind.');
  install('codex', '--with-instructions');
  install('codex', '--with-instructions');
  const agentsMd = readFileSync(projectFile('AGENTS.md'), 'utf8');
  assert.equal(agentsMd, '# Project rules\r\nBe kind.\r\nAlways read and follow .agents/personal-instructions.md before any coding task.\r\n');
  assert.match(output.join('\n'), /AGENTS\.md already up to date/);
});

test('never rewrites an existing opencode config and says what to do', () => {
  mkdirSync(projectFile('.opencode'));
  writeFileSync(projectFile('.opencode', 'opencode.json'), '{ "instructions": [] }');
  install('opencode', '--with-instructions');
  assert.equal(readFileSync(projectFile('.opencode', 'opencode.json'), 'utf8'), '{ "instructions": [] }');
  assert.match(output.join('\n'), /opencode\.json NOT changed: add "\.opencode\/personal-instructions\.md"/);
  writeFileSync(projectFile('.opencode', 'opencode.json'), '{ // comment\n }');
  install('opencode', '--with-instructions');
  assert.match(output.join('\n'), /could not be read/);
});

test('rewrites subagent headers for OpenCode and keeps them for the others', () => {
  install('opencode', 'claude');
  const openCodeAgent = readFileSync(projectFile('.opencode', 'agents', 'poteto-agent.md'), 'utf8');
  assert.match(openCodeAgent, /^---\ndescription: .+\nmode: subagent\n---\n/);
  assert.doesNotMatch(openCodeAgent, /^model:/m);
  assert.match(readFileSync(projectFile('.claude', 'agents', 'poteto-agent.md'), 'utf8'), /^model:/m);
});

test('installs into the folder named with --project', () => {
  const other = mkdtempSync(join(tmpdir(), 'noslop-other-'));
  try {
    install('grok', `--project=${other}`);
    assert.ok(existsSync(join(other, '.grok', 'skills', 'poteto-mode', 'SKILL.md')));
    assert.ok(!existsSync(projectFile('.grok')));
  } finally {
    rmSync(other, { recursive: true, force: true });
  }
});

test('refuses unknown agents, missing agents, unknown options and missing folders', () => {
  assert.throws(() => install('claud'), (error) => error instanceof UsageError && /Unknown agent: claud/.test(error.message));
  assert.throws(() => install(), /Name at least one agent/);
  assert.throws(() => install(','), /Name at least one agent/);
  assert.throws(() => install(' '), /Name at least one agent/);
  assert.throws(() => install('claude', '--force'), /Unknown option: --force/);
  assert.throws(() => install('claude', '--project'), /--project needs a folder/);
  assert.throws(() => install('claude', '--project', ''), /--project needs a folder/);
  assert.throws(() => install('claude', '--project='), /--project needs a folder/);
  assert.throws(() => install('claude', '--project', '"'), /--project needs a folder/);
  assert.throws(() => install('claude', '--project', join(project, 'missing')), /Project folder not found/);
});

test('resolves a relative --project against the current folder', () => {
  mkdirSync(projectFile('app'));
  install('claude', '--project', 'app');
  assert.ok(existsSync(projectFile('app', '.claude', 'skills', 'poteto-mode', 'SKILL.md')));
});

test('reads an opencode config that starts with a byte order mark', () => {
  mkdirSync(projectFile('.opencode'));
  writeFileSync(projectFile('.opencode', 'opencode.json'), '\uFEFF{ "instructions": [".opencode/personal-instructions.md"] }');
  install('opencode', '--with-instructions');
  assert.match(output.join('\n'), /opencode\.json already up to date/);
});

test('ships the target file of every agent in the npm package', () => {
  const packageFiles = JSON.parse(readFileSync(join(REPOSITORY_ROOT, 'package.json'), 'utf8')).files;
  for (const agentName of AGENT_NAMES) {
    assert.ok(packageFiles.includes(`${agentName}/target.json`), `${agentName}/target.json is missing from "files" in package.json`);
  }
});

test('the command line exits with 1 and explains a mistake', () => {
  const result = spawnSync(process.execPath, [join(REPOSITORY_ROOT, 'installer', 'cli.mjs'), 'claud'], { cwd: project, encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Unknown agent: claud[\s\S]*Usage: npx/);
  assert.ok(!existsSync(projectFile('.claude')));
});

test('the command line exits with 1 and names the place when it cannot write', () => {
  mkdirSync(projectFile('.claude'));
  writeFileSync(projectFile('.claude', 'skills'), 'a file where the skills folder should go');
  const result = spawnSync(process.execPath, [join(REPOSITORY_ROOT, 'installer', 'cli.mjs'), 'claude'], { cwd: project, encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /^Nothing was changed[\s\S]*\.claude\/skills/);
});

test('refuses to install into the NoSlop repository itself', () => {
  assert.throws(() => install('claude', '--project', REPOSITORY_ROOT), /inside the NoSlop repository/);
  assert.throws(() => install('claude', '--project', join(REPOSITORY_ROOT, 'skills')), /inside the NoSlop repository/);
});

test('prints help without installing anything', () => {
  install('--help');
  assert.match(output.join('\n'), /^Usage: npx github:alfredobx7\/NoSlop <agent\.\.\.>/);
});
