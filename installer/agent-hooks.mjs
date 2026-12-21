import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { writeTextFile } from './files.mjs';

const GATE_FILE = /^(?!.*\.test\.mjs$).*\.mjs$/;

function copyGate(source, destination) {
  mkdirSync(destination, { recursive: true });
  for (const name of readdirSync(source).filter((entry) => GATE_FILE.test(entry))) {
    copyFileSync(join(source, name), join(destination, name));
  }
}

const commandsOf = (groups) => groups.flatMap((group) => (Array.isArray(group.hooks) ? group.hooks : [])).map((hook) => hook.command);

const isHookList = (groups) => Array.isArray(groups) && groups.every((group) => typeof group === 'object' && group !== null);

function mergeHooks(existing, template, gate) {
  const isOurs = (command) => gate.every((part) => String(command ?? '').includes(part));
  const merged = { ...existing, hooks: { ...existing.hooks } };
  for (const [event, groups] of Object.entries(template.hooks)) {
    const kept = (merged.hooks[event] ?? []).filter((group) => !commandsOf([group]).some(isOurs));
    merged.hooks[event] = [...kept, ...groups];
  }
  return merged;
}

function readExisting(path) {
  if (!existsSync(path)) {
    return { hooks: {} };
  }
  const existing = JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
  const hooks = existing?.hooks ?? {};
  if (typeof existing !== 'object' || Array.isArray(existing) || typeof hooks !== 'object' || !Object.values(hooks).every(isHookList)) {
    throw new Error('it is not a hooks file');
  }
  return { ...existing, hooks };
}

export function installHooks({ repositoryRoot, target, projectRoot, agentRoot }) {
  const source = join(repositoryRoot, 'hooks');
  const config = join(projectRoot, target.hooks.config);
  let existing;
  try {
    existing = readExisting(config);
  } catch {
    return `could not read ${target.hooks.config}, so the pstack gate was not added`;
  }
  copyGate(source, join(agentRoot, 'hooks'));
  const template = JSON.parse(readFileSync(join(source, target.hooks.template), 'utf8'));
  writeTextFile(config, `${JSON.stringify(mergeHooks(existing, template, [target.folder, 'hooks', target.hooks.gate]), null, 2)}\n`);
  return `pstack gate installed in ${target.hooks.config}, review it once with /hooks`;
}
