# Security policy

## Report a vulnerability

Do not open a public issue for a security problem. Report it privately through GitHub instead:

1. Go to the [Security tab](https://github.com/alfredobx7/NoSlop/security) of this repository.
2. Choose **Report a vulnerability** and describe the problem, how to reproduce it and what an attacker could do.

You get an answer within 7 days. When the problem is confirmed, it is fixed on `main` and you are credited, unless you ask not to be.

## Scope

In scope:

- The installer in `installer/`, for example writing outside the target folder or running code it should not.
- Scripts shipped inside skills, such as `skills/poteto-mode/scripts/`, `skills/statechart/scripts/`, `skills/show-me-your-work/scripts/` and `skills/ui-ux-pro-max/scripts/`.
- The setup, the checks and the hooks in `skills/noslop-setup/`, for example a check that says green when it is not, or a secret shown in a log.
- Skill or instruction text that tells an agent to leak secrets, weaken security settings or run unsafe commands.

Problems in the third-party skills are usually best fixed upstream as well. The sources are listed in the README under "Sources and licenses".

## What runs on your machine

The installer copies files into your project and makes no network calls of its own. `npx` downloads this repository from GitHub to run it.

`noslop-setup` runs Node.js scripts, installs programs after your yes, and adds the git hooks and the hooks for Claude Code and Codex that you choose. The hooks run on your computer at every commit and push. The checks run your project's own test and build commands.

Some skills ship scripts that your agent may run with your permissions when a step needs them: TypeScript run with [Bun](https://bun.sh) (`poteto-mode`, `statechart`), shell scripts (`poteto-mode`, `show-me-your-work`) and Python 3 (`ui-ux-pro-max`). Read a skill's scripts before you let an agent run them.
