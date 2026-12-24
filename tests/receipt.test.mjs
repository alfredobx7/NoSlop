import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { assertGreen, assertRed, GOOD_CHANGE, sampleProject } from './sample-change.mjs';

let project;

beforeEach(() => {
  project = sampleProject();
});

afterEach(() => project.remove());

describe('the receipt', () => {
  beforeEach(() => {
    project.commit('Add double', GOOD_CHANGE);
    assertGreen(project.check());
  });

  test('survives a new commit message', () => {
    project.git('commit', '--quiet', '--amend', '--message', 'A better message');
    assertGreen(project.check('--verify'));
  });

  test('does not cover a new commit', () => {
    project.commit('More', { 'src/more.js': 'export const more = 1;\n' });
    assertRed(project.check('--verify'), /no green receipt/i);
  });

  test('names the commit it verifies', () => {
    const green = project.git('rev-parse', 'HEAD');
    project.commit('More', { 'src/more.js': 'export const more = 1;\n' });
    assertGreen(project.check('--verify', green));
  });
});

test('uncommitted files give no receipt', () => {
  project.commit('Add double', GOOD_CHANGE);
  project.write({ 'src/loose.js': 'export const loose = 1;\n' });
  assertRed(project.check(), /commit/i);
  assert.equal(project.check('--verify').status, 1);
});

test('fast mode checks uncommitted files, skips the tests and gives no receipt', () => {
  project.write({ 'src/loose.js': '// loose\nexport const loose = 1;\n' });
  assertRed(project.check('--fast'), /src\/loose\.js:1/);
  project.write({ 'src/loose.js': 'export const loose = 1;\n' });
  assertGreen(project.check('--fast'));
  assert.equal(project.check('--verify').status, 1);
});
