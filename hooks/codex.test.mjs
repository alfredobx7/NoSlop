import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const HOOK = fileURLToPath(new URL('./codex.mjs', import.meta.url));
const SKILL_TEXT = '---\nname: poteto-mode\n---\n\n# Poteto mode\n\nBug fix \u2192 read every line.\n';
let project;
let session;

function ask(event, details = {}) {
  const input = { session_id: session, cwd: project, hook_event_name: event, ...details };
  const result = spawnSync(process.execPath, [HOOK], { cwd: project, input: JSON.stringify(input), encoding: 'utf8', env: { ...process.env, HOME: project, USERPROFILE: project } });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim() === '' ? null : JSON.parse(result.stdout);
}

const patch = (...files) => `*** Begin Patch\n${files.map((file) => `*** Update File: ${join(project, file)}\n@@\n-a\n+b`).join('\n')}\n*** End Patch`;
const edit = (...files) => ask('PreToolUse', { tool_name: 'apply_patch', tool_input: { command: patch(...files) } });
const run = (command, output) => ask('PostToolUse', { tool_name: 'Bash', tool_input: { command }, tool_response: output });
const isDenied = (answer) => answer?.hookSpecificOutput?.permissionDecision === 'deny';

beforeEach(() => {
  project = mkdtempSync(join(tmpdir(), 'noslop-codex-'));
  session = `test-${Math.random().toString(36).slice(2)}`;
  execFileSync('git', ['init', '-q'], { cwd: project });
  mkdirSync(join(project, '.agents', 'skills', 'poteto-mode'), { recursive: true });
  writeFileSync(join(project, '.agents', 'skills', 'poteto-mode', 'SKILL.md'), SKILL_TEXT.replaceAll('\n', '\r\n'));
});

afterEach(() => {
  rmSync(project, { recursive: true, force: true });
});

test('a code edit is stopped until pstack is read, and the reason says how to read it', () => {
  const answer = edit('app.js');
  assert.ok(isDenied(answer));
  assert.ok(answer.hookSpecificOutput.permissionDecisionReason.includes(`cat "${join(project, '.agents', 'skills', 'poteto-mode', 'SKILL.md').replaceAll('\\', '/')}"`));
  assert.match(answer.hookSpecificOutput.permissionDecisionReason, /\$poteto-mode/);
});

test('reading the whole of pstack with a command lets the edit through', () => {
  run('cat .agents/skills/poteto-mode/SKILL.md', SKILL_TEXT.replaceAll('\n', '\r\n'));
  assert.equal(edit('app.js'), null);
});

test('pstack read through PowerShell, which shows some characters wrongly, still counts', () => {
  const asWindowsShows = Buffer.from(SKILL_TEXT.replaceAll('\n', '\r\n'), 'utf8').toString('latin1');
  run('Get-Content .agents/skills/poteto-mode/SKILL.md', asWindowsShows);
  assert.equal(edit('app.js'), null);
});

test('reading only part of pstack does not count', () => {
  run('head -3 .agents/skills/poteto-mode/SKILL.md', SKILL_TEXT.split('\n').slice(0, 3).join('\n'));
  assert.ok(isDenied(edit('app.js')));
});

test('the user naming the skill lets the edit through', () => {
  for (const prompt of ['$poteto-mode fix the total', 'please use /poteto-mode here']) {
    session = `${session}-next`;
    ask('UserPromptSubmit', { prompt });
    assert.equal(edit('app.js'), null, prompt);
  }
  session = `${session}-next`;
  ask('UserPromptSubmit', { prompt: 'the poteto-mode skill is nice' });
  assert.ok(isDenied(edit('app.js')));
});

test('a new session tells the agent what to read, and compacting or clearing locks again', () => {
  const start = ask('SessionStart', { source: 'startup' });
  assert.match(start.hookSpecificOutput.additionalContext, /SKILL\.md/);
  for (const source of ['compact', 'clear']) {
    ask('UserPromptSubmit', { prompt: '$poteto-mode' });
    ask('SessionStart', { source });
    assert.ok(isDenied(edit('app.js')), source);
  }
  ask('UserPromptSubmit', { prompt: '$poteto-mode' });
  assert.equal(ask('SessionStart', { source: 'resume' }), null);
  assert.equal(edit('app.js'), null);
});

test('text files can be edited before pstack is read, but not together with code', () => {
  assert.equal(edit('README.md', 'notes.txt'), null);
  assert.ok(isDenied(edit('README.md', 'app.js')));
});

test('a patch whose files cannot be read is stopped', () => {
  assert.ok(isDenied(ask('PreToolUse', { tool_name: 'apply_patch', tool_input: { command: 'something else' } })));
});

test('a project without pstack is not stopped', () => {
  rmSync(join(project, '.agents'), { recursive: true, force: true });
  assert.equal(edit('app.js'), null);
  assert.equal(ask('SessionStart', { source: 'startup' }), null);
});

test('only the user merges, and pull requests go through the PR command when the project has it', () => {
  const command = (text) => ask('PreToolUse', { tool_name: 'Bash', tool_input: { command: text } });
  assert.match(command('gh pr merge 3 --squash').hookSpecificOutput.permissionDecisionReason, /Only the user merges/);
  assert.equal(command('gh pr create --fill'), null);
  mkdirSync(join(project, 'checks'));
  writeFileSync(join(project, 'checks', 'pr.mjs'), '');
  assert.match(command('gh pr create --fill').hookSpecificOutput.permissionDecisionReason, /node checks\/pr\.mjs/);
  assert.equal(command('git status'), null);
});

test('the session is remembered outside the project, where Codex lets a hook write', () => {
  ask('UserPromptSubmit', { prompt: '$poteto-mode' });
  const status = execFileSync('git', ['status', '--porcelain', '--ignored'], { cwd: project, encoding: 'utf8' });
  assert.doesNotMatch(status, /noslop/);
  assert.ok(!existsSync(join(project, '.git', 'noslop')));
  assert.equal(edit('app.js'), null);
});

test('a project in a subfolder of a repository, or with no git at all, is found from any folder in it', () => {
  const app = join(project, 'apps', 'web');
  mkdirSync(join(app, 'src'), { recursive: true });
  execFileSync('git', ['init', '-q'], { cwd: join(project, 'apps') });
  writeFileSync(join(project, 'apps', 'web', 'x'), '');
  const inside = (folder, event, details) => {
    const input = { session_id: session, cwd: folder, hook_event_name: event, ...details };
    const result = spawnSync(process.execPath, [HOOK], { cwd: folder, input: JSON.stringify(input), encoding: 'utf8', env: { ...process.env, HOME: app, USERPROFILE: app } });
    return result.stdout.trim() === '' ? null : JSON.parse(result.stdout);
  };
  mkdirSync(join(app, '.agents', 'skills', 'poteto-mode'), { recursive: true });
  writeFileSync(join(app, '.agents', 'skills', 'poteto-mode', 'SKILL.md'), SKILL_TEXT);
  rmSync(join(project, '.agents'), { recursive: true, force: true });
  rmSync(join(project, '.git'), { recursive: true, force: true });
  const editHere = () => inside(join(app, 'src'), 'PreToolUse', { tool_name: 'apply_patch', tool_input: { command: patch('apps/web/src/app.js') } });
  assert.ok(isDenied(editHere()));
  inside(join(app, 'src'), 'PostToolUse', { tool_name: 'Bash', tool_input: { command: 'cat ../.agents/skills/poteto-mode/SKILL.md' }, tool_response: SKILL_TEXT });
  assert.equal(editHere(), null);
});

test('a patch run through the shell, a moved file and a path with spaces are all checked', () => {
  const shellPatch = ask('PreToolUse', { tool_name: 'Bash', tool_input: { command: `apply_patch <<'EOF'\n${patch('my folder/app.js')}\nEOF` } });
  assert.ok(isDenied(shellPatch));
  const moved = '*** Begin Patch\n*** Update File: notes.md\n*** Move to: src/notes.js\n@@\n-a\n+b\n*** End Patch';
  assert.ok(isDenied(ask('PreToolUse', { tool_name: 'apply_patch', tool_input: { command: moved } })));
});

test('the command to read pstack works from any folder and keeps a path with spaces together', () => {
  assert.match(edit('app.js').hookSpecificOutput.permissionDecisionReason, /run cat "[^"]*\/\.agents\/skills\/poteto-mode\/SKILL\.md"/);
});

test('an edit without a session id is stopped, so one session cannot unlock another', () => {
  ask('UserPromptSubmit', { prompt: '$poteto-mode' });
  session = '';
  assert.ok(isDenied(edit('app.js')));
});

test('broken input stops an edit instead of letting it through', () => {
  const result = spawnSync(process.execPath, [HOOK], { cwd: project, input: '{"hook_event_name":"PreToolUse","tool_name":"apply_patch"', encoding: 'utf8' });
  assert.equal(result.status, 0);
  assert.equal(JSON.parse(result.stdout).hookSpecificOutput.permissionDecision, 'deny');
});

test('a home folder with pstack and the checks does not decide for a project inside it that has neither', () => {
  const inner = join(project, 'inner');
  mkdirSync(inner);
  mkdirSync(join(project, 'checks'));
  writeFileSync(join(project, 'checks', 'pr.mjs'), '');
  const input = { session_id: session, cwd: inner, hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'gh pr create --fill' } };
  const home = `${project.toUpperCase()}${sep}`;
  const result = spawnSync(process.execPath, [HOOK], { cwd: inner, input: JSON.stringify(input), encoding: 'utf8', env: { ...process.env, HOME: process.platform === 'win32' ? home : project, USERPROFILE: home } });
  assert.equal(result.stdout.trim(), '');
});
