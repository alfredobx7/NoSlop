import js from '@eslint/js';
import globals from 'globals';
import { houseRulesPlugin } from './lint/no-comments.mjs';

const TIMER_MESSAGE =
  'is banned: a timer hides a race condition instead of fixing it. ' +
  'Wait for the real event instead: await the promise, or listen for the event or the child process exit. ' +
  'The installer has no scheduling helper, because nothing in it needs to run later. Ask the maintainer before adding one.';

const BANNED_TIMERS = ['setTimeout', 'setInterval', 'setImmediate'].map((name) => ({
  name,
  message: `${name} ${TIMER_MESSAGE}`,
}));

const BANNED_TIMER_PROPERTIES = ['globalThis', 'global'].flatMap((object) =>
  BANNED_TIMERS.map(({ name, message }) => ({ object, property: name, message })),
);

const BANNED_TIMER_MODULES = ['timers', 'node:timers', 'timers/promises', 'node:timers/promises'].map((name) => ({
  name,
  message: `Importing ${name} ${TIMER_MESSAGE}`,
}));

export default [
  {
    ignores: ['node_modules/**', 'skills/*', '!skills/noslop-setup', 'docs/**', 'agents/**'],
  },
  js.configs.recommended,
  {
    files: ['**/*.mjs', '**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: globals.node,
    },
    linterOptions: {
      noInlineConfig: true,
      reportUnusedDisableDirectives: 'error',
    },
    plugins: { house: houseRulesPlugin },
    rules: {
      'house/no-comments': 'error',
      'no-restricted-globals': ['error', ...BANNED_TIMERS],
      'no-restricted-properties': ['error', ...BANNED_TIMER_PROPERTIES],
      'no-restricted-imports': ['error', { paths: BANNED_TIMER_MODULES }],
      'no-restricted-syntax': [
        'error',
        {
          selector: "ImportExpression[source.value=/^(node:)?timers(\\u002Fpromises)?$/]",
          message: `Importing timers ${TIMER_MESSAGE}`,
        },
      ],
    },
  },
  {
    files: ['skills/noslop-setup/templates/shared/checks/log-page/page.js'],
    languageOptions: { sourceType: 'script', globals: globals.browser },
  },
];
