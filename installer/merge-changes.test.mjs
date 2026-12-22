import assert from 'node:assert/strict';
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { runInstaller } from './install.mjs';

const REPOSITORY_ROOT = fileURLToPath(new URL('..', import.meta.url));
const SKILL = 'skills/tdd/SKILL.md';
const SCRIPT = 'skills/tdd/run.mjs';
const ORIGINALS = 'noslop-originals.json.gz';
const FIRST = ['# Test first', '', 'Write a test.', '', 'Write the code.', '', 'Clean up.', ''].join('\n');
const SECOND = FIRST.replace('Clean up.', 'Clean up, then commit.');

let noslop;
let project;

const release = (file, text) => {
  mkdirSync(dirname(join(noslop, file)), { recursive: true });
  writeFileSync(join(noslop, file), text);
};
const pathOf = (file) => join(project, '.claude', file);
const read = (file) => readFileSync(pathOf(file), 'utf8');
const change = (file, from, to) => writeFileSync(pathOf(file), read(file).replace(from, to));
const install = (...options) => {
  const output = [];
  runInstaller({ argv: ['claude', ...options], currentFolder: project, repositoryRoot: noslop, log: (line) => output.push(line) });
  return output.join('\n');
};

beforeEach(() => {
  noslop = mkdtempSync(join(tmpdir(), 'noslop-release-'));
  project = mkdtempSync(join(tmpdir(), 'noslop-merge-'));
  ['agents', 'docs', 'claude'].forEach((part) => cpSync(join(REPOSITORY_ROOT, part), join(noslop, part), { recursive: true }));
  release(SKILL, FIRST);
  release(SCRIPT, 'one\n');
  install();
});

afterEach(() => [noslop, project].forEach((folder) => rmSync(folder, { recursive: true, force: true })));

describe('a skill that the user has changed', () => {
  test('gets the update and keeps the change, also the next time', () => {
    change(SKILL, 'Write a test.', 'Write a test. Always in Swedish: å ä ö.');
    release(SKILL, SECOND);
    assert.match(install(), /merged with your changes: \.claude\/skills\/tdd\/SKILL\.md/);
    assert.match(read(SKILL), /Swedish: å ä ö[\s\S]*then commit/);
    release(SKILL, SECOND.replace('# Test first', '# Always test first'));
    install();
    assert.match(read(SKILL), /# Always test first[\s\S]*Swedish: å ä ö[\s\S]*then commit/);
    assert.ok(!existsSync(join(project, '.noslop-backup')));
  });

  test('is left alone without a question when NoSlop has nothing new for it', () => {
    change(SKILL, 'Write a test.', 'My rule.');
    change(SCRIPT, 'one', 'mine');
    assert.doesNotMatch(install(), /merged|kept/);
    install('--replace');
    assert.deepEqual([read(SKILL).includes('My rule.'), read(SCRIPT)], [true, 'mine\n']);
  });

  test('stops the update when both changed the same line, and is not touched', () => {
    change(SKILL, 'Clean up.', 'Clean up my way.');
    const mine = read(SKILL);
    release(SKILL, SECOND);
    assert.throws(() => install(), /\.claude\/skills\/tdd \(changed after NoSlop installed it\)/);
    assert.equal(read(SKILL), mine);
    install('--keep-mine');
    assert.equal(read(SKILL), mine);
  });

  test('keeps its Windows line endings', () => {
    writeFileSync(pathOf(SKILL), FIRST.replace('Write a test.', 'My rule.').replaceAll('\n', '\r\n'));
    release(SKILL, SECOND);
    install();
    assert.equal(read(SKILL), SECOND.replace('Write a test.', 'My rule.').replaceAll('\n', '\r\n'));
  });

  test('is not merged when the user has chosen to keep it as it is', () => {
    change(SKILL, 'Clean up.', 'Clean up my way.');
    release(SKILL, SECOND);
    install('--keep-mine');
    const mine = read(SKILL);
    release(SKILL, FIRST.replace('# Test first', '# Always test first'));
    assert.match(install(), /kept yours: \.claude\/skills\/tdd/);
    assert.equal(read(SKILL), mine);
  });
});

test('a changed program is never merged, because the result could break', () => {
  change(SCRIPT, 'one', 'mine');
  release(SCRIPT, 'one\ntwo\n');
  assert.throws(() => install(), /changed after NoSlop installed it/);
});

test('a text that is not UTF-8 is not touched, because its letters would be lost', () => {
  const mine = Buffer.from(FIRST.replace('Write a test.', 'Räksmörgås.'), 'latin1');
  writeFileSync(pathOf(SKILL), mine);
  release(SKILL, SECOND);
  assert.throws(() => install(), /changed after NoSlop installed it/);
  assert.deepEqual(readFileSync(pathOf(SKILL)), mine);
});

test('--replace replaces what cannot be merged, and still merges the rest', () => {
  change(SKILL, 'Write a test.', 'My rule.');
  change(SCRIPT, 'one', 'mine');
  release(SKILL, SECOND);
  release(SCRIPT, 'two\n');
  assert.match(install('--replace'), /copied to \.noslop-backup/);
  assert.equal(read(SCRIPT), 'two\n');
  assert.match(read(SKILL), /My rule[\s\S]*then commit/);
});

describe('without the right originals the update asks, as before', () => {
  for (const [name, content] of [['broken', 'broken'], ['empty', gzipSync('null')]]) {
    test(name, () => {
      change(SKILL, 'Write a test.', 'My rule.');
      release(SKILL, SECOND);
      writeFileSync(pathOf(ORIGINALS), content);
      assert.throws(() => install(), /changed after NoSlop installed it/);
    });
  }

  test('from an earlier version', () => {
    copyFileSync(pathOf(ORIGINALS), pathOf('earlier'));
    release(SKILL, SECOND);
    install();
    copyFileSync(pathOf('earlier'), pathOf(ORIGINALS));
    change(SKILL, 'Write a test.', 'My rule.');
    release(SKILL, FIRST);
    assert.throws(() => install(), /changed after NoSlop installed it/);
  });
});

test('git is never started from the project folder, where anyone can put a program with that name', { skip: process.platform !== 'win32' }, () => {
  copyFileSync(process.execPath, join(project, 'git.exe'));
  change(SKILL, 'Write a test.', 'My rule.');
  release(SKILL, SECOND);
  const before = process.cwd();
  const { NoDefaultCurrentDirectoryInExePath: setting } = process.env;
  delete process.env.NoDefaultCurrentDirectoryInExePath;
  process.chdir(project);
  try {
    assert.match(install(), /merged with your changes/);
  } finally {
    process.chdir(before);
    Object.assign(process.env, setting === undefined ? {} : { NoDefaultCurrentDirectoryInExePath: setting });
  }
});
