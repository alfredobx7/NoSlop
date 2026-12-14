# OpenCode

## Install

From your project folder:

```bash
npx github:alfredobx7/NoSlop opencode
```

This needs [Node.js](https://nodejs.org) 18.17 or later. Add `--with-instructions` to also install the [personal instructions](../instructions/personal-instructions.md).

## What goes where

| Item | Project path | How OpenCode uses it |
|---|---|---|
| Skills | `.opencode/skills/` | Offered to the model through its `skill` tool. The model loads a skill when the task matches its description, or when you ask for it by name. |
| Subagents | `.opencode/agents/` | Available as subagents, such as `poteto-agent`. |
| Docs | `.opencode/docs/` | Read by the pstack skills through relative links. |
| Personal instructions (only with `--with-instructions`) | `.opencode/personal-instructions.md` | Loaded automatically, through the `instructions` list in `.opencode/opencode.json`. |

## Notes

- With `--with-instructions`, the installer creates `.opencode/opencode.json` with this content:

  ```json
  {
    "$schema": "https://opencode.ai/config.json",
    "instructions": [".opencode/personal-instructions.md"]
  }
  ```

  If `.opencode/opencode.json` or `.opencode/opencode.jsonc` already exists, the installer leaves it unchanged. When the path is not in its `instructions` list, it tells you to add `".opencode/personal-instructions.md"` there yourself. An `opencode.json` in the project root is merged with this one, so its own `instructions` still apply.
- The pstack subagents are written for Claude Code. The installer rewrites their header for OpenCode: it keeps the description, adds `mode: subagent`, and drops every other field, such as `model` and `tools`. They then run on the model you chose in OpenCode, with OpenCode's default permissions, so a reviewer like `comment-sicko` is not limited to reading.
- Skills are not slash commands in OpenCode. Instead of typing `/poteto-mode`, start your prompt with "Use the poteto-mode skill:" followed by your task.
- OpenCode also reads `.claude/skills/` and `.agents/skills/`. If the project also has the Claude Code or Codex install, OpenCode may list each skill twice. With the Codex install, OpenCode may also load the personal instructions twice, through the Codex line in `AGENTS.md`.
- Run `opencode debug skill` in the project to list the skills OpenCode found, and `opencode debug config` to check that the instructions are listed.
