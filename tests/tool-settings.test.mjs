import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { CLEAN_FILES, STOPPED, WARNED } from './examples.mjs';
import { runTool } from '../skills/noslop-setup/templates/shared/checks/tools.mjs';
import { TOOL_NAMES } from '../skills/noslop-setup/templates/shared/checks/settings.mjs';
import { copyTemplates, linkInstalledTools, REPOSITORY_ROOT, TEMPLATES, unlinkInstalledTools } from './templates.mjs';

const AGENT_FOLDERS = ['.claude', '.agents', '.cursor', '.grok', '.opencode'];
let project;
let findings;

const ofFile = (file) => findings.filter((finding) => finding.file === file);
const describeAll = (list) => list.map(({ rule, message }) => `${rule}: ${message}`).join('\n');

function writeExamples() {
  for (const [file, code] of [...STOPPED, ...WARNED]
    .map((example) => [example.file, example.code])
    .concat(Object.entries(CLEAN_FILES))) {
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

before(async () => {
  project = mkdtempSync(join(tmpdir(), 'noslop-settings-'));
  copyTemplates(project);
  linkInstalledTools(project);
  writeExamples();
  const results = await Promise.all(TOOL_NAMES.map((tool) => runTool(tool, project)));
  assert.deepEqual(results.map(({ problem }) => problem).filter(Boolean), []);
  findings = results.flatMap((result, index) =>
    result.findings.map((finding) => ({ ...finding, tool: TOOL_NAMES[index] })),
  );
});

after(() => {
  unlinkInstalledTools(project);
  rmSync(project, { recursive: true, force: true });
});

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
      assert.deepEqual(
        ofFile(file).filter((finding) => finding.stops),
        [],
      );
      assert.ok(
        ofFile(file).some((finding) => finding.rule.includes(rule)),
        `expected a warning from ${rule}`,
      );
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
  const { devDependencies, scripts } = JSON.parse(readFileSync(join(REPOSITORY_ROOT, 'package.json'), 'utf8'));
  const pinned = JSON.parse(readFileSync(join(TEMPLATES, 'versions.json'), 'utf8'));
  for (const [name, version] of Object.entries(pinned.npm)) {
    assert.equal(devDependencies[name], version, name);
  }
  assert.ok(scripts['setup:ruff'].endsWith(`ruff==${pinned.python.ruff}`), 'ruff');
});

test('says so when TypeScript cannot check the project', async () => {
  const empty = mkdtempSync(join(tmpdir(), 'noslop-empty-'));
  try {
    copyTemplates(empty);
    linkInstalledTools(empty);
    assert.match((await runTool('typescript', empty)).problem, /could not check the project/);
  } finally {
    unlinkInstalledTools(empty);
    rmSync(empty, { recursive: true, force: true });
  }
});

test('the tools are found also where there is no git repository', () => {
  const folder = mkdtempSync(join(tmpdir(), 'noslop-no-git-'));
  const places = pathToFileURL(join(TEMPLATES, 'shared', 'checks', 'tool-places.mjs')).href;
  const code = `import { packageFolder } from ${JSON.stringify(places)}; console.log(packageFolder(${JSON.stringify(REPOSITORY_ROOT)}, '@biomejs/biome'));`;
  try {
    const { status, stdout, stderr } = spawnSync(process.execPath, ['--input-type=module', '--eval', code], {
      cwd: folder,
      encoding: 'utf8',
    });
    assert.equal(status, 0, stderr);
    assert.match(stdout, /biome/);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
