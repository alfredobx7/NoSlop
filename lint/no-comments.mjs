const WHY_WITH_LINK = /^[\s*!]*WHY: \S+ \S+.* https?:\/\/\w.*$/;
const LICENSE = /^[\s*!]*(SPDX-License-Identifier|@license|Licensed under|Copyright .*(\(c\)|©|\d{4}))/;
const SUPPRESSION = /(eslint|oxlint)-(disable|enable)|@ts-(ignore|expect-error|nocheck)|(biome|prettier|ast-grep)-ignore|gitleaks:allow/;

const isAllowed = ({ type, value }) => type === 'Shebang' || ((WHY_WITH_LINK.test(value.trimEnd()) || LICENSE.test(value)) && !SUPPRESSION.test(value));

export const noCommentsRule = {
  meta: {
    type: 'suggestion',
    docs: { description: 'Bans comments so the code has to explain itself.' },
    schema: [],
    messages: {
      commentFound:
        'Comments are banned: the code must explain itself (rule 3 in instructions/personal-instructions.md). ' +
        'Delete this comment and make the code clear instead: rename the variable or function, or move the step into a small function whose name says what it does. ' +
        'Only a reason outside the project may stay, written as WHY: with the reason and a link, along with a shebang line and license text. Lint suppressions such as eslint-disable are never allowed.',
    },
  },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (!isAllowed(comment)) {
            context.report({ loc: comment.loc, messageId: 'commentFound' });
          }
        }
      },
    };
  },
};

export const houseRulesPlugin = {
  meta: { name: 'noslop-house-rules' },
  rules: { 'no-comments': noCommentsRule },
};
