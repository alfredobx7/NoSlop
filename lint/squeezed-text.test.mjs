import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const CONFIG = fileURLToPath(new URL('./sgconfig.yml', import.meta.url));
const AST_GREP = fileURLToPath(new URL('../node_modules/.bin/ast-grep', import.meta.url));
const PAGE_STYLE = 'skills/noslop-setup/templates/shared/checks/log-page/page.css';

function scan(context, css) {
  const folder = mkdtempSync(join(tmpdir(), 'noslop-css-'));
  context.after(() => rmSync(folder, { recursive: true, force: true }));
  mkdirSync(dirname(join(folder, PAGE_STYLE)), { recursive: true });
  writeFileSync(join(folder, PAGE_STYLE), css);
  return spawnSync(`"${AST_GREP}" scan --config "${CONFIG}"`, { cwd: folder, shell: true, encoding: 'utf8' });
}

test('stops text that can be squeezed to one letter per line, and says what to do', (context) => {
  for (const css of [
    '.name { flex: 1; min-width: 0; overflow-wrap: anywhere; }',
    '.name { flex: 1; overflow-wrap: anywhere; }',
    '.name {\n  word-break: break-all;\n  min-width: 0px;\n}',
  ]) {
    const { status, stdout, stderr } = scan(context, css);
    assert.equal(status, 1, `${css}\n${stdout}${stderr}`);
    assert.match(stdout, /no-squeezed-text[\s\S]*min-width: 30%/);
  }
});

test('lets text through that keeps a share of the row, or that never breaks inside words', (context) => {
  const { status, stdout, stderr } = scan(
    context,
    '.name { min-width: 30%; overflow-wrap: anywhere; }\n.side { min-width: 0; }\ndd { overflow-wrap: anywhere; }',
  );
  assert.equal(status, 0, stdout + stderr);
});
