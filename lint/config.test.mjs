import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ESLint } from 'eslint';
import { fileURLToPath } from 'node:url';

const REPOSITORY_ROOT = fileURLToPath(new URL('..', import.meta.url));
const eslint = new ESLint({ cwd: REPOSITORY_ROOT });

async function ruleIdsFor(code, filePath = 'installer/probe.mjs') {
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.map((message) => message.ruleId);
}

test('bans timers however they are reached', async () => {
  assert.ok((await ruleIdsFor('setTimeout(() => {}, 1);\n')).includes('no-restricted-globals'));
  assert.ok((await ruleIdsFor('globalThis.setInterval(() => {}, 1);\n')).includes('no-restricted-properties'));
  assert.ok(
    (await ruleIdsFor("import { setTimeout as wait } from 'node:timers/promises';\nawait wait(1);\n")).includes(
      'no-restricted-imports',
    ),
  );
  assert.ok((await ruleIdsFor("await import('node:timers/promises');\n")).includes('no-restricted-syntax'));
});

test('ignores lint suppressions instead of obeying them', async () => {
  const ruleIds = await ruleIdsFor('/* eslint-disable */\nsetTimeout(() => {}, 1);\n');
  assert.ok(ruleIds.includes('no-restricted-globals'));
  assert.ok(ruleIds.includes('house/no-comments'));
});

test('skips the copies in skills and checks, and nothing of our own', async () => {
  const isSkipped = (file) => eslint.isPathIgnored(file);
  for (const copy of ['skills/noslop-setup/scripts/probe.mjs', 'skills/tdd/probe.mjs', 'checks/check.mjs']) {
    assert.ok(await isSkipped(copy), copy);
  }
  for (const own of ['installer/probe.mjs', 'hooks/probe.mjs', 'lint/probe.mjs', 'tests/probe.test.mjs']) {
    assert.ok(!(await isSkipped(own)), own);
  }
});
