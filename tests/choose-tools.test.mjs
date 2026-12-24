import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { assertGreen, assertRed, GOOD_CHANGE, sampleProject } from './sample-change.mjs';
import { saveYes } from './saved-yes.mjs';
import { REPOSITORY_ROOT } from './templates.mjs';
import { readSettings } from '../skills/noslop-setup/templates/shared/checks/settings.mjs';

const SCRIPTS = join(REPOSITORY_ROOT, 'skills', 'noslop-setup', 'scripts');
const TESTS = ['--tests', 'node --test', '--test-file', 'node --test'];
const OWN_LINT = ['--own-check', 'Project lint=npm run lint'];
const OURS = {
  biome: ['biome.json', 'checks/biome/no-timers.grit'],
  typescript: ['tsconfig.json'],
  ruff: ['ruff.toml'],
  pyright: ['pyrightconfig.json'],
  'ast-grep': ['sgconfig.yml', 'checks/rules/no-comments-typescript.yml'],
  gitleaks: ['gitleaks.toml'],
};

let project;

beforeEach(() => {
  project = mkdtempSync(join(tmpdir(), 'noslop-choose-'));
  execFileSync('git', ['init', '--quiet', '--initial-branch=main'], { cwd: project });
  saveYes(project);
  write('package.json', '{ "private": true }\n');
});

afterEach(() => rmSync(project, { recursive: true, force: true, maxRetries: 5 }));

const has = (file) => existsSync(join(project, file));
const read = (file) => readFileSync(join(project, file), 'utf8');

function write(file, text) {
  mkdirSync(dirname(join(project, file)), { recursive: true });
  writeFileSync(join(project, file), text);
}

function start(script, ...args) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [join(SCRIPTS, script), ...args], {
    cwd: project,
    encoding: 'utf8',
  });
  return { status, output: stdout + stderr };
}

const add = (kinds, tools, ...args) => start('add-checks.mjs', '--for', kinds, '--tools', tools, ...TESTS, ...args);

describe('the tools the user chose', () => {
  for (const chosen of Object.keys(OURS)) {
    test(`${chosen} alone brings its own files and no others`, () => {
      const { status, output } = add('typescript,python', chosen);
      assert.equal(status, 0, output);
      assert.deepEqual(JSON.parse(read('checks/settings.json')).tools, [chosen]);
      for (const [tool, files] of Object.entries(OURS)) {
        assert.deepEqual(
          files.map(has),
          files.map(() => tool === chosen),
          `${tool}, when only ${chosen} was chosen`,
        );
      }
    });
  }

  test('are the only packages that are added', () => {
    add('typescript,python', 'gitleaks,typescript');
    const { devDependencies, pnpm } = JSON.parse(read('package.json'));
    assert.deepEqual(Object.keys(devDependencies), ['typescript']);
    assert.equal(pnpm, undefined);
    assert.ok(!has('pnpm-workspace.yaml') && !has('checks/tools.json'));
  });

  test('decide what has to be installed outside package.json', () => {
    rmSync(join(project, 'package.json'));
    assert.doesNotMatch(add('web', 'gitleaks').output, /install-tools/);
    assert.ok(!has('checks/tools.json'));
    assert.doesNotMatch(add('python', 'pyright').output, /ruff/);
  });

  test('decide whether the agents are told to leave out comments', () => {
    add('web', 'biome');
    assert.doesNotMatch(read('AGENTS.md'), /No comments/);
    assert.match(read('AGENTS.md'), /Comments in code are allowed/);
    add('web', 'biome,ast-grep');
    assert.match(read('AGENTS.md'), /No comments in code/);
    assert.doesNotMatch(read('AGENTS.md'), /are allowed/);
  });

  test('decide whether GitHub installs gitleaks', () => {
    const workflow = '.github/workflows/pull-request.yml';
    add('web', 'biome', '--github');
    assert.doesNotMatch(read(workflow), /gitleaks/);
    assert.match(read(workflow), / {10}pnpm install --frozen-lockfile\n {6}- name: Run lint/);
    rmSync(join(project, workflow));
    add('web', 'gitleaks', '--github');
    assert.match(read(workflow), /name: Install gitleaks[\s\S]*name: Run lint/);
  });

  test('are the only ones that get new files in an update', () => {
    add('web', 'none', ...OWN_LINT);
    const { output } = start('update-checks.mjs', '--keep');
    assert.match(output, /already up to date/);
    assert.ok(!has('checks/rules/no-comments-typescript.yml'));
  });

  test('can be changed later, and everything else in the settings stays', () => {
    add('web', 'biome');
    write('checks/settings.json', JSON.stringify({ ...JSON.parse(read('checks/settings.json')), openLog: false }));
    add('web', 'biome,ast-grep', ...OWN_LINT);
    const { tools, openLog, ownChecks } = JSON.parse(read('checks/settings.json'));
    assert.deepEqual(
      [tools, openLog, ownChecks.map(({ name }) => name)],
      [['biome', 'ast-grep'], false, ['Project lint']],
    );
    const before = read('checks/settings.json');
    assert.match(add('web', 'biome,ast-grep', ...OWN_LINT).output, /Added 0 files\nAdded lines to: nothing/);
    assert.equal(read('checks/settings.json'), before);
  });

  test('can be changed together with every other option, and nothing is dropped in silence', () => {
    add('web', 'biome', '--own-check', 'Lint=old', '--own-check', 'Other=stays');
    assert.equal(JSON.parse(read('checks/settings.json')).base, 'origin/main');
    add(
      'web',
      'biome',
      '--own-check',
      'Lint=new',
      '--build',
      'npm run build',
      '--own-hooks',
      '.githooks',
      '--base',
      'main',
    );
    const { base, build, ownHooks, ownChecks } = JSON.parse(read('checks/settings.json'));
    assert.deepEqual([base, build, ownHooks], ['main', 'npm run build', '.githooks']);
    assert.deepEqual(ownChecks, [
      { name: 'Lint', command: 'new' },
      { name: 'Other', command: 'stays' },
    ]);
    add('web', 'biome');
    assert.equal(JSON.parse(read('checks/settings.json')).base, 'main');
  });

  test('can be changed later without package.json, and versions the project has chosen stay', () => {
    rmSync(join(project, 'package.json'));
    add('web', 'biome');
    write('checks/tools.json', '{ "npm": { "@biomejs/biome": "9.9.9" } }');
    add('web,python', 'biome,ast-grep,ruff');
    const { npm, python } = JSON.parse(read('checks/tools.json'));
    assert.deepEqual(
      [Object.keys(npm), npm['@biomejs/biome'], Object.keys(python)],
      [['@biomejs/biome', '@ast-grep/cli'], '9.9.9', ['ruff']],
    );
  });

  test('do not get the rules against comments back in an update when they were removed', () => {
    add('typescript', 'ast-grep');
    rmSync(join(project, 'checks', 'rules', 'no-comments-tsx.yml'));
    start('update-checks.mjs', '--replace');
    assert.ok(has('checks/rules/no-comments-tsx.yml'));
    rmSync(join(project, 'checks', 'rules'), { recursive: true });
    start('update-checks.mjs', '--keep');
    add('typescript', 'ast-grep,gitleaks');
    assert.ok(!has('checks/rules'));
    assert.match(read('AGENTS.md'), /Comments in code are allowed/);
  });

  test('get a note in an update when gitleaks.toml is from before the exception', () => {
    add('web', 'gitleaks');
    assert.doesNotMatch(start('update-checks.mjs', '--keep').output, /gitleaks\.toml/);
    write('gitleaks.toml', '[extend]\nuseDefault = true\n');
    assert.match(start('update-checks.mjs', '--keep').output, /misses the \[\[allowlists\]\] block/);
    assert.equal(read('gitleaks.toml'), '[extend]\nuseDefault = true\n');
  });

  test('never leave an empty install step on GitHub', () => {
    rmSync(join(project, 'package.json'));
    add('web', 'gitleaks', '--github');
    assert.match(
      read('.github/workflows/pull-request.yml'),
      /run: \|\n {10}echo "This project has nothing to install\."/,
    );
  });

  test('decide which programs the computer needs', () => {
    assert.doesNotMatch(start('check-computer.mjs', '--for', 'web', '--tools', 'biome').output, /gitleaks/);
    assert.match(start('check-computer.mjs', '--for', 'web', '--tools', 'gitleaks').output, /gitleaks/);
  });
});

describe('a choice that cannot work', () => {
  test('is refused before anything is written', () => {
    assert.match(
      add('web', 'ruff').output,
      /cannot be used with: ruff[\s\S]*choose from biome, ast-grep, biome-format, gitleaks/,
    );
    assert.match(add('web', 'eslint').output, /cannot be used with: eslint/);
    assert.match(add('web', '').output, /\(empty\)/);
    assert.match(add('web', 'none').output, /at least one --own-check/);
    assert.match(
      start('check-computer.mjs', '--for', 'web', '--tools', 'eslint').output,
      /cannot be used with: eslint/,
    );
    assert.ok(!has('checks'));
  });
});

test('the files of the skills do not count as tests, code or settings of the project', () => {
  const settings = readSettings(JSON.stringify({ tools: ['biome'], tests: { all: 'x', file: ['x'] } }));
  const looks = (file) => [
    settings.isTest(file),
    settings.isCode(file),
    settings.isSettings(file),
    settings.countsAsCode(file),
  ];
  for (const file of ['a.test.mjs', 'a.mjs', 'biome.json', '.gitignore', 'run.sh']) {
    assert.ok(looks(`src/${file}`).includes(true), file);
    assert.deepEqual(looks(`.claude/skills/one/${file}`), [false, false, false, false], file);
  }
});

describe('a project with only checks of its own', () => {
  let sample;

  beforeEach(() => {
    sample = sampleProject();
  });

  afterEach(() => sample.remove());

  test('is still stopped by them, and by the tests', () => {
    sample.git('switch', '--quiet', 'main');
    sample.changeSettings({ tools: [], ownChecks: [{ name: 'Project lint', command: 'node own-lint.mjs' }] });
    sample.commit('Own lint', {
      'own-lint.mjs': "import { existsSync } from 'node:fs';\nprocess.exitCode = existsSync('src/wrong.js') ? 1 : 0;\n",
    });
    sample.git('switch', '--quiet', '-C', 'feature');
    sample.commit('Add double', GOOD_CHANGE);
    const fast = sample.check('--fast');
    assertGreen(fast);
    assert.match(fast.output, /Not run here[^\n]*Project lint[^\n]*looked at nothing/);
    assertGreen(sample.check());
    sample.commit('Agent hook', { '.claude/hooks/guard.mjs': 'export const guard = 1;\n' });
    assert.match(sample.check().output, /guard\.mjs: in an agent folder, so not linted/);
    sample.commit('Wrong', { 'src/wrong.js': 'export const wrong = 1;\n' });
    assertRed(sample.check(), /Project lint +STOPPED/);
  });
});
