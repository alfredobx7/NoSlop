import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { readJson, writeWhole } from './files.mjs';

const RUNS_TO_KEEP = 20;
const STATES = { passed: 'OK', warned: 'LOOK', failed: 'STOPPED', skipped: 'SKIPPED' };

const indent = (text, spaces) => text.split('\n').map((line) => `${' '.repeat(spaces)}${line}`.trimEnd()).join('\n');

const findingText = ({ file, line, rule, message, code }) => [`${file}${line ? `:${line}` : ''}${rule ? `  ${rule}` : ''}`, `  ${message}`, ...(code ? [`  > ${code}`] : [])].join('\n');

function checkText({ name, state, summary, findings }) {
  return [`  ${name.padEnd(28)}${STATES[state].padEnd(9)}${summary}`, ...(state === 'passed' ? [] : findings.map((finding) => indent(findingText(finding), 6)))].join('\n');
}

export function runText(run) {
  const look = run.lookAt.length > 0 ? ['', 'Look at this yourself:', ...run.lookAt.map((item) => `  - ${item}`)] : [];
  return [
    `${run.result.toUpperCase()}  ${run.title}`,
    `  commit ${run.commit?.slice(0, 7) ?? 'none'}${run.mode === 'fast' ? ' and uncommitted files' : ''}, branch ${run.branch}, compared with ${run.comparedWith}, ${run.mode} check, attempt ${run.attempt}, ${run.started}, ${Math.round(run.seconds)} s`,
    '',
    ...run.checks.map(checkText),
    ...look,
  ].join('\n');
}

const outputText = ({ name, command, exitCode, output }) => `--- ${name}\n$ ${command}\nexit code ${exitCode ?? 'none'}\n${output.trim() || '(no output)'}\n`;

export class Log {
  constructor(mainFolder) {
    this.folder = join(mainFolder, '.checks');
    this.runs = join(this.folder, 'runs');
    mkdirSync(this.runs, { recursive: true });
    writeWhole(join(this.folder, '.gitignore'), '*\n');
  }

  readRuns() {
    return readdirSync(this.runs).filter((name) => name.endsWith('.json')).sort().map((name) => readJson(join(this.runs, name))).filter(Boolean);
  }

  attemptFor(branch) {
    const onBranch = this.readRuns().filter((run) => run.branch === branch && run.mode === 'full');
    const lastGreen = onBranch.findLastIndex(({ result }) => result === 'green');
    return onBranch.length - lastGreen;
  }

  save(run) {
    const name = `${run.started.replace(/[:.]/g, '-')}-${process.pid}.json`;
    writeWhole(join(this.runs, name), `${JSON.stringify(run, null, 2)}\n`);
    for (const old of readdirSync(this.runs).sort().slice(0, -RUNS_TO_KEEP)) {
      rmSync(join(this.runs, old));
    }
    const text = `${runText(run)}\n\nFull output from every tool\n\n${run.checks.map(outputText).join('\n')}`;
    writeWhole(join(this.folder, 'latest.log'), text);
    return join(this.folder, 'latest.log');
  }
}
