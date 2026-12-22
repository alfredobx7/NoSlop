import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const HOOK = fileURLToPath(new URL('./cursor-grok.mjs', import.meta.url));
const SKILL_TEXT = '# Poteto mode\n\nBug fix \u2192 read every line.\n';

let project;
let session;
let skill;

function ask(input, env = {}) {
  const text = typeof input === 'string' ? input : JSON.stringify(input);
  const result = spawnSync(process.execPath, [HOOK], { cwd: project, input: text, encoding: 'utf8', env: { ...process.env, HOME: project, USERPROFILE: project, ...env } });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim() === '' ? null : JSON.parse(result.stdout);
}

const cursor = {
  send: (event, details = {}) => ask({ conversation_id: session, hook_event_name: event, workspace_roots: [process.platform === 'win32' ? `/${project.replaceAll('\\', '/')}` : project], ...details }),
  start: () => cursor.send('sessionStart', { session_id: session }),
  edit: (file) => cursor.send('preToolUse', { tool_name: 'Write', tool_input: { file_path: join(project, file), content: 'x' }, cwd: project }),
  run: (command) => cursor.send('preToolUse', { tool_name: 'Shell', tool_input: { command }, cwd: project }),
  read: () => cursor.send('beforeReadFile', { file_path: skill, content: SKILL_TEXT }),
  type: (prompt) => cursor.send('beforeSubmitPrompt', { prompt }),
  shorten: () => cursor.send('preCompact', { trigger: 'auto' }),
  show: (output) => cursor.send('postToolUse', { tool_name: 'Shell', tool_input: { command: 'cat SKILL.md' }, tool_output: JSON.stringify({ exitCode: 0, stdout: output }) }),
  isDenied: (answer) => answer.permission === 'deny',
  reason: (answer) => answer.agent_message,
};

const grok = {
  send: (event, details = {}) => ask({ hookEventName: event, sessionId: session, cwd: project, workspaceRoot: project, ...details }),
  start: () => grok.send('SessionStart'),
  edit: (file) => grok.send('PreToolUse', { toolName: 'search_replace', toolInput: { file_path: join(project, file) } }),
  run: (command) => grok.send('PreToolUse', { toolName: 'run_terminal_cmd', toolInput: { command } }),
  read: (limits = {}) => grok.send('PostToolUse', { toolName: 'read_file', toolInput: { target_file: skill, ...limits } }),
  type: (prompt) => grok.send('UserPromptSubmit', { prompt }),
  shorten: () => grok.send('PreCompact'),
  show: (output) => grok.send('PostToolUse', { toolName: 'run_terminal_cmd', toolInput: { command: 'cat SKILL.md' }, toolResponse: output }),
  isDenied: (answer) => answer?.decision === 'deny',
  reason: (answer) => answer.reason,
};

beforeEach(() => {
  project = mkdtempSync(join(tmpdir(), 'noslop-cursor-'));
  session = `test-${Math.random().toString(36).slice(2)}`;
  mkdirSync(join(project, '.cursor', 'skills', 'poteto-mode'), { recursive: true });
  skill = join(project, '.cursor', 'skills', 'poteto-mode', 'SKILL.md');
  writeFileSync(skill, SKILL_TEXT);
});

afterEach(() => rmSync(project, { recursive: true, force: true }));

for (const [name, agent] of [['Cursor', cursor], ['Grok', grok]]) {
  describe(name, () => {
    test('stops a code edit until pstack is read, and says what to read', () => {
      const answer = agent.edit('app.js');
      assert.ok(agent.isDenied(answer));
      assert.match(agent.reason(answer), /poteto-mode\/SKILL\.md[\s\S]*\/poteto-mode/);
      agent.read();
      assert.ok(!agent.isDenied(agent.edit('app.js')));
    });

    test('unlocks when the user names the skill, or a command shows all of it', () => {
      agent.type('please use /poteto-mode');
      assert.ok(!agent.isDenied(agent.edit('app.js')));
      session = `${session}-next`;
      agent.show(SKILL_TEXT.slice(0, 20));
      assert.ok(agent.isDenied(agent.edit('app.js')));
      agent.show(SKILL_TEXT);
      assert.ok(!agent.isDenied(agent.edit('app.js')));
    });

    test('locks again when the chat is made shorter, and for another session', () => {
      agent.read();
      agent.shorten();
      assert.ok(agent.isDenied(agent.edit('app.js')));
      agent.read();
      session = `${session}-other`;
      assert.ok(agent.isDenied(agent.edit('app.js')));
    });

    test('lets text files, commands and projects without pstack through, but only the user merges', () => {
      assert.ok(!agent.isDenied(agent.edit('README.md')));
      assert.ok(!agent.isDenied(agent.run('npm test')));
      assert.match(agent.reason(agent.run('gh pr merge 3')), /Only the user merges/);
      rmSync(join(project, '.cursor'), { recursive: true });
      assert.ok(!agent.isDenied(agent.edit('app.js')));
    });
  });
}

describe('what differs', () => {
  test('Cursor gets an answer it accepts for every event, and is told at the start what to read', () => {
    assert.match(cursor.start().additional_context, /poteto-mode\/SKILL\.md/);
    assert.deepEqual(cursor.type('hello'), { continue: true });
    assert.deepEqual(cursor.read(), { permission: 'allow' });
    assert.deepEqual(cursor.edit('app.js'), { permission: 'allow' });
  });

  test('Grok gets no output unless something is stopped, because it can only read a decision', () => {
    assert.equal(grok.start(), null);
    assert.equal(grok.run('npm test'), null);
  });

  test('Grok reading only a part of pstack does not count, and a limit that covers all of it does', () => {
    for (const limits of [{ limit: 2 }, { offset: 3 }]) {
      grok.read(limits);
      assert.ok(grok.isDenied(grok.edit('app.js')), JSON.stringify(limits));
    }
    grok.read({ offset: 1, limit: 2000 });
    assert.ok(!grok.isDenied(grok.edit('app.js')));
  });

  test('the same folder written in another way is the same project', { skip: process.platform !== 'win32' }, () => {
    const forward = project.replaceAll('\\', '/');
    const other = mkdtempSync(join(tmpdir(), 'noslop-other-'));
    const forms = [project, forward, `/${forward}`, `/${forward.charAt(0).toLowerCase()}${forward.slice(1)}`];
    const send = (event, roots, cwd, details) => ask({ conversation_id: session, hook_event_name: event, workspace_roots: roots, ...(cwd === null ? {} : { cwd }), ...details }, { HOME: other, USERPROFILE: other });
    const edit = (roots, cwd) => send('preToolUse', roots, cwd, { tool_name: 'Write', tool_input: { file_path: join(project, 'app.js') } });
    try {
      forms.forEach((root, index) => {
        const cwd = ['', other, forms.at(-1), forward][index];
        for (const roots of [[root], [other, root]]) {
          session = `${session}-${index}`;
          assert.ok(cursor.isDenied(edit(roots, cwd)), `${roots} unread`);
          send('beforeReadFile', roots, null, { file_path: skill, content: SKILL_TEXT });
          assert.ok(!cursor.isDenied(edit(roots, cwd)), `${roots} read`);
        }
      });
    } finally {
      rmSync(other, { recursive: true });
    }
  });

  test('the project is found when it is not the first folder in the window', () => {
    const other = mkdtempSync(join(tmpdir(), 'noslop-other-'));
    try {
      const input = { conversation_id: session, hook_event_name: 'preToolUse', tool_name: 'Write', tool_input: { file_path: join(project, 'app.js') }, workspace_roots: [other, project] };
      const answer = ask(input, { HOME: other, USERPROFILE: other });
      assert.ok(cursor.isDenied(answer));
    } finally {
      rmSync(other, { recursive: true });
    }
  });

  test('an edit that cannot be understood is stopped, and a deleted code file counts as an edit', () => {
    assert.ok(cursor.isDenied(cursor.send('preToolUse', { tool_name: 'Write', tool_input: {} })));
    assert.ok(cursor.isDenied(cursor.send('preToolUse', { tool_name: 'Delete', tool_input: { file_path: join(project, 'app.js') } })));
    session = '';
    assert.ok(cursor.isDenied(cursor.edit('app.js')));
    assert.ok(cursor.isDenied(ask('{ "hook_event_name": "preToolUse", "tool_name": "Write"')));
    assert.ok(grok.isDenied(ask('{ "hookEventName": "PreToolUse"')));
  });
});
