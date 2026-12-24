import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { HOOK_NAMES } from '../skills/noslop-setup/templates/shared/checks/hooks/catalog.mjs';

export function saveYes(project, { agents = [], hooks = HOOK_NAMES } = {}) {
  const file = join(project, '.git', 'noslop', 'setup.json');
  const consent = { state: 'done', hooks, agents, sandbox: 'none' };
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify({ path: 'new', mainBranch: 'main', records: { consent } }));
}
