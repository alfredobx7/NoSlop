import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { readJson, writeWhileOthersRead, writeWhole } from './files.mjs';
import { renderPage } from './log-page/page.mjs';

const RUNS_TO_KEEP = 20;
const STATES = { passed: 'OK', warned: 'LOOK', failed: 'STOPPED', skipped: 'SKIPPED' };

const indent = (text, spaces) => text.split('\n').map((line) => `${' '.repeat(spaces)}${line}`.trimEnd()).join('\n');

const findingText = ({ file, line, rule, message, code }) => [`${file}${line ? `:${line}` : ''}${rule ? `  ${rule}` : ''}`, `  ${message}`, ...(code ? [`  > ${code}`] : [])].join('\n');

function checkText({ name, state, summary, findings }) {
  return [`  ${name.padEnd(28)}${STATES[state].padEnd(9)}${summary}`, ...(state === 'passed' ? [] : findings.map((finding) => indent(findingText(finding), 6)))].join('\n');
}

export function runText(run) {
  const look = run.lookAt.length > 0 ? ['', 'Look at this yourself:', ...run.lookAt.map((item) => `  - ${item}`)] : [];
  const decisions = run.decisions.length > 0 ? ['', 'Decisions:', ...run.decisions.map((item) => `  - ${item}`)] : [];
  return [
    `${run.result.toUpperCase()}  ${run.title}`,
    `  commit ${run.commit?.slice(0, 7) ?? 'none'}${run.mode === 'fast' ? ' and uncommitted files' : ''}, branch ${run.branch}, compared with ${run.comparedWith}, ${run.mode} check, attempt ${run.attempt}, ${run.started}, ${Math.round(run.seconds)} s`,
    '',
    ...run.checks.map(checkText),
    ...look,
    ...decisions,
  ].join('\n');
}

const outputText = ({ name, command, exitCode, output }) => `--- ${name}\n$ ${command}\nexit code ${exitCode ?? 'none'}\n${output.trim() || '(no output)'}\n`;

const withoutOutput = (check) => ({ ...check, output: '', findings: [] });

export class Log {
  constructor(mainFolder) {
    this.folder = join(mainFolder, '.checks');
    this.runs = join(this.folder, 'runs');
    this.page = join(this.folder, 'latest.html');
    this.text = join(this.folder, 'latest.log');
    this.hasWarned = false;
    this.tryTo(() => {
      mkdirSync(this.runs, { recursive: true });
      writeWhileOthersRead(join(this.folder, '.gitignore'), '*\n');
    });
  }

  tryTo(work, otherwise = null) {
    try {
      return work();
    } catch (error) {
      if (!this.hasWarned) {
        console.error(`The log could not be saved. The result of the check is still right. ${error.message}`);
      }
      this.hasWarned = true;
      return otherwise;
    }
  }

  pageOf(id) {
    return join(this.runs, `${id}.html`);
  }

  idsOf(type) {
    return readdirSync(this.runs).filter((name) => name.endsWith(type)).map((name) => name.slice(0, -type.length)).sort();
  }

  readRuns() {
    return this.idsOf('.json').map((id) => ({ title: 'Unknown check', branch: 'unknown branch', mode: 'unknown', attempt: 1, ...readJson(join(this.runs, `${id}.json`)), id })).filter((run) => run.started);
  }

  attemptFor(branch) {
    const onBranch = this.tryTo(() => this.readRuns(), []).filter((run) => run.branch === branch && run.mode === 'full');
    const lastGreen = onBranch.findLastIndex(({ result }) => result === 'green');
    return onBranch.length - lastGreen;
  }

  writePages(run, branches) {
    const runs = this.readRuns().reverse();
    writeWhileOthersRead(this.pageOf(run.id), renderPage(run, { runs, branches, isLatest: false }));
    writeWhileOthersRead(this.page, renderPage(run, { runs, branches, isLatest: true }));
  }

  showProgress(run) {
    this.tryTo(() => this.writePages({ ...run, checks: run.checks.map(withoutOutput) }, []));
  }

  removeOld(type) {
    for (const id of this.idsOf(type).slice(0, -RUNS_TO_KEEP)) {
      rmSync(join(this.runs, `${id}${type}`), { force: true });
    }
  }

  save(run, branches) {
    this.tryTo(() => writeWhole(join(this.runs, `${run.id}.json`), `${JSON.stringify(run, null, 2)}\n`));
    this.tryTo(() => this.removeOld('.json'));
    this.tryTo(() => this.writePages(run, branches));
    this.tryTo(() => this.removeOld('.html'));
    this.tryTo(() => writeWhileOthersRead(this.text, `${runText(run)}\n\nFull output from every tool\n\n${run.checks.map(outputText).join('\n')}`));
  }
}
