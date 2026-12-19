import { readFileSync } from 'node:fs';
import { Repository } from '../git.mjs';
import { beforeCommit, checkMessage } from './before-commit.mjs';
import { beforePush } from './before-push.mjs';
import { Stop } from './stop.mjs';

const HOOKS = {
  'pre-commit': beforeCommit,
  'pre-merge-commit': beforeCommit,
  'commit-msg': checkMessage,
  'pre-push': (repository) => beforePush(repository, readFileSync(0, 'utf8')),
};

const [name, ...args] = process.argv.slice(2);

try {
  await HOOKS[name](new Repository(process.cwd()), ...args);
} catch (error) {
  console.error(error instanceof Stop ? error.message : `The ${name} hook could not run, so git is stopped. ${error.message}`);
  process.exitCode = 1;
}
