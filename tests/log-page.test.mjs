import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { assertGreen, DOUBLE, FAKE_TOKEN, GOOD_CHANGE, sampleProject } from './sample-change.mjs';

const PAGE = '.checks/latest.html';
const withoutScripts = (html) => html.replace(/<script>[\s\S]*?<\/script>/g, '');
const asText = (html) =>
  withoutScripts(html)
    .replace(/<style>[\s\S]*?<\/style>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&amp;', '&');

let project;

beforeEach(() => {
  project = sampleProject();
});

afterEach(() => project.remove());

describe('the page for a finished check', () => {
  test('shows a stop with file, line, advice, command and full output, without JavaScript', () => {
    project.commit('Add double', { ...GOOD_CHANGE, 'src/double.js': `// twice\n${DOUBLE}` });
    project.check();
    const text = asText(project.read(PAGE));
    for (const expected of [
      'Add double',
      'Do not push',
      'src/double.js:1',
      'rename the variable',
      '// twice',
      'scan --json=compact',
      'exit code 1',
      'did not run',
      'node checks/check.mjs',
    ]) {
      assert.ok(text.includes(expected), `"${expected}" is missing`);
    }
  });

  test('says ready to push only after a green full check', () => {
    project.commit('Add double', GOOD_CHANGE);
    project.check('--fast');
    assert.doesNotMatch(asText(project.read(PAGE)), /Ready to push/);
    assertGreen(project.check());
    assert.match(asText(project.read(PAGE)), /Ready to push/);
  });

  test('text from the code and the tools never becomes part of the page', () => {
    const attack = '</script></style><img src=x onerror=alert(1)><!--';
    project.commit(attack, {
      ...GOOD_CHANGE,
      'src/double.js': `// ${attack}\n${DOUBLE}`,
      'test/double.test.js': `console.log(${JSON.stringify(attack)});\n${GOOD_CHANGE['test/double.test.js']}`,
    });
    project.check('--decision', attack);
    project.check();
    const html = project.read(PAGE);
    assert.ok(!html.includes('<img'), 'an element from the code is in the page');
    assert.equal(html.match(/<script>/g).length, 1);
    assert.ok(asText(html).includes(attack));
  });

  test('loads nothing from the network', () => {
    project.commit('Add double', GOOD_CHANGE);
    project.check();
    const html = project.read(PAGE);
    assert.match(html, /Content-Security-Policy" content="default-src 'none'/);
    assert.doesNotMatch(html, /<(link|img|iframe)|src=|@import|url\(/);
  });

  test('never shows a secret', () => {
    project.commit('Add a key', {
      ...GOOD_CHANGE,
      'src/key.js': `export const token = "${FAKE_TOKEN}"; // temporary\n`,
    });
    project.check();
    assert.ok(!project.read(PAGE).includes(FAKE_TOKEN));
  });
});

describe('earlier checks', () => {
  test('every attempt has its own page, with links between them', () => {
    project.commit('Add double', { ...GOOD_CHANGE, 'src/double.js': `// twice\n${DOUBLE}` });
    project.check();
    project.commit('Fix', GOOD_CHANGE);
    project.check();
    const links = [
      ...project
        .read(PAGE)
        .split('<aside')[1]
        .matchAll(/href="(runs\/[^"]+)"/g),
    ].map(([, link]) => link);
    assert.equal(links.length, 2);
    const first = project.read(`.checks/${links[1]}`);
    assert.match(asText(first), /Do not push/);
    assert.ok(first.includes(`href="${links[0].replace('runs/', '')}"`), 'no link to the newer check');
  });

  test('the last push check of every branch is kept', () => {
    project.commit('Add double', GOOD_CHANGE);
    project.check();
    const [kept] = project.files('.checks/runs').filter((name) => name.endsWith('.json'));
    const old = JSON.parse(project.read(kept));
    const write = (id, changes) =>
      project.write({ [`.checks/runs/${id}.json`]: JSON.stringify({ ...old, ...changes }) });
    write('2020-01-01T00-00-00-a', { branch: 'quiet', started: '2020-01-01T00:00:00Z' });
    write('2020-01-01T00-00-00-b', { branch: 'quiet', started: '2020-01-01T00:00:00Z', mode: 'fast' });
    Array.from({ length: 25 }, (_, index) =>
      write(`2021-01-01T00-00-${String(index).padStart(2, '0')}`, { mode: 'fast', started: '2021-01-01T00:00:00Z' }),
    );
    project.check('--fast');
    const names = project.files('.checks/runs').join(' ');
    assert.ok(names.includes('2020-01-01T00-00-00-a.json') && names.includes('2020-01-01T00-00-00-a.html'));
    assert.ok(!names.includes('2020-01-01T00-00-00-b'));
  });

  test('pages are removed together with their runs', () => {
    project.write(
      Object.fromEntries(
        Array.from(
          { length: 25 },
          (_, index) => `.checks/runs/2020-01-01T00-00-${String(index).padStart(2, '0')}`,
        ).flatMap((name) => [
          [`${name}.json`, '{}'],
          [`${name}.html`, ''],
        ]),
      ),
    );
    project.check('--fast');
    const names = project.files('.checks/runs');
    assert.equal(names.filter((name) => name.endsWith('.json')).length, 20);
    assert.equal(names.filter((name) => name.endsWith('.html')).length, 20);
    for (const [, link] of project.read(PAGE).matchAll(/href="(runs\/[^"]+)"/g)) {
      assert.ok(names.includes(`.checks/${link}`), link);
    }
  });
});

describe('while the check runs', () => {
  test('the page opens at the start, refreshes itself and shows what is running', () => {
    const seen = join(project.temporary, 'seen.html');
    project.write({
      'copy-page.mjs': `import { copyFileSync } from 'node:fs';\ncopyFileSync(process.argv[2], ${JSON.stringify(seen)});\n`,
      '.git/info/exclude': 'copy-page.mjs\n',
    });
    const during = join(project.temporary, 'during.html');
    project.changeSettings({
      openLog: true,
      tests: {
        all: `node -e "require('fs').copyFileSync(${JSON.stringify(join(project.folder, PAGE)).replaceAll('"', "'").replaceAll('\\\\', '/')}, ${JSON.stringify(during).replaceAll('"', "'").replaceAll('\\\\', '/')})"`,
        file: ['node', '--test'],
      },
    });
    project.commit('Add double', GOOD_CHANGE);
    writeFileSync(join(project.temporary, 'open.mjs'), project.read('copy-page.mjs'));
    assertGreen(
      project.checkWith({ NOSLOP_BROWSER: JSON.stringify([process.execPath, join(project.temporary, 'open.mjs')]) }),
    );
    assert.ok(existsSync(seen), 'the page was not opened');
    const html = readFileSync(during, 'utf8');
    assert.match(html, /http-equiv="refresh"/);
    assert.match(html, /Checks are running[\s\S]*aria-label="Passed"[\s\S]*aria-label="Running"[\s\S]*>Tests</);
    assert.doesNotMatch(project.read(PAGE), /http-equiv="refresh"/);
  });

  test('a browser that cannot open changes nothing', () => {
    project.changeSettings({ openLog: true });
    project.commit('Add double', GOOD_CHANGE);
    assertGreen(project.checkWith({ NOSLOP_BROWSER: '["no-such-browser"]' }));
  });

  test('a check that could not finish says so', () => {
    project.changeSettings({ base: 'origin/trunk' });
    project.commit('Add double', GOOD_CHANGE);
    assert.notEqual(project.check().status, 0);
    const html = project.read(PAGE);
    assert.match(asText(html), /Do not push[\s\S]*origin\/trunk/);
    assert.doesNotMatch(html, /http-equiv="refresh"/);
  });
});

describe('decisions', () => {
  test('are shown on their own branch only', () => {
    project.check('--decision', 'Kept the old name, because other code uses it');
    project.commit('Add double', GOOD_CHANGE);
    project.check();
    assert.match(asText(project.read(PAGE)), /Decisions[\s\S]*Kept the old name/);
    project.git('switch', '--quiet', '--create', 'other', 'main');
    project.commit('Other', { 'README.md': '# Other\n' });
    project.check();
    assert.doesNotMatch(asText(project.read(PAGE)), /Kept the old name/);
  });

  test('an empty decision is refused', () => {
    assert.notEqual(project.check('--decision', ' ').status, 0);
  });
});

describe('branches', () => {
  test('are listed with title, name and time, and the ones without a check are kept apart', () => {
    project.commit('Add double', GOOD_CHANGE);
    project.check();
    project.git('branch', 'never-checked');
    project.git('switch', '--quiet', '--create', 'second');
    project.commit('Explain', { 'README.md': '# Two\n' });
    project.check();
    const list = asText(project.read(PAGE).split('</nav>')[0]);
    assert.match(list, /Explain\s+second, builds on feature\s+Passed, \d{4}-\d\d-\d\d \d\d:\d\d/);
    assert.match(list, /Add double\s+feature/);
    assert.match(list, /Not checked[\s\S]*never-checked/);
  });
});
