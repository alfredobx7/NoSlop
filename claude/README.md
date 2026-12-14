# Claude Code

## Install

From your project folder:

```bash
npx github:alfredobx7/NoSlop claude
```

This needs [Node.js](https://nodejs.org) 18.17 or later. Add `--with-instructions` to also install the [personal instructions](../instructions/personal-instructions.md).

## What goes where

| Item | Project path | How Claude Code uses it |
|---|---|---|
| Skills | `.claude/skills/` | Listed in the `/` menu. Claude can also load a skill when the task matches its description. |
| Subagents | `.claude/agents/` | Available as subagent types, such as `poteto-agent`. |
| Docs | `.claude/docs/` | Read by the pstack skills through relative links. |
| Personal instructions (only with `--with-instructions`) | `.claude/rules/personal-instructions.md` | Loaded automatically at the start of every session. |

## Notes

- The installer does not touch `CLAUDE.md`.
- If an older setup put `@.claude/personal-instructions.md` in `CLAUDE.md`, remove that line and delete `.claude/personal-instructions.md`, so the rules are not loaded twice.
- `ui-ux-pro-max` works fully here, because Claude Code fills in `${CLAUDE_SKILL_DIR}`.
