import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { assertGreen, assertRed, FAKE_TOKEN, GOOD_CHANGE, sampleProject } from './sample-change.mjs';

const TEXT = "Add double\n\n## What's new\n\n- Doubles a number.\n\n## Why\n\nPeople asked for it.";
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

const TEXT_FILE = 'text.md';
const write = (content) => project.write({ [`../${project.temporary.split(/[\\/]/).at(-1)}/${TEXT_FILE}`]: content });
const withText = (...args) => openPr(['--text', join(project.temporary, TEXT_FILE), ...args]);

describe('nothing is pushed when', () => {
  afterEach(() => assert.equal(onRemote('refs/heads/feature'), ''));

  test('the text is not ready or has a secret', () => {
    assertGreen(project.check());
    write('Add double\n\nJust trust me.');
    assertRed(withText(), /"## Why" is missing/);
    write(`${TEXT}\n\ntoken = "${FAKE_TOKEN}"`);
    const secret = withText();
    assertRed(secret, /has a secret/);
    assert.ok(!secret.output.includes(FAKE_TOKEN));
    write(TEXT);
    assertRed(withText('--screenshot', `Home | new | ${join(project.temporary, TEXT_FILE)}`), /not a PNG/);
    assertRed(withText('--no-screenshot', 'Generated with Claude Code'), /AI tool/);
    assertRed(withText('--no-screenshot', '<img src="x.png">'), /HTML/);
    assertRed(withText('--base', 'nowhere'), /nowhere is not on GitHub yet/);
  });

  test('a commit names an AI tool, also when the git hooks are off', () => {
    project.commit('More\n\nCo-Authored-By: Claude <noreply@anthropic.com>', { 'README.md': '# Hi\n' });
    assertGreen(project.check());
    assertRed(openPr(), /An AI tool is named in the text or as author/);
  });

  test('the branch is main or is named after an AI tool', () => {
    project.git('switch', '--quiet', '--create', 'claude/double');
    assertGreen(project.check());
    assertRed(openPr(), /names an AI tool/);
    project.git('switch', '--quiet', 'main');
    assertRed(openPr(), /needs its own branch/);
  });
});

test('the lower branch can be updated after another one was built on it', () => {
  assertGreen(project.check());
  assertGreen(openPr());
  project.git('branch', 'second');
  project.commit('Answer the review', { 'README.md': '# Hi\n' });
  assertGreen(project.check());
  const result = openPr();
  assertGreen(result);
  assert.match(result.output, /compare\/main\.\.\.feature/);
});

test('git settings cannot send the branch to main, or a private tag along', () => {
  project.git('config', 'push.followTags', 'true');
  project.git('tag', '--annotate', '--message', 'Mine', 'private');
  project.git('config', 'push.default', 'upstream');
  project.git('branch', '--quiet', '--set-upstream-to=origin/main', 'feature');
  const main = onRemote('refs/heads/main');
  assertGreen(project.check());
  assertGreen(openPr());
  assert.equal(onRemote('refs/heads/main'), main);
  assert.equal(onRemote('refs/tags/private'), '');
  assert.equal(onRemote('refs/heads/feature'), project.git('rev-parse', 'feature'));
});

test('a branch that builds on another one names it and its part, also without a receipt for the lower one', () => {
  project.git('switch', '--quiet', '--create', 'second');
  project.commit(TEXT.replace('Add double', 'Explain'), { 'README.md': '# Hi\n' });
  assertGreen(project.check());
  assertRed(openPr(), /--base feature/);
  assertRed(openPr(['--base', 'main']), /first commit is also on feature/);
  project.git('push', '--quiet', 'origin', 'feature');
  assertRed(openPr(['--base', 'feature']), /\[feature 2\/3\]/);
  write(TEXT.replace('Add double', '[maths 2/2] Explain'));
  assert.match(withText('--base', 'feature').output, /compare\/feature\.\.\.second/);
  project.git('push', '--quiet', 'origin', '--delete', 'feature');
  const afterMerge = openPr().output;
  assert.match(afterMerge, /compare\/main\.\.\.second/);
  assert.match(decodeURIComponent(afterMerge.replaceAll('+', ' ')), /title=\[maths 2\/2\] Explain/);
});

describe('screenshots', () => {
  const take = (browsers, ...args) =>
    project.start(process.execPath, [join('checks', 'screenshot.mjs'), ...args], {
      variables: { NOSLOP_SCREENSHOT_BROWSERS: JSON.stringify(browsers) },
    });

  test('a browser that fails is named, and no file is left', () => {
    const image = join(project.temporary, 'out.png');
    const result = take(['no-such-browser', process.execPath], 'README.md', image);
    assertRed(result, /No screenshot: no-such-browser: [\s\S]*exit code/);
    assert.ok(!existsSync(image));
  });

  test('a browser that never finishes is stopped, together with what it started', () => {
    const slow = join(project.temporary, 'slow.cjs');
    const stay = "require('net').createServer().listen(0)";
    project.write({
      [`../${project.temporary.split(/[\\/]/).at(-1)}/slow.cjs`]: `require('child_process').spawn(process.execPath, ['-e', ${JSON.stringify(stay)}], { stdio: 'inherit' });\n${stay};\n`,
    });
    const started = performance.now();
    const result = project.start(process.execPath, [join('checks', 'screenshot.mjs'), '--test'], {
      variables: {
        NOSLOP_SCREENSHOT_BROWSERS: JSON.stringify([[process.execPath, slow]]),
        NOSLOP_SCREENSHOT_SECONDS: '3',
      },
    });
    assertRed(result, /did not finish in 3 seconds/);
    assert.ok(performance.now() - started < 25_000);
  });

  test('no browser at all is said plainly', () => {
    assertRed(take([], '--test'), /Chrome and Edge are not installed/);
  });
});
