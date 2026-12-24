import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { assertGreen, assertRed, DOUBLE, GOOD_CHANGE, HOLLOW_TEST, OLD_CODE, sampleProject } from './sample-change.mjs';

let project;

beforeEach(() => {
  project = sampleProject();
});

afterEach(() => project.remove());

describe('tests', () => {
  test('a failing test stops', () => {
    project.commit('Break add', { 'src/add.js': OLD_CODE.replace('a + b', 'a - b') });
    assertRed(project.check('--no-new-test', 'trying'), /adds/);
  });

  test('a hollow test is rejected', () => {
    project.commit('Add double', { ...GOOD_CHANGE, 'test/double.test.js': HOLLOW_TEST });
    assertRed(project.check(), /test\/double\.test\.js[\s\S]*passes without the change/);
  });

  test('code without a test stops, unless a reason is given and logged', () => {
    project.commit('Add double', { 'src/double.js': DOUBLE });
    assertRed(project.check(), /no test/i);
    assertGreen(project.check('--no-new-test', 'only moves code'));
    assert.match(project.read('.checks/latest.log'), /only moves code/);
  });

  test('a test that fails on its own proves nothing', () => {
    project.changeSettings({ tests: { all: 'node --version', file: ['node', '--test'] } });
    project.commit('Add double', {
      ...GOOD_CHANGE,
      'test/double.test.js': GOOD_CHANGE['test/double.test.js'].replace('4)', '5)'),
    });
    assertRed(project.check(), /fails when it runs on its own/);
  });

  test('a test program that cannot start is named', () => {
    project.changeSettings({ tests: { all: 'node --version', file: ['no-such-program'] } });
    project.commit('Add double', GOOD_CHANGE);
    assertRed(project.check(), /no-such-program[\s\S]*could not start/);
  });

  test('a moved test is no new test', () => {
    project.git('mv', 'test/add.test.js', 'test/plus.test.js');
    project.commit('Move', GOOD_CHANGE);
    assertGreen(project.check());
  });

  test('tests do not run after a stop', () => {
    project.commit('Comment', { ...GOOD_CHANGE, 'src/double.js': `// twice\n${DOUBLE}` });
    assertRed(project.check(), /Tests\s+SKIPPED/);
  });

  test('a test in a workspace package is proven against the old package', () => {
    project.git('switch', '--quiet', 'main');
    project.commit('Workspace', {
      'packages/core/package.json': '{ "name": "core", "type": "module", "exports": "./index.js" }\n',
      'packages/core/index.js': 'export const one = 1;\n',
    });
    project.git('switch', '--quiet', 'feature');
    project.git('merge', '--quiet', 'main');
    project.installWorkspacePackage('core');
    project.commit('Use two', {
      'packages/core/index.js': 'export const one = 2;\n',
      'test/core.test.js':
        'import assert from "node:assert/strict";\nimport { test } from "node:test";\nimport { one } from "core";\n\ntest("is two", () => assert.equal(one, 2));\n',
    });
    assertGreen(project.check());
  });

  test('Python code in src cannot hide the standard library', () => {
    project.changeSettings({ tools: ['ruff'], tests: { all: 'python -c "import types, enum"', file: ['python'] } });
    project.commit('Python', {
      'src/__init__.py': '',
      'src/types.py': 'A = 1\n',
      'test_types.py': 'from src.types import A\n\nassert A == 1\n',
    });
    assertGreen(project.check());
  });

  test('documentation needs no test', () => {
    project.commit('Explain', { 'README.md': '# Sample\n' });
    assertGreen(project.check());
  });

  test('a test command that cannot start is red', () => {
    project.commit('Break the settings', {
      ...GOOD_CHANGE,
      'checks/settings.json': project.read('checks/settings.json').replace('node --test"', 'no-such-command"'),
    });
    assertRed(project.check(), /Tests/);
  });
});

describe('several test files at once', () => {
  const FILES = ['one', 'two', 'three'];
  const waitsForTheOthers = (name) =>
    `import { existsSync, watch, writeFileSync } from 'node:fs';\nimport { test } from 'node:test';\nimport '../src/double.js';\n\nconst all = ${JSON.stringify(FILES)};\nconst path = (name) => \`started-\${name}.txt\`;\ntest('meets the others', { timeout: 30_000 }, async ({ signal }) => {\n  const everyone = () => all.every((name) => existsSync(path(name)));\n  const met = new Promise((resolve) => {\n    const watcher = watch('.', { signal }, () => everyone() && (watcher.close(), resolve()));\n    writeFileSync(path('${name}'), '');\n    if (everyone()) {\n      watcher.close();\n      resolve();\n    }\n  });\n  await met;\n});\n`;
  const tests = Object.fromEntries(FILES.map((name) => [`test/${name}.test.js`, waitsForTheOthers(name)]));

  test('run together when the settings allow it', () => {
    project.changeSettings({ tests: { all: 'node --version', file: ['node', '--test'], atOnce: FILES.length } });
    project.commit('Add double', { 'src/double.js': GOOD_CHANGE['src/double.js'], ...tests });
    assertGreen(project.check());
  });

  test('a number that makes no sense is refused', () => {
    project.changeSettings({ tests: { all: 'node --version', file: ['node', '--test'], atOnce: 0 } });
    project.commit('Add double', GOOD_CHANGE);
    assert.match(project.check().output, /tests\.atOnce/);
  });
});

describe('a command that never finishes', () => {
  const waits = (seconds) => `Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ${seconds * 1000});\n`;
  const STAYS = waits(40);
  const LIMIT = { mostMinutes: 0.2 };

  test('stops the check with a clear reason', () => {
    project.changeSettings({ ...LIMIT, tests: { all: 'node stay.cjs', file: ['node', '--test'] } });
    project.commit('Add double', { ...GOOD_CHANGE, 'stay.cjs': STAYS });
    assertRed(project.check(), /node stay\.cjs did not finish in 0\.2 minutes/);
  });

  test('proves nothing when it is a new test that hangs on the old code', () => {
    project.changeSettings({ ...LIMIT, tests: { all: 'node --version', file: ['node'] } });
    project.commit('Add double', {
      'src/double.js': GOOD_CHANGE['src/double.js'],
      'test/double.test.js': `import { existsSync } from 'node:fs';\n\nif (!existsSync('src/double.js')) {\n  ${STAYS}}\n`,
    });
    assertRed(project.check(), /double\.test\.js[\s\S]*did not finish/);
  });

  test('includes a program that was started and left running', () => {
    project.changeSettings({ mostMinutes: 0.12, tests: { all: 'node leave.cjs', file: ['node', '--test'] } });
    project.commit('Add double', {
      ...GOOD_CHANGE,
      'stay.cjs': waits(20),
      'leave.cjs':
        "require('child_process').spawn(process.execPath, [require('path').resolve('stay.cjs')], { cwd: require('path').dirname(process.execPath), detached: true, stdio: ['ignore', 'inherit', 'inherit'] }).unref();\n",
    });
    assertRed(project.check(), /did not finish in 0\.12 minutes[\s\S]*left running/);
  });

  test('needs a limit that makes sense', () => {
    for (const mostMinutes of [0, 40000]) {
      project.changeSettings({ mostMinutes });
      project.commit('Add double', GOOD_CHANGE);
      assert.match(project.check().output, /"mostMinutes"/);
    }
  });
});

test('programs that pnpm starts from its own folder work in the copy', () => {
  project.installWorkspacePackage('local');
  project.changeSettings({
    tests: { all: "node -e \"require('fs').statSync('node_modules/.pnpm/node_modules')\"", file: ['node', '--test'] },
  });
  project.commit('Add double', { ...GOOD_CHANGE, 'packages/local/package.json': '{ "name": "local" }\n' });
  assertGreen(project.check());
});
