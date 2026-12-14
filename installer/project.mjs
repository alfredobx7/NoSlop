import { existsSync, realpathSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { UsageError } from './usage-error.mjs';

const REPOSITORY_MARKERS = ['installer/cli.mjs', 'skills-lock.json', 'instructions/personal-instructions.md'];

function isNoSlopRepository(folder) {
  return REPOSITORY_MARKERS.every((marker) => existsSync(join(folder, marker)));
}

function findEnclosingRepository(folder) {
  const parent = dirname(folder);
  if (isNoSlopRepository(folder)) {
    return folder;
  }
  return parent === folder ? null : findEnclosingRepository(parent);
}

export function resolveProjectRoot(currentFolder, projectPath) {
  const requested = resolve(currentFolder, projectPath);
  if (!existsSync(requested) || !statSync(requested).isDirectory()) {
    throw new UsageError(`Project folder not found: ${requested}`);
  }
  const projectRoot = realpathSync(requested);
  const repository = findEnclosingRepository(projectRoot);
  if (repository) {
    throw new UsageError(`The target folder ${projectRoot} is inside the NoSlop repository (${repository}). Go to your project folder first, or name it with --project.`);
  }
  return projectRoot;
}
