import { execFileSync, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { copyTemplates, linkInstalledTools, REPOSITORY_ROOT, unlinkInstalledTools } from './templates.mjs';

const GIT_IDENTITY = {
  GIT_AUTHOR_NAME: 'Dev',
  GIT_AUTHOR_EMAIL: 'dev@example.com',
  GIT_COMMITTER_NAME: 'Dev',
  GIT_COMMITTER_EMAIL: 'dev@example.com',
  GIT_CONFIG_GLOBAL: join(tmpdir(), 'noslop-no-global-config'),
};
const SETTINGS = {
  base: 'main',
  openLog: false,
  tools: ['biome', 'ast-grep', 'gitleaks'],
  tests: { all: 'node --test', file: ['node', '--test'] },
};

export class SampleProject {
  constructor(files, settings = {}) {
    this.folder = mkdtempSync(join(tmpdir(), 'noslop-sample-'));
    this.temporary = mkdtempSync(join(tmpdir(), 'noslop-temporary-'));
    this.git('init', '--quiet', '--initial-branch=main');
    this.git('config', 'core.autocrlf', 'false');
    copyTemplates(this.folder);
    linkInstalledTools(this.folder);
    this.write({
      '.gitignore': 'node_modules\n.tools\n',
      'package.json': '{ "type": "module" }\n',
      'checks/settings.json': JSON.stringify({ ...SETTINGS, ...settings }),
      ...files,
    });
    this.commit('Start');
    this.git('switch', '--quiet', '--create', 'feature');
  }

  git(...args) {
    return execFileSync('git', ['-c', 'core.hooksPath=.no-hooks', ...args], {
      cwd: this.folder,
      encoding: 'utf8',
      env: { ...process.env, ...GIT_IDENTITY },
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  }

  write(files) {
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(dirname(join(this.folder, file)), { recursive: true });
      writeFileSync(join(this.folder, file), text);
    }
  }

  commit(message, files = {}) {
    this.write(files);
    this.git('add', '--all');
    this.git('commit', '--quiet', '--allow-empty', '--message', message);
  }

  check(...args) {
    return this.checkWith({}, ...args);
  }

  checkWith(variables, ...args) {
    return this.start(process.execPath, [join('checks', 'check.mjs'), ...args], { variables });
  }

  withHooks(...args) {
    return this.start('git', args);
  }

  turnOnHooks(...args) {
    return this.start(process.execPath, [join('checks', 'hooks', 'turn-on.mjs'), ...args]);
  }

  claudeHook(event) {
    const { status, output, answer } = this.start(process.execPath, [join('checks', 'hooks', 'claude-hook.mjs')], {
      input: JSON.stringify({ session_id: 'one', cwd: this.folder, ...event }),
    });
    return { status, output, answer: answer.trim() ? JSON.parse(answer) : null };
  }

  start(program, args, { variables = {}, input = '' } = {}) {
    const outside = Object.fromEntries(
      Object.entries(process.env).filter(
        ([name]) => !name.startsWith('CLAUDE') && !['CI', 'GITHUB_ACTIONS'].includes(name),
      ),
    );
    const home = { HOME: this.temporary, USERPROFILE: this.temporary };
    const result = spawnSync(program, args, {
      cwd: this.folder,
      encoding: 'utf8',
      input,
      env: {
        ...outside,
        ...GIT_IDENTITY,
        ...home,
        ...variables,
        TEMP: this.temporary,
        TMP: this.temporary,
        TMPDIR: this.temporary,
      },
    });
    return { status: result.status, output: result.stdout + result.stderr, answer: result.stdout };
  }

  pretendRemoteIsOnGitHub() {
    this.git('config', 'remote.origin.pushurl', this.git('remote', 'get-url', 'origin'));
    this.git(
      'config',
      `url.${this.git('remote', 'get-url', 'origin').replaceAll('\\', '/')}.insteadOf`,
      'https://github.com/someone/project.git',
    );
    this.git('config', 'remote.origin.url', 'https://github.com/someone/project.git');
  }

  addRemote() {
    const remote = join(this.temporary, 'remote.git');
    this.git('init', '--quiet', '--bare', '--initial-branch=main', remote);
    this.git('remote', 'add', 'origin', remote);
    this.git('push', '--quiet', 'origin', 'main');
    this.changeSettings({ base: 'origin/main' });
  }

  changeSettings(change) {
    this.write({
      'checks/settings.json': JSON.stringify({ ...JSON.parse(this.read('checks/settings.json')), ...change }),
    });
  }

  read(file) {
    return readFileSync(join(this.folder, file), 'utf8');
  }

  files(folder) {
    return existsSync(join(this.folder, folder))
      ? readdirSync(join(this.folder, folder)).map((name) => `${folder}/${name}`)
      : [];
  }

  runs() {
    const folder = join(this.folder, '.checks', 'runs');
    return existsSync(folder)
      ? readdirSync(folder)
          .filter((file) => file.endsWith('.json'))
          .sort()
          .map((file) => JSON.parse(readFileSync(join(folder, file), 'utf8')))
      : [];
  }

  leftovers() {
    return readdirSync(this.temporary).filter((name) => name.startsWith('noslop-'));
  }

  installWorkspacePackage(name) {
    unlinkSync(join(this.folder, 'node_modules'));
    mkdirSync(join(this.folder, 'node_modules'));
    for (const entry of readdirSync(join(REPOSITORY_ROOT, 'node_modules'))) {
      symlinkSync(join(REPOSITORY_ROOT, 'node_modules', entry), join(this.folder, 'node_modules', entry), 'junction');
    }
    symlinkSync(join(this.folder, 'packages', name), join(this.folder, 'node_modules', name), 'junction');
  }

  remove() {
    unlinkInstalledTools(this.folder);
    for (const folder of [this.folder, this.temporary]) {
      rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
    }
  }
}
