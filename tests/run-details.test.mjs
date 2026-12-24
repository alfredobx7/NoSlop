import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filesIn, finishTests } from '../skills/noslop-setup/templates/shared/checks/run-details.mjs';
import { readSettings } from '../skills/noslop-setup/templates/shared/checks/settings.mjs';

const namesIn = (content) => finishTests([{ content }])[0].names;

test('test names are found in JavaScript and Python, and nothing else is called a test', () => {
  const content = [
    "test('adds', () => {});",
    'it.only("doubles \\"x\\"", run);',
    'test(`long`, run);',
    "// test('old', run);",
    "/x/.test('not a test');",
    "latest('no');",
    '  def test_reads(self):',
    'async def test_waits():',
    '# def test_old():',
  ].join('\n');
  assert.deepEqual(namesIn(content), ['adds', 'doubles \\"x\\"', 'long', 'test_reads', 'test_waits']);
});

test('a strange line is read quickly', () => {
  const started = performance.now();
  namesIn(`test(\`${'C:\\\\dir'.repeat(5000)}`);
  assert.ok(performance.now() - started < 500);
});

test('a changed file says which formatter read it, and a deleted file says none', () => {
  const settings = readSettings(
    JSON.stringify({ tools: ['biome-format', 'ruff-format'], tests: { all: 'x', file: ['x'] } }),
  );
  const change = (file, status = 'M') => ({ file, from: file, status });
  const files = filesIn(settings, [change('src/a.mjs'), change('src/b.py'), change('src/c.mjs', 'D')]);
  assert.deepEqual(
    files.map(({ checkedBy }) => checkedBy),
    [['Biome format'], ['Ruff format'], []],
  );
});
