import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { saveYes } from './saved-yes.mjs';
import { REPOSITORY_ROOT } from './templates.mjs';

const SCRIPTS = join(REPOSITORY_ROOT, 'skills', 'noslop-setup', 'scripts');
const OPTIONS = ['--for', 'web', '--tests', 'node --test', '--test-file', 'node --test', '--base', 'main'];

let top;
let project;
let shared;

const put = (folder, file, text) => {
  mkdirSync(dirname(join(folder, file)), { recursive: true });
  writeFileSync(join(folder, file), text);
};
const filesIn = (folder) =>
  Object.fromEntries(
    readdirSync(folder, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath ?? entry.path, entry.name))
      .filter((file) => !file.includes(`${sep}.git${sep}`))
      .map((file) => [file, readFileSync(file, 'utf8')]),
  );
const run = (script, ...args) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [script, ...args], { cwd: project, encoding: 'utf8' });
  return { status, output: stdout + stderr };
};
const add = (...args) => run(join(SCRIPTS, 'add-checks.mjs'), ...OPTIONS, ...args);
const update = () => run(join(SCRIPTS, 'update-checks.mjs'));
const linkFolder = (name, to) => symlinkSync(to, join(project, name), 'junction');

function linkFile(context, name, to) {
  try {
    symlinkSync(to, join(project, name), 'file');
    return true;
  } catch (error) {
    context.skip(`links to files are not allowed on this computer: ${error.code}`);
    return false;
  }
}

beforeEach(() => {
  top = mkdtempSync(join(tmpdir(), 'noslop-inside-'));
  project = join(top, 'app');
  shared = join(top, 'shared');
  mkdirSync(shared);
  put(project, 'package.json', '{ "private": true }\n');
  execFileSync('git', ['init', '--quiet', '--initial-branch=main'], { cwd: project });
  saveYes(project, { agents: ['claude'] });
});

afterEach(() => rmSync(top, { recursive: true, force: true, maxRetries: 5 }));

function assertStops(result, before, ...names) {
  assert.equal(result.status, 1, result.output);
  assert.match(result.output, /Nothing was changed/);
  names.forEach((name) => assert.ok(result.output.includes(name), `${name} is not named in: ${result.output}`));
  assert.deepEqual([filesIn(project), filesIn(shared)], before);
}

describe('adding the checks', () => {
  test('changes nothing when folders lead out of the project, and names each link once', () => {
    put(shared, 'claude/settings.json', '{ "hooks": {} }');
    mkdirSync(join(shared, 'checks'));
    linkFolder('.claude', join(shared, 'claude'));
    linkFolder('checks', join(shared, 'checks'));
    const before = [filesIn(project), filesIn(shared)];
    for (const result of [add('--list'), add()]) {
      assertStops(result, before, '.claude ->', 'checks ->');
      assert.equal(result.output.split('checks ->').length, 2);
    }
  });

  test('changes nothing when a file such as .gitignore is shared by several projects', (context) => {
    put(shared, 'ignore', 'shared by all my projects\n');
    if (linkFile(context, '.gitignore', join(shared, 'ignore'))) {
      assertStops(add(), [filesIn(project), filesIn(shared)], '.gitignore ->');
      assert.equal(readFileSync(join(shared, 'ignore'), 'utf8'), 'shared by all my projects\n');
    }
  });

  test('does not create a file through a link that points to nothing', (context) => {
    if (linkFile(context, '.gitattributes', join(shared, 'missing'))) {
      assert.equal(add().status, 1);
      assert.ok(!existsSync(join(shared, 'missing')));
    }
  });

  test('still follows a link that stays in the project', () => {
    mkdirSync(join(project, 'config'));
    linkFolder('.claude', join(project, 'config'));
    assert.equal(add().status, 0);
    assert.ok(existsSync(join(project, 'config', 'settings.json')));
  });

  test('takes a folder in the project for what it is, also when its name starts with two dots', () => {
    mkdirSync(join(project, '..config'));
    linkFolder('.claude', join(project, '..config'));
    const result = add();
    assert.equal(result.status, 0, result.output);
  });

  test('changes nothing when a file has a second name outside the project', () => {
    put(shared, 'ignore', 'shared by all my projects\n');
    linkSync(join(shared, 'ignore'), join(project, '.gitignore'));
    assertStops(add(), [filesIn(project), filesIn(shared)], '.gitignore (a hard link');
  });

  test('changes nothing when a link in the project ends at a file with a second name outside', (context) => {
    put(shared, 'ignore', 'shared by all my projects\n');
    mkdirSync(join(project, 'config'));
    linkSync(join(shared, 'ignore'), join(project, 'config', 'ignore'));
    if (linkFile(context, '.gitignore', join('config', 'ignore'))) {
      assertStops(add(), [filesIn(project), filesIn(shared)], '.gitignore (a hard link');
    }
  });

  test('does not take a link for a second name in the project', (context) => {
    put(shared, 'agents.md', 'shared by all my projects\n');
    linkSync(join(shared, 'agents.md'), join(project, 'AGENTS.md'));
    if (linkFile(context, 'CLAUDE.md', 'AGENTS.md')) {
      assertStops(add(), [filesIn(project), filesIn(shared)], 'AGENTS.md (a hard link');
    }
  });

  test('names a folder that points to nothing once', (context) => {
    if (linkFile(context, 'checks', 'missing')) {
      assert.equal(add().output.match(/points to nothing\)/g).length, 1);
    }
  });

  test('says when a link points to nothing', (context) => {
    if (linkFile(context, 'AGENTS.md', 'missing.md')) {
      const { status, output } = add();
      assert.equal(status, 1);
      assert.match(output, /AGENTS\.md \(a link that points to nothing\)/);
    }
  });

  test('finds a write-protected file before anything is written', { skip: process.getuid?.() === 0 }, () => {
    put(project, '.gitignore', 'mine\n');
    chmodSync(join(project, '.gitignore'), 0o444);
    const before = [filesIn(project), filesIn(shared)];
    const result = add();
    chmodSync(join(project, '.gitignore'), 0o644);
    assertStops(result, before, '.gitignore (write-protected)');
    assert.doesNotMatch(result.output, /An arrow/);
  });
});

describe('after the checks are added', () => {
  test('an update changes nothing outside the project', () => {
    put(shared, 'checks/settings.json', '{}');
    put(shared, 'checks/check.mjs', 'shared');
    linkFolder('checks', join(shared, 'checks'));
    assertStops(update(), [filesIn(project), filesIn(shared)], 'checks ->');
  });

  test('a check writes no log through a link', () => {
    assert.equal(add().status, 0);
    put(shared, 'logs/.gitignore', 'shared');
    linkFolder('.checks', join(shared, 'logs'));
    const before = filesIn(shared);
    const { output } = run(join('checks', 'check.mjs'), '--fast');
    assert.match(output, /The log could not be saved[\s\S]*\.checks \(leads out of the project\)/);
    assert.deepEqual(filesIn(shared), before);
  });

  test('a single git hook that is shared is not changed', (context) => {
    assert.equal(add().status, 0);
    put(shared, 'pre-commit', '#!/bin/sh\n: NoSlop\n');
    if (linkFile(context, join('.git', 'hooks', 'pre-commit'), join(shared, 'pre-commit'))) {
      assert.equal(run(join('checks', 'hooks', 'turn-on.mjs'), '--replace').status, 1);
      assert.equal(readFileSync(join(shared, 'pre-commit'), 'utf8'), '#!/bin/sh\n: NoSlop\n');
    }
  });

  test('git hooks are not written into a folder that other projects use', () => {
    assert.equal(add().status, 0);
    mkdirSync(join(shared, 'hooks'));
    rmSync(join(project, '.git', 'hooks'), { recursive: true, force: true });
    linkFolder(join('.git', 'hooks'), join(shared, 'hooks'));
    for (const args of [[], ['--replace']]) {
      const { status, output } = run(join('checks', 'hooks', 'turn-on.mjs'), ...args);
      assert.equal(status, 1);
      assert.match(output, /hooks[\s\S]*outside/);
      assert.deepEqual(readdirSync(join(shared, 'hooks')), []);
    }
  });
});
