#!/usr/bin/env node
import { fileURLToPath } from 'node:url';
import { HELP_TEXT } from './arguments.mjs';
import { runInstaller } from './install.mjs';
import { OwnFilesError } from './own-files.mjs';
import { UsageError } from './usage-error.mjs';

const REPOSITORY_ROOT = fileURLToPath(new URL('..', import.meta.url));

function describeFailure(error) {
  if (error instanceof UsageError) {
    return `${error.message}\n\n${HELP_TEXT}`;
  }
  if (error instanceof OwnFilesError) {
    return error.message;
  }
  return `Install failed: ${error.message}`;
}

try {
  runInstaller({
    argv: process.argv.slice(2),
    currentFolder: process.cwd(),
    repositoryRoot: REPOSITORY_ROOT,
    log: (line) => console.log(line),
  });
} catch (error) {
  console.error(describeFailure(error));
  process.exitCode = 1;
}
