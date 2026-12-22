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
  assert.ok((await ruleIdsFor("import { setTimeout as wait } from 'node:timers/promises';\nawait wait(1);\n")).includes('no-restricted-imports'));
  assert.ok((await ruleIdsFor("await import('node:timers/promises');\n")).includes('no-restricted-syntax'));
});

test('lets the setup write files only through the helper that checks the place', async () => {
  const setup = 'skills/noslop-setup/scripts/probe.mjs';
  for (const module of ['node:fs', 'fs']) {
    assert.ok((await ruleIdsFor(`import { writeFileSync } from '${module}';\nwriteFileSync('a', 'b');\n`, setup)).includes('no-restricted-imports'), module);
  }
  for (const name of ['writeFile', 'appendFile', 'rm', 'writeSync']) {
    assert.ok((await ruleIdsFor(`import { ${name} } from 'node:fs';\n${name}();\n`, setup)).includes('no-restricted-imports'), name);
  }
  assert.ok((await ruleIdsFor("import fs from 'node:fs';\nfs.rmSync('a');\n", setup)).includes('no-restricted-imports'));
  assert.ok((await ruleIdsFor("import { rm } from 'node:fs/promises';\nawait rm('a');\n", setup)).includes('no-restricted-imports'));
  assert.ok((await ruleIdsFor("import { setTimeout as wait } from 'node:timers/promises';\nawait wait(1);\n", setup)).includes('no-restricted-imports'));
  assert.deepEqual(await ruleIdsFor("import { readFileSync } from 'node:fs';\nreadFileSync('a');\n", setup), []);
});

test('ignores lint suppressions instead of obeying them', async () => {
  const ruleIds = await ruleIdsFor('/* eslint-disable */\nsetTimeout(() => {}, 1);\n');
  assert.ok(ruleIds.includes('no-restricted-globals'));
  assert.ok(ruleIds.includes('house/no-comments'));
});
