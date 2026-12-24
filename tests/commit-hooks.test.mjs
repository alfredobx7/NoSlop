import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { assertGreen, assertRed, DOUBLE, FAKE_TOKEN, GOOD_CHANGE, sampleProject } from './sample-change.mjs';

let project;

beforeEach(() => {
  project = sampleProject();
  assertGreen(project.turnOnHooks());
});

afterEach(() => project.remove());

function commit(message, ...options) {
  return project.withHooks('commit', '--quiet', '--allow-empty', ...options, '--message', message);
}

describe('a commit', () => {
  test('with healthy code goes through', () => {
    project.write(GOOD_CHANGE);
    project.git('add', '--all');
    assertGreen(commit('Add double'));
    assert.equal(project.git('log', '-1', '--format=%s'), 'Add double');
  });

  test('with a new error is stopped', () => {
    project.write({ ...GOOD_CHANGE, 'src/double.js': `// twice\n${DOUBLE}` });
    project.git('add', '--all');
    assertRed(commit('Add double'), /src\/double\.js:1[\s\S]*The commit is stopped/);
  });

  test('on main is stopped, also as a merge', () => {
    project.commit('Add double', GOOD_CHANGE);
    project.git('switch', '--quiet', 'main');
    assertRed(commit('Straight to main'), /Commits on main are blocked/);
    assertRed(project.withHooks('merge', '--no-ff', '--no-edit', 'feature'), /Commits on main are blocked/);
  });

  test('in a worktree is checked there', () => {
    project.git('worktree', 'add', '--quiet', '-b', 'other', `${project.temporary}/other`);
    const result = project.withHooks(
      '-C',
      `${project.temporary}/other`,
      'commit',
      '--quiet',
      '--allow-empty',
      '--message',
      'Nothing new',
    );
    assert.match(result.output, /branch other/);
    project.git('worktree', 'remove', '--force', `${project.temporary}/other`);
  });
});

describe('the commit message', () => {
  test('cannot name an AI tool, and can name a file in backticks', () => {
    assertRed(commit('Add double\n\nCo-Authored-By: Claude <noreply@anthropic.com>'), /names an AI tool as author/);
    assert.equal(project.git('log', '-1', '--format=%s'), 'Start');
    assertRed(commit('Fix Claude Code install'), /names an AI tool: Claude Code/);
    assertGreen(commit('Fix the link in `CLAUDE.md`\n\n## Why\n\nIt failed.'));
  });

  test('cannot have a secret', () => {
    const result = commit(`Use token ${FAKE_TOKEN}`);
    assertRed(result, /has a secret/);
    assert.ok(!result.output.includes(FAKE_TOKEN));
  });

  test('cannot come from an AI author', () => {
    assertRed(commit('Add double', '--author=Claude <noreply@anthropic.com>'), /author of this commit is an AI tool/);
  });
});

describe('the hooks', () => {
  test('stop on a branch that does not have the checks, until main is merged', () => {
    project.git('switch', '--quiet', '--orphan', 'old');
    assertRed(commit('Old work'), /does not have the NoSlop checks/);
  });

  test('let a rebase, a cherry-pick and an amend through', () => {
    project.commit('Add double', GOOD_CHANGE);
    project.git('switch', '--quiet', '-C', 'other', 'main');
    project.commit('Explain', { 'README.md': '# Hi\n' });
    assertGreen(project.withHooks('cherry-pick', 'feature'));
    assertGreen(project.withHooks('rebase', '--quiet', 'feature'));
    project.git('switch', '--quiet', '--detach');
    assertGreen(project.withHooks('commit', '--quiet', '--amend', '--allow-empty', '--message', 'Explain more'));
  });

  test('do not replace hooks that someone else made without being told to', () => {
    project.write({ '.git/hooks/pre-commit': '#!/bin/sh\nexit 0\n' });
    assertRed(project.turnOnHooks(), /already exist[\s\S]*pre-commit/);
    assert.equal(project.read('.git/hooks/pre-commit'), '#!/bin/sh\nexit 0\n');
    assertGreen(project.turnOnHooks('--replace'));
    assertGreen(project.turnOnHooks());
  });

  test('are not turned on in vain when git reads another folder', () => {
    project.git('config', 'core.hooksPath', '.husky');
    assertRed(project.turnOnHooks(), /core\.hooksPath/);
  });
});

describe("the project's own hooks", () => {
  const own = (...hooks) => project.write({ 'checks/own-hooks.json': JSON.stringify(hooks) });

  test('stop a message and a file, and let the rest through', () => {
    own(
      { when: 'commit-msg', stopWhen: '^wip\\b', message: 'Finish the step first.' },
      { when: 'files', stopWhen: '\\.zip$', message: 'No archives.' },
    );
    project.git('add', '--all');
    assertRed(commit('WIP double'), /Finish the step first[\s\S]*own-hooks\.json: WIP double/);
    assertGreen(commit('Explain\n\nWip commits are stopped now.'));
    project.write({ 'old.zip': 'x' });
    project.git('add', '--all');
    assertRed(commit('Add double'), /No archives[\s\S]*old\.zip/);
    project.git('rm', '--quiet', '--cached', 'old.zip');
    assertGreen(commit('Add double'));
  });

  test('say what is wrong when they cannot be used', () => {
    for (const [hooks, reason] of [
      ['[{ "when": "never" }]', /needs "when"/],
      ['[{ "when": "files", "stopWhen": "(", "message": "x" }]', /not a regular expression/],
      ['{ broken', /could not be read/],
    ]) {
      project.write({ 'checks/own-hooks.json': hooks });
      assertRed(commit('Add double'), reason);
    }
  });
});
