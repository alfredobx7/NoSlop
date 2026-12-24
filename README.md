<p align="center">
  <img src="NoSlop.svg" alt="NoSlop" width="100%">
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: Apache 2.0" src="https://img.shields.io/badge/license-Apache--2.0-blue"></a>
</p>

# NoSlop

NoSlop is my workflow for building software with AI agents, packaged so anyone can use it. It works in **Claude Code**, **Codex**, **Cursor**, **Grok** and **OpenCode**, and you install it with one command.

## What NoSlop is

At its core are two parts I wrote myself:

- **The rules.** How the agent plans, tests, writes and hands over work. Ask everything while planning, then work without interrupting. Test first. No comments in code, except `WHY:` with a reason and a link to prove why the code is written in that way. One branch per change. They are [optional](#personal-instructions-optional): add `--with-instructions` when you install.
- **`noslop-setup` and the checks.** One command adds the [checks](#checks-for-your-project) to any project, new or old. Git then stops code that has not passed them, and a dashboard shows you what really ran.

Around that core I have added skills from other projects, and made them work with the rules:

| Part | What it adds | From |
|---|---|---|
| [pstack](#pstack-main-skill-set) | Playbooks and engineering principles for the work itself, started with `/poteto-mode` | [cursor/plugins](https://github.com/cursor/plugins/tree/main/pstack) |
| [ponytail](#ponytail) | The smallest change that solves the task | [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) |
| [grilling and domain modeling](#mattpocock) | Hard questions before a plan is accepted | [mattpocock/skills](https://github.com/mattpocock/skills) |
| [ui-ux-pro-max](#ui-ux-pro-max) | Design rules for interfaces | [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) |

Where they disagree, the rules decide. ponytail allows comments, for example, and the rules do not.

## Why the checks

A skill is only text. An agent can forget it, skip a test, or write "all tests pass" without running them. The checks do not depend on the agent remembering anything:

| The agent says | NoSlop checks |
|---|---|
| "The tests pass." | They run again on a clean copy of the commit. A push needs that exact commit to be green. |
| "I wrote a test for it." | The new test also runs on the old code, where it must fail. A test that always passes is stopped. |
| "I followed the rules." | Lint, types, comments, timers and secrets are checked at every commit. Only new errors stop, so an old project can start today. |
| "I read the instructions." | In Claude Code, code cannot be edited with the edit tools until the workflow has been read in that session. |
| "Here is the pull request." | The description is checked, and the test results come from the real check. |

## The workflow

1. **Plan together.** The agent asks everything it needs, and you agree on the plan.
2. **It builds alone, in its own branch.** Test first, small changes, and an independent review before every push.
3. **The checks run.** A commit check at every commit, and a push check before every push.
4. **You look at the dashboard.** Every branch, check, file and test, with the full output.
5. **You merge.** The agent may push and open the pull request. Only you merge.

Every rule came from a mistake an agent really made: tests that passed without the code, a test suite that hung for hours, an AI name in git history. Each of them is now a check.

## Contents

- [What NoSlop is](#what-noslop-is)
- [Why the checks](#why-the-checks)
- [The workflow](#the-workflow)
- [Install](#install)
- [First run](#first-run)
- [Checks for your project](#checks-for-your-project)
- [What gets installed](#what-gets-installed)
- [Updating and removing](#updating-and-removing)
- [Skills](#skills)
- [Personal instructions (optional)](#personal-instructions-optional)
- [Contributing](#contributing)
- [Sources and licenses](#sources-and-licenses)

## Install

Open a terminal in your project folder and run the line for your agent. It needs [Node.js](https://nodejs.org) 18.17 or later and is the same command on Windows, macOS and Linux. The first time, npx asks "Ok to proceed?" before it downloads NoSlop: answer `y`.

| Agent | Command |
|---|---|
| Claude Code | `npx github:alfredobx7/NoSlop claude` |
| Codex | `npx github:alfredobx7/NoSlop codex` |
| Cursor | `npx github:alfredobx7/NoSlop cursor` |
| Grok | `npx github:alfredobx7/NoSlop grok` |
| OpenCode | `npx github:alfredobx7/NoSlop opencode` |
| All five | `npx github:alfredobx7/NoSlop all` |

**Your own files are safe.** Before anything is written, the installer compares every file with what is already in the project. If you have your own skill, subagent or document with the same name, it stops, changes nothing and lists them. You then choose: `--keep-mine` keeps yours and installs the rest, and `--replace` replaces the ones that cannot be merged, after copying the originals to `.noslop-backup/`.

Name several agents with spaces or commas, for example `npx github:alfredobx7/NoSlop claude cursor`.

Options:

| Option | What it does |
|---|---|
| `--project <folder>` | Installs into that folder instead of the one the terminal is in. |
| `--with-instructions` | Also installs the [personal instructions](#personal-instructions-optional), which the agent then loads every session. |
| `--keep-mine` | Keeps the files that you already have under the same name, and installs everything else. The choice is remembered for the next update. |
| `--replace` | Replaces the ones that cannot be merged with the update, after copying your originals to `.noslop-backup/`. |
| `--help` | Shows all options. |

The installer only writes inside the agent's own folder, such as `.claude/`, and to `.noslop-backup/` when you choose `--replace`. It changes nothing else in your project unless you add `--with-instructions`. It refuses to install into the NoSlop repository itself.

**No hooks are installed.** The scripts inside the skills run only when your agent uses the skill. If you want hooks, lint, tests or a sandbox, ask [`/noslop-setup`](#checks-for-your-project), which adds only what you choose. Its hooks for the agent work in Claude Code and Codex so far.

## First run

Start a new agent session in the project, then type `/poteto-mode` followed by your task:

```text
/poteto-mode Add a dark mode toggle to the settings page
```

In OpenCode, skills are not slash commands. Start the prompt with "Use the poteto-mode skill:" instead.

Not sure which skill fits? Ask `/poteto-help`.

## Checks for your project

The skills tell an agent how to work. The checks make sure that it did. Set them up once per project, also when it already has code:

```text
/noslop-setup
```

It is a guide, not a fixed package. In a new project it goes through the idea first, and then the development environment one area at a time: lint, formatting, types, tests, a rule against comments, leaked secrets, git hooks, a sandbox for the tests and checks on GitHub. It recommends a tool for each, and you choose that one, another one or none.

The skill comes from [NoSlop-setup](https://github.com/alfredobx7/NoSlop-setup), which can also be installed alone.

In a project that already has code it first shows everything you have today and whether it works. Then it suggests only what is missing. If you use ESLint, you keep ESLint.

Nothing is added before your yes to one list. Your own files, lint rules and git hooks stay, but some files get extra lines, such as `package.json` and `AGENTS.md`. It never changes anything outside the project: if a file is a link to somewhere else, it stops and tells you.

Old lint and type errors stop nothing, but the build and all tests must pass. The rules are strict: new code comments (except `WHY:` with a reason and a link), timers and `useEffect` are stopped. Changed code needs a new or changed test, or a stated reason.

| When | What happens |
|---|---|
| Every commit | The commit check: lint, types and secrets. Nothing is committed to `main`, and no AI tool is named in the commit. |
| Before a push | The push check: `node checks/check.mjs` runs the same, the build and all tests on a clean copy of the commit. New tests also run on the old code, where they must fail. |
| At the push | Git stops it if that exact commit is not green, or if it goes to `main`. |
| Pull request | `node checks/pr.mjs` checks the description, pushes the branch to GitHub and fills in the test results. Only you merge. |
| On GitHub, if you say yes | Every pull request may change at most 400 lines of code, and lint and tests run again on GitHub's computers. Tests, documentation, lint and lock files do not count. |

**The dashboard** shows every branch with its title, time and result. Choose one to see which lint, type and secret checks ran, every file in the change, and what each test contains. It starts by itself with every new session in Claude Code and Codex and opens in your browser, unless it is already running. Set `"openLog": false` in `checks/settings.json` to never open pages. `node checks/dashboard.mjs --address` says where it is. `/noslop-setup` asks if you want this. Start it yourself with:

```bash
node checks/dashboard.mjs
```

It runs only on your computer and uses no AI. The first project gets http://localhost:4747, and the next one 4748. Claude Code leaves it running until you turn off the computer. With only Codex, it closes with the last Codex session. Stop it with `node checks/dashboard.mjs --stop`. Everything is saved in `.checks/`, which git ignores.

**What it needs:** [Node.js](https://nodejs.org) 22 or later, git, [pnpm](https://pnpm.io) and [gitleaks](https://github.com/gitleaks/gitleaks) 8.25 or later. Python projects also need Python and [uv](https://docs.astral.sh/uv/). Screenshots need Chrome or Edge. The skill lists what is missing and installs it after your yes. The [GitHub CLI](https://cli.github.com) is optional. Without it you get a link where the pull request is filled in.

**Languages and recommended tools:** JavaScript, TypeScript, CSS and HTML with [Biome](https://biomejs.dev) and TypeScript, and Python with [Ruff](https://docs.astral.sh/ruff/) and [Pyright](https://microsoft.github.io/pyright/).

**What works where:**

| | Claude Code | Codex | Cursor, Grok, OpenCode |
|---|---|---|---|
| Checks, log page, git hooks, pull request command | Yes | Yes | Yes, they do not depend on the agent |
| Edits with the edit tools wait until pstack is read (not text files or shell commands) | Yes, tested | Yes, after you trust the hooks with `/hooks` | No, there it is only a written rule |

Good to know:

- The git hooks are on your computer only. Everyone who clones the project installs gitleaks and the project's packages, runs `node checks/install-tools.mjs` if `checks/tools.json` exists, and then `node checks/hooks/turn-on.mjs`. Turn on branch protection on GitHub as well.
- Choose settings in `checks/settings.json`, such as `openLog`, `screenshots` and `mostMinutes`.
- Tested on Windows, and parts of it on Linux. It has not been tried on macOS yet. Please report what you find.

## What gets installed

Each agent gets its own folder in the project root, with the same skills, subagents and docs.

| Agent | Project folder | Skills | Personal instructions, with `--with-instructions` |
|---|---|---|---|
| Claude Code | `.claude/` | `.claude/skills/` | `.claude/rules/personal-instructions.md`, loaded every session |
| Codex | `.agents/` | `.agents/skills/` | `.agents/personal-instructions.md`, loaded through a line added to `AGENTS.md` |
| Cursor | `.cursor/` | `.cursor/skills/` | `.cursor/rules/personal-instructions.mdc`, an always-applied rule |
| Grok | `.grok/` | `.grok/skills/` | `.grok/rules/personal-instructions.md`, loaded every session |
| OpenCode | `.opencode/` | `.opencode/skills/` | `.opencode/personal-instructions.md`, loaded through `.opencode/opencode.json` |

Each agent folder also gets:

- `agents/`: the pstack subagents `poteto-agent` and `comment-sicko`.
- `docs/`: the pstack guide and the Claude Code adapter that the skills link to.

The skills, subagents and docs must stay together, because the pstack skills link to each other through relative paths. Agent-specific notes are in [claude](claude/README.md), [codex](codex/README.md), [cursor](cursor/README.md), [grok](grok/README.md) and [opencode](opencode/README.md).

**Several agents in one project.** Cursor and Grok also read Claude Code's `.claude/` folder, and OpenCode reads both `.claude/skills/` and Codex's `.agents/skills/`. If you install for several of them in the same project, an agent may list each skill twice. Install only for the agents you use there.

## Updating and removing

**Update:** run the same install command again. `github:alfredobx7/NoSlop` always means the newest version on `main`. To install a fixed version instead, add a tag, for example `npx github:alfredobx7/NoSlop#v2.0.0 claude`. The installer remembers what it installed in `noslop-files.json` in the agent folder, so it updates its own files without a question. **You can change the skills and still get updates:** when you have changed a text file, such as a `SKILL.md`, the update is merged with your changes, as git does. It only stops when you and NoSlop have changed the same lines, or when you have changed a program that NoSlop updates. Look at `git diff` after an update. To drop your changes and get NoSlop's own version of a file back, delete it and install again. If you installed NoSlop before this list existed, it asks once: choose `--replace` if you never changed the files. It never deletes anything, so a skill that was removed from NoSlop stays in your project until you delete it.

See what has changed in the [changelog](CHANGELOG.md). If you installed the personal instructions, add `--with-instructions` again, or you keep the old ones.

The checks in a project are copies, and the installer does not change them. After the install command, ask `/noslop-setup` to update the checks. Your settings, your own hooks and your own rules stay.

**Remove:** delete `skills/`, `agents/` and `docs/` inside the agent folder, for example `.claude/skills/`, `.claude/agents/` and `.claude/docs/`. If you keep your own skills or subagents in those folders, delete only the NoSlop ones listed in [Skills](#skills). If you installed the personal instructions, also delete the instructions file from the table above, and the line in `AGENTS.md` or the entry in `.opencode/opencode.json`.

**Remove the checks:** ask `/noslop-setup` to remove them. Do not just delete `checks/`: the git hooks then stop every commit. The steps are in [update.md](skills/noslop-setup/references/update.md#remove).

## Skills

### NoSlop (own skills)

Written for this repository. They work together with pstack.

| Skill | What it does |
|---|---|
| [noslop-setup](skills/noslop-setup) | Sets up a new, empty project, or adds the [checks](#checks-for-your-project) to one that already has code. Also helps you make a git hook or lint rule of your own. Installs missing programs after you say yes. |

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

## Personal instructions (optional)

[`instructions/personal-instructions.md`](instructions/personal-instructions.md) is an opinionated rule set for AI-written code: ask everything while planning and then work without interrupting, no comments except `WHY:` with a reason and a link, one feature per folder, the test before the code, a lint rule for mistakes that repeat, standard lint rules (comments, timers as quick fixes, `useEffect`, import boundaries), never push to `main`, only the user merges, no AI named as author in git, before-and-after screenshots for visual changes, every check and an independent review before a push, a plain-language summary at the end, an optional Slack report for every pull request, and a separate git worktree for every feature and fix.

They are instructions, not a skill, so they have no slash command. They are not installed by default. Add `--with-instructions` to the install command to put them where your agent loads them every session. Read them first: they change how the agent works in that project.

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) for how to add or change a skill, add an agent and run the checks, and follow the [Code of Conduct](CODE_OF_CONDUCT.md). Report security problems privately as described in [SECURITY.md](SECURITY.md).

Repository layout:

```text
NoSlop/
├── skills/          All skills, one folder per skill.
├── agents/          Subagent definitions used by pstack.
├── docs/            pstack guide, Claude Code adapter and the pstack README.
├── instructions/    The optional personal instructions.
├── installer/       The installer that npx runs, with its tests.
├── lint/            The project's own lint rules, with their tests.
├── checks/          The checks that NoSlop runs on itself, copied from skills/noslop-setup.
├── tests/           Tests of the setup and the checks in skills/noslop-setup.
├── claude/          Claude Code target and notes.
├── codex/           Codex target and notes.
├── cursor/          Cursor target and notes.
├── grok/            Grok target and notes.
├── opencode/        OpenCode target and notes.
└── skills-lock.json Source commit for each skill fetched from another repository.
```

## Sources and licenses

NoSlop's own files are covered by the [LICENSE](LICENSE) at the root. The third-party skills keep their own licenses, which are all MIT. Each source's license is kept in `skills/` as `LICENSE-<source>`.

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
