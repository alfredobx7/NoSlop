import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { renderPage } from '../skills/noslop-setup/templates/shared/checks/log-page/page.mjs';
import { run as start } from '../skills/noslop-setup/templates/shared/checks/process.mjs';

const SCREENSHOT = fileURLToPath(
  new URL('../skills/noslop-setup/templates/shared/checks/screenshot.mjs', import.meta.url),
);
const WIDTHS = [1600, 1200, 1000, 780, 600, 390];
const NARROWEST_FILE_NAME = 100;
const SHORT_ANSWER = 'nothing found';
const LONG_ANSWER = '12 of 12 test files failed without the change, 2 only because something did not exist yet';

const check = (name, summary) => ({
  name,
  summary,
  state: 'passed',
  command: name,
  seconds: 1618.6,
  exitCode: 0,
  findings: [],
  output: '',
});
const RUN = {
  id: 'one',
  title: 'Keep every name readable',
  branch: 'names',
  commit: 'a'.repeat(40),
  comparedWith: 'origin/main',
  mode: 'full',
  attempt: 1,
  result: 'green',
  started: '2026-12-22T19:00:00.000Z',
  seconds: 1757,
  decisions: [],
  lookAt: [],
  checks: [
    check('gitleaks', SHORT_ANSWER),
    check('Tests', 'exit code 0'),
    check('New tests prove the change', LONG_ANSWER),
  ],
  files: [
    {
      file: 'src/checkout/payment-form.js',
      status: 'changed',
      checkedBy: ['ESLint', 'ast-grep', 'TypeScript', 'gitleaks'],
    },
  ],
  tests: [
    {
      file: 'test/checkout/payment-form.test.js',
      kind: 'new',
      names: ['pays'],
      content: '',
      isCut: false,
      proof: { problem: null },
    },
  ],
};

function measureFrames() {
  const { document, XMLHttpRequest } = globalThis;
  const linesOf = (node, { index, 0: { length } }) => {
    const range = node.ownerDocument.createRange();
    range.setStart(node, index);
    range.setEnd(node, index + length);
    return new Set([...range.getClientRects()].map(({ top }) => top)).size;
  };
  const measure = ({ width, contentDocument: page }) => {
    const texts = [...page.querySelectorAll('#checks summary .name, #checks summary .side')].map(
      ({ firstChild }) => firstChild,
    );
    const { scrollWidth, clientWidth } = page.documentElement;
    return {
      width: Number(width),
      texts: texts.length,
      splitWords: texts.flatMap((node) =>
        [...node.data.matchAll(/\S+/g)].filter((word) => linesOf(node, word) > 1).map(([word]) => word),
      ),
      linesOfShortAnswer: linesOf(texts[1], [...texts[1].data.matchAll(/.+/g)][0]),
      fileNames: [...page.querySelectorAll('#files .name, #tests .name')].map(
        (name) => name.getBoundingClientRect().width,
      ),
      isTooWide: scrollWidth > clientWidth,
    };
  };
  const request = new XMLHttpRequest();
  request.open('POST', '/measured', false);
  request.send(JSON.stringify([...document.querySelectorAll('iframe')].map(measure)));
}

const PAGE = renderPage(RUN, { runs: [], local: null, isLatest: true });
const FRAMES = `<!doctype html>${WIDTHS.map((width) => `<iframe src="/page" width="${width}" height="900"></iframe>`).join('')}<script>addEventListener('load', ${measureFrames})</script>`;

async function measureInBrowser(folder) {
  let measured;
  const server = createServer(async (request, response) => {
    if (request.method === 'POST') {
      measured = JSON.parse((await request.toArray()).join(''));
    }
    response.setHeader('content-type', 'text/html; charset=utf-8').end({ '/': FRAMES, '/page': PAGE }[request.url]);
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { stdout, stderr } = await start(
    process.execPath,
    [SCREENSHOT, `http://127.0.0.1:${server.address().port}/`, join(folder, 'page.png')],
    { folder, variables: { NOSLOP_SCREENSHOT_SECONDS: '90' } },
  );
  server.closeAllConnections();
  server.close();
  assert.ok(measured, `The browser measured nothing. ${stdout}${stderr}`);
  return measured;
}

test('a long answer never squeezes the name of its check, in windows of every width', {
  timeout: 240_000,
}, async (context) => {
  const folder = mkdtempSync(join(tmpdir(), 'noslop-layout-'));
  context.after(() => rmSync(folder, { recursive: true, force: true }));
  const windows = await measureInBrowser(folder);
  assert.deepEqual(
    windows.map(({ width }) => width),
    WIDTHS,
  );
  for (const { width, texts, splitWords, linesOfShortAnswer, fileNames, isTooWide } of windows) {
    assert.equal(texts, RUN.checks.length * 2);
    assert.deepEqual(splitWords, [], `words are split in a window of ${width} pixels`);
    assert.equal(linesOfShortAnswer, 1, `"${SHORT_ANSWER}" is split in a window of ${width} pixels`);
    assert.equal(fileNames.length, RUN.files.length + RUN.tests.length);
    assert.ok(
      Math.min(...fileNames) > NARROWEST_FILE_NAME,
      `the file names are only ${fileNames.join(' and ')} pixels wide in a window of ${width} pixels`,
    );
    assert.ok(!isTooWide, `the page is wider than a window of ${width} pixels`);
  }
});
