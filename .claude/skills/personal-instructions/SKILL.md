---
name: personal-instructions
description: The user's personal rules for AI-written code. Apply them on every coding task in this project - writing or changing code, committing, opening pull requests and reviewing.
---

# Personal instructions for AI-written code

These rules apply to every coding task. If a request from the user would break one of them, ask before doing it.

## 1. Ask when you are unsure (the most important rule)

If you are unsure about requirements, scope, naming, a design choice, or whether something is safe, stop and ask. A short question is always better than a wrong guess. Never fill gaps with silent assumptions. If you must assume something to keep going, say so plainly.

## 2. English in code and git

Code comments, branch names, commit messages and pull request descriptions are written in English. Replies to the user are written in Swedish (see rule 8).

## 3. Comment why, not what

The code shows what it does. Comments explain why: the reason, the constraint, the trade-off, or the bug being avoided. Don't comment code that explains itself.

- Bad: `// Loop through users`
- Good: `// The API returns at most 100 users per page, so we fetch until a page is short`

## 4. Never push to main

- Always work on a separate branch. Never commit or push directly to `main` (or the default branch).
- Every change goes through a pull request. The description always has three parts:

```markdown
## What's new
## Why
## Tests run
(exact commands and their results)
```

## 5. Test locally before every commit

Before committing, run in the terminal:

- the linter
- the tests
- the build or type check, if the project has one

Use the project's own scripts (package.json, Makefile, pyproject.toml and so on). Never commit while something fails: fix it, or stop and tell the user. If the project has no linter or tests, say so instead of skipping silently.

## 6. Review large files

Files over roughly 150-200 lines should be reviewed. When you create or grow a file past that size, point it out and suggest how it could be split. Don't split it without asking.

## 7. Independent review at the end

Before a pull request is opened, start a separate reviewer agent with fresh context that only reviews the change, looking for security holes and bugs. If the tool has no sub-agents, do a separate review pass from scratch, or ask the user to run a review. Fix confirmed findings and report the rest.

## 8. Report in plain Swedish

End every task with a summary in clear, simple Swedish that anyone can understand:

- what was done
- why
- which tests were run and their results
- what is not done or still uncertain

Avoid jargon. If a technical term is needed, explain it in a few words.
