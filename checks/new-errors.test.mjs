import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { ADD_TEST, assertGreen, assertRed, GOOD_CHANGE, OLD_CODE, sampleProject } from './sample-change.mjs';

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
    project.commit('Add a key', { ...GOOD_CHANGE, 'src/key.js': `export const token = "${['ghp', 'x7Kq2mZ9vT4bN8cR1wL5sD3fG6hJ0pYaUeQi'].join('_')}";\n` });
    const result = project.check();
    assertRed(result, /src\/key\.js/);
    assert.doesNotMatch(result.output + project.read('.checks/latest.log'), /x7Kq2mZ9/);
  });

  test('a secret that was added and removed again still stops', () => {
    project.commit('Add a key', { 'src/key.js': `export const token = "${['ghp', 'x7Kq2mZ9vT4bN8cR1wL5sD3fG6hJ0pYaUeQi'].join('_')}";\n` });
    project.git('rm', '--quiet', 'src/key.js');
    project.commit('Remove the key', GOOD_CHANGE);
    assertRed(project.check(), /src\/key\.js/);
  });
});
