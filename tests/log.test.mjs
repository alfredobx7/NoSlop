import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { assertRed, DOUBLE, GOOD_CHANGE, HOLLOW_TEST, sampleProject } from './sample-change.mjs';

let project;

beforeEach(() => {
  project = sampleProject();
});

afterEach(() => project.remove());

describe('what the user should look at', () => {
  test('is one line for the checks themselves when they are new in the project', () => {
    project.git('switch', '--quiet', 'main');
    project.git('rm', '--quiet', '-r', '--cached', 'checks');
    project.git('commit', '--quiet', '--message', 'Before the checks');
    project.git('switch', '--quiet', '-C', 'feature');
    project.commit('Add the checks', { 'src/biome.json': '{}\n' });
    const { output } = project.check('--fast');
    assert.match(output, /The checks are new in this project \(\d+ files\)/);
    assert.doesNotMatch(output, /checks\/check\.mjs: the settings/);
  });

  test('changed settings, edited old tests and deleted tests are named', () => {
    project.git('rm', '--quiet', 'test/add.test.js');
    project.commit('Change the rules', { ...GOOD_CHANGE, 'src/nested/biome.json': '{ "root": false }\n' });
    const result = project.check();
    assert.match(result.output, /Look at this yourself[\s\S]*src\/nested\/biome\.json/);
    assert.match(result.output, /Look at this yourself[\s\S]*test\/add\.test\.js: an old test is deleted/);
  });

  test('an edited old test is named', () => {
    project.commit('Weaken', { ...GOOD_CHANGE, 'test/add.test.js': HOLLOW_TEST });
    assert.match(project.check().output, /test\/add\.test\.js: an old test is edited/);
  });
});

describe('a check that cannot run is red, never "0 errors"', () => {
  test('broken tool settings', () => {
    project.commit('Break Biome', { ...GOOD_CHANGE, 'biome.json': '{ broken' });
    assertRed(project.check(), /Biome/);
  });

  test('a missing settings file', () => {
    project.git('rm', '--quiet', 'checks/settings.json');
    project.commit('Remove settings', {});
    const result = project.check();
    assert.notEqual(result.status, 0);
    assert.match(result.output, /checks\/settings\.json/);
  });
});

describe('the log', () => {
  test('keeps every attempt, red and green, outside git', () => {
    project.commit('Add double', { ...GOOD_CHANGE, 'src/double.js': `// twice\n${DOUBLE}` });
    project.check();
    project.commit('Fix', GOOD_CHANGE);
    project.check();
    const runs = project.runs();
    assert.deepEqual(
      runs.map(({ result, attempt }) => [result, attempt]),
      [
        ['red', 1],
        ['green', 2],
      ],
    );
    assert.match(project.read('.checks/latest.log'), /GREEN[\s\S]*attempt 2/i);
    assert.equal(project.git('status', '--porcelain'), '');
    for (const check of runs[0].checks) {
      assert.ok(check.command, check.name);
    }
  });

  test('keeps the 20 latest runs', () => {
    project.write(
      Object.fromEntries(
        Array.from({ length: 25 }, (_, index) => [
          `.checks/runs/2020-01-01T00-00-${String(index).padStart(2, '0')}.json`,
          '{}',
        ]),
      ),
    );
    project.check('--fast');
    assert.equal(project.runs().length, 20);
  });
});

test('leaves no copies of the code behind, and the installed packages alone', () => {
  project.commit('Add double', GOOD_CHANGE);
  project.check();
  assert.deepEqual(project.leftovers(), []);
  assert.ok(existsSync(join(project.folder, 'node_modules', 'typescript', 'package.json')));
});
