# Cursor

## Install

From your project folder:

```bash
npx github:alfredobx7/NoSlop cursor
```

This needs [Node.js](https://nodejs.org) 18.17 or later. Add `--with-instructions` to also install the [personal instructions](../instructions/personal-instructions.md).

## What goes where

| Item | Project path | How Cursor uses it |
|---|---|---|
| Skills | `.cursor/skills/` | Listed in the `/` menu. The agent can also load a skill when the task matches its description. |
| Subagents | `.cursor/agents/` | Available to pstack as subagent types, such as `poteto-agent`. |
| Docs | `.cursor/docs/` | Read by the pstack skills through relative links. |
| Personal instructions (only with `--with-instructions`) | `.cursor/rules/personal-instructions.mdc` | An always-applied rule (`alwaysApply: true`), included in every chat. |

## Notes

- pstack is built for Cursor, so every pstack step works here, including the Cursor-only ones.
- To keep `/poteto-mode` active across turns, pick it from the `/` menu and press Alt+Enter (Option+Enter on macOS) instead of Enter.
- Cursor also reads `.claude/skills/`. If the project also has the Claude Code install, Cursor may list each skill twice.
