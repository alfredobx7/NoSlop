import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { assertGreen, GOOD_CHANGE, sampleProject } from './sample-change.mjs';

const LATEST = '.checks/latest.html';

let project;

beforeEach(() => {
  project = sampleProject();
});

afterEach(() => project.remove());

describe('trouble with the log never changes the result', () => {
  for (const name of ['latest.html', 'latest.log', 'runs']) {
    test(`${name} cannot be written`, () => {
      project.commit('Add double', GOOD_CHANGE);
      if (name === 'runs') {
        project.write({ '.checks/runs': 'a file, not a folder', '.checks/.gitignore': '*\n' });
      } else {
        mkdirSync(join(project.folder, '.checks', name), { recursive: true });
        project.write({ '.checks/.gitignore': '*\n' });
      }
      const result = project.check();
      assertGreen(result);
      assert.match(result.output, /The log could not be saved/);
      assertGreen(project.check('--verify'));
    });
  }

  test('a browser setting that cannot be read', () => {
    project.changeSettings({ openLog: true });
    project.commit('Add double', GOOD_CHANGE);
    const result = project.checkWith({ NOSLOP_BROWSER: 'firefox' });
    assertGreen(result);
    assert.match(result.output, /Open it yourself/);
  });

  test('an old run file that is not complete', () => {
    project.write({ '.checks/runs/2020-01-01T00-00-00.json': '{ "started": "2020-01-01T00:00:00Z" }' });
    project.check('--fast');
    assert.doesNotMatch(project.read(LATEST), /2020-01-01T00-00-00/);
    assert.doesNotMatch(project.read(LATEST), /undefined/);
  });
});

describe('two checks at once', () => {
  test('a full check keeps its own page while a fast check runs', () => {
    const fast =
      "require('child_process').execFileSync(process.execPath, ['checks/check.mjs', '--fast'], { cwd: process.env.PROJECT })";
    const keep =
      "const fs = require('fs'), path = require('path'), runs = path.join(process.env.PROJECT, '.checks/runs'); fs.writeFileSync(process.env.SEEN, JSON.stringify(fs.readdirSync(runs).filter((name) => name.endsWith('.html')).map((name) => fs.readFileSync(path.join(runs, name), 'utf8'))))";
    project.write({ 'during.cjs': `${fast};\n${keep};\n` });
    project.changeSettings({ tests: { all: 'node during.cjs', file: ['node', '--test'] } });
    project.commit('Add double', GOOD_CHANGE);
    const seen = join(project.temporary, 'seen.json');
    assertGreen(project.checkWith({ PROJECT: project.folder, SEEN: seen }));
    const pages = JSON.parse(readFileSync(seen, 'utf8'));
    assert.equal(pages.length, 2);
    assert.match(pages[0], /http-equiv="refresh"[\s\S]*Checks are running[\s\S]*Run it again/);
    assert.match(pages[1], /Commit check passed/);
  });
});
