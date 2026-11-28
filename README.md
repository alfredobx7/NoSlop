# Skills

This repo is to store skills for Claude code and Codex.

Min samling av agent-skills (SKILL.md) för Claude Code, Codex och andra AI-kodagenter.
Alla skills ligger i `.claude/skills/`. Varje källas licens ligger där som `LICENSE-<källa>`.

## Innehåll

### pstack — från [cursor/plugins](https://github.com/cursor/plugins/tree/main/pstack) (MIT)

**Min huvud-skill.** Börja varje uppgift som kräver noggrannhet med `/poteto-mode`. Den matchar uppgiften mot
en av 22 playbooks, till exempel buggfix, feature, refaktorering eller PR, och kör de andra skillsen själv när ett steg behöver dem.
Övriga pstack-skills behöver du sällan anropa själv.

Hämtad från `harness/pstack/claude-code` i commit `b7b93c3` (2026-11-26), pstack version 0.15.48.
Hela paketet är med: 59 skills, två subagenter i `.claude/agents/` och guiden i `.claude/docs/`.
pstacks egen README ligger i [`.claude/README.md`](.claude/README.md). Den nya guiden börjar i [`.claude/docs/guide`](.claude/docs/guide/README.md).

| Skill | Beskrivning |
|---|---|
| [poteto-mode](.claude/skills/poteto-mode) | **Huvud-skillen.** Väljer playbook, gör en att göra-lista och kör resten av pstack. Startas bara med `/poteto-mode` |
| [poteto-help](.claude/skills/poteto-help) | Hjälp med pstack: vilken skill, playbook eller princip som passar |
| [setup-pstack](.claude/skills/setup-pstack) | Välj vilka modeller pstack använder per roll (valfritt, se nedan) |
| [architect](.claude/skills/architect) | Skissa typer, signaturer och moduler innan koden skrivs |
| [arena](.claude/skills/arena) | Flera parallella förslag på samma uppgift, väljer det bästa och lånar det starkaste från resten |
| [swarm](.claude/skills/swarm) | Många parallella agenter som samlar ihop till en rapport |
| [interrogate](.claude/skills/interrogate) | Hård granskning av kod eller PR, med flera modeller |
| [blast-radius](.claude/skills/blast-radius) | Hitta vad en ändring kan förstöra utanför själva diffen |
| [correct](.claude/skills/correct) | Hitta misstag agenter upprepar i repot och gör dem omöjliga |
| [how](.claude/skills/how) | "Hur fungerar X?" och genomgång av kod innan ändring |
| [why](.claude/skills/why) | "Varför är X så här?", designbeslut, regressioner |
| [teach](.claude/skills/teach) | Förklarar ett arbete så att en människa förstår det |
| [bro](.claude/skills/bro) | Säger om senaste svaret på enkelt språk |
| [in-your-own-words](.claude/skills/in-your-own-words) | Agenten säger med egna ord vad den tror att du vill |
| [ketchup](.claude/skills/ketchup) | Sammanfattar vad som hänt i chatten sedan ditt senaste meddelande |
| [ketchup-video](.claude/skills/ketchup-video) | Som ketchup, men som en kort video |
| [sharpen](.claude/skills/sharpen) | Gör en uppgift djupare, inte större, och skriver om prompten |
| [reframe](.claude/skills/reframe) | Lär ut fackorden för det du bygger |
| [figure-it-out](.claude/skills/figure-it-out) | Gör en egen playbook för stora eller ovanliga uppgifter |
| [no-comments](.claude/skills/no-comments) | Kommentargranskaren Comment Sicko tar bort onödiga kommentarer |
| [unslop](.claude/skills/unslop) | Tar bort typiska AI-formuleringar ur text |
| [technical-writing](.claude/skills/technical-writing) | Standard för teknisk dokumentation |
| [tdd](.claude/skills/tdd) | Testdriven utveckling, när du ber om det |
| [typescript-best-practices](.claude/skills/typescript-best-practices) | TypeScript-regler för .ts- och .tsx-filer |
| [benchmark-checklist](.claude/skills/benchmark-checklist) | Kontrollerar att en prestandamätning håller |
| [create-verification-skill](.claude/skills/create-verification-skill) | Skapar en skill som testar appen som en användare |
| [maintain-verification-skill](.claude/skills/maintain-verification-skill) | Håller den skillen i fas med koden |
| [create-formal-verification-skill](.claude/skills/create-formal-verification-skill) | Skapar formell verifiering där buggar kostar mest |
| [maintain-formal-verification-skill](.claude/skills/maintain-formal-verification-skill) | Håller den formella verifieringen i fas med koden |
| [statechart](.claude/skills/statechart) | Kontrollerar en TLA+-modell av tillstånd och ritar den |
| [make-bot-ui](.claude/skills/make-bot-ui) | Bygger gränssnitt för botar |
| [show-me-your-work](.claude/skills/show-me-your-work) | Logg över beslut vid långa eller obevakade körningar |
| [recall](.claude/skills/recall) | Återskapar senaste arbetssammanhanget från chatthistoriken |
| [reflect](.claude/skills/reflect) | Hittar lärdomar i chatten och lägger in dem i rätt skill |
| [automate-me](.claude/skills/automate-me) | Gör en egen `<namn>-mode`-skill av hur du brukar arbeta |
| `principle-*` (24 st) | En princip per skill, till exempel `principle-fix-root-causes`. `poteto-mode` läser dem själv |

Subagenter i `.claude/agents/`: `poteto-agent` (hjälpagent som `poteto-mode` startar) och `comment-sicko` (kommentargranskare som `/no-comments` använder).

Bra att veta:
- **Inga prefix.** I plugin-versionen heter kommandot `/pstack:poteto-mode`. Här är pstack vanliga skills, så det heter bara `/poteto-mode`.
- **`/setup-pstack` är valfritt.** Utan den används pstacks standardmodeller. Kör du den skriver den en global fil, `~/.claude/rules/pstack-models.md`.
- **Byggt för Cursor.** Steg som kräver Cursor-funktioner, till exempel Bugbot eller automations, hoppas över med en kort notering.
- **Mappar som hör ihop.** Skillsen länkar till `.claude/docs/` och `.claude/agents/`, så de mapparna måste följa med.
- **Bun för vissa skript.** Några skript i `poteto-mode` och `statechart` är TypeScript och körs med Bun när ett steg behöver dem.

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
För pstack kopierar du också `.claude/docs` till `.agents/docs` och `.claude/README.md` till `.agents/README.md`, annars blir skillsens länkar trasiga.
Subagenterna i `.claude/agents` fungerar bara i Claude Code.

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
- Kopiera hela `.claude`, inte bara `skills`. pstack behöver även `.claude/agents`, `.claude/docs` och `.claude/README.md`.
- Lägg in riktiga filer, inga länkar. Länkar blir tomma mappar när de kopieras.

`skills-lock.json` anger vilken commit i originalrepot varje hämtad skill kommer från.
