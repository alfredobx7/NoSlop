import { readFileSync } from 'node:fs';

const STYLE = readFileSync(new URL('./page.css', import.meta.url), 'utf8');
const SCRIPT = readFileSync(new URL('./page.js', import.meta.url), 'utf8');
const LONGEST_OUTPUT = 200_000;
const SECONDS_BETWEEN_REFRESHES = 2;
const STATES = { passed: 'Passed', warned: 'Look', failed: 'Failed', skipped: 'Skipped', running: 'Running', waiting: 'Waiting' };
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

class Html {
  constructor(text) {
    this.text = text;
  }
}

const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ENTITIES[character]);
const render = (value) => (Array.isArray(value) ? value.map(render).join('') : value instanceof Html ? value.text : escape(value));
const html = (parts, ...values) => new Html(parts.reduce((text, part, index) => `${text}${render(values[index - 1])}${part}`));

function shorten(output) {
  const text = output.trim();
  return text.length > LONGEST_OUTPUT ? `(only the last part is shown here, all of it is in the run's .json file)\n${text.slice(-LONGEST_OUTPUT)}` : text || 'No output';
}

const timeOf = (date) => new Date(date).toLocaleString('sv-SE');

const finding = ({ file, line, rule, message, code }) => html`<div class="finding">${file ? html`<p class="where">${file}${line ? `:${line}` : ''}  ${rule}</p>` : ''}<p>${message}</p>${code ? html`<pre>${code}</pre>` : ''}</div>`;

const step = ({ name, state, summary, command, seconds, exitCode, findings, output }) => html`<details data-state="${state}"${state === 'failed' ? new Html(' open') : ''}>
<summary><span class="state ${state}">${STATES[state]}</span><span class="name">${name}<small>${summary}</small></span><span class="took">${seconds ? `${seconds.toFixed(1)} s` : ''}</span></summary>
<div class="body">${findings.map(finding)}<dl><dt>Command</dt><dd class="where">${command}</dd><dt>Exit code</dt><dd>${exitCode ?? 'none'}</dd></dl>
<p class="meta">Full output from the tool</p><pre>${shorten(output)}</pre></div></details>
`;

function verdict({ result, mode, checks, started }) {
  const count = (state) => checks.filter((check) => check.state === state).length;
  if (result === 'running') {
    return { title: 'Checks are running', state: 'running', text: `${checks.filter(({ state }) => !['running', 'waiting'].includes(state)).length} of ${checks.length} done. Started ${timeOf(started)}. If nothing changes for several minutes, the check was stopped. Run it again.` };
  }
  if (result === 'red') {
    return { title: 'Do not push', state: 'red', text: `${count('failed')} of ${checks.length} checks stopped.` };
  }
  return mode === 'full'
    ? { title: 'Ready to push', state: 'green', text: `Nothing stopped.${count('warned') > 0 ? ` ${count('warned')} to look at.` : ''}` }
    : { title: 'Fast check passed', state: 'green', text: 'The tests have not run. Run the full check before a push.' };
}

const section = (title, items) => (items.length > 0 ? html`<h2>${title}</h2><div class="box"><ul>${items.map((item) => html`<li>${item}</li>`)}</ul></div>` : '');

function runLink({ id, title, result, mode, branch, attempt, started }, current, folder) {
  return html`<a href="${`${folder}${id}.html`}"${id === current ? new Html(' aria-current="page"') : ''}>${title}<small><span class="${result}">${result === 'green' ? 'Passed' : result === 'red' ? 'Stopped' : 'Running'}</span> ${branch}, ${mode}, attempt ${attempt}<br>${timeOf(started)}</small></a>`;
}

export function renderPage(run, { runs, branches, isLatest }) {
  const { title, state, text } = verdict(run);
  const toRuns = isLatest ? 'runs/' : '';
  const refresh = run.result === 'running' ? html`<meta http-equiv="refresh" content="${SECONDS_BETWEEN_REFRESHES}">` : '';
  return html`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
${refresh}
<title>${title}: ${run.title}</title>
<style>${new Html(STYLE)}</style>
</head>
<body>
<header><strong>NoSlop checks</strong><button id="theme" type="button">Dark mode</button></header>
<div class="page">
<nav aria-label="Latest checks">${isLatest ? '' : html`<a href="../latest.html">Go to the latest check</a>`}<h2>Latest checks</h2>${runs.map((other) => runLink(other, run.id, toRuns))}</nav>
<main>
<h1>${run.title}</h1>
<p class="meta">Commit ${run.commit?.slice(0, 7) ?? 'none'}${run.mode === 'fast' ? ' and uncommitted files' : ''}, branch ${run.branch}, compared with ${run.comparedWith}, ${run.mode} check, attempt ${run.attempt}, ${timeOf(run.started)}</p>
<div class="box" role="status"><span class="state ${state}">${title}</span><p>${text}</p></div>
${section('Look at this yourself', run.lookAt)}
${section('Decisions', run.decisions)}
<div class="tools"><input id="search" type="search" aria-label="Search" placeholder="Search errors, files and output"><label><input id="only-stops" type="checkbox"> Only failures</label><button id="open-all" type="button">Open all</button></div>
<h2>Checks</h2>
${run.checks.map(step)}<p id="nothing" class="meta" hidden>Nothing matches.</p>
${section('Green branches', branches.map(({ name, commit, buildsOn }) => `${name} (${commit})${buildsOn ? ` builds on ${buildsOn}` : ''}`))}
<h2>Run it yourself to confirm</h2>
<pre>node checks/check.mjs</pre>
</main>
</div>
<script>${new Html(SCRIPT)}</script>
</body>
</html>
`.text;
}
