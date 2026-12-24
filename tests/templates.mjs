import { cpSync, lstatSync, readdirSync, symlinkSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPOSITORY_ROOT = fileURLToPath(new URL('..', import.meta.url));
export const TEMPLATES = join(REPOSITORY_ROOT, 'skills', 'noslop-setup', 'templates');

export function copyTemplates(project) {
  for (const group of readdirSync(TEMPLATES, { withFileTypes: true })) {
    if (group.isDirectory() && !['rules', 'pnpm', 'github', 'codex'].includes(group.name)) {
      cpSync(join(TEMPLATES, group.name), project, { recursive: true });
    }
  }
}

const INSTALLED_TOOLS = ['node_modules', '.tools'];

export function linkInstalledTools(project) {
  for (const name of INSTALLED_TOOLS) {
    symlinkSync(join(REPOSITORY_ROOT, name), join(project, name), 'junction');
  }
}

export function unlinkInstalledTools(project) {
  for (const name of INSTALLED_TOOLS) {
    const link = join(project, name);
    for (const path of lstatSync(link).isSymbolicLink()
      ? [link]
      : readdirSync(link).map((entry) => join(link, entry))) {
      unlinkSync(path);
    }
  }
}
