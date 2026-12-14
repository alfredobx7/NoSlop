# Grok

## Install

From your project folder:

```bash
npx github:alfredobx7/NoSlop grok
```

This needs [Node.js](https://nodejs.org) 18.17 or later. Add `--with-instructions` to also install the [personal instructions](../instructions/personal-instructions.md).

## What goes where

| Item | Project path | How Grok uses it |
|---|---|---|
| Skills | `.grok/skills/` | Listed as slash commands, such as `/poteto-mode`. |
| Subagents | `.grok/agents/` | Grok reads custom subagent types from here. |
| Docs | `.grok/docs/` | Read by the pstack skills through relative links. |
| Personal instructions (only with `--with-instructions`) | `.grok/rules/personal-instructions.md` | Loaded automatically at the start of every session. |

## Notes

- xAI does not document the file format for subagent definitions. The pstack subagents are written for Claude Code, so Grok may not load them. pstack still runs without them.
- Grok also reads Claude Code files (`.claude/`, `CLAUDE.md`) and `.cursor/rules/`. If the project also has the Claude Code or Cursor install, Grok may see the skills and rules twice.
- Run `grok inspect` in the project to list the rules files Grok found.
