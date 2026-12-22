import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { runInstaller } from './install.mjs';

const REPOSITORY_ROOT = fileURLToPath(new URL('..', import.meta.url));
const CODEX_HOOKS = ['.codex', 'hooks.json'];
let project;
let output;

function install(...argv) {
  output = [];
  runInstaller({ argv, currentFolder: project, repositoryRoot: REPOSITORY_ROOT, log: (line) => output.push(line) });
}

const file = (...segments) => join(project, ...segments);
const readHooks = () => JSON.parse(readFileSync(file(...CODEX_HOOKS), 'utf8'));
const commandsFor = (hooks, event) => (hooks.hooks[event] ?? []).flatMap((group) => group.hooks.map((hook) => hook.command));

beforeEach(() => {
  project = mkdtempSync(join(tmpdir(), 'noslop-hooks-'));
});

afterEach(() => {
  rmSync(project, { recursive: true, force: true });
});

test('codex gets the pstack gate with the skills, and the tests are left out', () => {
  install('codex');
  assert.deepEqual(readdirSync(file('.agents', 'hooks')).sort(), ['codex.mjs', 'pstack-gate.mjs']);
  const hooks = readHooks();
  for (const event of ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse']) {
    assert.equal(commandsFor(hooks, event).length, 1, event);
  }
  assert.match(output.join('\n'), /pstack gate installed in \.codex[\\/]hooks\.json, review it once with \/hooks/);
});

test('the installed command finds the gate from any folder in the project, and the gate answers', () => {
  install('codex');
  mkdirSync(file('src'));
  const [command] = commandsFor(readHooks(), 'PreToolUse');
  const input = JSON.stringify({ session_id: 's', cwd: file('src'), hook_event_name: 'PreToolUse', tool_name: 'apply_patch', tool_input: { command: `*** Begin Patch\n*** Update File: ${file('src', 'app.js')}\n@@\n-a\n+b\n*** End Patch` } });
  const result = spawnSync(command, { cwd: file('src'), shell: true, input, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).hookSpecificOutput.permissionDecision, 'deny');
});

test('hooks the project already has are kept, and ours are not added twice', () => {
  mkdirSync(file('.codex'));
  const own = { description: 'mine', hooks: { PreToolUse: [{ matcher: '^Bash$', hooks: [{ type: 'command', command: 'node mine.mjs' }] }], Stop: [{ hooks: [{ type: 'command', command: 'node stop.mjs' }] }] } };
  writeFileSync(file(...CODEX_HOOKS), JSON.stringify(own));
  install('codex');
  install('codex');
  const hooks = readHooks();
  assert.equal(hooks.description, 'mine');
  assert.deepEqual(commandsFor(hooks, 'Stop'), ['node stop.mjs']);
  assert.equal(commandsFor(hooks, 'PreToolUse').length, 2);
  assert.equal(commandsFor(hooks, 'PreToolUse')[0], 'node mine.mjs');
});

test('a hook of the user in the same group as ours stays', () => {
  install('codex');
  const hooks = readHooks();
  hooks.hooks.PreToolUse[0].hooks.push({ type: 'command', command: 'node .agents/hooks/mine-codex.mjs' });
  writeFileSync(file(...CODEX_HOOKS), JSON.stringify(hooks));
  install('codex');
  assert.deepEqual(commandsFor(readHooks(), 'PreToolUse').map((command) => command.includes('mine-codex.mjs')), [true, false]);
});

test('a hooks file that cannot be read is left alone, and the installer says so', () => {
  mkdirSync(file('.codex'));
  for (const text of ['{ not json', '{"hooks":{"Stop":"node stop.mjs"}}', '[]']) {
    writeFileSync(file(...CODEX_HOOKS), text);
    install('codex');
    assert.equal(readFileSync(file(...CODEX_HOOKS), 'utf8'), text);
    assert.match(output.join('\n'), /could not use \.codex[\\/]hooks\.json .+, so the pstack gate was not added/);
  }
});

test('a hooks file that starts with a byte order mark is read', () => {
  mkdirSync(file('.codex'));
  writeFileSync(file(...CODEX_HOOKS), '\uFEFF{"hooks":{}}');
  install('codex');
  assert.equal(commandsFor(readHooks(), 'PreToolUse').length, 1);
});

test('--without-hooks installs the skills and no gate', () => {
  install('codex', '--without-hooks');
  assert.ok(existsSync(file('.agents', 'skills', 'poteto-mode', 'SKILL.md')));
  assert.ok(!existsSync(file('.codex')));
  assert.ok(!existsSync(file('.agents', 'hooks')));
});

test('an agent without a gate yet gets no hooks', () => {
  install('opencode');
  assert.ok(!existsSync(file('.opencode', 'hooks')) && !existsSync(file('.codex')));
});

test('Cursor gets the gate in its own form, next to the hooks it already has, and only once', () => {
  mkdirSync(file('.cursor'));
  writeFileSync(file('.cursor', 'hooks.json'), JSON.stringify({ version: 1, hooks: { preToolUse: [{ command: 'node mine.mjs' }], stop: [{ command: './done.sh' }] } }));
  install('cursor');
  install('cursor');
  const { version, hooks } = JSON.parse(readFileSync(file('.cursor', 'hooks.json'), 'utf8'));
  assert.equal(version, 1);
  assert.deepEqual(hooks.preToolUse.map(({ command }) => command.includes('cursor-grok.mjs')), [false, true]);
  mkdirSync(file('src'));
  const input = JSON.stringify({ conversation_id: 's', hook_event_name: 'preToolUse', workspace_roots: [project], tool_name: 'Write', tool_input: { file_path: file('app.js') } });
  const result = spawnSync(hooks.preToolUse[1].command, { cwd: file('src'), shell: true, input, encoding: 'utf8' });
  assert.equal(JSON.parse(result.stdout).permission, 'deny', result.stderr);
  assert.match('Read', new RegExp(hooks.postToolUse[0].matcher));
  assert.deepEqual([hooks.preToolUse[1].failClosed, hooks.stop.length], [true, 1]);
  assert.deepEqual(readdirSync(file('.cursor', 'hooks')).sort(), ['cursor-grok.mjs', 'pstack-gate.mjs']);
  assert.doesNotMatch(output.join('\n'), /review it once/);
});

test('Grok gets the gate in a file of its own, and it answers from a folder in the project', () => {
  install('grok');
  mkdirSync(file('src'));
  const { hooks } = JSON.parse(readFileSync(file('.grok', 'hooks', 'noslop.json'), 'utf8'));
  const [{ command }] = hooks.PreToolUse[0].hooks;
  const input = JSON.stringify({ hookEventName: 'PreToolUse', sessionId: 's', cwd: file('src'), workspaceRoot: project, toolName: 'write', toolInput: { file_path: file('src', 'app.js') } });
  const result = spawnSync(command, { cwd: file('src'), shell: true, input, encoding: 'utf8' });
  assert.equal(JSON.parse(result.stdout).decision, 'deny', result.stderr);
  assert.match(output.join('\n'), /review it once with \/hooks-trust/);
});

test('a hook of the project whose file is also called codex.mjs is kept', () => {
  mkdirSync(file('.codex'));
  const own = { hooks: { PreToolUse: [{ hooks: [{ type: 'command', command: 'node tools/codex.mjs' }] }] } };
  writeFileSync(file(...CODEX_HOOKS), JSON.stringify(own));
  install('codex');
  assert.equal(commandsFor(readHooks(), 'PreToolUse')[0], 'node tools/codex.mjs');
});

test('hooks from an older NoSlop are replaced, not added twice', () => {
  mkdirSync(file('.codex'));
  const older = { hooks: { PreToolUse: [{ hooks: [{ type: 'command', command: 'node .agents/hooks/codex.mjs' }] }] } };
  writeFileSync(file(...CODEX_HOOKS), JSON.stringify(older));
  install('codex');
  assert.equal(commandsFor(readHooks(), 'PreToolUse').length, 1);
});

test('when the gate file is missing, an edit is stopped and everything else goes on', () => {
  install('codex');
  rmSync(file('.agents', 'hooks', 'codex.mjs'));
  const [command] = commandsFor(readHooks(), 'PreToolUse');
  const run = (input) => spawnSync(command, { cwd: project, shell: true, input: JSON.stringify(input), encoding: 'utf8' });
  const edit = run({ session_id: 's', cwd: project, hook_event_name: 'PreToolUse', tool_name: 'apply_patch', tool_input: { command: '*** Begin Patch' } });
  assert.equal(edit.status, 0, edit.stderr);
  const answer = JSON.parse(edit.stdout).hookSpecificOutput;
  assert.equal(answer.permissionDecision, 'deny');
  assert.match(answer.permissionDecisionReason, /could not start the pstack gate, so the edit is stopped/);
  for (const input of [{ hook_event_name: 'SessionStart', source: 'startup' }, { hook_event_name: 'UserPromptSubmit', prompt: 'use apply_patch' }]) {
    const result = run({ session_id: 's', cwd: project, ...input });
    assert.equal(result.status, 0, input.hook_event_name);
    assert.equal(result.stdout.trim(), '', input.hook_event_name);
  }
});
