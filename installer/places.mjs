import { accessSync, constants, existsSync, lstatSync, realpathSync, statSync } from 'node:fs';
import { dirname, isAbsolute, relative } from 'node:path';

export const NOT_WRITABLE = {
  outside: ' (leads out of the project)',
  linked: ' (a link to another file)',
  blocked: ' (a file is where a folder is needed, or the other way around)',
  protected: ' (write-protected)',
};

function linkOrFile(path) {
  try {
    return lstatSync(path, { throwIfNoEntry: false });
  } catch (error) {
    if (error.code === 'ENOTDIR') {
      return undefined;
    }
    throw error;
  }
}

const closestExisting = (path) => (linkOrFile(path) ? path : closestExisting(dirname(path)));

function isInside(folder, path) {
  const way = relative(folder, path);
  return !way.startsWith('..') && !isAbsolute(way);
}

function isProtected(path) {
  try {
    accessSync(path, constants.W_OK);
    return false;
  } catch {
    return true;
  }
}

export function whyNotWritable(projectRoot, path) {
  const closest = closestExisting(path);
  if (!existsSync(closest) || !isInside(projectRoot, realpathSync(closest))) {
    return 'outside';
  }
  if (statSync(closest).isDirectory() === (closest === path)) {
    return 'blocked';
  }
  if (closest === path && linkOrFile(path).isSymbolicLink()) {
    return 'linked';
  }
  return isProtected(closest) ? 'protected' : null;
}
