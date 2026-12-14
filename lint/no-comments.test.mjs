import { RuleTester } from 'eslint';
import { describe, it } from 'node:test';
import { noCommentsRule } from './no-comments.mjs';

RuleTester.describe = describe;
RuleTester.it = it;

new RuleTester().run('no-comments', noCommentsRule, {
  valid: [
    { code: 'const SECONDS_PER_DAY = 86400;' },
    { code: '#!/usr/bin/env node\nconsole.log(1);' },
  ],
  invalid: [
    { code: 'const d = 86400; // seconds in a day', errors: [{ messageId: 'commentFound' }] },
    { code: '/* block */\nconst a = 1;', errors: [{ messageId: 'commentFound' }] },
    { code: '/** jsdoc */\nfunction f() {}', errors: [{ messageId: 'commentFound' }] },
  ],
});
