import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { assertGreen, assertRed, FAKE_TOKEN, GOOD_CHANGE, sampleProject } from './sample-change.mjs';

const CO_AUTHOR = 'Co-Authored-By: Claude <noreply@anthropic.com>';

let project;

beforeEach(() => {
  project = sampleProject();
  project.git('switch', '--quiet', 'main');
  project.commit(`Old history\n\n${CO_AUTHOR}`);
  project.addRemote();
  assertGreen(project.turnOnHooks());
  project.git('switch', '--quiet', '-C', 'feature', 'main');
  project.commit('Add double', GOOD_CHANGE);
});

afterEach(() => project.remove());

const push = (...args) => project.withHooks('push', '--quiet', 'origin', ...args);

const onRemote = (ref) => project.git('ls-remote', 'origin', ref).split('\t')[0];

describe('a push', () => {
  test('needs a green check of the same commit, and old history is left alone', () => {
    assertRed(push('feature'), /no green receipt[\s\S]*The push is stopped/);
    assertGreen(project.check());
    assertGreen(push('feature'));
    assert.equal(onRemote('refs/heads/feature'), project.git('rev-parse', 'feature'));
    project.commit('Explain', { 'README.md': '# Hi\n' });
    assertRed(push('feature'), /The push is stopped/);
  });

  test('to main is stopped, whatever the local branch is called', () => {
    assertGreen(project.check());
    const before = onRemote('refs/heads/main');
    for (const target of ['feature:main', 'HEAD:refs/heads/main', '+feature:main', ':main']) {
      assertRed(push(target), /Pushes to main are blocked/);
    }
    assert.equal(onRemote('refs/heads/main'), before);
  });

  test('that deletes published commits is stopped', () => {
    assertGreen(project.check());
    assertGreen(push('feature'));
    project.git('commit', '--quiet', '--amend', '--message', 'Add double again');
    assertGreen(project.check());
    assertRed(push('--force', 'feature'), /would delete commits/);
  });

  test('can delete a merged branch', () => {
    assertGreen(project.check());
    assertGreen(push('feature'));
    assertGreen(push('--delete', 'feature'));
  });

  test('of several branches stops when one of them is not green', () => {
    assertGreen(project.check());
    project.git('switch', '--quiet', '--create', 'second');
    project.commit('Explain', { 'README.md': '# Hi\n' });
    assertRed(push('feature', 'second'), /The push is stopped/);
    assert.equal(onRemote('refs/heads/feature'), '');
  });
});

describe('what others can see', () => {
  test('an AI author is stopped, also when the commit hook was skipped', () => {
    project.commit(`Explain\n\n${CO_AUTHOR}`, { 'README.md': '# Hi\n' });
    project.commit('More', { 'README.md': '# Hello\n' });
    assertGreen(project.check());
    assertRed(push('feature'), /An AI tool is named in the text or as author/);
  });

  test('a secret in a commit message is stopped', () => {
    project.commit(`Use token ${FAKE_TOKEN}`, { 'README.md': '# Hi\n' });
    const result = push('feature');
    assertRed(result, /commit message has a secret/);
    assert.ok(!result.output.includes(FAKE_TOKEN));
  });

  test("the project's own hooks also work when the commit hook was skipped", () => {
    project.write({
      'checks/own-hooks.json':
        '[{ "when": "commit-msg", "stopWhen": "^wip", "message": "No WIP." }, { "when": "branch", "stopWhen": "^tmp", "message": "Name it." }]',
    });
    assertRed(push('feature:tmp-1'), /Name it/);
    project.commit('Wip');
    assertRed(push('feature'), /No WIP/);
  });

  test('a branch named after an AI tool is stopped', () => {
    assertGreen(project.check());
    assertRed(push('feature:claude/double'), /names an AI tool/);
  });
});

describe('tags and screenshots', () => {
  test('a tag made by an AI tool is stopped', () => {
    assertGreen(
      project.start('git', ['tag', '--annotate', '--message', 'First', 'v0', 'main'], {
        variables: { GIT_COMMITTER_NAME: 'Claude', GIT_COMMITTER_EMAIL: 'noreply@anthropic.com' },
      }),
    );
    const stopped = push('v0');
    assertRed(stopped, /An AI tool is named in the text or as author in: the tag/);
  });

  test('a tag on a merged commit goes through, and a published tag never moves', () => {
    project.git('tag', 'v1', 'main');
    assertGreen(push('v1'));
    assertGreen(project.check());
    project.git('tag', '--force', 'v1', 'feature');
    assertRed(push('--force', 'v1'), /never moves/);
  });

  test('screenshots need no check, but code in the same place does', () => {
    const save = (name) => {
      const file = project.git('hash-object', '-w', 'src/add.js');
      project.write({ '.git/tree.txt': `100644 blob ${file}\t${name}\n` });
      const tree = project.start('git', ['mktree'], { input: project.read('.git/tree.txt') }).output.trim();
      return project.git('commit-tree', tree, '-m', 'Screenshots');
    };
    assertGreen(push(`${save('före.png')}:refs/noslop/screenshots/feature`));
    assertRed(push(`${save('home.js')}:refs/noslop/screenshots/other`), /The push is stopped|could not run/);
  });
});
