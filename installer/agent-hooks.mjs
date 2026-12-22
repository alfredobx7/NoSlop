import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { writeTextFile } from './files.mjs';
import { whyNotWritable } from '../skills/noslop-setup/templates/shared/checks/places.mjs';

const GATE_FILE = /^(?!.*\.test\.mjs$).*\.mjs$/;

export const GATE = 'hooks';

export const gateFiles = (repositoryRoot) => readdirSync(join(repositoryRoot, 'hooks')).filter((name) => GATE_FILE.test(name)).map((name) => ({ file: `${GATE}/${name}`, source: join(repositoryRoot, 'hooks', name), unit: GATE }));

function withoutHooks(group, isOurs) {
  if (!Array.isArray(group.hooks) || !group.hooks.some(isOurs)) {
    return [group];
  }
  const others = group.hooks.filter((hook) => !isOurs(hook));
  return others.length > 0 ? [{ ...group, hooks: others }] : [];
}

const isHookList = (groups) => Array.isArray(groups) && groups.every((group) => typeof group === 'object' && group !== null);

function mergeHooks(existing, template, gate) {
  const ourCommand = new RegExp(`${gate.map((part) => part.replaceAll('.', '\\.')).join('\\W+')}\\b`);
  const isOurs = (hook) => ourCommand.test(hook?.command ?? '');
  const merged = { ...existing, hooks: { ...existing.hooks } };
  for (const [event, groups] of Object.entries(template.hooks)) {
    const kept = (merged.hooks[event] ?? []).flatMap((group) => withoutHooks(group, isOurs));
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

export function canAddHooks(projectRoot, target) {
  const config = join(projectRoot, target.hooks.config);
  try {
    readExisting(config);
    return whyNotWritable(projectRoot, config) === null;
  } catch {
    return false;
  }
}

export function addHooks({ repositoryRoot, target, projectRoot }) {
  const config = join(projectRoot, target.hooks.config);
  const template = JSON.parse(readFileSync(join(repositoryRoot, 'hooks', target.hooks.template), 'utf8'));
  writeTextFile(config, `${JSON.stringify(mergeHooks(readExisting(config), template, [target.folder, 'hooks', target.hooks.gate]), null, 2)}\n`);
  return `pstack gate installed in ${target.hooks.config}, review it once with /hooks`;
}
