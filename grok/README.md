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
| pstack gate (left out with `--without-hooks`) | `.grok/hooks/` | Hooks that stop code edits until pstack has been read. |

## The pstack gate

Grok runs project hooks only after you trust them once: type `/hooks-trust` in Grok.

This gate follows the Grok documentation, but it has not been tried in a real Grok session yet. Please report what you see.

In every session:

- A code edit with the edit tools is stopped until pstack has been read. Text files such as `.md` can always be edited.
- pstack counts as read when the agent reads `poteto-mode/SKILL.md` with its read tool, when a command shows the whole file, or when you type `/poteto-mode`.
- A new session or a chat that is made shorter locks the edits again.
- `gh pr merge` is stopped, because only you merge. If the project has the NoSlop checks, `gh pr create` and `gh pr edit` are stopped too, and the agent uses `node checks/pr.mjs` instead.

If the hook crashes, Grok lets the edit through. Grok can be told to stop instead, but until this has been tried in Grok, a mistake there would stop every command. An agent can still change files with shell commands, so the gate is a guardrail, not a lock. The git hooks from `/noslop-setup` are what stop code without a green check.

## Notes

- xAI does not document the file format for subagent definitions. The pstack subagents are written for Claude Code, so Grok may not load them. pstack still runs without them.
- Grok also reads Claude Code files (`.claude/`, `CLAUDE.md`) and `.cursor/rules/`. If the project also has the Claude Code or Cursor install, Grok may see the skills and rules twice.
- Run `grok inspect` in the project to list the rules files Grok found.
