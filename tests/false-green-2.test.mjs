import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, test } from 'node:test';
import {
  assertGreen,
  assertRed,
  DOUBLE,
  FAKE_TOKEN,
  GOOD_CHANGE,
  HOLLOW_TEST,
  OLD_CODE,
  sampleProject,
  SECRET_FILE,
} from './sample-change.mjs';

const EMPTY_INSTALLED_PACKAGES = `node -e "const fs = require('fs'); for (const name of fs.readdirSync('node_modules')) fs.rmSync('node_modules/' + name, { recursive: true, force: true })"`;

let project;

beforeEach(() => {
  project = sampleProject();
});

afterEach(() => project.remove());

describe('the installed packages survive', () => {
  test('a build that empties node_modules', () => {
    project.changeSettings({ build: EMPTY_INSTALLED_PACKAGES });
    project.commit('Add double', GOOD_CHANGE);
    assertGreen(project.check());
    for (const file of [['typescript', 'package.json'], ['@biomejs', 'biome', 'package.json'], ['.bin']]) {
      assert.ok(existsSync(join(project.folder, 'node_modules', ...file)), file.join('/'));
    }
    assert.deepEqual(project.leftovers(), []);
  });
});

describe('what the change is compared with', () => {
  test('only a branch is accepted', () => {
    for (const base of ['HEAD~1', 'feature~1', 'HEAD', 'v1']) {
      project.git('tag', '--force', 'v1');
      project.changeSettings({ base });
      project.commit(`Compare with ${base}`, { 'src/double.js': `// twice\n${DOUBLE}` });
      assert.notEqual(project.check().status, 0, base);
    }
  });

  test('a tag named main does not count', () => {
    project.commit('Add double', { ...GOOD_CHANGE, 'src/double.js': `// twice\n${DOUBLE}` });
    project.git('tag', 'main');
    assertRed(project.check(), /src\/double\.js:1/);
  });

  test('another branch than main is named, and the base is always shown', () => {
    project.git('branch', 'helper');
    project.changeSettings({ base: 'helper' });
    project.commit('Add double', GOOD_CHANGE);
    const { output } = project.check();
    assert.match(output, /compared with helper/);
    assert.match(output, /Look at this yourself[\s\S]*helper/);
  });
});

describe('settings outside the commit change nothing', () => {
  test('hidden changes to the check settings', () => {
    project.commit('Add double', { ...GOOD_CHANGE, 'src/double.js': `// twice\n${DOUBLE}` });
    project.git('update-index', '--skip-worktree', 'checks/settings.json');
    project.changeSettings({ tools: ['gitleaks'] });
    assertRed(project.check(), /src\/double\.js:1/);
  });

  test('a hidden list of ignored secrets', () => {
    project.commit('Add a key', { ...GOOD_CHANGE, ...SECRET_FILE });
    project.write({
      '.git/info/exclude': '.gitleaksignore\n',
      '.gitleaksignore': `${project.git('rev-parse', 'HEAD')}:src/key.js:github-pat:1\n`,
    });
    assertRed(project.check(), /gitleaksignore|src\/key\.js/);
  });

  test('a converter or replaced objects cannot hide a secret', () => {
    project.git('config', 'diff.hide.textconv', 'echo hidden #');
    project.commit('Add a key', { ...GOOD_CHANGE, ...SECRET_FILE, '.gitattributes': '*.js diff=hide\n' });
    assertRed(project.check(), /src\/key\.js/);
    assertRed(
      project.checkWith({
        GIT_CONFIG_COUNT: '1',
        GIT_CONFIG_KEY_0: 'diff.hide.textconv',
        GIT_CONFIG_VALUE_0: 'echo hidden #',
      }),
      /src\/key\.js/,
    );
  });

  test('missing secret settings are red', () => {
    project.git('switch', '--quiet', 'main');
    project.git('rm', '--quiet', 'gitleaks.toml');
    project.commit('Remove');
    project.git('switch', '--quiet', '--create', 'later');
    project.commit('Add a key', { ...GOOD_CHANGE, ...SECRET_FILE });
    assertRed(project.check(), /gitleaks\.toml/);
  });

  test('local git attributes are named', () => {
    project.commit('Add double', GOOD_CHANGE);
    project.write({ '.git/info/attributes': '*.js filter=hide\n' });
    assert.match(project.check().output, /Look at this yourself[\s\S]*info\/attributes/);
  });
});

describe('renames', () => {
  test('an old test that is renamed away is named', () => {
    project.git('mv', 'test/add.test.js', 'test/add.old.txt');
    project.commit('Hide the test', GOOD_CHANGE);
    assert.match(project.check().output, /test\/add\.old\.txt: an old test no longer runs/);
  });

  test('text that becomes code needs a test', () => {
    project.git('switch', '--quiet', 'main');
    project.commit('Text', { 'src/double.txt': DOUBLE });
    project.git('switch', '--quiet', 'feature');
    project.git('merge', '--quiet', 'main');
    project.git('mv', 'src/double.txt', 'src/double.js');
    project.commit('Make it code');
    assertRed(project.check(), /no test/i);
  });
});

test('a secret stays hidden when git shows short paths', () => {
  project.git('config', 'diff.noprefix', 'true');
  project.commit('Add a key', { ...GOOD_CHANGE, 'src/key.js': `export const token = "${FAKE_TOKEN}"; // temporary\n` });
  const result = project.check();
  assertRed(result, /src\/key\.js/);
  assert.ok(!`${result.output}${project.read('.checks/latest.log')}`.includes(FAKE_TOKEN));
});

test('a secret whose line has moved stays hidden', () => {
  project.commit('Add a key', { ...GOOD_CHANGE, 'src/key.js': `export const token = "${FAKE_TOKEN}"; // temporary\n` });
  project.commit('Move it', {
    'src/key.js': `export const a = 1;\n\nexport const token = "${FAKE_TOKEN}"; // temporary\n`,
  });
  const { status, output } = project.check();
  assert.equal(status, 1);
  assert.ok(!`${output}${project.read('.checks/latest.log')}${JSON.stringify(project.runs())}`.includes(FAKE_TOKEN));
});

describe('the build', () => {
  const BUILD = `node -e "const fs = require('fs'); fs.mkdirSync('dist', { recursive: true }); fs.copyFileSync('src/add.js', 'dist/add.js')"`;

  test('runs before the tests, and also for the old code', () => {
    project.changeSettings({ build: BUILD });
    project.commit('Change add', {
      'src/add.js': OLD_CODE.replace('a + b', 'a + b + 1'),
      'test/add.test.js':
        'import assert from "node:assert/strict";\nimport { test } from "node:test";\nimport { add } from "../dist/add.js";\n\ntest("adds one more", () => assert.equal(add(1, 2), 4));\n',
    });
    assertGreen(project.check());
    project.commit('Hollow', {
      'test/add.test.js': HOLLOW_TEST.replace('import { test }', 'import "../dist/add.js";\nimport { test }'),
    });
    assertRed(project.check(), /passes without the change/);
  });

  test('committed code in a folder for built files is named as not checked', () => {
    project.commit('Hide', { ...GOOD_CHANGE, 'src/build/run.js': 'eval("1");\n' });
    assert.match(project.check().output, /src\/build\/run\.js: not checked/);
  });
});

describe('a tool that cannot do its work is red', () => {
  test('gitleaks with broken settings', () => {
    project.commit('Break gitleaks', { ...GOOD_CHANGE, 'gitleaks.toml': '[broken' });
    assertRed(project.check(), /gitleaks could not check/);
  });

  test('a branch without shared history', () => {
    project.git('switch', '--quiet', '--orphan', 'alone');
    project.git('checkout', '--quiet', 'feature', '--', '.');
    project.commit('Alone', GOOD_CHANGE);
    project.commit('Again', { 'README.md': '# Alone\n' });
    const result = project.check();
    assert.notEqual(result.status, 0);
    assert.match(result.output, /shares no history/);
  });
});
