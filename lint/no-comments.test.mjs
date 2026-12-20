import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { RuleTester } from 'eslint';
import { noCommentsRule } from './no-comments.mjs';

RuleTester.describe = describe;
RuleTester.it = it;

const TEXTS_ABOUT_COMMENTS = ['README.md', 'CONTRIBUTING.md', 'instructions/personal-instructions.md', 'skills/noslop-setup/references/checks.md', 'skills/noslop-setup/templates/rules/AGENTS.md'];
const stopped = (code) => ({ code, errors: [{ messageId: 'commentFound' }] });

new RuleTester().run('no-comments', noCommentsRule, {
  valid: [
    { code: 'const SECONDS_PER_DAY = 86400;' },
    { code: '#!/usr/bin/env node\nconsole.log(1);' },
    { code: '// WHY: Windows locks the file for a moment, see https://example.com/issues/1\nconst a = 1;' },
    { code: '/* WHY: Windows locks the file, see https://example.com/issues/1 */\nconst a = 1;' },
    { code: '/** @license MIT */\nconst a = 1;' },
    { code: '// Copyright Example AB 2026\nconst a = 1;' },
    { code: '// SPDX-License-Identifier: MIT\nconst a = 1;' },
    { code: '/*\n * Copyright 2026 Example\n */\nconst a = 1;' },
  ],
  invalid: [
    stopped('const d = 86400; // seconds in a day'),
    stopped('/* block */\nconst a = 1;'),
    stopped('/** jsdoc */\nfunction f() {}'),
    stopped('// WHY: it felt right\nconst a = 1;'),
    stopped('// WHY: https://example.com/issues/1\nconst a = 1;'),
    stopped('// see https://example.com/issues/1\nconst a = 1;'),
    stopped('// Copyright check happens later\nconst a = 1;'),
    stopped('// shortcut: one user only, replace when there are more\nconst a = 1;'),
    stopped('// eslint-disable-next-line no-undef -- WHY: needed, see https://example.com\nconst a = 1;'),
    stopped('// WHY: needed, see https://example.com @ts-ignore\nconst a = 1;'),
    stopped('// WHY: needed, see https://example.com prettier-ignore\nconst a = 1;'),
    stopped('// WHY: needed, see https://example.com ast-grep-ignore\nconst a = 1;'),
    stopped('// WHY: see https://example.com/issues/1\nconst a = 1;'),
    stopped('// WHY: it was needed https://\nconst a = 1;'),
    stopped('/* WHY: Windows locks the file, see https://example.com/issues/1\n * and here is a long story */\nconst a = 1;'),
  ],
});

describe('rule 3', () => {
  it('names the WHY exception with its reason and link', () => {
    const rules = readFileSync(new URL('../instructions/personal-instructions.md', import.meta.url), 'utf8');
    const rule = rules.slice(rules.indexOf('## 3.'), rules.indexOf('## 4.'));
    assert.match(rule, /`WHY:`, the reason and a link/);
  });
});

describe('every text that bans comments names the WHY exception', () => {
  for (const file of TEXTS_ABOUT_COMMENTS) {
    it(file, () => {
      const statements = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
        .split('\n')
        .filter((line) => /no comments/i.test(line) && !line.startsWith('#'));
      assert.notEqual(statements.length, 0);
      assert.deepEqual(statements.filter((line) => !line.includes('`WHY:`')), []);
    });
  }
});
