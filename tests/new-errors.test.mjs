import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, test } from 'node:test';
import {
  ADD_TEST,
  assertGreen,
  assertRed,
  FAKE_TOKEN,
  GOOD_CHANGE,
  OLD_CODE,
  sampleProject,
} from './sample-change.mjs';

let project;

beforeEach(() => {
  project = sampleProject();
});

afterEach(() => project.remove());

describe('only new errors stop', () => {
  test('old errors pass, and a good change gets a receipt', () => {
    project.commit('Add double', GOOD_CHANGE);
    assertGreen(project.check());
    assertGreen(project.check('--verify'));
  });

  test('a new error in an old file stops, and shows file, line and advice', () => {
    project.commit('Add a comment', { ...GOOD_CHANGE, 'src/add.js': `${OLD_CODE}// a new comment\n` });
    const result = project.check();
    assertRed(result, /src\/add\.js:3/);
    assert.match(result.output, /rename the variable/);
    assert.doesNotMatch(result.output, /src\/add\.js:1\b/);
    assert.equal(project.check('--verify').status, 1);
  });

  test('a renamed file keeps its old errors', () => {
    project.git('mv', 'src/add.js', 'src/plus.js');
    project.commit('Rename', { 'test/add.test.js': ADD_TEST.replace('add.js', 'plus.js') });
    assertGreen(project.check());
  });

  test('a secret always stops', () => {
    project.commit('Add a key', {
      ...GOOD_CHANGE,
      'src/key.js': `export const token = "${['ghp', 'x7Kq2mZ9vT4bN8cR1wL5sD3fG6hJ0pYaUeQi'].join('_')}";\n`,
    });
    const result = project.check();
    assertRed(result, /src\/key\.js/);
    assert.doesNotMatch(result.output + project.read('.checks/latest.log'), /x7Kq2mZ9/);
  });

  test('a secret that was added and removed again still stops', () => {
    project.commit('Add a key', {
      'src/key.js': `export const token = "${['ghp', 'x7Kq2mZ9vT4bN8cR1wL5sD3fG6hJ0pYaUeQi'].join('_')}";\n`,
    });
    project.git('rm', '--quiet', 'src/key.js');
    project.commit('Remove the key', GOOD_CHANGE);
    assertRed(project.check(), /src\/key\.js/);
  });
});

describe('secrets and turned-off checks in the fast check', () => {
  const OLD_LINE = `export const token = "${FAKE_TOKEN}";\n`;

  beforeEach(() => {
    project.git('switch', '--quiet', 'main');
    project.commit('Old key', { 'src/key.js': OLD_LINE });
    project.git('switch', '--quiet', '-C', 'feature');
  });

  test('an old one does not stop a change in the same file', () => {
    project.write({ 'src/key.js': `export const one = 1;\n${OLD_LINE}` });
    assertGreen(project.check('--fast'));
  });

  test('a new one next to the old one stops', () => {
    project.write({ 'src/key.js': `${OLD_LINE}${OLD_LINE.replace('token', 'other')}` });
    assertRed(project.check('--fast'), /src\/key\.js:2/);
  });

  test('the old one stops when it is copied to another file', () => {
    project.write({ 'src/copy.js': OLD_LINE });
    assertRed(project.check('--fast'), /src\/copy\.js:1/);
  });
});

describe('files that git ignores', () => {
  beforeEach(() =>
    project.write({
      '.gitignore': 'node_modules\n.tools\ngenerated/\n',
      'generated/code.js': '// made by a tool\nexport const made = 1;\n',
    }),
  );

  test('do not stop the fast check', () => {
    assertGreen(project.check('--fast'));
  });

  test('still stop it when they are in git anyway', () => {
    project.git('add', '--force', 'generated/code.js');
    assertRed(project.check('--fast'), /generated\/code\.js:1/);
  });

  test('do not hide a new file that git has not seen yet', () => {
    project.write({ 'src/new.js': '// a comment\nexport const one = 1;\n' });
    assertRed(project.check('--fast'), /src\/new\.js:1/);
  });
});
