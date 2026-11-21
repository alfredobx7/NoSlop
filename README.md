# Skills

This repo is to store skills for Claude code and Codex.

Min samling av agent-skills (SKILL.md) för Claude Code, Codex och andra AI-kodagenter.
Skills är grupperade efter källa. Varje källa har sin ursprungliga licens i sin mapp.

## Innehåll

### [superpowers](skills/superpowers) — från [obra/superpowers](https://github.com/obra/superpowers) (MIT)

| Skill | Beskrivning |
|---|---|
| [brainstorming](skills/superpowers/brainstorming) | Utforska idéer och krav innan något skapas eller byggs |
| [executing-plans](skills/superpowers/executing-plans) | Genomför en implementationsplan steg för steg |
| [systematic-debugging](skills/superpowers/systematic-debugging) | Metodisk felsökning innan man föreslår en fix |
| [using-git-worktrees](skills/superpowers/using-git-worktrees) | Isolerad arbetsyta med git worktrees |
| [writing-plans](skills/superpowers/writing-plans) | Skriv en plan för flerstegsuppgifter innan kodning |

### [mattpocock](skills/mattpocock) — från [mattpocock/skills](https://github.com/mattpocock/skills) (MIT)

| Skill | Beskrivning |
|---|---|
| [domain-modeling](skills/mattpocock/domain-modeling) | Domänmodell, GLOSSARY.md och ADR:er |
| [grill-with-docs](skills/mattpocock/grill-with-docs) | Granska en plan hårt mot projektets dokumentation |
| [grilling](skills/mattpocock/grilling) | Stresstesta en plan, ett beslut eller en idé |

### [ponytail](skills/ponytail) — från [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) (MIT)

| Skill | Beskrivning |
|---|---|
| [ponytail](skills/ponytail/ponytail) | "Lat senior-utvecklare": minsta ändringen som löser uppgiften |
| [ponytail-audit](skills/ponytail/ponytail-audit) | Kvalitetsgranskning av hela repot |
| [ponytail-debt](skills/ponytail/ponytail-debt) | Lista alla `shortcut:`-kommentarer som teknisk skuld |
| [ponytail-gain](skills/ponytail/ponytail-gain) | Visa uppmätta besparingar |
| [ponytail-help](skills/ponytail/ponytail-help) | Snabbreferens för ponytail |
| [ponytail-review](skills/ponytail/ponytail-review) | Kvalitetsgranskning av en ändring |

## Installera

Kopiera en skill-mapp till din agents skills-mapp, t.ex. för Claude Code:

```powershell
Copy-Item -Recurse skills\superpowers\brainstorming $HOME\.claude\skills\
```

`skills-lock.json` anger exakt vilken commit i originalrepot varje skill kommer från.
