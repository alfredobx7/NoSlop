import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Repository } from '../git.mjs';

const HOOKS = ['pre-commit', 'pre-merge-commit', 'commit-msg', 'pre-push'];
const SIGN = 'NoSlop';
const ADVICE = 'This branch does not have the NoSlop checks, so git is stopped. Bring them in first: git merge <main branch>';

const textFor = (name, path) => `#!/bin/sh
checks="$(git rev-parse --show-toplevel)/${path}"
if [ ! -f "$checks" ]; then
  echo "${ADVICE}" >&2
  exit 1
fi
exec node "$checks" ${name} "$@"
`;

function checkThatNothingIsLost(repository, folder, replace) {
  const other = repository.tryGit('config', 'core.hooksPath');
  if (other) {
    throw new Error(`git reads its hooks from ${other}, because core.hooksPath is set. Ask the user before you change it: git config --unset core.hooksPath`);
  }
  const foreign = HOOKS.filter((name) => existsSync(join(folder, name)) && !readFileSync(join(folder, name), 'utf8').includes(SIGN));
  if (foreign.length > 0 && !replace) {
    throw new Error(`These hooks already exist in ${folder}: ${foreign.join(', ')}. Show them to the user. If they can go, run this again with --replace.`);
  }
}

function turnOn(replace) {
  const here = dirname(fileURLToPath(import.meta.url));
  const repository = new Repository(here);
  const folder = join(repository.commonFolder, 'hooks');
  checkThatNothingIsLost(repository, folder, replace);
  const path = relative(repository.folder, join(here, 'git-hook.mjs')).replaceAll('\\', '/');
  mkdirSync(folder, { recursive: true });
  for (const name of HOOKS) {
    writeHook(join(folder, name), textFor(name, path));
  }
  console.log(`The git hooks are on in ${folder}, for every branch and worktree.`);
}

function writeHook(path, text) {
  writeFileSync(path, text);
  chmodSync(path, 0o755);
}

try {
  turnOn(process.argv.includes('--replace'));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
