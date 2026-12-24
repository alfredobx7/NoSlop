import assert from 'node:assert/strict';
import { afterEach, describe, test } from 'node:test';
import { SampleProject } from './sample-project.mjs';

const lines = (count, word = 'value') =>
  Array.from({ length: count }, (_, index) => `export const ${word}${index} = ${index};\n`).join('');

let project;

const start = (files = {}, settings = {}) => {
  project = new SampleProject(files, settings);
};
const size = (variables = {}, ...args) =>
  project.start(process.execPath, ['checks/pr-size.mjs', ...args], { variables });

afterEach(() => project.remove());

describe('the size of a pull request', () => {
  test('may be 400 lines of code and not one more', () => {
    start();
    project.commit('Add', { 'src/a.js': lines(400) });
    const atLimit = size();
    assert.equal(atLimit.status, 0, atLimit.output);
    assert.match(atLimit.output, /changes 400 lines of code/);
    project.commit('Add one', { 'src/b.js': lines(1) });
    const above = size();
    assert.equal(above.status, 1);
    assert.match(above.output, /changes 401 lines of code, and at most 400 are allowed/);
    assert.match(above.output, /Split it/);
    assert.match(above.output, /400 +src\/a\.js/);
  });

  test('counts removed lines too, and a moved file only by what changed in it', () => {
    start({ 'src/old.js': lines(300), 'src/moved.js': lines(500, 'moved') });
    project.git('rm', '--quiet', 'src/old.js');
    project.git('mv', 'src/moved.js', 'src/new place.js');
    project.commit('Replace', { 'src/other.js': lines(101, 'other') });
    const result = size();
    assert.equal(result.status, 1);
    assert.match(result.output, /changes 401 lines/);
    assert.doesNotMatch(result.output, /new place/);
  });

  test('leaves out tests, documentation, lint and lock files', () => {
    start();
    project.commit('Add', {
      'src/a.test.js': lines(500),
      'tests/helper.js': lines(500),
      'README.md': lines(500),
      'docs/example.js': lines(500),
      'lint/rule.mjs': lines(500),
      'eslint.config.mjs': lines(500),
      'pnpm-lock.yaml': lines(500),
      'src/latest/real.js': lines(7),
    });
    const result = size();
    assert.equal(result.status, 0, result.output);
    assert.match(result.output, /changes 7 lines of code/);
  });

  test('counts code in other languages, styles, and code that is marked as not text', () => {
    start();
    project.commit('Add', {
      'run.sh': lines(100),
      'main.go': lines(100),
      'style.css': lines(100),
      'src/hidden.js': lines(50),
      'src/odd.js': `${lines(50)}\0`,
      '.gitattributes': '*.js -diff\n',
    });
    const result = size();
    assert.equal(result.status, 1);
    assert.match(result.output, /changes 401 lines/);
  });

  test('counts a file with a tab in its name, which Windows cannot create', () => {
    start();
    project.commit('Add', { 'src/a.js': lines(300) });
    const blob = project.git('rev-parse', 'HEAD:src/a.js');
    for (const file of ['src/b\tc.js', '\tsrc/d.js']) {
      project.git('-c', 'core.protectNTFS=false', 'update-index', '--add', '--cacheinfo', `100644,${blob},${file}`);
    }
    project.git('-c', 'core.protectNTFS=false', 'commit', '--quiet', '--message', 'Add odd names');
    const result = size();
    assert.equal(result.status, 1, result.output);
    assert.match(result.output, /changes 900 lines/);
    assert.match(result.output, /src\/b\?c\.js/);
  });

  test('counts all of a file that is moved to the code from a folder that does not count', () => {
    start({ 'docs/example.js': lines(401) });
    project.git('mv', 'docs/example.js', 'example.js');
    project.commit('Move');
    assert.match(size().output, /changes 401 lines/);
  });

  test('counts only the pull request in the merge that GitHub checks out', () => {
    start();
    project.commit('Add', { 'src/a.js': lines(12) });
    project.git('switch', '--quiet', 'main');
    project.commit('Meanwhile on main', { 'src/other.js': lines(700, 'other') });
    project.git('switch', '--quiet', '--detach');
    project.git('merge', '--quiet', '--no-ff', '--no-edit', 'feature');
    const result = size();
    assert.equal(result.status, 0, result.output);
    assert.match(result.output, /changes 12 lines/);
  });

  test('uses the limit from the main branch, so a pull request cannot raise its own', () => {
    start({}, { mostCodeLines: 10 });
    const settings = JSON.parse(project.read('checks/settings.json'));
    project.commit('Raise', {
      'checks/settings.json': JSON.stringify({ ...settings, mostCodeLines: 9000 }),
      'src/a.js': lines(11),
    });
    const result = size();
    assert.equal(result.status, 1);
    assert.match(result.output, /at most 10 are allowed/);
  });

  test('compares with the branch the pull request goes to', () => {
    start();
    project.commit('First part', { 'src/a.js': lines(300) });
    project.git('switch', '--quiet', '--create', 'second');
    project.commit('Second part', { 'src/b.js': lines(200) });
    assert.equal(size().status, 1);
    const stacked = size({}, '--base', 'feature');
    assert.equal(stacked.status, 0, stacked.output);
    assert.match(stacked.output, /changes 200 lines/);
  });

  test('is shown as an error on the pull request in GitHub Actions', () => {
    start();
    project.commit('Add', { 'src/a.js': lines(401) });
    assert.match(
      size({ GITHUB_ACTIONS: 'true' }).output,
      /^::error title=Too many lines of code::This pull request changes 401/m,
    );
    assert.doesNotMatch(size().output, /::error/);
  });

  test('stops with a reason when it cannot count', () => {
    start();
    project.commit('Add', { 'src/a.js': lines(1) });
    const unknown = size({}, '--base', 'origin/missing');
    assert.equal(unknown.status, 2);
    assert.match(unknown.output, /no branch named origin\/missing/);
    project.commit('Break', {
      'checks/settings.json':
        '{ "tools": ["biome"], "tests": { "all": "x", "file": ["x"] }, "base": "main", "mostCodeLines": "many" }',
    });
    assert.equal(project.check('--fast').status, 2);
  });
});
