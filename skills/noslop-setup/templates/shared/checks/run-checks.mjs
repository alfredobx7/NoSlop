import { checkCode } from './code-checks.mjs';
import { withCopyOf } from './code-copy.mjs';
import { thingsToLookAt } from './look-at.mjs';
import { run } from './process.mjs';
import { checkProof } from './proof.mjs';
import { outputOf, problemAs, skipped } from './results.mjs';

const LAST_LINES = 40;
const ONLY_IN_YOUR_FOLDER = 'The check runs on a copy of the commit. If it needs a file that is not in git, name the file in "alsoCopy" in checks/settings.json.';

async function checkCommand(name, command, folder) {
  const result = await run(command, [], { folder, shell: true });
  const output = outputOf(result);
  const common = { name, command, seconds: result.seconds, exitCode: result.exitCode, output };
  return result.exitCode === 0
    ? { ...common, state: 'passed', summary: `${Math.round(result.seconds)} s`, findings: [] }
    : { ...common, state: 'failed', summary: `exit code ${result.exitCode}`, findings: [problemAs(`${command} failed. ${ONLY_IN_YOUR_FOLDER} The last lines:\n${output.trim().split('\n').slice(-LAST_LINES).join('\n')}`)] };
}

async function runFull(context, changes, noNewTest) {
  const { repository, settings } = context;
  return withCopyOf(repository, 'HEAD', settings.alsoCopy, async (folder) => {
    const checks = await checkCode({ ...context, folder, changes });
    const slow = [
      ...(settings.build ? [['Build', settings.build, () => checkCommand('Build', settings.build, folder)]] : []),
      ['Tests', settings.tests.all, () => checkCommand('Tests', settings.tests.all, folder)],
      ['New tests prove the change', settings.tests.file.join(' '), () => checkProof({ ...context, folder }, changes, noNewTest)],
    ];
    for (const [name, command, start] of slow) {
      const isStopped = checks.some(({ state }) => state === 'failed');
      checks.push(isStopped ? skipped(name, command, 'did not run, because an earlier check stopped') : await start());
    }
    return checks;
  });
}

export async function runChecks(repository, settings, { mode, noNewTest }) {
  const includeUncommitted = mode === 'fast';
  const { base, note } = repository.findBase(settings.base, 'HEAD', { includeUncommitted });
  const changes = repository.changesSince(base, { includeUncommitted });
  const context = { repository, settings, base, mode };
  const checks = includeUncommitted ? await checkCode({ ...context, folder: repository.folder, changes }) : await runFull(context, changes, noNewTest);
  const lookAt = [
    ...(note ? [note] : []),
    ...(noNewTest ? [`No new test for this change. Reason given: ${noNewTest}`] : []),
    ...(settings.alsoCopy.length > 0 ? [`These files are outside git and were copied in: ${settings.alsoCopy.join(', ')}`] : []),
    ...(base ? thingsToLookAt(repository, settings, base, changes) : []),
  ];
  return { checks, lookAt, comparedWith: base ? `${settings.base} (${base.slice(0, 7)})` : 'nothing, this is the first code' };
}
