import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compose } from '../skills/noslop-setup/templates/shared/checks/pull-request/compose.mjs';
import { projectIn } from '../skills/noslop-setup/templates/shared/checks/pull-request/github.mjs';
import { problemsIn } from '../skills/noslop-setup/templates/shared/checks/pull-request/description.mjs';

const SETTINGS = { pullRequestLanguage: 'English', hooks: ['ai-names'] };
const GOOD =
  "Part of ABC-1.\n\n## What's new\n\n- Doubles a number with `double<T>()`.\n\n## Why\n\nPeople asked for it.\n";
const change = (text) => ({ title: 'Add double', body: GOOD + text, isPart: false });

const STOPPED = [
  ['no Why', { title: 'Add double', body: "## What's new\n\nDouble.\n" }, /"## Why" is missing/],
  [
    'an empty section',
    { title: 'Add double', body: "## What's new\n\n## Why\n\nBecause.\n" },
    /What's new" is missing or empty/,
  ],
  ['too many words', change('word '.repeat(200)), /the limit is 200/],
  ['pasted HTML', change('<div class="x">Hi</div>'), /HTML/],
  ['an image tag', change('<img src="x.png">'), /HTML/],
  ['a placeholder', change('(before: home.png)'), /placeholder/],
  ['a TODO', change('TODO write more'), /placeholder/],
  ['an empty title', { ...change(''), title: '' }, /title is empty/],
  ['an AI as author', change('🤖 Generated with [Claude Code](https://claude.com/claude-code)'), /AI tool/],
  ['the name of an AI tool', change('It also fixes the Claude Code install.'), /names an AI tool/],
  ['own test results', change('\n## Tests run\n\nAll of them\n'), /fills it in/],
  ['a part without a number', { ...change(''), isPart: true }, /\[feature 2\/3\]/],
];

const ALLOWED = [
  ['a short text', change('')],
  ['a curly apostrophe', { title: 'Add double', body: GOOD.replace("'", '’') }],
  ['HTML shown as code', change('Adds `<div>` and\n\n```html\n<p>Hi</p>\n```\n')],
  ['a todo list, a time and a type', change('Adds a todo list (after: 5 seconds) as Map<A, B> and List<B>.')],
  ['a file name of an AI tool', change('It also fixes `.claude/settings.json`.')],
  ['a numbered part', { ...change(''), title: '[maths 2/3] Add double', isPart: true }],
];

for (const [name, text, problem] of STOPPED) {
  test(`stopped: ${name}`, () => assert.match(problemsIn(text, SETTINGS).join('\n'), problem));
}

for (const [name, text] of ALLOWED) {
  test(`allowed: ${name}`, () => assert.deepEqual(problemsIn(text, SETTINGS), []));
}

test('home folders and HTML in results are not published as they are', () => {
  const receipt = {
    checks: [],
    lookAt: [
      'Reads C:\\Users\\jane\\notes.txt and /home/jane/x <b>',
      'C:\\\\Users\\\\jane\\\\a',
      'C:\\Users\\Jane Smith\\b',
      '/mnt/c/Users/jane/c',
      'src/users/list.test.js: edited',
    ],
  };
  assert.match(compose(GOOD, receipt, { rows: [], videos: [] }), /Reads ~\\notes\.txt and ~\/x &lt;b>/);
  const text = compose(GOOD, receipt, { rows: [], videos: [] });
  assert.doesNotMatch(text, /jane|smith/i);
  assert.match(text, /- src\/users\/list\.test\.js: edited/);
});

test('a GitHub project is found in every kind of address', () => {
  for (const address of [
    'https://github.com/o/r.git',
    'https://me@github.com/o/r',
    'git@github.com:o/r.git',
    'git@github.com-work:o/r.git',
    'ssh://git@github.com/o/r.git',
    'ssh://git@ssh.github.com:443/o/r.git',
  ]) {
    assert.equal(projectIn(address), 'o/r', address);
  }
  for (const address of ['https://gitlab.com/o/r.git', 'https://example.com/github.com/o/r', '']) {
    assert.equal(projectIn(address), null, address);
  }
});

test('the results and the images are added, with one table row per line', () => {
  const receipt = {
    checks: [{ name: 'Tests', state: 'passed', summary: 'exit code 0' }],
    lookAt: ['a', 'b', 'c', 'd', 'e', 'f'],
  };
  const rows = [
    { caption: 'Home | start', before: null, after: '1-after.png' },
    { caption: 'Menu', before: '2-before.png', after: '2-after.png' },
  ];
  const text = compose(GOOD, receipt, { commit: 'abc', rows, videos: [] });
  assert.match(text, /## Tests run\n\n- Tests: passed, exit code 0\n/);
  assert.match(text, /- e\n- and 1 more\n/);
  assert.match(
    text,
    /\n\| Home \\\| start \| New screen \| !\[after\]\(\.\.\/blob\/abc\/1-after\.png\?raw=true\) \|\n\| Menu \| !\[before\]/,
  );
  assert.match(
    compose(GOOD, receipt, { rows: [], videos: [], reason: 'Chrome is missing' }),
    /No screenshot: Chrome is missing/,
  );
});
