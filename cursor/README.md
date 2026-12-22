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
| pstack gate (left out with `--without-hooks`) | `.cursor/hooks/` and `.cursor/hooks.json` | Hooks that stop code edits until pstack has been read. Your own hooks in the file stay. |

## The pstack gate

Cursor runs the hooks in a project without a separate approval. This also covers the Grok Build desktop app, which reads the same file.

In every session:

- A code edit with the edit tools is stopped until pstack has been read. Text files such as `.md` can always be edited.
- pstack counts as read when the agent reads `poteto-mode/SKILL.md` with its read tool, when a command shows the whole file, or when you type `/poteto-mode`.
- A new session or a chat that is made shorter locks the edits again.
- `gh pr merge` is stopped, because only you merge. If the project has the NoSlop checks, `gh pr create` and `gh pr edit` are stopped too, and the agent uses `node checks/pr.mjs` instead.

Cursor does not tell a hook if the agent read only a part of the file, so reading some of it also unlocks the edits. If the hook cannot run, for example because Node.js is missing, edits and shell commands are stopped until it can. An agent can still change files with shell commands, so the gate is a guardrail, not a lock. The git hooks from `/noslop-setup` are what stop code without a green check.

## Notes

- Cursor's terminal agent cannot run any hooks when it is started from Git Bash on Windows. Start it from PowerShell.
- pstack is built for Cursor, so every pstack step works here, including the Cursor-only ones.
- To keep `/poteto-mode` active across turns, pick it from the `/` menu and press Alt+Enter (Option+Enter on macOS) instead of Enter.
- Cursor also reads `.claude/skills/`. If the project also has the Claude Code install, Cursor may list each skill twice.
