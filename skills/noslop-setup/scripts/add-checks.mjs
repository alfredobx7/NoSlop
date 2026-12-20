import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { KINDS } from './programs.mjs';
import { planFiles, writeFiles } from './project-files.mjs';

const HELP = `Usage: node add-checks.mjs --for web,typescript,python --tests "<command>" --test-file "<command>" [options]

Adds the NoSlop checks to a project. Files that already exist are never changed, except for added lines.

  --for <kinds>           What the project has: ${KINDS.join(', ')}. "web" is JavaScript, CSS and HTML.
  --tests <command>       Runs every test, such as "node --test".
  --test-file <command>   Runs one test file when its name is added, such as "node --test".
  --build <command>       Builds the project.
  --project <folder>      The default is the current folder.
  --base <branch>         What changes are compared with. The default is origin/main.
  --claude                Also add the hooks for Claude Code.
  --screenshots           Visible changes need images. Try node checks/screenshot.mjs --test first.`;

function readOptions() {
  const { values } = parseArgs({ options: { for: { type: 'string' }, tests: { type: 'string' }, 'test-file': { type: 'string' }, build: { type: 'string' }, project: { type: 'string', default: '.' }, base: { type: 'string', default: 'origin/main' }, claude: { type: 'boolean' }, screenshots: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } } });
  const kinds = values.for?.split(',') ?? [];
  const unknown = kinds.filter((kind) => !KINDS.includes(kind));
  if (values.help || kinds.length === 0 || !values.tests || !values['test-file'] || unknown.length > 0) {
    throw new Error(unknown.length > 0 ? `Unknown: ${unknown.join(', ')}\n\n${HELP}` : HELP);
  }
  const project = resolve(values.project);
  if (!existsSync(resolve(project, '.git'))) {
    throw new Error(`${project} is not the top folder of a git repository. Run git init there first.`);
  }
  return { ...values, kinds, project };
}

function nextSteps({ project, kinds }) {
  const versions = JSON.parse(readFileSync(new URL('../templates/versions.json', import.meta.url), 'utf8'));
  return [
    'pnpm install',
    ...(kinds.includes('python') ? [`uv add --dev ruff==${versions.python.ruff}`] : []),
    'node checks/hooks/turn-on.mjs',
    'node checks/screenshot.mjs --test',
  ].map((command) => `  ${command}`).join('\n').concat(`\n\nRun them in ${project}.`);
}

try {
  const options = readOptions();
  const { written, kept } = writeFiles(options.project, planFiles(options));
  console.log(`Added or extended ${written.length} files.`);
  if (kept.length > 0) {
    console.log(`\nThese files already existed with other content and were not changed. Compare them with the templates and ask the user:\n${kept.map((file) => `  ${file}`).join('\n')}`);
  }
  console.log(`\nNext, in this order:\n${nextSteps(options)}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
