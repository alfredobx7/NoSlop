# Claude Code

## Install

From your project folder, with `C:\path\to\Skills` replaced by the folder where you cloned this repository:

```powershell
powershell -ExecutionPolicy Bypass -File C:\path\to\Skills\install.ps1 -Agent claude
```

## What goes where

| Item | Project path | How Claude Code uses it |
|---|---|---|
| Skills | `.claude/skills/` | Listed in the `/` menu. Claude can also load a skill when the task matches its description. |
| Subagents | `.claude/agents/` | Available as subagent types, such as `poteto-agent`. |
| Docs | `.claude/docs/` | Read by the pstack skills through relative links. |
| Personal instructions | `.claude/rules/personal-instructions.md` | Loaded automatically at the start of every session. |

## Notes

- The installer does not touch `CLAUDE.md`.
- If an older setup put `@.claude/personal-instructions.md` in `CLAUDE.md`, remove that line and delete `.claude/personal-instructions.md`, so the rules are not loaded twice.
- `ui-ux-pro-max` works fully here, because Claude Code fills in `${CLAUDE_SKILL_DIR}`.
