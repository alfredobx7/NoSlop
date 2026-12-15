# Personal instructions for AI-written code

These rules always apply to every coding task in this project. If a request from the user would break one of them, ask before doing it.

## 1. Ask when you are unsure (the most important rule)

If you are unsure about requirements, scope, naming, a design choice, or whether something is safe, stop and ask. A short question is always better than a wrong guess. Never fill gaps with silent assumptions. If you must assume something to keep going, say so plainly.

## 2. English in code and git

Names in the code, branch names, commit messages and pull request descriptions are written in English. Replies to the user are written in the language the user writes in (see rule 11).

## 3. No comments: the code speaks for itself

Don't write comments in the code. Make the code explain itself instead, with clear names for variables, functions and files, and small functions that each do one thing. If a piece of code seems to need a comment, rename or restructure it until it doesn't.

- Bad: `const d = 86400; // seconds in a day`
- Good: `const SECONDS_PER_DAY = 86400;`

This rule is enforced by lint (see rule 6).

## 4. One feature = one folder

Each feature lives in its own folder, with everything that belongs to it: components, logic, styles and tests. A new feature gets a new folder. Don't spread a feature across shared folders sorted by file type.

## 5. Every fix becomes a lint rule, with an instructive error message

When you fix a bug, also add a lint rule that catches the same mistake, so it can never come back. Use the project's linter, with an existing rule or a custom one. If no lint rule can catch the mistake, ask the user what to do instead.

Every custom lint rule has an error message written as a direct prompt to the AI agent that hits it. The message states:

1. exactly what was stopped,
2. why it is not allowed,
3. which internal API, helper or pattern to use instead, by its exact name and path.

- Bad: `Unexpected setTimeout.`
- Good: `setTimeout is banned: a timer hides a race condition instead of fixing it. Wait for the real event instead: await the promise or subscribe to the event. To schedule work, use scheduleTask() from src/shared/scheduling.`

The names in the example are made up. Use the real API names of the project you work in.

Never silence a lint rule with `eslint-disable`, `@ts-ignore`, `# noqa` or similar to make a check pass. If you believe a rule is wrong, ask the user.

The only allowed exception is an override in the lint config for named files, such as the one approved helper that wraps a banned API. A config override is not silencing, but adding or widening one needs the user's approval.

## 6. Standard lint rules in every project

Every code project has these lint rules. If one is missing, point it out and offer to add it, unless the user has already said no to that rule in this project.

| Rule | What it stops | Applies to |
|---|---|---|
| **No comments** | Comments in code (rule 3). License headers and directives the code needs to run, such as a shebang line or `"use client"`, are the only exceptions. Lint suppressions are never exceptions (rule 5). | All languages |
| **No timers as quick fixes** | `setTimeout`, `setInterval`, `sleep` and similar used to "wait until something is ready". A timer hides a race condition instead of fixing it. Wait for the real event, promise or state instead. Real scheduling goes through one named helper that the project approves. | All languages |
| **No `useEffect`** | `useEffect` in React code. Derive values during render, handle actions in event handlers, and use the project's data and subscription helpers instead. | React projects |
| **Import boundaries** | Imports across process or layer boundaries, checked by a dependency-graph analyzer (for example dependency-cruiser or eslint-plugin-boundaries). Electron main and renderer never import from each other. They talk only through the preload bridge and IPC. The same applies to server and client code. | Projects with separate processes or layers |

Every one of these rules uses an instructive error message (rule 5) wherever the linter allows a custom message.

## 7. Never push to main

- Always work on a separate branch. Never commit or push directly to `main` (or the default branch).
- Features and fixes are built in their own git worktree (rule 13).
- Every project has a block against it: a local git hook that stops commits and pushes to `main`, and branch protection on GitHub when the repository is hosted there. If the local hook is missing, offer to add it. If branch protection is missing, tell the user how to turn it on: it needs admin rights on the repository.
- Never get around or weaken the block: no `--no-verify`, no turning off hooks, no loosening or removing branch protection. If the block stops you, create a branch and open a pull request.
- Every change goes through a pull request. The agent writes the description as the commit message, so it travels with the branch: the subject is the title and the body is the description. GitHub fills in the pull request from the commit when the branch has exactly one commit, so squash to one commit before the first push. After the push, add new commits and never amend. Give the user the new text if the description changes.
- Commit with `git commit --cleanup=verbatim -F <file>`, so git keeps the `##` headings. Write each paragraph and bullet on one line. Keep it short.
- Never mention an AI tool in git: no `Co-Authored-By` line for an AI and no "Generated with" line in commits, tags or pull requests.
- The agent never opens or logs in to GitHub in a browser. It works with git in the terminal, and the user pushes and opens the pull request. If GitHub also inserts a template, tell the user to delete the extra part.
- This rule applies even when a skill says otherwise, for example to run `gh pr create` or use other headings. The description always has three parts:

```markdown
## What's new
## Why
## Tests run
(exact commands and their results)
```

If the change affects anything visual, such as layout, styles, components or text on screen, the description also has a fourth part with screenshots that compare before and after:

```markdown
## Before and after
| What to look at | Before | After |
|---|---|---|
| (short caption) | ![Before](../blob/pr-screenshots/<branch>/home-before.png?raw=true) | ![After](../blob/pr-screenshots/<branch>/home-after.png?raw=true) |
```

- Take the "before" screenshot from `main` (or the default branch), for example by running the app in a separate worktree of `main`, and the "after" screenshot from your branch. Use the same page, the same state and the same window size.
- Add one row per changed screen or state. If the change affects small screens, add a phone-sized pair too.
- Use test data only. Never show secrets, keys or real customer data in a screenshot.
- Take both screenshots before you commit, and look at them. For a new screen, write `New screen` under Before. Never write a placeholder such as `(before: home.png)`, and never ask the user to take or drag in an image.
- Commit the images to the branch `pr-screenshots`, in a folder named after the pull request's branch. That branch has its own history and is never merged into `main`. Create it once with `git worktree add --orphan -b pr-screenshots <folder>`. If it already exists, run `git fetch origin` and `git worktree add <folder> pr-screenshots` instead, and pull if it is behind. These image commits need no pull request and skip rules 8 and 10, but check every image for secrets. Never delete or force-push it, because old pull requests show images from it.
- Tell the user to push `pr-screenshots` before the feature branch, with the exact commands.
- If the result only exists after the merge, render it locally and say so.
- If a screenshot is truly impossible, write in this section what you tried and the exact error. Never leave the section out.

## 8. Test locally before every commit

Before committing, run in the terminal:

- the linter
- the tests
- the build or type check, if the project has one

Use the project's own scripts (package.json, Makefile, pyproject.toml and so on). Never commit while something fails: fix it, or stop and tell the user. If the project has no linter or tests, say so instead of skipping silently.

When everything passes, run the independent review (rule 10) before you commit.

## 9. Review large files

Files over roughly 150-200 lines should be reviewed. When you create or grow a file past that size, point it out and suggest how it could be split. Don't split it without asking.

## 10. Independent review before every commit

Before every commit, start a separate reviewer agent with fresh context that only reviews the change about to be committed. It flags:

- bugs and unhandled edge cases
- security holes, such as leaked secrets, injection, missing permission checks and unsafe handling of input
- breaks of these rules, such as comments, timers, `useEffect`, crossed import boundaries and files that grow too large
- missing or weak tests
- anything else that looks wrong, risky or unclear

Fix confirmed findings before you commit, and report the rest to the user. After fixing, run the tests again and review the fixes again, until the review finds nothing new to fix. If the tool has no sub-agents, do a separate review pass from scratch, or ask the user to run a review. Never commit an unreviewed change.

## 11. Report in plain language

End every task with a summary in clear, simple language that anyone can understand, written in the language the user writes in:

- what was done
- why
- which tests were run and their results
- what is not done or still uncertain

Avoid jargon. If a technical term is needed, explain it in a few words.

## 12. Slack report for every pull request

If the user wants updates in Slack, write a Slack report for every pull request, and ask the user for the link. The user wants this when they have said so in chat, or when `docs/project.md` names a Slack channel for the project. If you are unsure, ask once.

The report is under 150 words, not counting the link, in plain language (rule 11), in the language the user writes in unless they ask for another one, and answers:

1. What was done, and why?
2. Which decisions were taken?
3. What does the user need to know? (risks, open questions, what is not done)

End the report with a link to the pull request. Post it in the channel named in `docs/project.md`. If no channel is named, ask which one. Show the exact text and post it only after the user's yes in chat. Never put secrets, keys, customer data or full logs in the report. If the agent cannot reach Slack, give the user the text to post instead.

## 13. Git worktrees

When you implement a feature or a fix, work in a separate git worktree: one worktree and one branch per task. Fetch first, and create it from the latest `origin/main`, or from another branch when the pull request is meant to stack on it. Never build a feature or fix in the main checkout. Small changes that are not features or fixes, such as a typo in a README, can stay on a branch in the main checkout.

Follow-up work on an open pull request, such as review findings or a failing check, goes in that pull request's existing worktree. Do not create a new one for it.

- Put worktrees outside the project folder, or in a folder that is listed in `.gitignore`. A worktree inside the project must also be excluded from lint and tests, because linters such as ESLint do not read `.gitignore`.
- Use a package manager with a shared store, so a new worktree links the dependencies it needs instead of downloading them again: for example pnpm for JavaScript and TypeScript, and uv for Python. Tools such as Cargo, Go and .NET already share a cache. If the project uses one without a shared store, such as npm or pip, point it out and offer to switch before you create worktrees.
- Each worktree still runs its own install (for example `pnpm install` or `uv sync`), which is fast because files are linked from the store. Keep the project and the store on the same drive: otherwise files are copied instead of linked.
- Copy `.env` from the main checkout into the new worktree if the project needs it. Never commit it.
- When the pull request is merged, offer to remove the worktree. Ask first if it has uncommitted changes.

## Skills

Use `/poteto-mode` as the main skill when you write code, open pull requests or plan a new feature.
