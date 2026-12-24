# Changelog

Versions follow [Semantic Versioning](https://semver.org). Dates are year-month-day.

## Unreleased

### Fixed

- gitleaks no longer reports a checksum in `noslop-files.json`, the list that the installer writes, as a secret key. This stopped the setup when the agent folder was shared in git.
- The files of the skills, such as `.claude/skills/`, no longer count as tests, code or settings of the project.
- An update no longer makes you choose between your own changes in a skill and the new version. Changes in text files are merged. The installer asks only when both have changed the same lines. This works from the second update on, because the originals have to be saved first.
- `/noslop-setup` no longer changes files outside the project. If a file or folder, such as `.gitignore` or `.claude`, is a link that leads out of it, adding or updating the checks stops before anything is written. Turning on the git hooks does the same when git's hooks folder is shared.
- The installer no longer overwrites your own skills, subagents, documents, hooks or instructions with the same name. It checks everything first, changes nothing when there is a conflict, and lets you choose `--keep-mine` or `--replace`. **If you installed NoSlop before, the next update asks once.**

### Added

- Checks on GitHub for every pull request: at most 400 lines of code, lint and tests. Tests, documentation, lint and lock files do not count as code. `/noslop-setup` asks if a project wants them too.

### Changed

- The installer adds only skills, subagents and docs, and no hooks. Choose hooks with `/noslop-setup`, which can add them for git, Claude Code and Codex. If the installer gave you the pstack gate for Codex, the next update removes it, unless you have changed it. The option `--without-hooks` is gone.
- `noslop-setup` is replaced with the version from [NoSlop-setup](https://github.com/alfredobx7/NoSlop-setup) (commit `044f43f`), where it is developed from now on. It guides the setup one step at a time, lets you choose each hook, can run the tests in a sandbox, and shows the environment in the dashboard.
- `/noslop-setup` is now a guide where you choose. It goes through the development environment one area at a time, recommends a tool and says why, and you take it, choose another one or skip it. Only what you chose is added.
- In a project that already has code, `/noslop-setup` first shows everything the project has and whether it works. It then suggests only what is missing. Biome is no longer added next to ESLint.
- The dashboard starts by itself with every new session in Claude Code and Codex, and opens in the browser. `/noslop-setup` asks if you want this, and `update-checks.mjs` adds it to projects that already have the checks. Every project gets a port of its own, `node checks/dashboard.mjs --address` says where it is, and `--stop` stops it.

## 2.0.0 (2026-12-20)

**Read this before you update:** the optional personal instructions have changed. Agents now ask everything while planning and then work without interrupting, and they may push a branch themselves when the git hooks and checks are in place. Only you merge.

### Added

- Checks for a project: lint, types, secrets, build and tests in one command. Old lint and type errors do not stop you. Set them up with `/noslop-setup`, in a new project or one that already has code.
- Proof that new tests really test the change: they also run on the old code, where they must fail.
- A dashboard in the browser that shows every branch, what was checked, every file and what each test contains.
- Git hooks for every agent. They stop pushes to `main`, code without a green check, secrets in commit messages, and AI tools named as author.
- Hooks for Claude Code: pstack must be read before code is edited with the edit tools, new commits need a green check before a turn ends, and `gh pr create`, `edit` and `merge` are stopped.
- A pull request command that checks the description, fills in the test results and adds screenshots.
- Hooks and lint rules of your own, with a guide.

### Changed

- `noslop-setup` installs programs after one yes to one list.
- Comments in code: only `WHY:` with a reason and a link, a shebang line and license text.
- A bug always gets a test. A lint rule is added when the same mistake has happened twice.
- Screenshots no longer need a branch of their own.

## 1.0.2 (2026-12-15)

- The personal instructions put pull request descriptions and screenshots in git. The version number inside the package is still 1.0.1.

## 1.0.1 (2026-12-15)

- The README shows the right license, Apache-2.0.

## 1.0.0 (2026-12-15)

- First public version: skills for Claude Code, Codex, Cursor, Grok and OpenCode, installed with one command.
