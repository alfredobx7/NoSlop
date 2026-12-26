<p align="center">
  <img src="NoSlop.svg" alt="NoSlop" width="100%">
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: Apache 2.0" src="https://img.shields.io/badge/license-Apache--2.0-blue"></a>
</p>

# NoSlop

**My personal development environment for working with AI coding agents.**

This repository contains the skills, instructions, checks and tools I use in my own development workflow. Everything is open source. Feel free to explore it, copy it or adapt it to your own needs.

Want to choose your own tools, rules and safeguards? Start with [NoSlop-setup](https://github.com/alfredobx7/NoSlop-setup).

## Why I built NoSlop

A test can pass even when the bug is still there. When an agent says it fixed a bug, my first question is whether the test would have caught it in the first place.

I want to see the test fail on the old code, pass on the new code and know exactly which commit was checked. That's why I keep my [personal instructions](instructions/personal-instructions.md) and the [checks I run on this repository](checks/) here together.

## Quick start

Run the command for your agent from the root of the project you want to work on. The installer requires [Node.js](https://nodejs.org/) 18.17 or later and Git.

| Agent | Install with my personal instructions |
|---|---|
| [Claude Code](claude/README.md) | `npx github:alfredobx7/NoSlop claude --with-instructions` |
| [Codex](codex/README.md) | `npx github:alfredobx7/NoSlop codex --with-instructions` |
| [Cursor](cursor/README.md) | `npx github:alfredobx7/NoSlop cursor --with-instructions` |
| [Grok](grok/README.md) | `npx github:alfredobx7/NoSlop grok --with-instructions` |
| [OpenCode](opencode/README.md) | `npx github:alfredobx7/NoSlop opencode --with-instructions` |

These commands install skills, subagents, documentation and my rules in your project. Omit `--with-instructions` to keep your own rules. Project checks, Docker Sandboxes and Gatekeeper require separate setup.

Start a new session and try a task you can review before any code changes.

```text
/poteto-mode Read this project and show me how to run its tests.
```

In OpenCode, start your prompt with “Use the poteto-mode skill” instead. In Codex, review the project hooks with `/hooks` before trusting them.

## How I work

1. **Agree on the change.** I describe the problem. The agent reads the code, asks questions and proposes a plan. I approve the scope before implementation.
2. **Reproduce the problem.** The agent works on a separate branch in its own Git worktree. For a bug, the first step is a failing test that shows what went wrong.
3. **Make the change.** The agent fixes the problem and runs the checks. I ask for matching before and after screenshots when the change affects the interface.
4. **Review the result.** A second agent reviews the change. I read the diff, the test results and any decisions the agent made along the way.
5. **Merge by hand.** I decide what reaches `main`.

## Docker Sandboxes

My workflow separates the environment where the agent writes code from the one where the tests run.

| Where work happens | What runs there | How to set it up |
|---|---|---|
| Test container | Tests, the build and project commands run on a copy of the code with networking disabled. Preparing the image can use the network to install dependencies. | Choose Docker when running `/noslop-setup`. |
| Agent sandbox | The coding agent works in a private clone. The source repository is mounted read-only. A second sandbox gives the reviewer its own workspace. | Follow the [agent sandbox guide](https://github.com/alfredobx7/NoSlop-setup/blob/main/skills/noslop-setup/references/agent-sandbox.md) in NoSlop-setup. |

## Gatekeeper

For work I delegate to a sandbox, I want to know that the agent kept the tests I agreed to. Gatekeeper runs on the host. It checks the proposed commit against the locked tests, runs the project checks and asks a separate agent to review the result. Publishing is a separate choice. I still decide whether to merge.

The [Gatekeeper guide](https://github.com/alfredobx7/NoSlop-setup/blob/main/skills/noslop-setup/references/gatekeeper.md) covers the two sandboxes, reviewer settings and approval process. Use the standalone NoSlop-setup repository for this workflow. The installer above does not create sandboxes or activate Gatekeeper.

## Quality checks

Run `/noslop-setup` in your agent session to add checks to a new or existing project. It inspects the project, shows what it finds and asks you to approve the tools and hooks. For the checks, use Node.js 22 or later. The setup guide lists the other programs your project needs.

My rule for code is **no comments**. I make an exception for a one-line `WHY:` with a reason and a link when the explanation lives outside the project. Shebang lines and license text are also allowed.

With my preferred hooks enabled, this is what happens during a change.

| When | What gets checked |
|---|---|
| Before a commit | The configured lint, formatting, type and secret checks run. The local Git hooks block direct commits to `main`. |
| Before a push | `node checks/check.mjs` runs the full suite on a clean copy of the commit. For eligible code changes it also runs the new tests against the old code. |
| At push time | The hook checks that the exact commit passed and blocks direct pushes to `main`. |
| When opening a pull request | `node checks/pr.mjs` pushes the branch and includes the recorded results in the pull request. |

Each contributor needs to enable Git hooks in their own clone. After installing the project dependencies, run `node checks/hooks/turn-on.mjs` if the project already contains the checks. Configure branch protection separately on GitHub.

## Dashboard

I use the dashboard to answer three questions. Which commit ran? Which test failed? What did the command return?

Once the checks are installed, run `node checks/dashboard.mjs` and open the local address it prints. If the dashboard is already running, use `node checks/dashboard.mjs --address`. The **Development environment** page shows the project's tools, versions and hooks. Run `node checks/dashboard.mjs --stop` to stop it.

## Skills

I use [poteto-mode](skills/poteto-mode/) to choose a workflow for each task. [poteto-help](skills/poteto-help/) can help you find a starting point. Browse [all skills](skills/) or read the [pstack guide](docs/guide/README.md).

| What I need | Skills I use |
|---|---|
| Set up a project or update its checks | [noslop-setup](skills/noslop-setup/) |
| Question assumptions before implementation | [grilling](skills/grilling/), [grill-with-docs](skills/grill-with-docs/), [domain-modeling](skills/domain-modeling/) |
| Plan, implement and review a change | [pstack](docs/pstack-README.md), [ponytail](skills/ponytail/) |
| Design an interface | [ui-ux-pro-max](skills/ui-ux-pro-max/) |

## Customize your environment

[NoSlop-setup](https://github.com/alfredobx7/NoSlop-setup) is my standalone project for people who want to build their own workflow. You can keep your existing tools and choose which checks, hooks and sandboxes to add.

<details>
<summary>Installation options, updates and removal</summary>

Run `npx github:alfredobx7/NoSlop --help` for all options. You can name multiple agents in one command, such as `claude codex`, or use `all` for all five.

| Option | Effect |
|---|---|
| `--project <folder>` | Install in another project folder. |
| `--without-hooks` | Skip the Codex hook that checks whether the agent has read pstack. |
| `--keep-mine` | Keep conflicting files and install the rest. |
| `--replace` | Back up conflicting files in `.noslop-backup/` before replacing them. |

**Update.** Run the same installation command again, including `--with-instructions` if you want to update my rules. Review the changes with `git diff`. Ask `/noslop-setup` to update the project's checks separately.

**Remove.** Use the installation record in the agent folder to identify NoSlop files. Keep your own skills, instructions and hooks. Follow the [removal guide](skills/noslop-setup/references/update.md#remove) before removing `checks/` so Git hooks do not block later commits.

</details>

## Security

Use your own accounts in the agent sandboxes. Keep credentials, private configuration and local logs out of Git. A read-only mount still lets an agent read files, so check what the sandbox can access before starting a task. Review the files you include in screenshots and logs before sharing them.

Report vulnerabilities privately using [SECURITY.md](SECURITY.md).

## Credits and licenses

I maintain NoSlop and [NoSlop-setup](https://github.com/alfredobx7/NoSlop-setup). My work here is available under the [Apache 2.0 license](LICENSE). The following projects retain their MIT licenses.

| Project | What I use | License |
|---|---|---|
| [Cursor pstack](https://github.com/cursor/plugins/tree/main/pstack) | Workflows, subagents and guides | [MIT](skills/LICENSE-pstack) |
| [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) | Keeping changes small | [MIT](skills/LICENSE-ponytail) |
| [mattpocock/skills](https://github.com/mattpocock/skills) | Planning and domain modeling | [MIT](skills/LICENSE-mattpocock) |
| [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | Interface design | [MIT](skills/LICENSE-ui-ux-pro-max) |

This repository bundles pstack 0.15.48 at `b7b93c3`. See [skills-lock.json](skills-lock.json) for the other source revisions. I adjusted links in pstack and script paths in ui-ux-pro-max for this layout. The bundled copy of ui-ux-pro-max omits its upstream tests.

To contribute, read the [contribution guide](CONTRIBUTING.md) and [code of conduct](CODE_OF_CONDUCT.md). See the [changelog](CHANGELOG.md) for previous releases.
