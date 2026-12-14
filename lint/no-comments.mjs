const ALLOWED_COMMENT_TYPES = new Set(['Shebang']);

export const noCommentsRule = {
  meta: {
    type: 'suggestion',
    docs: { description: 'Bans comments so the code has to explain itself.' },
    schema: [],
    messages: {
      commentFound:
        'Comments are banned: the code must explain itself (rule 3 in instructions/personal-instructions.md). ' +
        'Delete this comment and make the code clear instead: rename the variable or function, or move the step into a small function whose name says what it does. ' +
        'A shebang line is the only exception, and lint suppressions such as eslint-disable are never allowed.',
    },
  },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (!ALLOWED_COMMENT_TYPES.has(comment.type)) {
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
