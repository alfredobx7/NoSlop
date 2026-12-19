import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { checkAndLog } from './check-and-log.mjs';
import { addDecision } from './decisions.mjs';
import { Repository } from './git.mjs';
import { hideSecretsInText } from './hide-in-text.mjs';
import { hasReceipt } from './receipt.mjs';
import { SECRETS, secretsInHistory } from './secrets.mjs';
import { readSettings, SETTINGS_FILE, SettingsError } from './settings.mjs';

const HELP = `Usage: node checks/check.mjs [options]

Runs every check on the last commit. Saves a receipt when everything is green.

  --fast                  Only lint, types and secrets, also on uncommitted files. No receipt.
  --verify [commit]       Only say if the commit has a green receipt.
  --decision <text>       Save a choice you made and why. The user sees it on the log page.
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

async function decide(repository, text) {
  if (text.trim() === '') {
    throw new SettingsError('Say what was decided and why: node checks/check.mjs --decision "<what and why>"');
  }
  if (readSettings(settingsInFolder(repository.folder)).tools.includes(SECRETS)) {
    const { value, problem } = await hideSecretsInText(repository, text);
    if (problem) {
      throw new SettingsError(`The decision was not saved, because it could not be searched for secrets. ${problem}`);
    }
    if (value !== text) {
      throw new SettingsError('The decision has a secret in it and was not saved. Write it without the secret.');
    }
  }
  addDecision(repository, text.trim());
  console.log('Saved. The decision is shown on the log page at the next check.');
  return 0;
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { decision: { type: 'string' }, fast: { type: 'boolean' }, verify: { type: 'boolean' }, 'no-new-test': { type: 'string' }, help: { type: 'boolean', short: 'h' } },
  });
  if (values.help) {
    console.log(HELP);
    return 0;
  }
  const repository = new Repository(process.cwd());
  if (values.decision !== undefined) {
    return decide(repository, values.decision);
  }
  return values.verify ? verify(repository, positionals[0] ?? 'HEAD') : checkAndLog(repository, (mode) => readSettings(mode === 'full' ? repository.read('HEAD', SETTINGS_FILE) : settingsInFolder(repository.folder)), values.fast ? 'fast' : 'full', values['no-new-test']);
}

try {
  process.exitCode = await main();
} catch (error) {
  console.error(error instanceof SettingsError || error.code?.startsWith('ERR_PARSE_ARGS') ? error.message : `The check could not run: ${error.stack}`);
  process.exitCode = 2;
}
