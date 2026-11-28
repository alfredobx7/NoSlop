# Codex

## Install

From the repository root:

```powershell
powershell -ExecutionPolicy Bypass -File .\install.ps1 -Agent codex -Project C:\path\to\your\project
```

## What goes where

| Item | Project path | How Codex uses it |
|---|---|---|
| Skills | `.agents/skills/` | Listed with `/skills` or `$`. Codex can also pick a skill when the task matches its description. |
| Subagents | `.agents/agents/` | Not used by Codex. Copied only so the pstack links resolve. |
| Docs | `.agents/docs/` | Read by the pstack skills through relative links. |
| Personal instructions | `.agents/personal-instructions.md` | Loaded through `AGENTS.md`. |

## Notes

- Codex has no folder for always-on rules, so the installer adds one line to `AGENTS.md` in the project root:

  ```text
  Always read and follow .agents/personal-instructions.md before any coding task.
  ```

  It creates `AGENTS.md` if it is missing and never adds the line twice.
- Codex reads skills from `.agents/skills` in every folder from where you start it up to the repository root, so start Codex inside the project.
