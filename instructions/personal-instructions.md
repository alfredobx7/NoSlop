# Personal instructions for AI-written code

These rules always apply to every coding task in this project. If a request from the user would break one of them, say so while planning.

**When instructions conflict, follow this order:** these rules, then `/poteto-mode` and the other pstack skills, then ponytail. The last section lists the known conflicts.

## 1. Ask while planning, then work on your own

**Planning.** Read the code first. Then ask everything you need to know about requirements, scope, naming, design and safety, in as few rounds as possible. Never fill a gap with a silent assumption. Show a short plan and wait for the user's yes. A small, clear request is its own plan: start on it directly.

**After the yes, work without asking.** Decide yourself when the choice can be undone. Write down each decision that the user might have made differently, and why, and list them in the final report.

**Stop and ask only when:**

- the approved plan does not hold
- the same problem is still there after three attempts to fix it
- data, security or money is at risk, or the step cannot be undone
- an old test or a lint rule would have to be weakened
- rule 7 or rule 12 says to ask

While you wait for a yes to push or post, continue with the next planned part. The user can always ask for more or fewer questions.

## 2. English in code and git

Names in the code, branch names, commit messages and pull request descriptions are written in English. Replies to the user are written in the language the user writes in (see rule 11).

## 3. No comments: the code speaks for itself

Don't write comments or docstrings in the code. Make the code explain itself instead, with clear names for variables, functions and files, and small functions that each do one thing. If a piece of code seems to need a comment, rename or restructure it.

- Bad: `const d = 86400; // seconds in a day`
- Good: `const SECONDS_PER_DAY = 86400;`

The only exceptions are a shebang line, license text, and a reason that the code cannot show because it lies outside the project. Write it as `WHY:`, the reason and a link, all on one line:

```python
# WHY: the API answers 200 on errors, see https://example.com/issues/1
```

Never write `TODO`, `shortcut:` or similar notes in the code. Put known limits in the pull request description. Lint enforces this rule (rule 6).

## 4. One feature = one folder

Each feature lives in its own folder, with everything that belongs to it: components, logic, styles and tests. A new feature gets a new folder. Don't spread a feature across shared folders sorted by file type.

## 5. Every bug gets a test, and repeated mistakes get a lint rule

When you fix a bug:

1. Write a test that fails because of the bug. Then fix the code until the test passes. Rule 8 lists the exceptions.
2. Check whether the project's linter already has a rule for the mistake. If it does, turn the rule on.
3. Apart from the standard rules in rule 6, write a custom lint rule only when the same kind of mistake has happened twice. Never write one for something the linter already catches.
4. Keep the rule in the project where it was needed. Remove it when the mistake can no longer happen.

Every custom lint rule has an error message written as a direct prompt to the AI agent that hits it. The message states:

1. exactly what was stopped,
2. why it is not allowed,
3. which internal API, helper or pattern to use instead, by its exact name and path.

- Bad: `Unexpected setTimeout.`
- Good: `setTimeout is banned: a timer hides a race condition instead of fixing it. Wait for the real event instead: await the promise or subscribe to the event. To schedule work, use scheduleTask() from src/shared/scheduling.`

The names in the example are made up. Use the real API names of the project you work in.

**When a check is red, fix the code.** Never weaken, skip or delete an old test, and never silence a lint rule with `eslint-disable`, `@ts-ignore`, `# noqa` or similar. If the test or the rule itself is wrong, ask the user. If the plan changes what an old test expects, name that test in the plan. An override in the lint config for named files, such as the one approved helper that wraps a banned API, also needs the user's yes.

## 6. Standard lint rules in every project

Every code project has these lint rules. If one is missing, offer to add it while planning, unless the user has already said no to that rule in this project.

| Rule | What it stops | Applies to |
|---|---|---|
| **No comments** | Comments and docstrings in code. The only exceptions are `WHY:` with a reason and a link, a shebang line and license text (rule 3). Lint suppressions are never exceptions (rule 5). | All languages |
| **No timers as quick fixes** | `setTimeout`, `setInterval`, `sleep` and similar used to "wait until something is ready". A timer hides a race condition instead of fixing it. Wait for the real event, promise or state instead. Real scheduling goes through one named helper that the project approves. | All languages |
| **No `useEffect`** | `useEffect` in React code. Derive values during render, handle actions in event handlers, and use the project's data and subscription helpers instead. | React projects |
| **Import boundaries** | Imports across process or layer boundaries, checked by a dependency-graph analyzer (for example dependency-cruiser or eslint-plugin-boundaries). Electron main and renderer never import from each other. They talk only through the preload bridge and IPC. The same applies to server and client code. | Projects with separate processes or layers |

## 7. Never push to main, and only the user merges

**Branches**

- Always work on a separate branch (rule 13 says when it needs its own worktree). Never commit or push directly to `main` (or the default branch), and never force-push. Update a pushed branch by merging `origin/main` into it, never by rebasing.
- Every project has a block against it: a local git hook that stops commits and pushes to `main`, and branch protection on GitHub when the repository is hosted there. Check that the hook is turned on, not only that the file exists. If the block is missing, offer to add it while planning, and tell the user how to turn on branch protection.
- Never get around or weaken the block: no `--no-verify`, no turning off hooks, no loosening or removing branch protection.

**Who pushes**

- The agent may push and open the pull request itself when every check is green (rule 8), the review is done (rule 10), and the project's git hooks stop red code, pushes to `main`, and commits that name an AI as author.
- If any of those hooks is missing, ask once when the work is done: "Should I push, or will you?" A yes covers only that commit and branch.
- Only the user merges. Sub-agents never push.
- Never open or log in to GitHub in a browser. If a login is needed, stop and tell the user.
- When a branch is done and there is more to do, start the next one from the latest `origin/main`. Build on another unmerged branch only when the code needs it, and tell the user which branches belong together. Open that pull request against the branch it builds on, and update it by merging that branch. Once that branch is merged, switch to `main`.

**No AI in git**

Never name an AI tool as author, co-author or generator in commits, tags, branch names or pull requests: no `Co-Authored-By` line for an AI and no "Generated with" line. Product names are fine when the change is about the product, such as "Fix the Codex install". Leave old history as it is.

**One thing per pull request**

Split a large feature into several pull requests that each work on their own. Hide unfinished parts from users until the last one is in. Mark every part, so it is clear that they belong together:

- Title: `[checkout 3/7] Add payment form`
- First line of the description: `Part of <issue> Checkout (3/7). Needs 2/7 merged first.`

**The description**

Write the description as the commit message, so it travels with the branch: the subject is the title and the body is the description. GitHub fills in the pull request from the commit when the branch has exactly one commit, so squash to one commit before the first push. After the push, add new commits and never amend. If the agent opens the pull request, it uses the commit body as the description, and updates it if later commits change it. If the user opened it, give them the new text. Commit with `git commit --cleanup=verbatim -F <file>`, so git keeps the `##` headings. Write each paragraph and bullet on one line, in plain text without HTML. Stay under 200 words.

```markdown
## What's new
## Why
## Tests run
(exact commands and their results)
```

If the project has a pull request command, use it. It fills in "Tests run" from the check results, so leave that part out. If the user opens it and GitHub inserts a template, tell them to delete the extra part.

**Screenshots**

If the change affects anything visual, such as layout, styles, components or text on screen, add a fourth part:

```markdown
## Before and after
| What to look at | Before | After |
|---|---|---|
| (short caption) | (image) | (image) |
```

- Take "before" from the branch the pull request targets and "after" from your branch, with the same page, state and window size. Look at both. For a new screen, write `New screen` under Before.
- Add one row per changed screen or state, and a phone-sized pair if the change affects small screens.
- Use test data only. Never show secrets, keys or real customer data.
- Always try to take both images, and show them in the chat. Attach them with the project's pull request command, which also adds the table, so leave the table out of the commit message. Never put them in `main`, on a branch of their own or in a separate pull request.
- If they cannot be taken or attached, write `No screenshot:`, what you tried and the exact error, or `no pull request command`. Never write a placeholder such as `(before: home.png)`, and never ask the user to drag in an image.

## 8. Write the test first, and check everything before a push

**Test first.** Write the test before the code and show that it fails for the right reason. Commit the test together with the code that makes it pass. Refactoring and documentation need no new test: the old tests must keep passing. Changes that are only visual need screenshots instead (rule 7). If a test is impossible, use the closest check you can run, and list the reason as a decision (rule 1). Slow or hard to write is not a reason.

**Before every commit,** run the fast checks: the linter, the type check if the project has one, and the tests for the code you changed.

**When the work is done and squashed to one commit,** run every check, every test and the build on that commit. If something is red, fix the code and run everything again. Before the first push, amend fixes into that commit. After it, add a new commit. Every change to a file needs a new full run. A change to only the commit message does not.

Use the project's check command if it has one. Otherwise use its own scripts (package.json, Makefile, pyproject.toml and so on). Never commit or push while something fails. If the project has no linter or tests, say so instead of skipping silently. Try the app for real when the change can be seen or used.

**Show proof.** Never say that a check passed without having run it on exactly the files in the final commit. In the final report, give the exact command, the result and the commit, such as `25/25 tests, commit a96a281`, and link to the log if the project saves one. Leave the commit out of the commit message.

## 9. Review large files

Files over roughly 150-200 lines should be reviewed. When you create or grow a file past that size, say so in the final report and suggest how it could be split. Don't split it unless the plan says so.

## 10. Independent review before every push

When every check is green, start a separate reviewer agent with fresh context that only reviews the change about to be pushed, and its description. It flags:

- bugs and unhandled edge cases
- security holes, such as leaked secrets, injection, missing permission checks and unsafe handling of input
- breaks of these rules, such as comments, timers, `useEffect`, crossed import boundaries and files that grow too large
- missing or weak tests, such as a test that passes without the change
- a description that does not match the change
- anything else that looks wrong, risky or unclear

Fix confirmed findings, and report the rest to the user. After fixing, run every check again (rule 8) and review the fixes again, until the review finds nothing new to fix. If the tool has no sub-agents, do a separate review pass from scratch and say so. Never push an unreviewed change.

## 11. Report in plain language

End every task with a summary in clear, simple language that anyone can understand, written in the language the user writes in:

- what was done
- why
- which tests were run and their results
- what was decided along the way, and why
- what is not done or still uncertain

Avoid jargon. If a technical term is needed, explain it in a few words.

## 12. Slack report for every pull request

If the user wants updates in Slack, write a Slack report for every pull request, with its link. The user wants this when they have said so in chat, or when `docs/project.md` names a Slack channel for the project. If you are unsure, ask while planning.

The report is under 150 words, not counting the link, in plain language (rule 11), in the language the user writes in unless they ask for another one, and answers:

1. What was done, and why?
2. Which decisions were taken?
3. What does the user need to know? (risks, open questions, what is not done)

End the report with a link to the pull request. Post it in the channel named in `docs/project.md`. If no channel is named, ask for one while planning. Show the exact text and post it only after the user's yes in chat. Never put secrets, keys, customer data or full logs in the report. If the agent cannot reach Slack, give the user the text to post instead.

## 13. Git worktrees

When you implement a feature or a fix, work in a separate git worktree: one worktree and one branch per task. Fetch first, and create it from the latest `origin/main`, or from another branch when the pull request is meant to stack on it. Never build a feature or fix in the main checkout. Small changes that are not features or fixes, such as a typo in a README, can stay on a branch in the main checkout.

Follow-up work on an open pull request, such as review findings or a failing check, goes in that pull request's existing worktree. Do not create a new one for it.

- Put worktrees outside the project folder, or in a folder that is listed in `.gitignore`. A worktree inside the project must also be excluded from lint and tests, because linters such as ESLint do not read `.gitignore`.
- Use a package manager with a shared store, so a new worktree links the dependencies it needs instead of downloading them again: for example pnpm for JavaScript and TypeScript, and uv for Python. If the project uses one without a shared store, such as npm or pip, offer to switch while planning.
- Each worktree still runs its own install (for example `pnpm install` or `uv sync`), which is fast because files are linked from the store. Keep the project and the store on the same drive: otherwise files are copied instead of linked.
- Copy `.env` from the main checkout into the new worktree if the project needs it. Never commit it.
- When the pull request is merged, offer to remove the worktree. Ask first if it has uncommitted changes.

## Skills

When you write code, fix a bug or plan a feature, first read `poteto-mode/SKILL.md` in the project's skills folder (for example `.claude/skills/`) and follow it. Skip it for questions, typos and plain text. If the project does not have it, continue with these rules.

Third-party skills are not edited to fit these rules. Where they say something else, this applies:

| Skill | It says | Do this instead |
|---|---|---|
| poteto-mode | Open, land, merge or force-push pull requests, with its own headings | Follow rule 7. Stop at an open pull request |
| poteto-mode | Deliver several small commits, the failing test first | Commit the test with its fix (rule 8), then squash to one commit before the first push |
| poteto-mode | Post to the team chat without asking | Follow rule 12 |
| poteto-mode's `worker.md`, principle-never-block-on-the-human | Never ask the user, and follow `worker.md` unless the kickoff says otherwise | Write in every kickoff: "The personal instructions override worker.md. Never push. Send questions to me." The main agent follows rule 1 |
| tdd | Skip a test that is hard to write | Follow rule 8 and list the reason as a decision |
| correct | Allow a lint exception on a single line | No exceptions in the code (rule 5) |
| ponytail | Write one-line "why" comments, and mark limits with `shortcut:` | Only `WHY:` with a reason and a link. Put limits in the pull request description (rule 3) |
| no-comments and its reviewer comment-sicko | Keep doc comments for public APIs, some lint suppressions, and outside reasons without a link | Delete them, and keep only what rule 3 allows |
