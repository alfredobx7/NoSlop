import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { delimiter, join } from 'node:path';

const FROM_A_GIT_HOOK = /^GIT_(DIR|WORK_TREE|INDEX_FILE|PREFIX|OBJECT_DIRECTORY|ALTERNATE_OBJECT_DIRECTORIES)$/;
const HIDDEN_GIT_SETTINGS = /^GIT_(CONFIG_(COUNT|PARAMETERS|KEY_\d+|VALUE_\d+)|EXTERNAL_DIFF|DIFF_OPTS|ATTR_SOURCE)$/;
const MAKES_NODE_TESTS_LOOK_GREEN = /^NODE_TEST_CONTEXT$/;
const NOT_PASSED_ON = [FROM_A_GIT_HOOK, HIDDEN_GIT_SETTINGS, MAKES_NODE_TESTS_LOOK_GREEN];

export function cleanEnvironment() {
  const kept = Object.entries(process.env).filter(([name]) => !NOT_PASSED_ON.some((pattern) => pattern.test(name)));
  return { ...Object.fromEntries(kept), GIT_NO_REPLACE_OBJECTS: '1' };
}

function environmentFor(folder) {
  const source = join(folder, 'src');
  const sources = existsSync(join(source, '__init__.py')) ? [folder] : [folder, source].filter(existsSync);
  return { ...cleanEnvironment(), PYTHONPATH: [...sources, process.env.PYTHONPATH].filter(Boolean).join(delimiter) };
}

export function run(command, args, { folder, shell = false }) {
  const started = Date.now();
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd: folder, env: environmentFor(folder), shell, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const stdout = [];
    const stderr = [];
    const finish = (exitCode, startError = null) => {
      resolve({
        command: [command, ...args].join(' '),
        exitCode,
        startError,
        seconds: (Date.now() - started) / 1000,
        stdout: Buffer.concat(stdout).toString('utf8'),
        stderr: Buffer.concat(stderr).toString('utf8'),
      });
    };
    child.stdout.on('data', (chunk) => stdout.push(chunk));
    child.stderr.on('data', (chunk) => stderr.push(chunk));
    child.on('error', (error) => finish(null, error));
    child.on('close', (exitCode) => finish(exitCode));
  });
}
