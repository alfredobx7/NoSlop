import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { withFolder } from './code-copy.mjs';
import { copyFiles, writeWhole } from './files.mjs';
import { runTool } from './tools.mjs';

export const SECRETS = 'gitleaks';
const SETTINGS = 'gitleaks.toml';
const IGNORED = '.gitleaksignore';
const HIDDEN = '(hidden, this line has a secret)';

const inFolder = (folder, file) => (existsSync(join(folder, file)) ? readFileSync(join(folder, file), 'utf8') : null);
const sameText = (a, b) => (a ?? '').replaceAll('\r\n', '\n') === (b ?? '').replaceAll('\r\n', '\n');

export function secretsInHistory(repository, base, revision) {
  const { options, hasChanges } = repository.historyRange(base, revision);
  const settings = repository.read(revision, SETTINGS);
  const hiddenList = !sameText(inFolder(repository.folder, IGNORED), repository.read(revision, IGNORED))
    ? `${IGNORED} in the folder is not the same as in the commit, so it could hide a secret. Commit it or remove it.`
    : null;
  const problem = settings === null ? `${SETTINGS} is not in the commit, so no secrets can be found. Add it again.` : hiddenList;
  return withFolder((folder) => {
    writeWhole(join(folder, SETTINGS), settings ?? '');
    return runTool(SECRETS, repository.folder, { scope: ['git', `--log-opts=${options}`, '.'], settings: join(folder, SETTINGS), mustScan: hasChanges, problem });
  });
}

export const secretsInFiles = (repository, changes) => withFolder((folder) => {
  copyFiles(repository.folder, folder, [SETTINGS, ...changes.filter(({ status }) => status !== 'D').map(({ file }) => file)]);
  return runTool(SECRETS, folder, { settings: SETTINGS });
});

export function hideSecrets(repository, folder, findings) {
  const secretLines = findings.flatMap(({ file, line, commit }) => {
    const text = (commit ? repository.read(commit, file) : inFolder(folder, file))?.split(/\r?\n/)[line - 1]?.trim();
    return text ? [text, JSON.stringify(text).slice(1, -1)] : [];
  });
  const clean = (text) => secretLines.reduce((result, secret) => result.replaceAll(secret, HIDDEN), text);
  return (check) => ({ ...check, output: clean(check.output), findings: check.findings.map((finding) => ({ ...finding, message: clean(finding.message), code: clean(finding.code) })) });
}
