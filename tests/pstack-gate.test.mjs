import assert from 'node:assert/strict';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { assertGreen, assertRed, GOOD_CHANGE, sampleProject } from './sample-change.mjs';

const SKILL = '.claude/skills/poteto-mode/SKILL.md';

let project;

beforeEach(() => {
  project = sampleProject();
  project.git('switch', '--quiet', 'main');
  project.commit('Install pstack', { [SKILL]: '# Poteto mode\n' });
  project.git('switch', '--quiet', '-C', 'feature');
});

afterEach(() => project.remove());

const edit = (file, more = {}) =>
  project.claudeHook({
    hook_event_name: 'PreToolUse',
    tool_name: 'Write',
    tool_input: { file_path: join(project.folder, file) },
    ...more,
  }).answer?.hookSpecificOutput?.permissionDecision ?? 'allow';
const read = (more = {}, input = {}) =>
  project.claudeHook({
    hook_event_name: 'PostToolUse',
    tool_name: 'Read',
    tool_input: { file_path: join(project.folder, SKILL), ...input },
    ...more,
  });
const start = (source) => project.claudeHook({ hook_event_name: 'SessionStart', source }).answer;
const stop = (more = {}) => project.claudeHook({ hook_event_name: 'Stop', ...more }).answer?.decision ?? 'allow';

describe('edits', () => {
  test('of code are stopped until pstack is read, and text is not', () => {
    assert.equal(edit('src/add.js'), 'deny');
    assert.equal(edit('styles/page.css'), 'deny');
    assert.equal(edit('README.md'), 'allow');
    assert.equal(edit('../elsewhere.js'), 'allow');
    read({}, { limit: 5 });
    assert.equal(edit('src/add.js'), 'deny');
    read();
    assert.equal(edit('src/add.js'), 'allow');
    assert.equal(edit('src/add.js', { session_id: 'two' }), 'deny');
  });

  test('are stopped again after a long chat is made shorter', () => {
    assert.match(start('startup').hookSpecificOutput.additionalContext, /poteto-mode/);
    read();
    start('resume');
    assert.equal(edit('src/add.js'), 'allow');
    assert.match(start('compact').hookSpecificOutput.additionalContext, /poteto-mode/);
    assert.equal(edit('src/add.js'), 'deny');
  });

  test('a helper that reads pstack opens only its own edits', () => {
    read({ agent_id: 'helper' });
    assert.equal(edit('src/add.js', { agent_id: 'helper' }), 'allow');
    assert.equal(edit('src/add.js'), 'deny');
  });

  test('the slash command and the skill count as reading', () => {
    project.claudeHook({ hook_event_name: 'UserPromptSubmit', prompt: '/poteto-mode build it' });
    assert.equal(edit('src/add.js'), 'allow');
    project.claudeHook({
      session_id: 'two',
      hook_event_name: 'PostToolUse',
      tool_name: 'Skill',
      tool_input: { skill: 'poteto-mode' },
    });
    assert.equal(edit('src/add.js', { session_id: 'two' }), 'allow');
  });

  test('are allowed when pstack is not installed', () => {
    project.git('rm', '--quiet', SKILL);
    assert.equal(edit('src/add.js'), 'allow');
  });
});

describe('other folders', () => {
  const other = () => join(project.temporary, 'other');
  const editOther = () => edit('', { tool_input: { file_path: join(other(), 'src', 'new', 'add.js') } });

  beforeEach(() => project.git('worktree', 'add', '--quiet', '-b', 'other', other()));
  afterEach(() => project.git('worktree', 'remove', '--force', other()));

  test('a worktree next to the project has the same gate', () => {
    assert.equal(editOther(), 'deny');
    read();
    assert.equal(editOther(), 'allow');
  });

  test('commits in a worktree that was edited are checked at the end', () => {
    start('startup');
    read();
    editOther();
    project.git('-C', other(), 'commit', '--quiet', '--allow-empty', '--message', 'Work');
    assert.equal(stop(), 'block');
  });

  test('a command that has left the project does not open the gate', () => {
    const outside = { cwd: project.temporary };
    assert.equal(
      project.claudeHook({
        hook_event_name: 'PreToolUse',
        tool_name: 'Write',
        tool_input: { file_path: join(project.folder, 'src/add.js') },
        ...outside,
      }).answer.hookSpecificOutput.permissionDecision,
      'deny',
    );
  });
});

describe('pull requests', () => {
  const runs = (command) =>
    project.claudeHook({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command } }).answer
      ?.hookSpecificOutput?.permissionDecisionReason ?? 'allowed';

  test('go through the project command and are never merged by the agent', () => {
    assert.match(runs('git push && gh pr create --fill'), /checks\/pr\.mjs/);
    assert.match(runs('gh pr new --fill'), /checks\/pr\.mjs/);
    assert.match(runs('gh pr merge 7 --squash'), /Only the user merges/);
    for (const command of [
      'gh pr -R o/r merge 7',
      'gh --repo=o/r pr merge 7',
      'gh pr --repo=o/r merge',
      'gh.exe pr merge 7',
    ]) {
      assert.match(runs(command), /Only the user merges/, command);
    }
    assert.equal(runs('gh pr view 7'), 'allowed');
    assert.equal(runs('node checks/pr.mjs'), 'allowed');
    assert.equal(
      project.claudeHook({
        hook_event_name: 'PreToolUse',
        tool_name: 'Bash',
        tool_input: { command: 'git init' },
        cwd: project.temporary,
      }).answer,
      null,
    );
  });
});

describe('the receipt', () => {
  test('is refused in a session that has not read pstack', () => {
    project.commit('Add double', GOOD_CHANGE);
    const variables = { CLAUDE_CODE_SESSION_ID: 'one' };
    assertRed(project.checkWith(variables), /pstack has not been read/);
    assert.notEqual(project.check('--verify').status, 0);
    read();
    assertGreen(project.checkWith(variables));
  });

  test('is not refused for a person without a session', () => {
    project.commit('Add double', GOOD_CHANGE);
    assertGreen(project.check());
  });
});

describe('the end of a turn', () => {
  test('is stopped once when new commits are not checked', () => {
    start('startup');
    assert.equal(stop(), 'allow');
    project.commit('Add double', GOOD_CHANGE);
    assert.equal(stop(), 'block');
    assert.equal(stop({ stop_hook_active: true }), 'allow');
    assertGreen(project.check());
    assert.equal(stop(), 'allow');
  });

  test('is not stopped by commits from before the session', () => {
    project.commit('Add double', GOOD_CHANGE);
    start('startup');
    assert.equal(stop(), 'allow');
  });
});
