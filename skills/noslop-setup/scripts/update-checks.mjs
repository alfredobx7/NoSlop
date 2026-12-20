import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { checkFiles, newestVersions } from './project-files.mjs';

const TOOLS = 'checks/tools.json';

function newer(one, two) {
  const [a, b] = [one, two].map((version) => version.split('.').map(Number));
  const place = a.findIndex((part, index) => part !== (b[index] ?? 0));
  return place === -1 || a[place] < (b[place] ?? 0) ? two : one;
}

function newVersions(text) {
  const listed = JSON.parse(text);
  const newest = newestVersions();
  const update = (kind) => Object.fromEntries(Object.entries(listed[kind] ?? {}).map(([name, version]) => [name, newer(version, newest[kind][name] ?? version)]));
  return `${JSON.stringify(Object.fromEntries(Object.keys(listed).map((kind) => [kind, update(kind)])), null, 2)}\n`;
}

function update(project) {
  const pathOf = (file) => join(project, file);
  const read = (file) => (existsSync(pathOf(file)) ? readFileSync(pathOf(file), 'utf8') : null);
  if (read('checks/settings.json') === null) {
    throw new Error(`${project} does not have the NoSlop checks. Add them with add-checks.mjs.`);
  }
  const tools = read(TOOLS);
  const files = [...checkFiles((file) => read(file) !== null), ...(tools === null ? [] : [{ file: TOOLS, text: newVersions(tools) }])];
  const changed = files.filter(({ file, text }) => read(file)?.replaceAll('\r\n', '\n') !== text.replaceAll('\r\n', '\n'));
  for (const { file, text } of changed) {
    mkdirSync(dirname(pathOf(file)), { recursive: true });
    writeFileSync(pathOf(file), text);
  }
  return changed.map(({ file }) => file);
}

try {
  const { values } = parseArgs({ options: { project: { type: 'string', default: '.' } } });
  const changed = update(resolve(values.project));
  console.log(changed.length === 0 ? 'The checks are already up to date.' : `Updated ${changed.length} files in checks/. Your settings, your own hooks and your own rules are the same as before.\ngit diff shows every change.${changed.includes(TOOLS) ? '\nThe tools have new versions: run node checks/install-tools.mjs.' : ''}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
