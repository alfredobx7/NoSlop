import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { parse } from './merge.mjs';
import { KINDS } from './programs.mjs';
import { dashboardNote } from './agent-hooks.mjs';
import { agentsIn, hasPrivateTools, needsOwnRuff, planFiles, settingsElsewhere, TOOL_NAMES, toolsFor, writeFiles } from './project-files.mjs';

const HELP = `Usage: node add-checks.mjs --for web,typescript,python --tests "<command>" --test-file "<command>" [options]

Adds the NoSlop checks to a project. Files that already exist are never changed, except for added lines.

  --for <kinds>           What the project has: ${KINDS.join(', ')}. "web" is JavaScript, CSS and HTML.
  --tests <command>       Runs every test, such as "node --test".
  --test-file <command>   Runs one test file when its name is added, such as "node --test".
  --build <command>       Builds the project.
  --project <folder>      The default is the current folder.
  --base <branch>         What changes are compared with. The default is origin/main.
  --claude                Also add the hooks for Claude Code. Done by itself when .claude exists.
  --codex                 Also add the hook for Codex. Done by itself when .agents or .codex exists.
  --github                Also check every pull request on GitHub: at most 400 lines of code, lint and tests. Ask the user first.
  --without <tools>       Leave out a tool that the user said no to: ${TOOL_NAMES.join(', ')}.
  --own-check <n>=<c>     A lint command the project already has: "Project lint=npm run lint". Can be repeated.
  --own-hooks <folder>    The project's own git hooks, such as .githooks. They run before ours.
  --list                  Only show what would be added, extended or left alone.
  --screenshots           Visible changes need images. Try node checks/screenshot.mjs --test first.`;

function readSettings(project) {
  const path = resolve(project, 'checks/settings.json');
  return existsSync(path) ? parse(readFileSync(path, 'utf8'), 'checks/settings.json') : {};
}

function readOptions() {
  const { values } = parseArgs({ options: { for: { type: 'string' }, tests: { type: 'string' }, 'test-file': { type: 'string' }, build: { type: 'string' }, project: { type: 'string', default: '.' }, base: { type: 'string', default: 'origin/main' }, claude: { type: 'boolean' }, codex: { type: 'boolean' }, github: { type: 'boolean' }, 'own-check': { type: 'string', multiple: true, default: [] }, without: { type: 'string', multiple: true, default: [] }, list: { type: 'boolean' }, 'own-hooks': { type: 'string' }, screenshots: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } } });
  const kinds = values.for?.split(',') ?? [];
  const refused = values.without.flatMap((names) => names.split(','));
  const unknown = [...kinds.filter((kind) => !KINDS.includes(kind)), ...refused.filter((tool) => !TOOL_NAMES.includes(tool))];
  if (values.help || kinds.length === 0 || !values.tests || !values['test-file'] || unknown.length > 0) {
    throw new Error(unknown.length > 0 ? `Unknown: ${unknown.join(', ')}\n\n${HELP}` : HELP);
  }
  const project = resolve(values.project);
  if (!existsSync(resolve(project, '.git'))) {
    throw new Error(`${project} is not the top folder of a git repository. Run git init there first.`);
  }
  const leftOut = readSettings(project).leftOut ?? [];
  const without = TOOL_NAMES.filter((tool) => refused.includes(tool) || leftOut.includes(tool));
  if (toolsFor({ kinds, without }).length === 0) {
    throw new Error('At least one tool must be left. If the user wants none of them, do not add the checks.');
  }
  return { ...values, kinds, without, leftOut, project };
}

const INSTALL = { 'package-lock.json': 'npm install', 'yarn.lock': 'yarn install', 'bun.lock': 'bun install', 'bun.lockb': 'bun install' };

const installCommand = (project) => INSTALL[Object.keys(INSTALL).find((file) => existsSync(resolve(project, file)))] ?? 'pnpm install';

function nextSteps(options) {
  const { project } = options;
  const versions = JSON.parse(readFileSync(new URL('../templates/versions.json', import.meta.url), 'utf8'));
  return [
    ...(existsSync(resolve(project, 'package.json')) ? [installCommand(project)] : []),
    ...(hasPrivateTools(options) ? ['node checks/install-tools.mjs'] : []),
    ...(toolsFor(options).includes('ruff') && !needsOwnRuff(options) ? [`${existsSync(resolve(project, 'poetry.lock')) ? 'poetry add --group dev' : 'uv add --dev'} ruff==${versions.python.ruff}`] : []),
    'node checks/hooks/turn-on.mjs',
    'node checks/screenshot.mjs --test',
  ].map((command) => `  ${command}`).join('\n').concat(`\n\nRun them in ${project}.`);
}

function shortList(files) {
  const inChecks = files.filter((file) => file.startsWith('checks/'));
  return [...files.filter((file) => !inChecks.includes(file)), ...(inChecks.length > 0 ? [`checks/ (${inChecks.length} files)`] : [])].map((file) => `  ${file}`).join('\n');
}

try {
  const options = readOptions();
  const agents = agentsIn(options);
  const { added, extended, kept } = writeFiles(options.project, planFiles(options), options.list);
  console.log(`${options.list ? 'Would add' : 'Added'} ${added.length} files${options.list ? `:\n${shortList(added)}` : ''}\n${options.list ? 'Would add lines to' : 'Added lines to'}: ${extended.join(', ') || 'nothing'}`);
  console.log(dashboardNote(agents));
  if (options.leftOut.length > 0) {
    console.log(`\nLeft out, because checks/settings.json says so: ${options.leftOut.join(', ')}. To add one, move it from "leftOut" to "tools" there and run this again.`);
  }
  const { tools } = readSettings(options.project);
  const notRunning = tools ? toolsFor(options).filter((tool) => !tools.includes(tool)) : [];
  if (notRunning.length > 0) {
    console.log(`\nchecks/settings.json does not list ${notRunning.join(', ')} in "tools", so nothing runs them. Ask the user. On a yes, add them there. On a no, run this again with --without ${notRunning.join(',')}.`);
  }
  const elsewhere = settingsElsewhere(options);
  if (elsewhere.length > 0) {
    console.log(`\nThe project has its own settings for these tools, so ours were not added:\n${elsewhere.map(({ file, own }) => `  ${own} (instead of ${file})`).join('\n')}`);
  }
  if (kept.length > 0) {
    console.log(`\nThese files already existed with other content and were not changed. Compare them with the templates and ask the user:\n${kept.map((file) => `  ${file}`).join('\n')}`);
  }
  if (!options.list) {
    console.log(`\nNext, in this order:\n${nextSteps(options)}`);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
