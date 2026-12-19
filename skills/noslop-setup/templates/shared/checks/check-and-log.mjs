import { readDecisions } from './decisions.mjs';
import { changeTexts, hideSecretsInText } from './hide-in-text.mjs';
import { missingPstack } from './hooks/pstack.mjs';
import { greenBranches } from './log-page/green-branches.mjs';
import { openPage } from './log-page/open-page.mjs';
import { Log, runText } from './log.mjs';
import { saveReceipt } from './receipt.mjs';
import { stopped } from './results.mjs';
import { runChecks } from './run-checks.mjs';
import { SECRETS } from './secrets.mjs';
import { settingsFor } from './settings-for.mjs';

const NOT_SEARCHED = '(hidden, because the search for secrets could not run)';

function describeStart(repository, mode, log) {
  const started = new Date().toISOString();
  const commit = repository.commitOf('HEAD');
  const { branch } = repository;
  return {
    id: `${started.replace(/[:.]/g, '-')}-${process.pid}`,
    title: commit ? repository.git('log', '-1', '--format=%s') : 'First commit',
    mode,
    branch,
    commit,
    attempt: log.attemptFor(branch),
    started,
    comparedWith: 'the main branch',
    decisions: readDecisions(repository),
    lookAt: [],
    checks: [],
  };
}

const withTime = (run) => ({ ...run, seconds: (Date.now() - Date.parse(run.started)) / 1000 });

async function cleanStart(repository, settings, start, noNewTest) {
  if (start.mode !== 'full' || !settings.tools.includes(SECRETS)) {
    return { start, noNewTest };
  }
  const { title, decisions } = start;
  const { value, problem } = await hideSecretsInText(repository, { title, decisions, noNewTest });
  const shown = problem ? changeTexts(value, () => NOT_SEARCHED) : value;
  return { start: { ...start, title: shown.title, decisions: shown.decisions }, noNewTest: shown.noNewTest };
}

async function runAll(repository, settings, start, log, noNewTest) {
  const isFull = start.mode === 'full';
  const onProgress = (checks) => log.showProgress({ ...start, result: 'running', checks });
  if (isFull) {
    onProgress([]);
    if (settings.openLog) {
      openPage(log.pageOf(start.id));
    }
  }
  const { base, ...found } = await runChecks(repository, settings, { mode: start.mode, noNewTest, onProgress });
  const result = found.checks.some(({ state }) => state === 'failed') ? 'red' : 'green';
  const cleaned = isFull && settings.tools.includes(SECRETS) ? (await hideSecretsInText(repository, found)).value : found;
  return { base, run: withTime({ ...start, ...cleaned, result }) };
}

function saveGreen(repository, { commit, started, checks, lookAt }) {
  saveReceipt(repository, repository.treeOf(commit), { commit, started, checks: checks.map(({ name, state, summary }) => ({ name, state, summary })), lookAt });
}

export async function checkAndLog(repository, mode, reason) {
  if (mode === 'full' && !repository.isClean()) {
    console.error('Commit or remove your changes first. A full check is for one exact commit.');
    return 1;
  }
  const pstackProblem = mode === 'full' ? missingPstack(repository) : null;
  if (pstackProblem) {
    console.error(pstackProblem);
    return 1;
  }
  const log = new Log(repository.mainFolder);
  const start = describeStart(repository, mode, log);
  let shown = { ...start, title: 'The last commit', decisions: [] };
  try {
    const settings = settingsFor(repository, mode);
    const cleaned = await cleanStart(repository, settings, start, reason);
    shown = cleaned.start;
    const { base, run } = await runAll(repository, settings, shown, log, cleaned.noNewTest);
    if (run.result === 'green' && mode === 'full') {
      saveGreen(repository, run);
    }
    log.save(run, log.tryTo(() => greenBranches(repository, base), []));
    console.log(`${runText(run)}\n\nLog: ${log.text}\nPage: ${log.page}`);
    return run.result === 'green' ? 0 : 1;
  } catch (error) {
    log.save(withTime({ ...shown, result: 'red', checks: [stopped('The check', 'node checks/check.mjs', 'could not run', error.message)] }), []);
    throw error;
  }
}
