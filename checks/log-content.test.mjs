import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { assertGreen, FAKE_TOKEN, GOOD_CHANGE, sampleProject } from './sample-change.mjs';

const LATEST = '.checks/latest.html';
const greenList = (project) => project.read(LATEST).split('<h2>Green branches</h2>')[1]?.split('</ul>')[0] ?? '';

let project;

beforeEach(() => {
  project = sampleProject();
});

afterEach(() => project.remove());

describe('green branches', () => {
  test('a branch with a secret in its history is not listed', () => {
    project.commit('Add double', GOOD_CHANGE);
    assertGreen(project.check());
    assert.match(greenList(project), /feature/);
    project.commit('Add a key', { 'src/key.js': `export const token = "${FAKE_TOKEN}";\n` });
    rmSync(join(project.folder, 'src', 'key.js'));
    project.commit('Remove it');
    project.check('--fast');
    assert.equal(greenList(project), '');
  });

  test('a stack of three names the nearest branch', () => {
    for (const name of ['one', 'two', 'three']) {
      project.git('switch', '--quiet', '--create', name);
      project.commit(name, { ...GOOD_CHANGE, [`${name}.md`]: `# ${name}\n` });
      assertGreen(project.check());
    }
    const list = greenList(project);
    assert.match(list, /three \(\w{7}\) builds on two/);
    assert.match(list, /two \(\w{7}\) builds on one/);
    assert.match(list, /one \(\w{7}\)<\/li>/);
  });
});

describe('secrets in free text', () => {
  test('a decision with a secret is refused', () => {
    const result = project.check('--decision', `Used token "${FAKE_TOKEN}"`);
    assert.notEqual(result.status, 0);
    assert.ok(!result.output.includes(FAKE_TOKEN));
    assert.ok(!project.read('.git/config').includes(FAKE_TOKEN));
  });

  test('a secret in a title, a reason or test output is hidden everywhere', () => {
    project.write({ 'say.cjs': "console.log('token = ' + process.env.DEMO_TOKEN); console.log('the rest is here');\n" });
    project.changeSettings({ tests: { all: 'node say.cjs', file: ['node', '--test'] } });
    project.commit(`Use token ${FAKE_TOKEN}`, { 'src/double.js': GOOD_CHANGE['src/double.js'] });
    const result = project.checkWith({ DEMO_TOKEN: FAKE_TOKEN }, '--no-new-test', `token ${FAKE_TOKEN}`);
    assertGreen(result);
    const receipts = project.files('.git/noslop/receipts').map((file) => project.read(file));
    const runs = project.files('.checks/runs').map((file) => project.read(file));
    assert.ok(receipts.length > 0 && runs.length > 0);
    for (const text of [result.output, project.read(LATEST), project.read('.checks/latest.log'), ...receipts, ...runs]) {
      assert.ok(!text.includes(FAKE_TOKEN));
    }
    assert.match(project.read(LATEST), /the rest is here/);
  });
});

describe('the search for secrets in free text', () => {
  test('a text that looks like the start of a key breaks nothing', () => {
    const name = ['-----BEGIN', 'PRIVATE KEY-----'].join(' ');
    project.changeSettings({ tests: { all: 'node --test test/double.test.js', file: ['node', '--test'] } });
    project.commit('Add double', { ...GOOD_CHANGE, 'test/double.test.js': GOOD_CHANGE['test/double.test.js'].replace('"doubles"', JSON.stringify(`reads ${name}`)) });
    assertGreen(project.check());
    assert.match(project.read(LATEST), /Ready to push/);
  });

  test('a key is hidden also where only its last lines are shown', () => {
    const print = "const { privateKey } = require('crypto').generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });\nrequire('fs').writeFileSync(process.env.KEY, privateKey);\nconsole.log(privateKey + 'a line after the key\\n'.repeat(20));\nprocess.exit(1);\n";
    const key = join(project.temporary, 'key.txt');
    project.write({ 'print.cjs': print });
    project.changeSettings({ tests: { all: 'node print.cjs', file: ['node', '--test'] } });
    project.commit('Add double', GOOD_CHANGE);
    const result = project.checkWith({ KEY: key });
    assert.equal(result.status, 1);
    const keyLines = readFileSync(key, 'utf8').split('\n').filter((line) => line.length === 64);
    assert.ok(keyLines.length > 20);
    for (const text of [result.output, project.read(LATEST), project.read('.checks/latest.log'), ...project.files('.checks/runs').map((file) => project.read(file))]) {
      assert.ok(!keyLines.some((line) => text.includes(line)));
      assert.match(text, /a line after the key/);
    }
  });

  test('a secret in the title is hidden while the check runs and when it cannot finish', () => {
    const seen = join(project.temporary, 'seen.html');
    project.write({ 'keep.cjs': "require('fs').copyFileSync(process.env.PAGE, process.env.SEEN);\n" });
    project.changeSettings({ tests: { all: 'node keep.cjs', file: ['node', '--test'] } });
    project.commit(`Use token ${FAKE_TOKEN}`, GOOD_CHANGE);
    assertGreen(project.checkWith({ PAGE: join(project.folder, LATEST), SEEN: seen }));
    const during = readFileSync(seen, 'utf8');
    assert.match(during, /Checks are running/);
    assert.ok(!during.includes(FAKE_TOKEN));
    project.changeSettings({ base: 'origin/trunk' });
    project.commit(`Use token ${FAKE_TOKEN}`);
    assert.notEqual(project.check().status, 0);
    for (const file of [LATEST, '.checks/latest.log', ...project.files('.checks/runs')]) {
      assert.ok(!project.read(file).includes(FAKE_TOKEN), file);
    }
  });

  test('a decision is refused when the search cannot run', () => {
    rmSync(join(project.folder, 'gitleaks.toml'));
    project.commit('Remove the settings');
    assert.notEqual(project.check('--decision', `Used token "${FAKE_TOKEN}"`).status, 0);
    assert.ok(!project.read('.git/config').includes(FAKE_TOKEN));
  });
});

describe('decisions belong to one branch', () => {
  test('a new branch with an old name starts without decisions', () => {
    project.check('--decision', 'Kept the old name');
    project.git('switch', '--quiet', 'main');
    project.git('branch', '--quiet', '-D', 'feature');
    project.git('switch', '--quiet', '--create', 'feature');
    project.check('--fast');
    assert.doesNotMatch(project.read(LATEST), /Kept the old name/);
  });

  test('any branch name and any text works', () => {
    project.git('switch', '--quiet', '--create', '功能'.repeat(20));
    assertGreen(project.check('--decision=--unset "quoted"\nand a second line'));
    project.check('--fast');
    assert.match(project.read(LATEST), /--unset &quot;quoted&quot;\nand a second line/);
  });

  test('without a branch the user is told to make one', () => {
    project.git('switch', '--quiet', '--detach');
    const result = project.check('--decision', 'Kept it');
    assert.notEqual(result.status, 0);
    assert.match(result.output, /branch/);
  });
});

describe('a test that fails early in a long output', () => {
  test('is named in the advice', () => {
    project.write({ 'long.cjs': "console.log('\\x1b[31mnot ok 1 - adds two numbers\\x1b[0m'); console.log('a line\\n'.repeat(100)); process.exit(1);\n" });
    project.changeSettings({ tests: { all: 'node long.cjs', file: ['node', '--test'] } });
    project.commit('Add double', GOOD_CHANGE);
    const { status, output } = project.check();
    assert.equal(status, 1);
    assert.match(output, /Lines that look like failures:\s+\S*not ok 1 - adds two numbers/);
  });

  test('a test file in the checks folder is not called a setting', () => {
    project.commit('Add a test', { 'checks/own.test.mjs': GOOD_CHANGE['test/double.test.js'], ...GOOD_CHANGE });
    const { output } = project.check();
    assert.doesNotMatch(output, /own\.test\.mjs: the settings/);
  });
});
