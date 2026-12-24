import assert from 'node:assert/strict';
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

const NEW_COMMENT = { ...GOOD_CHANGE, 'src/double.js': `// twice\n${DOUBLE}` };

let project;

beforeEach(() => {
  project = sampleProject();
});

afterEach(() => project.remove());

describe('what the change is compared with', () => {
  test('a commit directly on main is compared with the commit before it', () => {
    project.git('switch', '--quiet', 'main');
    project.commit('On main', { ...NEW_COMMENT, ...SECRET_FILE });
    const result = project.check();
    assertRed(result, /src\/double\.js:1/);
    assert.match(result.output, /src\/key\.js/);
  });

  test('moving main to the new commit hides nothing', () => {
    project.commit('Add double', NEW_COMMENT);
    project.git('branch', '--force', 'main', 'HEAD');
    assertRed(project.check(), /src\/double\.js:1/);
  });

  test('a base that does not exist is red', () => {
    project.changeSettings({ base: 'origin/trunk' });
    project.commit('Add double', { ...GOOD_CHANGE, 'test/double.test.js': HOLLOW_TEST });
    const result = project.check();
    assert.notEqual(result.status, 0, result.output);
    assert.match(result.output, /origin\/trunk/);
  });
});

describe('secrets', () => {
  test('a secret in the history is found at verify, even when the files are the same as before', () => {
    project.commit('Add double', GOOD_CHANGE);
    assertGreen(project.check());
    project.commit('Add a key', SECRET_FILE);
    project.git('rm', '--quiet', 'src/key.js');
    project.commit('Remove the key');
    assertRed(project.check('--verify'), /src\/key\.js/);
  });

  test('git settings cannot hide a secret', () => {
    project.git('config', 'color.ui', 'always');
    project.commit('Add a key', { ...GOOD_CHANGE, ...SECRET_FILE, '.gitattributes': 'src/key.js -diff\n' });
    assertRed(project.check(), /src\/key\.js/);
  });

  test('a secret added in a merge commit is found', () => {
    project.commit('Add double', GOOD_CHANGE);
    project.git('switch', '--quiet', '--create', 'other', 'main');
    project.commit('Other', { 'README.md': '# Other\n' });
    project.git('switch', '--quiet', 'feature');
    project.git('merge', '--quiet', '--no-commit', '--no-ff', 'other');
    project.commit('Merge other', SECRET_FILE);
    assertRed(project.check(), /src\/key\.js/);
  });

  test('a secret never reaches the terminal or the log, even when another check stops the same line', () => {
    project.commit('Add a key', {
      ...GOOD_CHANGE,
      'src/key.js': `export const token = "${FAKE_TOKEN}"; // temporary\n`,
    });
    const result = project.check();
    assertRed(result, /no-comments/);
    assert.ok(
      !`${result.output}${project.read('.checks/latest.log')}${JSON.stringify(project.runs())}`.includes(FAKE_TOKEN),
    );
  });

  test('fast mode finds a secret in a file that is not added yet', () => {
    project.write(SECRET_FILE);
    assertRed(project.check('--fast'), /src\/key\.js/);
  });
});

describe('settings cannot hide a problem', () => {
  test('an empty list of tools is refused', () => {
    project.changeSettings({ tools: [] });
    project.commit('No tools', NEW_COMMENT);
    assert.notEqual(project.check().status, 0);
  });

  test('changed check settings are always named', () => {
    project.changeSettings({ settingsFiles: '$^', codeFiles: '$^' });
    project.commit('Hide', { 'src/double.js': DOUBLE });
    assert.match(project.check().output, /Look at this yourself[\s\S]*checks\/settings\.json/);
  });

  test('ignore files hide nothing and are named', () => {
    project.write({
      ...NEW_COMMENT,
      '.ignore': 'src/double.js\n',
      '.gitignore': 'node_modules\n.tools\nsrc/double.js\n',
    });
    project.git('add', '--force', 'src/double.js');
    project.commit('Hide');
    const result = project.check();
    assertRed(result, /src\/double\.js:1/);
    assert.match(result.output, /Look at this yourself[\s\S]*\.gitignore[\s\S]*\.ignore/);
  });

  test('a changed test script is named', () => {
    project.commit('Add double', {
      ...GOOD_CHANGE,
      'package.json': '{ "type": "module", "scripts": { "test": "exit 0" } }\n',
    });
    assert.match(project.check().output, /Look at this yourself[\s\S]*package\.json/);
  });
});

describe('the check looks at the commit, not at the folder', () => {
  test('code that needs a file outside git is red', () => {
    project.commit('Add double', {
      ...GOOD_CHANGE,
      '.gitignore': 'node_modules\n.tools\nlocal.js\n',
      'src/local.js': 'export const factor = 2;\n',
      'src/double.js': 'import { factor } from "./local.js";\n\nexport const double = (a) => a * factor;\n',
    });
    assertRed(project.check(), /local\.js/);
  });

  test('a file can be named as needed', () => {
    project.changeSettings({ alsoCopy: ['src/local.js'] });
    project.commit('Add double', {
      ...GOOD_CHANGE,
      '.gitignore': 'node_modules\n.tools\nlocal.js\n',
      'src/local.js': 'export const factor = 2;\n',
      'src/double.js': 'import { factor } from "./local.js";\n\nexport const double = (a) => a * factor;\n',
    });
    assertGreen(project.check());
  });

  test('files hidden from git status change nothing', () => {
    project.commit('Break add', { 'src/add.js': OLD_CODE.replace('a + b', 'a - b') });
    project.git('update-index', '--skip-worktree', 'src/add.js');
    project.write({ 'src/add.js': OLD_CODE });
    assertRed(project.check('--no-new-test', 'trying'), /adds/);
  });

  test('works from a git hook in another folder', () => {
    project.commit('Add double', GOOD_CHANGE);
    assertGreen(
      project.checkWith({ GIT_DIR: project.git('rev-parse', '--absolute-git-dir'), GIT_INDEX_FILE: 'no-such-index' }),
    );
  });
});

describe('TypeScript', () => {
  test('a project split into references is really checked', () => {
    project.changeSettings({ tools: ['typescript'] });
    project.commit('Add types', {
      'tsconfig.json': '{ "files": [], "references": [{ "path": "./tsconfig.app.json" }] }\n',
      'tsconfig.app.json':
        '{ "compilerOptions": { "strict": true, "noEmit": true, "composite": true }, "include": ["src"] }\n',
      'src/wrong.ts': 'export const price: number = "100";\n',
    });
    assertRed(project.check('--no-new-test', 'trying'), /src\/wrong\.ts:1\s+TS2322/);
  });
});

test('an old error that is swapped for a new one is shown', () => {
  project.commit('Swap', { 'src/add.js': OLD_CODE.replace('an old comment', 'a brand new comment') });
  assert.match(project.check('--no-new-test', 'trying').output, /LOOK[\s\S]*src\/add\.js:1/);
});

test('damaged saved files do not break the check', () => {
  project.commit('Add double', GOOD_CHANGE);
  project.check('--fast');
  project.write({ '.checks/runs/2026-01-01T00-00-00.json': '{ "half' });
  for (const file of project.files('.git/noslop/old-findings')) {
    project.write({ [file]: '[{ "half' });
  }
  assertGreen(project.check());
});
