# Cursor

## Install

From your project folder, with `C:\path\to\Skills` replaced by the folder where you cloned this repository:

```powershell
powershell -ExecutionPolicy Bypass -File C:\path\to\Skills\install.ps1 -Agent cursor
```

## What goes where

| Item | Project path | How Cursor uses it |
|---|---|---|
| Skills | `.cursor/skills/` | Listed in the `/` menu. The agent can also load a skill when the task matches its description. |
| Subagents | `.cursor/agents/` | Available to pstack as subagent types, such as `poteto-agent`. |
| Docs | `.cursor/docs/` | Read by the pstack skills through relative links. |
| Personal instructions | `.cursor/rules/personal-instructions.mdc` | An always-applied rule (`alwaysApply: true`), included in every chat. |

## Notes

- pstack is built for Cursor, so every pstack step works here, including the Cursor-only ones.
- To keep `/poteto-mode` active across turns, pick it from the `/` menu and press Alt+Enter (Option+Enter on macOS) instead of Enter.
- Cursor also reads `.claude/skills/`. If the project also has the Claude Code install, Cursor may list each skill twice.
