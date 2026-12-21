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
| pstack gate (left out with `--without-hooks`) | `.agents/hooks/` and `.codex/hooks.json` | Hooks that stop code edits until pstack has been read in the session. |

## The pstack gate

Codex runs project hooks only after you review them once: type `/hooks` in Codex and trust the NoSlop hooks.

Then, in every session:

- A code edit with `apply_patch` is stopped until pstack has been read. Text files such as `.md` can always be edited.
- pstack counts as read when a command shows the whole of `.agents/skills/poteto-mode/SKILL.md`, for example with `cat`, or when you type `$poteto-mode`. Part of the file does not count.
- A new session, `/clear` or a compaction locks the edits again.
- `gh pr merge` is stopped, because only you merge. If the project has the NoSlop checks, `gh pr create` and `gh pr edit` are stopped too, and the agent uses `node checks/pr.mjs` instead.

The gate is a guardrail, not a lock. If the gate's files are missing, code edits are stopped, but Codex lets edits through when a hook times out or crashes in another way, and an agent can still change files with shell commands. The git hooks from `/noslop-setup` are what stop code without a green check.

If `.codex/hooks.json` already exists, the installer keeps your hooks and adds its own. If it cannot read the file, it leaves it alone and says so.

## Notes

- Codex has no folder for always-on rules, so with `--with-instructions` the installer adds one line to `AGENTS.md` in the project root:

  ```text
  Always read and follow .agents/personal-instructions.md before any coding task.
  ```

  It creates `AGENTS.md` if it is missing and never adds the line twice.
- Codex reads skills from `.agents/skills` in every folder from where you start it up to the repository root, so start Codex inside the project.
