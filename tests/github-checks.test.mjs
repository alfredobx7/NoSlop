import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { saveYes } from './saved-yes.mjs';
import { REPOSITORY_ROOT, TEMPLATES } from './templates.mjs';

const SCRIPT = join(REPOSITORY_ROOT, 'skills', 'noslop-setup', 'scripts', 'add-checks.mjs');
const FILE = join('.github', 'workflows', 'pull-request.yml');
const WEB = ['--for', 'web', '--tests', 'node --test', '--test-file', 'node --test'];
const PYTHON = ['--for', 'python', '--tests', 'pytest', '--test-file', 'python -m pytest'];

let project;

beforeEach(() => {
  project = mkdtempSync(join(tmpdir(), 'noslop-github-'));
  execFileSync('git', ['init', '--quiet', '--initial-branch=main'], { cwd: project });
  saveYes(project);
});

afterEach(() => rmSync(project, { recursive: true, force: true }));

function add(files, ...args) {
  for (const file of files) {
    writeFileSync(join(project, file), file === 'package.json' ? '{ "private": true }' : '');
  }
  const { status, stdout, stderr } = spawnSync(process.execPath, [SCRIPT, ...args, '--project', project], {
    encoding: 'utf8',
  });
  assert.equal(status, 0, stderr);
  return stdout;
}

const workflow = () => readFileSync(join(project, FILE), 'utf8');

function installStep() {
  const [, commands] = /Install what the project needs\n +run: \|\n((?: {10}.+\n)+)/.exec(workflow());
  return commands
    .trim()
    .split('\n')
    .map((line) => line.trim());
}

describe('the checks on GitHub', () => {
  test('are added only when they are asked for', () => {
    add(['package.json'], ...WEB);
    assert.ok(!existsSync(join(project, FILE)));
    add([], ...WEB, '--github');
    assert.match(workflow(), /SCRIPT: checks\/pr-size\.mjs/);
    assert.match(workflow(), /node checks\/check\.mjs --no-new-test/);
  });

  for (const [files, kind, commands] of [
    [['package.json'], WEB, ['corepack enable', 'pnpm install --frozen-lockfile']],
    [['package.json', 'package-lock.json'], WEB, ['npm ci']],
    [['package.json', 'yarn.lock'], WEB, ['corepack enable', 'yarn install --immutable']],
    [
      ['uv.lock'],
      PYTHON,
      [
        'pipx install uv',
        'uv sync',
        'echo "$PWD/.venv/bin" >> "$GITHUB_PATH"',
        'corepack enable',
        'node checks/install-tools.mjs',
      ],
    ],
    [
      ['poetry.lock'],
      PYTHON,
      [
        'pipx install poetry',
        'poetry config virtualenvs.in-project true',
        'poetry install',
        'echo "$PWD/.venv/bin" >> "$GITHUB_PATH"',
        'corepack enable',
        'node checks/install-tools.mjs',
      ],
    ],
    [['package.json', 'bun.lock'], WEB, ['npm install --global bun', 'bun install --frozen-lockfile']],
    [
      ['requirements.txt'],
      PYTHON,
      [
        'python3 -m venv .venv',
        '.venv/bin/python -m pip install --requirement requirements.txt',
        'echo "$PWD/.venv/bin" >> "$GITHUB_PATH"',
        'corepack enable',
        'node checks/install-tools.mjs',
      ],
    ],
  ]) {
    test(`install the packages of a project with ${files.join(' and ')}`, () => {
      add(files, ...kind, '--github');
      assert.deepEqual(installStep(), commands);
    });
  }

  test('keep a file that the project already has', () => {
    mkdirSync(join(project, '.github', 'workflows'), { recursive: true });
    writeFileSync(join(project, FILE), 'name: Mine\n');
    assert.match(add(['package.json'], ...WEB, '--github'), /not changed[\s\S]*pull-request\.yml/);
    assert.equal(workflow(), 'name: Mine\n');
  });
});

describe('both GitHub files', () => {
  const versions = JSON.parse(readFileSync(join(TEMPLATES, 'versions.json'), 'utf8'));
  for (const [name, path] of [
    ['for NoSlop', join(REPOSITORY_ROOT, FILE)],
    ['for other projects', join(TEMPLATES, 'github', FILE)],
  ]) {
    const text = readFileSync(path, 'utf8');

    test(`${name}: can only read, and run no code that can change without a review`, () => {
      assert.match(text, /^permissions:\n {2}contents: read\n\n/m);
      assert.doesNotMatch(text, /pull_request_target|secrets\./);
      const actions = [...text.matchAll(/uses: (.+)/g)].map(([, action]) => action);
      assert.ok(
        actions.length > 0 && actions.every((action) => /^actions\/[\w-]+@[0-9a-f]{40}$/.test(action)),
        actions.join(', '),
      );
    });

    test(`${name}: put nothing from the pull request straight into a command`, () => {
      const commands = text.split('\n').filter((line) => !/^ +(BASE|working-directory|group):/.test(line));
      assert.doesNotMatch(commands.join('\n'), /\$\{\{/);
    });

    test(`${name}: count with the script from the branch the pull request goes to, if it has one`, () => {
      assert.match(text, /git worktree add --detach "\$RUNNER_TEMP\/base" "origin\/\$BASE"/);
      assert.match(
        text,
        /if \[ -f "\$RUNNER_TEMP\/base\/\$SCRIPT" \]; then SCRIPT="\$RUNNER_TEMP\/base\/\$SCRIPT"; fi/,
      );
      assert.match(text, /node "\$SCRIPT" --base "origin\/\$BASE"/);
    });

    test(`${name}: use the same gitleaks as the setup`, () => {
      assert.match(
        text,
        new RegExp(
          `v${versions.system.gitleaks}/gitleaks_${versions.system.gitleaks}_linux_x64`.replaceAll('.', '\\.'),
        ),
      );
      assert.match(text, /[0-9a-f]{64} {2}gitleaks\.tar\.gz" \| sha256sum --check/);
    });
  }
});
