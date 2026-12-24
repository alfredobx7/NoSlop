import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { TEMPLATES } from './templates.mjs';

const CHECKSUM = 'b9e382d41332d19b7e2a26436a06cfdc000d47b9fd46a7f26a435dd3d8573ddb';
const listWith = (value) => `{\n  "files": {\n    "skills/checks/secrets.mjs": "${value}"\n  }\n}\n`;

let project;

beforeEach(() => {
  project = mkdtempSync(join(tmpdir(), 'noslop-list-'));
});

afterEach(() => rmSync(project, { recursive: true, force: true }));

function secretsIn(file, text) {
  mkdirSync(dirname(join(project, file)), { recursive: true });
  writeFileSync(join(project, file), text);
  const { stdout, stderr } = spawnSync(
    'gitleaks',
    [
      'dir',
      '.',
      '--config',
      join(TEMPLATES, 'shared', 'gitleaks.toml'),
      '--no-banner',
      '--report-format',
      'json',
      '--report-path',
      '-',
    ],
    { cwd: project, encoding: 'utf8' },
  );
  assert.doesNotMatch(stderr, /\b(ERR|FTL)\b/);
  rmSync(join(project, file));
  return JSON.parse(stdout).length;
}

test('checksums in the list of installed files are not secrets', () => {
  for (const folder of ['.claude', '.agents', '.cursor', '.grok', '.opencode']) {
    assert.equal(secretsIn(`${folder}/noslop-files.json`, listWith(CHECKSUM)), 0, folder);
  }
});

test('a key is still found in that list, and a checksum in every other file', () => {
  const random = 'x7Kq2LmN9pRs4TvW8yZa1BcD3eFg5HjK6nPq';
  for (const key of [`ghp${'_'}${random}`, random]) {
    assert.ok(secretsIn('.claude/noslop-files.json', listWith(key)) > 0, key.slice(0, 4));
  }
  assert.ok(secretsIn('src/noslop-files.json', listWith(CHECKSUM)) > 0);
  assert.ok(secretsIn('.claude/other.json', listWith(CHECKSUM)) > 0);
});
