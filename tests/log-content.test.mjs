import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { assertGreen, FAKE_TOKEN, GOOD_CHANGE, HOLLOW_TEST, sampleProject } from './sample-change.mjs';

const LATEST = '.checks/latest.html';
const branchText = (project, name) =>
  [
    ...project
      .read(LATEST)
      .split('</nav>')[0]
      .matchAll(/<a href[\s\S]*?<\/a>/g),
  ]
    .map(([link]) => link)
    .find((link) => [`<small>${name}<`, `<small>${name},`].some((start) => link.includes(start)))
    ?.replace(/<[^>]+>/g, ' ') ?? '';

let project;

beforeEach(() => {
  project = sampleProject();
});

afterEach(() => project.remove());

describe('the branch list', () => {
  test('a branch with new commits is not shown as passed', () => {
    project.commit('Add double', GOOD_CHANGE);
    assertGreen(project.check());
    assert.match(branchText(project, 'feature'), /Passed, \d{4}-/);
    project.commit('Add a key', { 'src/key.js': `export const token = "${FAKE_TOKEN}";\n` });
    rmSync(join(project.folder, 'src', 'key.js'));
    project.commit('Remove it');
    project.check('--fast');
    assert.match(branchText(project, 'feature'), /New commits since the check/);
    assert.doesNotMatch(branchText(project, 'feature'), /Passed/);
  });

  test('a branch is not shown as passed while another one is checked, or when it is deleted', () => {
    project.commit('Add double', GOOD_CHANGE);
    assertGreen(project.check());
    project.commit('More', { 'README.md': '# Hi\n' });
    project.git('switch', '--quiet', '--create', 'second', 'main');
    const seen = join(project.temporary, 'seen.html');
    project.changeSettings({
      tests: {
        all: `node -e "require('fs').copyFileSync(process.env.PAGE, process.env.SEEN)"`,
        file: ['node', '--test'],
      },
    });
    project.commit('Second');
    assertGreen(project.checkWith({ PAGE: join(project.folder, LATEST), SEEN: seen }));
    assert.match(
      readFileSync(seen, 'utf8').split('</nav>')[0],
      /<small>feature<\/small><small>New commits since the check/,
    );
    project.git('branch', '--quiet', '-D', 'feature');
    project.check('--fast');
    assert.match(branchText(project, 'feature'), /Branch deleted/);
    project.changeSettings({ base: 'origin/trunk' });
    project.commit('Broken base');
    project.check();
    assert.match(branchText(project, 'feature'), /Branch deleted/);
  });

  test('a stack of three names the nearest branch', () => {
    for (const name of ['one', 'two', 'three']) {
      project.git('switch', '--quiet', '--create', name);
      project.commit(`Part ${name}`, { ...GOOD_CHANGE, [`${name}.md`]: `# ${name}\n` });
      assertGreen(project.check());
    }
    assert.match(branchText(project, 'three'), /Part three[\s\S]*builds on two/);
    assert.match(branchText(project, 'two'), /builds on one/);
    assert.doesNotMatch(branchText(project, 'one'), /builds on/);
  });
});

describe('what a check looked at', () => {
  const page = () => project.read(LATEST);

  test('every file, the tools that read it, and what each test contains', () => {
    project.commit('Add double', { ...GOOD_CHANGE, 'notes.txt': 'Hi\n' });
    assertGreen(project.check());
    assert.match(
      page(),
      /added<\/span><span class="name code">src\/double\.js<\/span><span class="side">Biome, ast-grep, gitleaks</,
    );
    assert.match(page(), /notes\.txt<\/span><span class="side">gitleaks</);
    const tests = page().split('id="tests"')[1];
    assert.match(
      tests,
      /test\/double\.test\.js<\/span><span class="side">Fails without the change<[\s\S]*<li>doubles<\/li>[\s\S]*assert\.equal\(double\(2\), 4\)/,
    );
    assert.match(tests, /From before[\s\S]*test\/add\.test\.js/);
  });

  test('a test that proves nothing says why', () => {
    project.commit('Hollow', { ...GOOD_CHANGE, 'test/double.test.js': HOLLOW_TEST });
    project.check();
    assert.match(
      page().split('id="tests"')[1],
      /Proves nothing<[\s\S]*Why it proves nothing[\s\S]*passes without the change/,
    );
  });

  test('says when the tests did not run', () => {
    project.commit('Add double', { ...GOOD_CHANGE, 'src/double.js': `// twice\n${GOOD_CHANGE['src/double.js']}` });
    project.check();
    const tests = page().split('id="tests"')[1];
    assert.match(tests, /The tests did not run, because an earlier check stopped/);
    assert.doesNotMatch(tests, /test files that ran|also run on the old code/);
  });

  test('does not say that a test also ran on the old code when the tests failed', () => {
    project.commit('Add double', {
      ...GOOD_CHANGE,
      'test/double.test.js': GOOD_CHANGE['test/double.test.js'].replace('4', '5'),
    });
    project.check();
    assert.match(page(), /test files that ran/);
    assert.doesNotMatch(page(), /also run on the old code/);
  });

  test('a private key in a long test is hidden, also where the test is cut', () => {
    const { privateKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' },
    });
    const filler = 'export const filler = 1;\n';
    const start =
      filler.replace('filler', 'a0') +
      Array.from({ length: 2360 }, (_, index) => `const a${index + 1} = 1;\n`).join('');
    const long = `${start.slice(0, 59_200)}\nconst key = \`${privateKey}\`;\nconsole.log(key.length);\n${GOOD_CHANGE['test/double.test.js'].replaceAll('import', '\nimport')}`;
    project.commit('Add double', { ...GOOD_CHANGE, 'test/double.test.js': long });
    project.check();
    const lines = privateKey.split('\n').filter((line) => line.length === 64);
    assert.ok(lines.length > 20 && page().includes('const a100 = 1;'));
    assert.ok(!lines.some((line) => page().includes(line)));
  });

  test('a secret in a test is hidden', () => {
    project.commit('Add double', {
      ...GOOD_CHANGE,
      'test/double.test.js': `${GOOD_CHANGE['test/double.test.js']}\nexport const token = "${FAKE_TOKEN}";\n`,
    });
    project.check();
    for (const text of [page(), ...project.files('.checks/runs').map((file) => project.read(file))]) {
      assert.ok(!text.includes(FAKE_TOKEN));
    }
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
    project.write({
      'say.cjs': "console.log('token = ' + process.env.DEMO_TOKEN); console.log('the rest is here');\n",
    });
    project.changeSettings({ tests: { all: 'node say.cjs', file: ['node', '--test'] } });
    project.commit(`Use token ${FAKE_TOKEN}`, { 'src/double.js': GOOD_CHANGE['src/double.js'] });
    const result = project.checkWith({ DEMO_TOKEN: FAKE_TOKEN }, '--no-new-test', `token ${FAKE_TOKEN}`);
    assertGreen(result);
    const receipts = project.files('.git/noslop/receipts').map((file) => project.read(file));
    const runs = project.files('.checks/runs').map((file) => project.read(file));
    assert.ok(receipts.length > 0 && runs.length > 0);
    for (const text of [
      result.output,
      project.read(LATEST),
      project.read('.checks/latest.log'),
      ...receipts,
      ...runs,
    ]) {
      assert.ok(!text.includes(FAKE_TOKEN));
    }
    assert.match(project.read(LATEST), /the rest is here/);
  });
});

describe('the search for secrets in free text', () => {
  test('a text that looks like the start of a key breaks nothing', () => {
    const name = ['-----BEGIN', 'PRIVATE KEY-----'].join(' ');
    project.changeSettings({ tests: { all: 'node --test test/double.test.js', file: ['node', '--test'] } });
    project.commit('Add double', {
      ...GOOD_CHANGE,
      'test/double.test.js': GOOD_CHANGE['test/double.test.js'].replace('"doubles"', JSON.stringify(`reads ${name}`)),
    });
    assertGreen(project.check());
    assert.match(project.read(LATEST), /Ready to push/);
  });

  test('a key is hidden also where only its last lines are shown', () => {
    const print =
      "const { privateKey } = require('crypto').generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });\nrequire('fs').writeFileSync(process.env.KEY, privateKey);\nconsole.log(privateKey + 'a line after the key\\n'.repeat(20));\nprocess.exit(1);\n";
    const key = join(project.temporary, 'key.txt');
    project.write({ 'print.cjs': print });
    project.changeSettings({ tests: { all: 'node print.cjs', file: ['node', '--test'] } });
    project.commit('Add double', GOOD_CHANGE);
    const result = project.checkWith({ KEY: key });
    assert.equal(result.status, 1);
    const keyLines = readFileSync(key, 'utf8')
      .split('\n')
      .filter((line) => line.length === 64);
    assert.ok(keyLines.length > 20);
    for (const text of [
      result.output,
      project.read(LATEST),
      project.read('.checks/latest.log'),
      ...project.files('.checks/runs').map((file) => project.read(file)),
    ]) {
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
    project.write({
      'long.cjs':
        "console.log('\\x1b[31mnot ok 1 - adds two numbers\\x1b[0m'); console.log('a line\\n'.repeat(100)); process.exit(1);\n",
    });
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
