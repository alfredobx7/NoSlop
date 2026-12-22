# A project that already has code

The project's own files, rules and hooks stay. Old errors stop nothing. Only new ones do.

## 1. Read it

1. Run `node <this skill's folder>/scripts/look-at-project.mjs`. It changes nothing.
2. Read the README and the instructions for agents. Find the commands for tests, lint and build that people really use.
3. If there are uncommitted files, stop and ask the user to commit or save them first.
4. Check that the tests pass today. If they do not, tell the user before anything is added, because a red test stops every push.

Ask only about what you cannot read from the project.

## 2. Show what is already there

Send this as a message of its own, before you suggest anything. The user must be able to see that you have understood the project.

1. Show a table with everything under **The project already has**: what it is, where it is, and in a few plain words what it does. Add the test, lint and build commands, the hooks and whether they are turned on, and the package manager.
2. Say that all of it stays.
3. Ask: **Is this right, or is something missing from the list?** Wait for the answer and correct the list.

## 3. Show what is missing

1. Show a second table with everything under **Missing**: what it is, why it helps in this project, and which tool would do it. Say which ones you recommend and which are optional.
2. Never recommend a second tool for something that the project already has. Step 5 says what to do with the two that overlap.
3. Ask which ones the user wants. Each one can be left out, and "none" is a fine answer.

| Left out | How |
|---|---|
| The checks as a whole | Stop here. Nothing else in this guide is needed. |
| One tool | Add `--without <tool>` in step 4, such as `--without ast-grep`. Its settings, its package and its rule in `AGENTS.md` are then left out. |
| Checks on GitHub | Leave out `--github`. |

## 4. Show one list of the changes

1. Run `add-checks.mjs` as in [checks.md](checks.md), with `--list` added. It writes nothing.
2. Give every lint command the project already has as `--own-check "Project lint=<command>"`. It then runs in every full check, so the project's own rules are kept.
3. Show the user one list, in plain words:
   - **Added:** the new files.
   - **Gets more lines:** for example `package.json` and `.gitignore`.
   - **Left alone:** files that already have other content.
   - **Hooks:** which exist, whether they are turned on, and what happens to them.
   - **To install:** from `check-computer.mjs`, with the same `--without`.
4. Ask the questions in step 5, and [the question about GitHub](checks.md#on-github), in the same message, and wait for one yes. Change nothing that is not on the list.

## 5. Two tools for the same job

| The project has | Ask the user |
|---|---|
| ESLint | Keep only ESLint (`--own-check "ESLint=<command>" --without biome`), or have both? Recommend only ESLint when it has rules of its own. |
| Flake8, Pylint or mypy | The same question: keep it as an own check and leave out Ruff or Pyright with `--without`, or have both? |
| Prettier, Black or another formatter | Nothing. It stays. NoSlop does not format code. |
| Its own settings for Biome, Ruff, TypeScript or Pyright, also as `biome.jsonc`, `.ruff.toml` or inside `pyproject.toml` | May these rules be added to it? Show which: no timers, no `useEffect`, no comments. Never remove a rule. |
| Hooks in a folder such as `.githooks` | Nothing. Add `--own-hooks .githooks`, and they run first. If `core.hooksPath` is set, ask before you unset it. |
| Hooks in `.git/hooks` | May they be copied to `.githooks`, so the whole team gets them? Then do as above, and use `turn-on.mjs --replace`. |
| Husky | `npm install` points git back to Husky. Keep it, and add one line to each file: `node checks/hooks/git-hook.mjs pre-commit "$@"` in `.husky/pre-commit`, and the same for `pre-merge-commit`, `commit-msg` and `pre-push`. |
| pre-commit or Lefthook | May it be started from a hook in `.githooks` instead? Write one file in `.githooks` for each hook that it uses today, or those jobs stop running. Each file starts with `#!/bin/sh` and runs `lefthook run <hook> "$@"`, or `pre-commit run --hook-stage <hook>` with the arguments that the hook needs. Run `git update-index --chmod=+x` on them, or they stop on Mac and Linux. Add `--own-hooks .githooks` and use `turn-on.mjs --replace`. Its own install command takes over git's hooks folder, so run `turn-on.mjs --replace` again after it. |

## 6. Do it

1. Make a branch from the latest main branch, such as `add-checks`. If the project has no tests, install a test runner and write one small test of code that exists, together with the user. The checks need a test command.
2. Install the project's own packages first. Missing packages look like type errors.
3. Follow [checks.md](checks.md), including the proof. In the first full check, every own check must be OK. If it says LOOK, run the command in the project: if it works there, it needs git or a file that is not in the commit, so tell the user.
4. Run `git status` and compare it with the list. Undo anything that is not on it.
5. Show the user how many old errors each tool found. Offer to clean them up in a separate pull request, never in this one.
