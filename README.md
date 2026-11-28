<div align="center">
<pre>
┌──────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                                                                                  │
│  ██████        ████                    ██████████████  ████                                      │
│  ██████        ████                    ██████████████  ████                                      │
│  ████████      ████                    ████            ████                                      │
│  ████████      ████                    ████            ████                                      │
│  ████  ████    ████    ████████████    ████            ████    ████████████    ████████████      │
│  ████  ████    ████    ████████████    ████            ████    ████████████    ████████████      │
│  ████    ████  ████  ████        ████  ██████████████  ████  ████        ████  ████      ████    │
│  ████    ████  ████  ████        ████  ██████████████  ████  ████        ████  ████      ████    │
│  ████      ████████  ████        ████            ████  ████  ████        ████  ████      ████    │
│  ████      ████████  ████        ████            ████  ████  ████        ████  ████      ████    │
│  ████        ██████  ████        ████            ████  ████  ████        ████  ████      ████    │
│  ████        ██████  ████        ████            ████  ████  ████        ████  ████      ████    │
│  ████          ████    ████████████    ██████████████  ████    ████████████    ████████████      │
│  ████          ████    ████████████    ██████████████  ████    ████████████    ████████████      │
│                                                                                ████              │
│                                                                                ████              │
│                                                                                ████              │
│                                                                                ████              │
│                                                                                                  │
└──────────────────────────────────────────────────────────────────────────────────────────────────┘
</pre>
</div>










# Skills

A curated collection of agent skills and personal coding instructions for **Claude Code**, **Codex**, **Cursor** and **Grok**.

Every skill uses the open `SKILL.md` format, so the repository keeps a single copy of each one. A small installer puts the skills, the supporting files and the personal instructions in the right place for each agent.

The main skill is **`/poteto-mode`** from [pstack](#pstack-main-skill-set). Start every task that needs rigor with it.

## Contents

- [Quick start](#quick-start)
- [Install commands](#install-commands)
- [What gets installed](#what-gets-installed)
- [Updating a project](#updating-a-project)
- [Repository layout](#repository-layout)
- [Skills](#skills)
- [Personal instructions](#personal-instructions)
- [Maintaining this repository](#maintaining-this-repository)
- [Sources and licenses](#sources-and-licenses)

## Quick start

1. Clone the repository with GitHub Desktop, or run:

   ```powershell
   git clone https://github.com/barrettaalfredo-hue/Skills.git
   ```

2. From the repository root, install everything into your project:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\install.ps1 -Agent all -Project C:\path\to\your\project
   ```

3. Start a new agent session in the project and type `/poteto-mode` followed by your task.

`-ExecutionPolicy Bypass` applies only to this one run. It lets Windows run the installer without changing any system setting.

## Install commands

Run each command from the root of this repository. Replace `C:\path\to\your\project` with your project folder.

| Agent | Command |
|---|---|
| All four | `powershell -ExecutionPolicy Bypass -File .\install.ps1 -Agent all -Project C:\path\to\your\project` |
| Claude Code | `powershell -ExecutionPolicy Bypass -File .\install.ps1 -Agent claude -Project C:\path\to\your\project` |
| Codex | `powershell -ExecutionPolicy Bypass -File .\install.ps1 -Agent codex -Project C:\path\to\your\project` |
| Cursor | `powershell -ExecutionPolicy Bypass -File .\install.ps1 -Agent cursor -Project C:\path\to\your\project` |
| Grok | `powershell -ExecutionPolicy Bypass -File .\install.ps1 -Agent grok -Project C:\path\to\your\project` |

To install for more than one agent, separate the names with commas: `-Agent claude,cursor`.

On macOS or Linux, install [PowerShell 7](https://learn.microsoft.com/powershell/scripting/install/installing-powershell) and run:

```bash
pwsh ./install.ps1 -Agent all -Project ~/path/to/your/project
```

## What gets installed

Each agent gets its own folder in the project root. The installer copies the same skills, subagents and docs into every folder you choose.

| Agent | Project folder | Skills | Personal instructions | How the instructions load |
|---|---|---|---|---|
| Claude Code | `.claude/` | `.claude/skills/` | `.claude/rules/personal-instructions.md` | Automatically, every session |
| Codex | `.agents/` | `.agents/skills/` | `.agents/personal-instructions.md` | Through a line the installer adds to `AGENTS.md` |
| Cursor | `.cursor/` | `.cursor/skills/` | `.cursor/rules/personal-instructions.mdc` | As an always-applied rule |
| Grok | `.grok/` | `.grok/skills/` | `.grok/rules/personal-instructions.md` | Automatically, every session |

Each agent folder also gets:

- `agents/`: the pstack subagents `poteto-agent` and `comment-sicko`.
- `docs/`: the pstack guide and the Claude Code adapter that the skills link to.

The skills, subagents and docs must stay together, because the pstack skills link to each other through relative paths.

**Using several agents in one project.** Cursor and Grok also read Claude Code's `.claude/` folder. If you install for Claude Code and for Cursor or Grok in the same project, those agents may list each skill twice. Install only for the agents you actually use in that project.

## Updating a project

1. Pull the latest changes in this repository: **Pull origin** in GitHub Desktop, or `git pull`.
2. Run the same install command again.

A project never updates by itself, because the installer copies files. Running it again overwrites files that have the same name. It never deletes anything, so a skill that was removed from this repository stays in the project until you delete its folder yourself.

## Repository layout

```text
Skills/
├── skills/          All skills, one folder per skill. Edit skills here.
├── agents/          Subagent definitions used by pstack.
├── docs/            pstack guide, Claude Code adapter and the pstack README.
├── instructions/    personal-instructions.md, the only copy of the personal rules.
├── claude/          Claude Code install target and notes.
├── codex/           Codex install target and notes.
├── cursor/          Cursor install target and notes.
├── grok/            Grok install target and notes.
├── install.ps1      Installer for one, several or all agents.
└── skills-lock.json Source commit for each skill fetched from another repository.
```

Each agent folder holds a `target.psd1` file, which tells the installer where the agent expects its files, and a `README.md` with agent-specific notes.

## Skills

### pstack (main skill set)

From [cursor/plugins](https://github.com/cursor/plugins/tree/main/pstack). Start with `/poteto-mode`. It matches the task to one of 22 playbooks, such as bug fix, feature, refactoring or opening a pull request, and calls the other pstack skills as the steps need them.

| Skill | What it does |
|---|---|
| [poteto-mode](skills/poteto-mode) | **The main skill.** Picks a playbook, opens a to-do list and runs the rest of pstack. Invoked only with `/poteto-mode`. |
| [poteto-help](skills/poteto-help) | Helps pick the right pstack skill, playbook or principle. |
| [setup-pstack](skills/setup-pstack) | Optional. Chooses which model pstack uses for each role. |
| [architect](skills/architect) | Sketches types, signatures and modules before code is written. |
| [arena](skills/arena) | Runs several candidates on the same task and keeps the strongest result. |
| [swarm](skills/swarm) | Fans out parallel workers and merges their results into one report. |
| [interrogate](skills/interrogate) | Adversarial, multi-model review of code or a pull request. |
| [blast-radius](skills/blast-radius) | Finds what a change could break outside the diff. |
| [correct](skills/correct) | Finds mistakes agents keep repeating in a repository and makes them impossible. |
| [how](skills/how) | Explains how a piece of code works before you change it. |
| [why](skills/why) | Explains why code works the way it does: rationale, regressions, history. |
| [teach](skills/teach) | Explains a body of work so a person actually understands it. |
| [bro](skills/bro) | Restates the last reply in plain language. |
| [in-your-own-words](skills/in-your-own-words) | Restates what the agent believes your goal is. |
| [ketchup](skills/ketchup) | Catches you up on what happened since your last message. |
| [ketchup-video](skills/ketchup-video) | Same as `ketchup`, as a short subtitled video. |
| [sharpen](skills/sharpen) | Makes a task deeper, not bigger, and rewrites the prompt. |
| [reframe](skills/reframe) | Teaches the expert vocabulary for what you are building. |
| [figure-it-out](skills/figure-it-out) | Designs a playbook for a large or unusual task. |
| [no-comments](skills/no-comments) | Runs the Comment Sicko reviewer and removes unnecessary comments. |
| [unslop](skills/unslop) | Removes typical AI phrasing from text. |
| [technical-writing](skills/technical-writing) | A layered standard for technical documentation. |
| [tdd](skills/tdd) | Test-driven development, when you ask for it. |
| [typescript-best-practices](skills/typescript-best-practices) | TypeScript rules for `.ts` and `.tsx` files. |
| [benchmark-checklist](skills/benchmark-checklist) | Checks that a performance measurement is sound. |
| [create-verification-skill](skills/create-verification-skill) | Generates a skill that tests your app the way a user would. |
| [maintain-verification-skill](skills/maintain-verification-skill) | Keeps that verification skill in line with the code. |
| [create-formal-verification-skill](skills/create-formal-verification-skill) | Generates formal verification where bugs cost the most. |
| [maintain-formal-verification-skill](skills/maintain-formal-verification-skill) | Keeps formal verification in line with the code. |
| [statechart](skills/statechart) | Checks a TLA+ state model and draws it. |
| [make-bot-ui](skills/make-bot-ui) | Builds user interfaces for bots. |
| [show-me-your-work](skills/show-me-your-work) | Keeps a decision log for long or unattended runs. |
| [recall](skills/recall) | Rebuilds recent working context from chat history. |
| [reflect](skills/reflect) | Turns lessons from a chat into edits to existing skills. |
| [automate-me](skills/automate-me) | Builds your own `<name>-mode` skill from how you work. |
| `principle-*` (24 skills) | One engineering principle each, such as `principle-fix-root-causes`. `poteto-mode` reads them itself. |

Notes:

- pstack is built for Cursor. Steps that need Cursor-only features, such as Bugbot or Automations, are skipped with a short note in other agents.
- Here pstack is installed as ordinary skills, not as a plugin, so the command is `/poteto-mode`, not `/pstack:poteto-mode`.
- `/setup-pstack` is optional. Without it, pstack uses its default models. If you run it, it writes a global file: `~/.claude/rules/pstack-models.md`.
- Some scripts in `poteto-mode` and `statechart` are TypeScript and run with [Bun](https://bun.sh) when a step needs them.
- The full pstack README is in [docs/pstack-README.md](docs/pstack-README.md), and the guide starts at [docs/guide](docs/guide/README.md).

### ponytail

From [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail).

| Skill | What it does |
|---|---|
| [ponytail](skills/ponytail) | "Lazy senior developer" mode: the smallest change that fully solves the task. |
| [ponytail-audit](skills/ponytail-audit) | Quality audit of a whole repository. |
| [ponytail-review](skills/ponytail-review) | Quality review of a single change or pull request. |
| [ponytail-debt](skills/ponytail-debt) | Lists every `shortcut:` comment as technical debt. |
| [ponytail-gain](skills/ponytail-gain) | Shows ponytail's measured savings. |
| [ponytail-help](skills/ponytail-help) | Quick reference for ponytail. |

### mattpocock

From [mattpocock/skills](https://github.com/mattpocock/skills).

| Skill | What it does |
|---|---|
| [grilling](skills/grilling) | Stress-tests a plan, decision or idea through relentless questions. |
| [grill-with-docs](skills/grill-with-docs) | Same interview, and writes ADRs and a glossary along the way. |
| [grill-me](skills/grill-me) | Shortcut: `/grill-me` starts `grilling`. |
| [domain-modeling](skills/domain-modeling) | Builds the domain model: `GLOSSARY.md` and ADRs. |

### ui-ux-pro-max

From [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill).

| Skill | What it does |
|---|---|
| [ui-ux-pro-max](skills/ui-ux-pro-max) | Searchable database of styles, colors, fonts and UX rules for interfaces. |

Requires Python 3. Its script paths use `${CLAUDE_SKILL_DIR}`, which only Claude Code fills in. In other agents the skill still reads, but the agent may need to locate the scripts itself.

## Personal instructions

[`instructions/personal-instructions.md`](instructions/personal-instructions.md) holds my rules for AI-written code: ask when unsure, no comments, one feature per folder, a lint rule for every fix, never push to `main`, test before every commit, an independent review, and a plain-Swedish summary at the end.

They are instructions, not a skill, so they have no slash command. The installer places them where each agent loads them at the start of every session (see [What gets installed](#what-gets-installed)).

## Maintaining this repository

**Edit a skill:** change it in `skills/`, then rerun the installer in each project.

**Add a skill:** create `skills/<name>/SKILL.md`, with `name` and `description` in the frontmatter. Use real files, not links: links turn into empty folders when copied.

**Add an agent:**

1. Create a folder named after the agent, with a `target.psd1` like the existing ones:

   ```powershell
   @{
       DisplayName      = 'New Agent'
       Folder           = '.newagent'
       InstructionsPath = 'rules/personal-instructions.md'
   }
   ```

   Optional keys: `InstructionsHeader` (text placed before the instructions, as Cursor needs) and `AgentsMdLine` (a line added to the project's `AGENTS.md`, as Codex needs).

2. Add the agent's name to `ValidateSet` and `$AllAgents` in `install.ps1`.

## Sources and licenses

All third-party skills are MIT licensed. Each source's license is kept in `skills/` as `LICENSE-<source>`.

| Source | Skills | License file |
|---|---|---|
| [cursor/plugins](https://github.com/cursor/plugins) (pstack 0.15.48, commit `b7b93c3`) | pstack, subagents, docs | `LICENSE-pstack` |
| [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) | ponytail | `LICENSE-ponytail` |
| [mattpocock/skills](https://github.com/mattpocock/skills) | grilling, grill-with-docs, domain-modeling | `LICENSE-mattpocock` |
| [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | ui-ux-pro-max | `LICENSE-ui-ux-pro-max` |

`skills-lock.json` records the source commit for the ponytail, mattpocock and ui-ux-pro-max skills.

Local changes to third-party files:

- pstack: the links in `docs/pstack-README.md` and one link in `skills/poteto-help/SKILL.md` were adjusted for this layout.
- ui-ux-pro-max: script paths use `${CLAUDE_SKILL_DIR}`, and the source's test files are not included.
