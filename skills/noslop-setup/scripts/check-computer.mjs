import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { parseArgs } from 'node:util';
import { KINDS, MANAGERS, PROGRAMS } from './programs.mjs';
import { TOOL_NAMES } from './project-files.mjs';

const MOST_TIME = 20_000;

function versionOf(command, folder = process.cwd()) {
  const asked = command.includes(' ') ? command : `${command} --version`;
  const { status, stdout } = spawnSync(asked, { cwd: folder, shell: true, encoding: 'utf8', windowsHide: true, timeout: MOST_TIME });
  return status === 0 ? /\d+(\.\d+)+/.exec(stdout)?.[0] ?? null : null;
}

function isOldEnough(version, oldest) {
  const [major, minor = 0] = version.split('.').map(Number);
  const [oldestMajor, oldestMinor = 0] = oldest.split('.').map(Number);
  return major > oldestMajor || (major === oldestMajor && minor >= oldestMinor);
}

function look({ commands, oldest = '0' }) {
  const version = commands.map((command) => versionOf(command)).find(Boolean) ?? null;
  return { version, isFine: version !== null && isOldEnough(version, oldest) };
}

function installCommand({ name, ids }, managers) {
  const manager = managers.find((candidate) => ids[candidate.name]);
  return manager ? manager.install(ids[manager.name]) : `(no command found, look up how to install ${name} and show the user)`;
}

function report(kinds, without) {
  const managers = (MANAGERS[process.platform] ?? []).filter(({ name }) => versionOf(name, tmpdir()));
  const needed = PROGRAMS.filter((program) => (!program.for || kinds.includes(program.for)) && !without.includes(program.name)).map((program) => ({ ...program, ...look(program) }));
  const missing = needed.filter(({ isFine }) => !isFine);
  const lines = needed.filter(({ isFine }) => isFine).map(({ name, version }) => `  ${name.padEnd(12)}${version}`);
  const toInstall = missing.map((program) => `  ${program.name.padEnd(12)}${program.version ? `${program.version} is too old. ` : ''}${program.why}${program.isOptional ? ' (optional)' : ''}\n${' '.repeat(14)}${installCommand(program, managers)}`);
  return {
    text: ['Already here:', ...lines, '', ...(toInstall.length > 0 ? ['To install, after one yes from the user:', ...toInstall] : ['Nothing needs to be installed.']), ...(managers.length === 0 ? ['', 'No package manager was found on this computer. Ask the user before you install one.'] : [])].join('\n'),
    isReady: missing.every(({ isOptional }) => isOptional),
  };
}

const { values } = parseArgs({ options: { for: { type: 'string', default: 'web' }, without: { type: 'string', multiple: true, default: [] } } });
const kinds = values.for.split(',');
const without = values.without.flatMap((names) => names.split(','));
const unknown = [...kinds.filter((kind) => !KINDS.includes(kind)), ...without.filter((tool) => !TOOL_NAMES.includes(tool))];
if (unknown.length > 0) {
  console.error(`Unknown: ${unknown.join(', ')}. Choose from ${KINDS.join(', ')} for --for, and ${TOOL_NAMES.join(', ')} for --without.`);
  process.exitCode = 1;
} else {
  const { text, isReady } = report(kinds, without);
  console.log(text);
  process.exitCode = isReady ? 0 : 1;
}
