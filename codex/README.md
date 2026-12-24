# Codex

## Install

From your project folder:

```bash
npx github:alfredobx7/NoSlop codex
```

This needs [Node.js](https://nodejs.org) 18.17 or later. Add `--with-instructions` to also install the [personal instructions](../instructions/personal-instructions.md).

## What goes where

| Item | Project path | How Codex uses it |
|---|---|---|
| Skills | `.agents/skills/` | Listed with `/skills` or `$`. Codex can also pick a skill when the task matches its description. |
| Subagents | `.agents/agents/` | Not used by Codex. Copied only so the pstack links resolve. |
| Docs | `.agents/docs/` | Read by the pstack skills through relative links. |
| Personal instructions (only with `--with-instructions`) | `.agents/personal-instructions.md` | Loaded through `AGENTS.md`. |

## Hooks

The installer adds no hooks. If you want them, ask `/noslop-setup` in your project. It shows every hook and the risk without it, and adds only the ones you choose. Codex runs project hooks only after you trust them once: type `/hooks` in Codex.

Earlier versions of the installer added a pstack gate in `.agents/hooks/` and `.codex/hooks.json`. The next update removes it and leaves your own hooks alone. If you have changed the gate, it stays and is yours.

## Notes

- Codex has no folder for always-on rules, so with `--with-instructions` the installer adds one line to `AGENTS.md` in the project root:

  ```text
  Always read and follow .agents/personal-instructions.md before any coding task.
  ```

  It creates `AGENTS.md` if it is missing and never adds the line twice.
- Codex reads skills from `.agents/skills` in every folder from where you start it up to the repository root, so start Codex inside the project.
