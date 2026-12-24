import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { assertGreen, assertRed, GOOD_CHANGE, sampleProject } from './sample-change.mjs';

const TEXT = "Add double\n\n## What's new\n\n- Doubles a number.\n\n## Why\n\nPeople asked for it.";
const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const NO_GH = { NOSLOP_GH: '["no-such-program"]' };

let project;

beforeEach(() => {
  project = sampleProject();
  project.git('switch', '--quiet', 'main');
  project.changeSettings({ base: 'origin/main', screenshots: true });
  project.commit('Settings');
  project.addRemote();
  project.commit('Settings again');
  project.git('push', '--quiet', 'origin', 'main');
  project.pretendRemoteIsOnGitHub();
  project.git('switch', '--quiet', '-C', 'feature', 'main');
  project.commit(TEXT, GOOD_CHANGE);
});

afterEach(() => project.remove());

const openPr = (args = [], variables = NO_GH) =>
  project.start(process.execPath, [join('checks', 'pr.mjs'), ...args], { variables });
const onRemote = (ref) => project.git('ls-remote', 'origin', ref).split('\t')[0];
const linkIn = (output) => new URL(/https:\S+/.exec(output)[0]);

function savePixel(name) {
  const path = join(project.temporary, name);
  project.write({ [`../${project.temporary.split(/[\\/]/).at(-1)}/${name}`]: Buffer.from(PIXEL, 'base64') });
  return path;
}

describe('without gh', () => {
  test('nothing is pushed before the check is green, and then the user gets a filled-in link', () => {
    assertRed(openPr(), /until it is green/);
    assert.equal(onRemote('refs/heads/feature'), '');
    assertGreen(project.check());
    const result = openPr();
    assertGreen(result);
    assert.equal(onRemote('refs/heads/feature'), project.git('rev-parse', 'feature'));
    const link = linkIn(result.output);
    assert.equal(link.pathname, '/someone/project/compare/main...feature');
    assert.equal(link.searchParams.get('title'), 'Add double');
    assert.match(link.searchParams.get('body'), /People asked for it\.\n\n## Tests run\n\n- Biome: passed/);
  });

  test('a visible change needs images, and they end up outside every branch', () => {
    project.commit('Style', { 'page.css': 'body { margin: 0; }\n' });
    assertGreen(project.check());
    assertRed(openPr(), /page\.css[\s\S]*needs images/);
    const image = savePixel('home.png');
    const result = openPr(['--screenshot', `Home | new | ${image}`]);
    assertGreen(result);
    const commit = onRemote('refs/noslop/screenshots/feature');
    assert.ok(
      linkIn(result.output)
        .searchParams.get('body')
        .includes(`| Home | New screen | ![after](../blob/${commit}/1-after.png?raw=true) |`),
    );
    assertGreen(openPr(['--screenshot', `Home | ${image} | ${image}`]));
    assert.equal(project.git('rev-parse', `${onRemote('refs/noslop/screenshots/feature')}^1`), commit);
    assert.equal(project.git('branch', '--all', '--list', '*screenshots*'), '');
  });

  test('a reason is shown when there are no images', () => {
    project.commit('Style', { 'page.css': 'body { margin: 0; }\n' });
    assertGreen(project.check());
    const result = openPr(['--no-screenshot', 'Chrome is not installed']);
    assert.match(linkIn(result.output).searchParams.get('body'), /No screenshot: Chrome is not installed/);
  });
});

test('with gh the pull request is made once, and updated after that', () => {
  const log = join(project.temporary, 'gh.txt');
  const script = join(project.temporary, 'gh.mjs');
  project.write({
    [`../${project.temporary.split(/[\\/]/).at(-1)}/gh.mjs`]: `import { appendFileSync, existsSync, readFileSync } from 'node:fs';\nconst args = process.argv.slice(2);\nconst isMade = existsSync(${JSON.stringify(log)}) && readFileSync(${JSON.stringify(log)}, 'utf8').includes('pr create');\nappendFileSync(${JSON.stringify(log)}, args.join(' ') + '\\n');\nif (args[1] === 'list') { if (isMade) { console.log('https://github.com/someone/project/pull/7'); } }\nif (args[1] === 'create') { console.log('https://github.com/someone/project/pull/7'); }\n`,
  });
  const variables = { NOSLOP_GH: JSON.stringify([process.execPath, script]) };
  assertGreen(project.check());
  for (const expected of [
    /pr create --repo someone\/project --base main --head feature --title Add double/,
    /pr edit https:\/\/github\.com\/someone\/project\/pull\/7 --base main/,
  ]) {
    const result = openPr([], variables);
    assertGreen(result);
    assert.match(result.output, /pull\/7/);
    assert.match(readFileSync(log, 'utf8'), expected);
  }
  assert.doesNotMatch(readFileSync(log, 'utf8'), /merge/);
});
