# Skills

This repo is to store skills for Claude code and Codex.

Min samling av agent-skills (SKILL.md) för Claude Code, Codex och andra AI-kodagenter.
Alla skills ligger i `.claude/skills/`. Varje källas licens ligger där som `LICENSE-<källa>`.

## Innehåll

### superpowers — från [obra/superpowers](https://github.com/obra/superpowers) (MIT)

| Skill | Beskrivning |
|---|---|
| [brainstorming](.claude/skills/brainstorming) | Utforska idéer och krav innan något skapas eller byggs |
| [executing-plans](.claude/skills/executing-plans) | Genomför en implementationsplan steg för steg |
| [systematic-debugging](.claude/skills/systematic-debugging) | Metodisk felsökning innan man föreslår en fix |
| [using-git-worktrees](.claude/skills/using-git-worktrees) | Isolerad arbetsyta med git worktrees |
| [writing-plans](.claude/skills/writing-plans) | Skriv en plan för flerstegsuppgifter innan kodning |

### mattpocock — från [mattpocock/skills](https://github.com/mattpocock/skills) (MIT)

| Skill | Beskrivning |
|---|---|
| [domain-modeling](.claude/skills/domain-modeling) | Domänmodell, GLOSSARY.md och ADR:er |
| [grill-with-docs](.claude/skills/grill-with-docs) | Granska en plan hårt mot projektets dokumentation |
| [grilling](.claude/skills/grilling) | Stresstesta en plan, ett beslut eller en idé |
| [grill-me](.claude/skills/grill-me) | Egen genväg: `/grill-me` startar grilling |

### ponytail — från [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) (MIT)

| Skill | Beskrivning |
|---|---|
| [ponytail](.claude/skills/ponytail) | "Lat senior-utvecklare": minsta ändringen som löser uppgiften |
| [ponytail-audit](.claude/skills/ponytail-audit) | Kvalitetsgranskning av hela repot |
| [ponytail-debt](.claude/skills/ponytail-debt) | Lista alla `shortcut:`-kommentarer som teknisk skuld |
| [ponytail-gain](.claude/skills/ponytail-gain) | Visa uppmätta besparingar |
| [ponytail-help](.claude/skills/ponytail-help) | Snabbreferens för ponytail |
| [ponytail-review](.claude/skills/ponytail-review) | Kvalitetsgranskning av en ändring |

### ui-ux-pro-max — från [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) (MIT)

Kräver Python 3. Sökvägarna i `SKILL.md` är ändrade till `${CLAUDE_SKILL_DIR}`, och källans testfiler är inte med.

| Skill | Beskrivning |
|---|---|
| [ui-ux-pro-max](.claude/skills/ui-ux-pro-max) | Sökbar databas med stilar, färger, typsnitt och UX-regler för gränssnitt |

### Egna

| Skill | Beskrivning |
|---|---|
| [personal-instructions](.claude/skills/personal-instructions) | Mina personliga regler för kod som AI skriver (se [Personliga instruktioner](#personliga-instruktioner)) |

## Installera

Kopiera hela `.claude`-mappen till roten av ditt projekt och starta en ny session i Claude Code.
Från det här repots rot:

```powershell
Copy-Item -Recurse -Force .claude C:\sökväg\till\projektet\
```

Eller en gång för alla projekt på datorn:

```powershell
New-Item -ItemType Directory -Force "$HOME\.claude\skills" | Out-Null
Copy-Item -Recurse -Force .claude\skills\* "$HOME\.claude\skills\"
```

För Codex: kopiera innehållet i `.claude/skills` till `.agents/skills` i projektet.

## Personliga instruktioner

`personal-instructions` innehåller mina egna regler för kod som AI skriver.

**Det räcker att lägga mappen i projektet.** Agenten hittar skillen själv och använder den vid kodarbete.
En skill laddas dock bara när agenten själv bedömer att den passar. Vill du vara säker på att reglerna
alltid gäller lägger du till en rad i projektets instruktionsfil (steg 2 nedan).

### Claude Code

1. Kopiera mappen till projektet:

   ```powershell
   Copy-Item -Recurse -Force .claude\skills\personal-instructions C:\sökväg\till\projektet\.claude\skills\
   ```

2. Lägg till den här raden i `CLAUDE.md` i projektets rot. Filen skapas om den inte finns:

   ```powershell
   Add-Content C:\sökväg\till\projektet\CLAUDE.md "@.claude/skills/personal-instructions/SKILL.md"
   ```

   Claude Code läser då in reglerna i början av varje session.

### Codex

1. Kopiera mappen till `.agents\skills` i projektet:

   ```powershell
   Copy-Item -Recurse -Force .claude\skills\personal-instructions C:\sökväg\till\projektet\.agents\skills\
   ```

2. Lägg till den här raden i `AGENTS.md` i projektets rot:

   ```powershell
   Add-Content C:\sökväg\till\projektet\AGENTS.md "Always read and follow .agents/skills/personal-instructions/SKILL.md before any coding task."
   ```

   Codex kan inte importera andra filer med `@`, så raden säger i stället åt agenten att läsa filen.

## Regler, så att det alltid fungerar

- Mappen måste heta `.claude` och ligga i projektets rot (inte i t.ex. `Skills.md/`).
- Varje skill ligger direkt i `.claude/skills/<namn>/SKILL.md`, utan undergrupper.
- Lägg in riktiga filer, inga länkar. Länkar blir tomma mappar när de kopieras.

`skills-lock.json` anger vilken commit i originalrepot varje hämtad skill kommer från.
