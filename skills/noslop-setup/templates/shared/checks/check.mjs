import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { Repository } from './git.mjs';
import { Log, runText } from './log.mjs';
import { hasReceipt, saveReceipt } from './receipt.mjs';
import { runChecks } from './run-checks.mjs';
import { secretsInHistory } from './secrets.mjs';
import { readSettings, SETTINGS_FILE, SettingsError } from './settings.mjs';

const HELP = `Usage: node checks/check.mjs [options]

Runs every check on the last commit. Saves a receipt when everything is green.

  --fast                  Only lint, types and secrets, also on uncommitted files. No receipt.
  --verify [commit]       Only say if the commit has a green receipt.
  --no-new-test <reason>  The change needs no new test. The reason is shown in the log.
  --help                  Show this help.`;

function settingsInFolder(folder) {
  const path = join(folder, SETTINGS_FILE);
  return existsSync(path) ? readFileSync(path, 'utf8') : null;
}

async function verify(repository, revision) {
  if (!hasReceipt(repository, revision)) {
    console.error(`${revision} has no green receipt. Run: node checks/check.mjs`);
    return 1;
  }
  const settings = readSettings(repository.read(revision, SETTINGS_FILE));
  const { base } = repository.findBase(settings.base, revision, { includeUncommitted: false });
  const { findings, problem } = settings.tools.includes('gitleaks') ? await secretsInHistory(repository, base, revision) : { findings: [], problem: null };
  if (problem || findings.length > 0) {
    console.error([problem, ...findings.map(({ file, line, message }) => `${file}:${line} in the history of ${revision}: ${message}`)].filter(Boolean).join('\n'));
    console.error('Deleting the secret in a later commit is not enough. Remove it from the commits that are not pushed yet.');
    return 1;
  }
  console.log(`${revision} has a green receipt.`);
  return 0;
}

async function check(repository, mode, noNewTest) {
  const settings = readSettings(mode === 'full' ? repository.read('HEAD', SETTINGS_FILE) : settingsInFolder(repository.folder));
  if (mode === 'full' && !repository.isClean()) {
    console.error('Commit or remove your changes first. A full check is for one exact commit.');
    return 1;
  }
  const commit = repository.commitOf('HEAD');
  const log = new Log(repository.mainFolder);
  const started = new Date();
  const attempt = log.attemptFor(repository.branch);
  const { checks, lookAt, comparedWith } = await runChecks(repository, settings, { mode, noNewTest });
  const result = checks.some(({ state }) => state === 'failed') ? 'red' : 'green';
  const run = { title: commit ? repository.git('log', '-1', '--format=%s') : 'First commit', result, mode, branch: repository.branch, comparedWith, commit, attempt, started: started.toISOString(), seconds: (Date.now() - started.getTime()) / 1000, checks, lookAt };
  if (result === 'green' && mode === 'full') {
    saveReceipt(repository, repository.treeOf(commit), { commit, started: run.started, checks: checks.map(({ name, state, summary }) => ({ name, state, summary })), lookAt });
  }
  const file = log.save(run);
  console.log(`${runText(run)}\n\nLog: ${file}`);
  return result === 'green' ? 0 : 1;
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { fast: { type: 'boolean' }, verify: { type: 'boolean' }, 'no-new-test': { type: 'string' }, help: { type: 'boolean', short: 'h' } },
  });
  if (values.help) {
    console.log(HELP);
    return 0;
  }
  const repository = new Repository(process.cwd());
  return values.verify ? verify(repository, positionals[0] ?? 'HEAD') : check(repository, values.fast ? 'fast' : 'full', values['no-new-test']);
}

try {
  process.exitCode = await main();
} catch (error) {
  console.error(error instanceof SettingsError || error.code?.startsWith('ERR_PARSE_ARGS') ? error.message : `The check could not run: ${error.stack}`);
  process.exitCode = 2;
}
