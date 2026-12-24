import { existsSync, readdirSync, readFileSync, rmdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { writeTextFile } from './files.mjs';
import { whyNotWritable } from '../skills/noslop-setup/templates/shared/checks/places.mjs';

const GATE_FILES = ['hooks/codex.mjs', 'hooks/pstack-gate.mjs'];
const CONFIG = '.codex/hooks.json';
const OUR_COMMAND = /\.agents\W+hooks\W+codex\.mjs\b/;

const isOurs = (hook) => OUR_COMMAND.test(hook?.command ?? '');
const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isGroupList = (groups) => Array.isArray(groups) && groups.every(isObject);
const hasOurs = ({ hooks }) => Array.isArray(hooks) && hooks.some(isOurs);

function readConfig(path) {
  try {
    const config = JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
    const hooks = config?.hooks ?? {};
    return isObject(config) && isObject(hooks) && Object.values(hooks).every(isGroupList) ? { ...config, hooks } : null;
  } catch {
    return null;
  }
}

function withoutOurs(groups) {
  return groups.flatMap((group) => {
    if (!hasOurs(group)) {
      return [group];
    }
    const others = group.hooks.filter((hook) => !isOurs(hook));
    return others.length > 0 ? [{ ...group, hooks: others }] : [];
  });
}

function removeWithEmptyFolder(path) {
  rmSync(path, { force: true });
  const folder = dirname(path);
  if (existsSync(folder) && readdirSync(folder).length === 0) {
    rmdirSync(folder);
  }
}

const holdsGate = (config) => Object.values(config.hooks).some((groups) => groups.some(hasOurs));

function cleanConfig(path, config) {
  const events = Object.entries(config.hooks).map(([event, groups]) => [event, withoutOurs(groups), groups]);
  const hooks = Object.fromEntries(events.filter(([, kept, before]) => kept.length > 0 || before.length === 0));
  const isEmpty = Object.keys(hooks).length === 0 && Object.keys(config).length === 1;
  if (isEmpty) {
    removeWithEmptyFolder(path);
  } else {
    writeTextFile(path, `${JSON.stringify({ ...config, hooks }, null, 2)}\n`);
  }
}

export function removeOldGate(projectRoot, agentFiles) {
  const installed = GATE_FILES.filter((file) => agentFiles.isRecorded(file));
  if (installed.length === 0) {
    return [];
  }
  if (installed.some((file) => agentFiles.isChanged(file))) {
    agentFiles.forget(installed);
    return ['kept the pstack gate, because you have changed it: it is yours from now on'];
  }
  const path = join(projectRoot, CONFIG);
  const config = existsSync(path) ? readConfig(path) : { hooks: {} };
  if (config === null || (holdsGate(config) && whyNotWritable(projectRoot, path) !== null)) {
    return [
      `could not change ${CONFIG}, so the old pstack gate is still there: remove its hooks there yourself, or fix the file and install again`,
    ];
  }
  if (holdsGate(config)) {
    cleanConfig(path, config);
  }
  installed.forEach((file) => removeWithEmptyFolder(agentFiles.pathOf(file)));
  agentFiles.forget(installed);
  return ['removed the pstack gate that NoSlop used to install: choose hooks with /noslop-setup instead'];
}
