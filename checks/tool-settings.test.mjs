import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { CLEAN_FILES, STOPPED, WARNED } from './examples.mjs';
import { astGrep, biome, copyTemplates, gitleaks, pyright, ruff, ruffVersion, SETUP_RUFF, TEMPLATES, typescript, VERSIONS } from './tools.mjs';

const AGENT_FOLDERS = ['.claude', '.agents', '.cursor', '.grok', '.opencode'];
let project;
let findings;

const ofFile = (file) => findings.filter((finding) => finding.file === file);
const describeAll = (list) => list.map(({ rule, message }) => `${rule}: ${message}`).join('\n');

function writeExamples() {
  for (const [file, code] of [...STOPPED, ...WARNED].map((example) => [example.file, example.code]).concat(Object.entries(CLEAN_FILES))) {
    mkdirSync(dirname(join(project, file)), { recursive: true });
    writeFileSync(join(project, file), code);
  }
  for (const folder of AGENT_FOLDERS) {
    for (const { file, code } of STOPPED.filter((example) => example.tool !== 'gitleaks')) {
      const copy = join(project, folder, 'skills', 'example', file);
      mkdirSync(dirname(copy), { recursive: true });
      writeFileSync(copy, code);
    }
  }
}

before(() => {
  project = mkdtempSync(join(tmpdir(), 'noslop-settings-'));
  copyTemplates(project);
  writeExamples();
  findings = Object.entries({ biome, astGrep, typescript, pyright, ruff, gitleaks }).flatMap(([tool, check]) => check(project).map((finding) => ({ ...finding, tool })));
});

after(() => rmSync(project, { recursive: true, force: true }));

describe('stops', () => {
  for (const { name, file, tool, rule, says } of STOPPED) {
    test(name, () => {
      const hit = ofFile(file).find((finding) => finding.tool === tool && finding.stops && finding.rule.includes(rule));
      assert.ok(hit, `expected ${tool} to stop ${file} with ${rule}, got:\n${describeAll(ofFile(file))}`);
      if (says) {
        assert.match(hit.message, says);
      }
    });
  }
});

describe('warns without stopping', () => {
  for (const { name, file, rule } of WARNED) {
    test(name, () => {
      assert.deepEqual(ofFile(file).filter((finding) => finding.stops), []);
      assert.ok(ofFile(file).some((finding) => finding.rule.includes(rule)), `expected a warning from ${rule}`);
    });
  }
});

describe('lets clean code through', () => {
  for (const file of Object.keys(CLEAN_FILES)) {
    test(file, () => assert.equal(describeAll(ofFile(file)), ''));
  }
});

test('never checks the folders where the skills are installed', () => {
  const inAgentFolders = findings.filter(({ file }) => AGENT_FOLDERS.some((folder) => file.startsWith(`${folder}/`)));
  assert.equal(describeAll(inAgentFolders), '');
});

test('pins the same versions as the ones tested here', () => {
  const pinned = JSON.parse(readFileSync(join(TEMPLATES, 'versions.json'), 'utf8'));
  for (const [name, version] of Object.entries(pinned.npm)) {
    assert.equal(VERSIONS[name], version, name);
  }
  assert.ok(SETUP_RUFF.endsWith(`ruff==${pinned.python.ruff}`), 'ruff');
  assert.equal(ruffVersion(), `ruff ${pinned.python.ruff}`);
});

test('says so when TypeScript cannot check the project', () => {
  const empty = mkdtempSync(join(tmpdir(), 'noslop-empty-'));
  try {
    copyTemplates(empty);
    assert.throws(() => typescript(empty), /could not check the project/);
  } finally {
    rmSync(empty, { recursive: true, force: true });
  }
});
