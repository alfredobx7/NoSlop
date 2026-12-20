# The checks

The checks run lint, types, secrets, the build and the tests. A push needs a green result for that exact commit.

## Add them

1. Add the files, with the project's own commands:

   ```bash
   node <this skill's folder>/scripts/add-checks.mjs --for web --tests "node --test" --test-file "node --test"
   ```

   - `--for` is `web` (JavaScript, CSS, HTML), `typescript`, `python`, or several with commas.
   - `--test-file` must start without a shell. For Vitest: `"node node_modules/vitest/vitest.mjs run"`.
   - `--tests` can be any command, such as `"pnpm vitest run"`.
   - Add `--claude` when the project is used with Claude Code, `--build "<command>"` when there is a build, and `--base main` when there is no GitHub repository.
   - A project without `package.json` does not get one. The tools are then installed inside `.git`, so the project's own tools never see them.
   - It never changes a file that has other content. It lists those files, so show them to the user.
   - Add `--own-check "<name>=<command>"` for a lint command that the project already has.
   - Add `--own-hooks <folder>` when the project keeps git hooks in a folder.
   - Add `--list` to see what would happen without writing anything.
2. Run the commands it prints: install the packages, turn on the git hooks, and try a screenshot.
3. If the screenshot works and the project has pages, set `"screenshots": true` in `checks/settings.json`. If it fails, leave it off and tell the user the reason.
4. Adjust what the project needs:
   - `types` in `tsconfig.json`, such as `["node"]`, only when that package is installed.
   - `javascript.globals` in `biome.json` for plain scripts that share functions.
   - `alsoCopy` in `checks/settings.json` for files outside git that the tests need. Never name a file with real secrets.
   - Import boundaries, when the project has separate processes or layers (rule 6).

## Prove them

Do this where the user can see it, and undo every error afterwards:

1. Write a comment in a code file and run `node checks/check.mjs --fast`. It must stop, with the file and the line.
2. Try to commit on `main`, with the hook itself, so no commit is made: `git switch main`, then `sh "$(git rev-parse --git-common-dir)/hooks/pre-commit"`. It must stop. Go back to the branch.
3. Commit the setup and run `node checks/check.mjs`. It must be green. Show the user the log page.

If an error is not stopped, the setup is not done. Find out why.

## Tell the user

- The dashboard: `node checks/dashboard.mjs`. It shows every branch, what was checked, the files and the tests.
- What is stopped: commits and pushes to `main`, new errors, secrets, AI tools named as author, and pushes without a green check.
- No comments in code, except `WHY:` with a reason and a link, a shebang line and license text.
- Everyone who clones the project installs its packages and runs `node checks/hooks/turn-on.mjs` once. If `checks/tools.json` exists, they also run `node checks/install-tools.mjs`. Write that in the README.
- Hooks only protect this computer. On GitHub, the user turns on branch protection: **Settings**, **Rules**, **Rulesets**, **New branch ruleset**, set it to **Active**, choose the default branch, and turn on **Require a pull request before merging** and **Block force pushes**. Private repositories may need a paid plan.
- If the project is on GitHub, offer Dependabot alerts. The user turns them on under **Settings**, **Advanced Security**.
