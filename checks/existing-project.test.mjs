import assert from 'node:assert/strict';
import { chmodSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { assertGreen, assertRed, GOOD_CHANGE, sampleProject } from './sample-change.mjs';
import { REPOSITORY_ROOT } from './templates.mjs';

const SCRIPTS = join(REPOSITORY_ROOT, 'skills', 'noslop-setup', 'scripts');
const OWN_LINT = "import { readFileSync } from 'node:fs';\n\nprocess.exitCode = readFileSync('src/add.js', 'utf8').includes('forbidden') ? 1 : 0;\nconsole.log('own lint ran');\n";

let project;

beforeEach(() => {
  project = sampleProject();
});

afterEach(() => project.remove());

const look = () => project.start(process.execPath, [join(SCRIPTS, 'look-at-project.mjs')]).output;

describe("the project's own lint command", () => {
  function startWith(code) {
    project.git('switch', '--quiet', 'main');
    project.changeSettings({ ownChecks: [{ name: 'Project lint', command: 'node own-lint.mjs' }] });
    project.commit('Own lint', { 'own-lint.mjs': OWN_LINT, 'src/add.js': code });
    project.git('switch', '--quiet', '-C', 'feature');
  }

  test('runs in the full check, and stops a change that breaks it', () => {
    startWith('export const add = (a, b) => a + b;\n');
    project.commit('Add double', GOOD_CHANGE);
    const green = project.check();
    assertGreen(green);
    assert.match(green.output, /Project lint +OK/);
    project.commit('Break it', { 'src/add.js': 'export const forbidden = 1;\nexport const add = (a, b) => a + b;\n' });
    assertRed(project.check(), /Project lint +STOPPED[\s\S]*passed before this change/);
  });

  test('is stopped when it changes files, so it cannot hide an error from the tests', () => {
    startWith('export const add = (a, b) => a + b;\n');
    project.commit('Fixing lint', { ...GOOD_CHANGE, 'own-lint.mjs': "import { writeFileSync } from 'node:fs';\n\nwriteFileSync('src/double.js', 'fixed');\n" });
    assertRed(project.check(), /Project lint +STOPPED +changed files[\s\S]*src\/double\.js/);
  });

  test('is stopped when the program is missing, also when it was missing before', () => {
    startWith('export const add = (a, b) => a + b;\n');
    project.changeSettings({ ownChecks: [{ name: 'Project lint', command: 'no-such-linter .' }] });
    project.commit('Add double', GOOD_CHANGE);
    assertRed(project.check(), /Project lint +STOPPED +could not run/);
  });

  test('only asks for a look when old output happens to say that something was not found', () => {
    project.git('switch', '--quiet', 'main');
    project.changeSettings({ ownChecks: [{ name: 'Project lint', command: 'node own-lint.mjs' }] });
    project.commit('Own lint', { 'own-lint.mjs': "console.log('link target b.md: not found');\nconsole.log(\"ModuleNotFoundError: No module named 'torch'\");\nprocess.exitCode = 1;\n" });
    project.git('switch', '--quiet', '-C', 'feature');
    project.commit('Add double', GOOD_CHANGE);
    assertGreen(project.check());
  });

  test('only asks for a look when it already stopped before the change', () => {
    startWith('export const forbidden = 1;\nexport const add = (a, b) => a + b;\n');
    project.commit('Add double', GOOD_CHANGE);
    const result = project.check();
    assertGreen(result);
    assert.match(result.output, /Project lint +LOOK +already stopped before this change/);
  });
});

describe("the project's own git hooks", () => {
  const OWN_PUSH = '#!/bin/sh\nwhile read -r line; do case "$line" in *secret-branch*) echo "own hook says no" >&2; exit 1;; esac; done\n';
  const OWN_HOOKS = { '.githooks/pre-push': OWN_PUSH, '.githooks/pre-commit': '#!/bin/sh\necho own commit hook\n', '.githooks/post-commit': '#!/bin/sh\necho own after hook\n', '.githooks/commit-msg': "#!/usr/bin/env node\nimport('node:fs').then((fs) => { process.exitCode = fs.readFileSync(process.argv[2], 'utf8').includes('never') ? 1 : 0; });\n" };

  function startWith(files) {
    project.changeSettings({ ownHooks: '.githooks' });
    project.commit('Own hooks', files);
    for (const file of Object.keys(files).filter((name) => name.startsWith('.githooks/'))) {
      chmodSync(join(project.folder, file), 0o755);
    }
    return project.turnOnHooks();
  }

  test('run first, every one of them and in any language, and ours still run after them', () => {
    const turnedOn = startWith(OWN_HOOKS);
    assertGreen(turnedOn);
    assert.match(turnedOn.output, /own hooks run first: [^\n]*post-commit/);
    const commit = (message) => project.withHooks('commit', '--quiet', '--allow-empty', '--message', message);
    const committed = commit('Nothing');
    assertGreen(committed);
    assert.match(committed.output, /own commit hook[\s\S]*own after hook/);
    assertRed(commit('This is never allowed'), /Stopped by the project's own hook: .*commit-msg/);
    assertRed(commit('x\n\nCo-Authored-By: Claude <noreply@anthropic.com>'), /names an AI tool as author/);
  });

  test('get what git sends to a push', () => {
    project.git('switch', '--quiet', 'main');
    project.addRemote();
    project.git('switch', '--quiet', 'feature');
    startWith({ '.githooks/pre-push': OWN_PUSH });
    assertRed(project.withHooks('push', '--quiet', 'origin', 'feature:secret-branch'), /own hook says no/);
    assertRed(project.withHooks('push', '--quiet', 'origin', 'feature:main'), /Pushes to main are blocked/);
    assertRed(project.withHooks('push', '--quiet', 'origin', 'feature'), /no green receipt/);
  });

  test('cannot come from a folder outside the project or from .git', () => {
    for (const ownHooks of ['../elsewhere', '/tmp', '.git/hooks', 'a"; echo b']) {
      project.changeSettings({ ownHooks });
      assertRed(project.turnOnHooks(), /inside the project/);
    }
  });
});

describe('reading the project', () => {
  test('names hooks that are not turned on, and changes nothing', () => {
    project.commit('Own hooks', { '.githooks/pre-push': '#!/bin/sh\n', 'lint/own.py': 'A = 1\n', '.eslintrc.json': '{}\n' });
    const before = project.git('status', '--porcelain', '--ignored');
    const output = look();
    assert.match(output, /\.githooks: pre-push, but NOT turned on/);
    assert.match(output, /Lint rules of its own: lint\/own\.py/);
    assert.match(output, /Lint for JavaScript, CSS and HTML: [^\n]*\.eslintrc\.json/);
    project.git('config', 'core.hooksPath', '.githooks');
    assert.doesNotMatch(look(), /NOT turned on/);
    assert.equal(project.git('status', '--porcelain', '--ignored'), before);
  });

  test('says first what the project has, and then what is missing, why and which tool would fill it', () => {
    const [has, missing] = look().split('Missing:');
    assert.match(has, /The project already has:[\s\S]*Lint for JavaScript, CSS and HTML: biome\.json/);
    assert.match(has, /Search for passwords and keys: gitleaks\.toml/);
    assert.match(missing, /Formatter: [^\n]+\. NoSlop does not add one/);
    assert.doesNotMatch(missing, /Search for passwords/);
    project.git('rm', '-r', '--quiet', 'gitleaks.toml', 'biome.json', 'ruff.toml', 'checks');
    project.commit('Bare', { '.prettierrc': '{}\n', '.eslintrc.json': '{}\n', 'main.py': 'A = 1\n', 'lint/own_rule.py': 'A = 1\n', '.github/workflows/test.yml': 'on: push\n' });
    const [now, gaps] = look().split('Missing:');
    assert.match(now, /Lint for JavaScript, CSS and HTML: \.eslintrc\.json/);
    assert.match(now, /Formatter: \.prettierrc/);
    assert.match(now, /Lint rules of its own: lint\/own_rule\.py/);
    assert.match(now, /Automatic jobs[^\n]*: \.github\/workflows\/test\.yml/);
    assert.match(gaps, /Search for passwords and keys: [^\n]+ gitleaks/);
    assert.match(gaps, /Lint for Python: [^\n]+ Ruff/);
    assert.match(now, /Tests: [^\n]+test/);
    assert.match(gaps, /Lock file for packages: /);
  });

  test('does not call something missing that the project has no use for', () => {
    assert.doesNotMatch(look(), /Python: |TypeScript: /);
  });

  test('finds tools that are set up inside other files or in a folder of their own', () => {
    project.git('rm', '-r', '--quiet', 'biome.json', 'ruff.toml', 'pyrightconfig.json');
    project.commit('Hidden', {
      'web/package.json': '{ "eslintConfig": {}, "prettier": {} }\n',
      'api/pyproject.toml': '[tool.pylint.main]\n[tool.mypy]\n[tool.black]\n',
      'api/main.py': 'A = 1\n',
      'web/__tests__/a.js': 'export {};\n',
      '.gitlab-ci.yml': 'test: {}\n',
      '.pre-commit-config.yaml': 'repos: []\n',
      'Pipfile.lock': '{}\n',
    });
    const [has, missing] = look().split('Missing:');
    for (const found of [/CSS and HTML: web\/package\.json \(eslintConfig\)/, /Lint for Python: api\/pyproject\.toml \(pylint\)/, /Type check for Python: api\/pyproject\.toml \(mypy\)/, /Formatter: (?=[^\n]*prettier)[^\n]*black/, /Tests: [^\n]*__tests__\/a\.js/, /Automatic jobs[^\n]*\.gitlab-ci\.yml/, /Tools that run git hooks: \.pre-commit-config\.yaml/, /Lock file for packages: Pipfile\.lock/]) {
      assert.match(has, found);
    }
    assert.doesNotMatch(missing, /Lint for|Type check|Formatter|Lock file/);
  });

  test('finds tests by the names and folders that people use', () => {
    project.git('rm', '-r', '--quiet', 'test');
    project.commit('Tests', { 'test.js': 'export {};\n', 'test-add.mjs': 'export {};\n', 'tests/unit/adds.py': 'A = 1\n' });
    assert.match(look(), / {2}Tests: test-add\.mjs, test\.js, tests\/unit\/adds\.py/);
  });

  test('is not fooled by names that only look right, or by a job that never checks a pull request', () => {
    project.git('rm', '-r', '--quiet', 'biome.json', 'src');
    project.commit('Look-alikes', { 'src/testimonials.js': 'export {};\n', 'eslint-notes.md': 'x\n', '.github/workflows/deploy.yml': 'on: push\n' });
    const [has, missing] = look().split('Missing:');
    assert.doesNotMatch(has, /testimonials|eslint-notes/);
    assert.match(has, /Automatic jobs[^\n]*deploy\.yml/);
    assert.match(missing, /Checks of every pull request on GitHub: /);
    project.commit('Real', { '.github/workflows/test.yml': 'on: pull_request\n' });
    assert.match(look().split('Missing:')[0], /Checks of every pull request on GitHub: \.github\/workflows\/test\.yml/);
  });

  test('the list shows what would happen and writes nothing', () => {
    rmSync(join(project.folder, 'checks'), { recursive: true });
    project.write({ 'biome.json': '{ "mine": true }\n', 'AGENTS.md': '# Mine\n' });
    const { output } = project.start(process.execPath, [join(SCRIPTS, 'add-checks.mjs'), '--for', 'web', '--tests', 'node --test', '--test-file', 'node --test', '--own-check', 'Project lint=npm run lint', '--list']);
    assert.match(output, /Would add \d+ files:[\s\S]*checks\/ \(\d+ files\)/);
    assert.match(output, /Would add lines to: [^\n]*AGENTS\.md/);
    assert.match(output, /not changed[\s\S]*biome\.json/);
    assert.deepEqual(project.files('checks'), []);
    assert.equal(project.read('AGENTS.md'), '# Mine\n');
  });
});

describe("the project's own biome.jsonc", () => {
  const ownRules = (rules) => `${JSON.stringify({ linter: { rules } })}\n`;

  beforeEach(() => {
    project.git('switch', '--quiet', 'main');
    project.git('rm', '--quiet', 'biome.json');
    project.changeSettings({ tools: ['biome'] });
    project.commit('Own settings', { 'biome.jsonc': ownRules({ recommended: true }), 'src/old.js': 'console.log(1);\n' });
    project.git('switch', '--quiet', '-C', 'feature');
  });

  test('works when it only gets a notice about an old option', () => {
    project.commit('Add double', GOOD_CHANGE);
    assertGreen(project.check());
  });

  test('can get a stricter rule without stopping on old code', () => {
    project.commit('Stricter', { 'biome.jsonc': ownRules({ suspicious: { noConsole: 'error' } }) });
    assertGreen(project.check());
    project.commit('New mistake', { ...GOOD_CHANGE, 'src/new.js': 'console.log(2);\n' });
    assertRed(project.check(), /src\/new\.js:1/);
  });

  test('is still stopped when it cannot be used', () => {
    project.commit('Broken', { 'biome.jsonc': '{ "linter": { "rules": { "no": 1 }, \n' });
    assertRed(project.check(), /Biome +STOPPED +could not run/);
  });
});
