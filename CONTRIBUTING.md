# Contributing to NoSlop

Thanks for helping. This file says how to change a skill, add an agent and check your work before you open a pull request.

## Set up

You need [Node.js](https://nodejs.org) 22 or later, [pnpm](https://pnpm.io), [Python](https://www.python.org) 3, [gitleaks](https://github.com/gitleaks/gitleaks) and [Docker](https://www.docker.com), which must be running.

```bash
git clone https://github.com/alfredobx7/NoSlop.git
cd NoSlop
pnpm install
pnpm setup:ruff
node checks/hooks/turn-on.mjs
```

The last line turns on the git hooks. They stop commits and pushes to `main`, commits that name an AI tool anywhere in the message, and pushes without a green check. Write "the agent" instead of a product name, or put a file name in backticks. Before a push, run the full check on your last commit. It can take up to an hour, because the tests make many small projects:

```bash
node checks/check.mjs
```

Then push and open the pull request. The command checks the description, fills in the test results and gives you a link:

```bash
node checks/pr.mjs
```

## What the checks use

The checks in `checks/` are a copy of `skills/noslop-setup/templates/shared/checks`. Their settings are in `checks/settings.json`.

| What | Choice |
|---|---|
| Lint | ESLint, with `pnpm lint` |
| Comments | ast-grep. Only `WHY:` with a reason and a link is allowed |
| Formatting | Biome, only for formatting. Code from before the check is not formatted yet |
| Secrets | gitleaks |
| Tests | `pnpm test`, in a Docker container without network |
| Hooks | All of them, for git, Claude Code and Codex. The pstack hook needs pstack in your home folder or in an agent folder of this project |

ESLint and Biome skip `skills/`, because the skills are copies from other repositories. ast-grep and gitleaks look there too: old findings do not stop you, but new ones do.

## Check your change

Run both before every pull request. Both must pass.

```bash
pnpm lint
pnpm test
```

To try the installer on a real project, run it from your clone:

```bash
node /path/to/NoSlop/installer/cli.mjs claude --project /path/to/test-project
```

It refuses to install into the NoSlop repository itself, so use a separate test folder.

## House rules for code

The lint config enforces these, with error messages that say what to do instead:

- No comments, except `WHY:` with a reason outside the project and a link, a shebang line and license text. Make the code explain itself with clear names and small functions.
- No timers (`setTimeout`, `setInterval`, `setImmediate`) used to wait for something. Wait for the real event or promise.
- No lint suppressions. `eslint-disable` comments are switched off in the config. If you think a rule is wrong, say so in the pull request.
- One feature per folder, with its tests next to it: the installer lives in `installer/`, the lint rules in `lint/`, the tests of the check settings in `tests/`.

## Add or change a skill

1. Edit or create `skills/<name>/SKILL.md`. The frontmatter needs `name`, equal to the folder name, and a one-line `description` that says when to use the skill.
2. Use real files, not symbolic links. Links turn into empty folders when they are copied.
3. Add the skill to the right table in `README.md`.

**Third-party skills** (pstack, ponytail, mattpocock, ui-ux-pro-max) are copies of other repositories. Fix them upstream first. A local change is accepted only when this layout needs it, and it must be listed under "Local changes to third-party files" in `README.md`.

## Change the check settings

`skills/noslop-setup/` is an unchanged copy of the skill in [NoSlop-setup](https://github.com/alfredobx7/NoSlop-setup). Change it there first, and then copy the whole folder here. The tests in `tests/` make sure that the copy still works.

`skills/noslop-setup/templates/` holds the settings that `noslop-setup` gives to a project. Every rule has an example in `tests/examples.mjs`:

1. Add an example to `STOPPED`, `WARNED` or `CLEAN_FILES`, and see the test fail.
2. Change the settings until it passes.
3. A rule that mostly gives false alarms should warn, not stop.

`templates/shared/checks/` also holds the check command that projects run. Its tests make a small git project and run the real command. Before you change it, read `tests/false-green.test.mjs`: every case there once gave a green result that was wrong.

The dashboard is `templates/shared/checks/dashboard.mjs`, and its page is in `log-page/`. Text from code and tools reaches the page only through the `html` helper in `shared/html.mjs`, which escapes everything. The page must be readable without JavaScript and must load nothing from the network.

The hooks are in `templates/shared/checks/hooks/`. `turn-on.mjs` puts the git hooks in git's own hooks folder, so they work for every agent, branch and worktree. `claude-hook.mjs` is for Claude Code and Codex: it stops code edits until pstack is read, and it asks for a green check before a turn ends.

`templates/shared/checks/pull-request/` holds the rules for descriptions and images. Keep tables out of commit messages: GitHub joins long lines when it copies a commit message to a pull request.

When you change a tool version, change it in `versions.json`, in `package.json` and, for Ruff, in the `setup:ruff` script.

## Add an agent

1. Create a folder named after the agent with a `target.json`:

   ```json
   {
     "displayName": "New Agent",
     "folder": ".newagent",
     "instructionsPath": "rules/personal-instructions.md"
   }
   ```

   Optional keys:

   | Key | What it does |
   |---|---|
   | `instructionsHeader` | Text placed before the instructions, as Cursor needs for its rule frontmatter. |
   | `agentsMdLine` | A line added to the project's `AGENTS.md`, as Codex needs. |
   | `configFiles` | Config file names in the agent folder that list the instructions. The first one is created when none exists, as OpenCode needs. |
   | `subagentFormat` | `opencode` rewrites the subagent headers for OpenCode. |

2. Add a `README.md` in the folder with the install line and agent-specific notes.
3. Add the agent's name to `AGENT_NAMES` in `installer/targets.mjs` and to the agent list in `HELP_TEXT` in `installer/arguments.mjs`.
4. Add the `target.json` path to `files` in `package.json`. A test fails if you forget.
5. Add the agent to the install and "What gets installed" tables in `README.md`, and to the agent dropdown in `.github/ISSUE_TEMPLATE/bug_report.yml`.
6. Add a test in `installer/install.test.mjs`.

## Pull requests

Maintainers: read every change to `.github/workflows/` before you merge or let it run, because a pull request can change the checks that judge it.

GitHub runs three checks on every pull request: **Lint**, **Tests** and **Code lines**. A pull request may change at most 400 lines of code. Added and removed lines count. Tests, documentation, lint and lock files do not. Count them yourself first:

```bash
node skills/noslop-setup/templates/shared/checks/pr-size.mjs
```

If it is more, split the change into pull requests that each do one thing and work on their own.

Work on a branch, never on `main`. Describe what is new, why, and the exact commands you ran with their results, as in the [pull request template](.github/PULL_REQUEST_TEMPLATE/change.md). If your branch has one commit, put the description in the commit message and GitHub fills it in for you. For changes that show on screen, add before-and-after screenshots.

By contributing you agree that your work is published under the repository's [LICENSE](LICENSE).
