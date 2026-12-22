import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, linkSync, realpathSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { linkInstalledTools, REPOSITORY_ROOT, unlinkInstalledTools } from './templates.mjs';

const SCRIPT = join(REPOSITORY_ROOT, 'skills', 'noslop-setup', 'scripts', 'add-checks.mjs');
const WEB_PACKAGE = '{ "private": true }\n';
const WEB = ['--for', 'web', '--tests', 'node --test', '--test-file', 'node --test'];

let project;

beforeEach(() => {
  project = mkdtempSync(join(tmpdir(), 'noslop-sample-'));
  execFileSync('git', ['init', '--quiet', '--initial-branch=main'], { cwd: project });
  write('package.json', WEB_PACKAGE);
});

afterEach(() => rmSync(project, { recursive: true, force: true, maxRetries: 5 }));

const read = (file) => readFileSync(join(project, file), 'utf8');
const has = (file) => existsSync(join(project, file));

function write(file, text) {
  mkdirSync(dirname(join(project, file)), { recursive: true });
  writeFileSync(join(project, file), text);
}

function start(program, ...args) {
  const variables = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('CLAUDE')));
  const { status, stdout, stderr } = spawnSync(program, args, { cwd: project, encoding: 'utf8', env: { ...variables, CI: '1' } });
  return { status, output: stdout + stderr };
}

const add = (...args) => start(process.execPath, SCRIPT, ...args);

describe('an empty project', () => {
  test('gets working checks that stop an error made on purpose', () => {
    const added = add(...WEB, '--claude');
    assert.equal(added.status, 0, added.output);
    linkInstalledTools(project);
    try {
      execFileSync('git', ['add', '--all'], { cwd: project, stdio: 'ignore' });
      execFileSync('git', ['-c', 'user.name=Dev', '-c', 'user.email=dev@example.com', 'commit', '--quiet', '--message', 'Start'], { cwd: project });
      execFileSync('git', ['switch', '--quiet', '--create', 'work'], { cwd: project });
      execFileSync('git', ['update-ref', 'refs/remotes/origin/main', 'main'], { cwd: project });
      assert.equal(start(process.execPath, 'checks/check.mjs', '--fast').status, 0);
      write('src/wrong.js', '// a comment\nexport const wrong = 1;\n');
      const stopped = start(process.execPath, 'checks/check.mjs', '--fast');
      assert.equal(stopped.status, 1);
      assert.match(stopped.output, /src\/wrong\.js:1/);
    } finally {
      unlinkInstalledTools(project);
    }
  });

  test('gets only the files it needs', () => {
    add(...WEB);
    assert.ok(has('biome.json') && has('checks/check.mjs') && has('AGENTS.md'));
    assert.ok(!has('ruff.toml') && !has('tsconfig.json') && !has('CLAUDE.md') && !has('.claude') && !has('versions.json'));
    add('--for', 'python', '--tests', 'pytest', '--test-file', 'python -m pytest');
    assert.ok(has('ruff.toml') && has('pyrightconfig.json'));
  });
});

describe('a project with files of its own', () => {
  test('keeps its settings and says so', () => {
    write('biome.json', '{ "mine": true }\n');
    const { output } = add(...WEB);
    assert.equal(read('biome.json'), '{ "mine": true }\n');
    assert.match(output, /not changed[\s\S]*biome\.json/);
  });

  test('keeps its packages, scripts, rules and hooks', () => {
    write('package.json', JSON.stringify({ name: 'mine', scripts: { check: 'mine' }, dependencies: { '@biomejs/biome': '1.0.0' } }));
    write('AGENTS.md', '# My rules\n');
    write('CLAUDE.md', '# Mine');
    write('.gitignore', '/node_modules\nsecret.txt');
    write('.claude/settings.json', JSON.stringify({ model: 'mine', hooks: { Stop: [{ hooks: [{ type: 'command', command: 'mine' }] }] } }));
    add(...WEB, '--claude');
    const { name, scripts, dependencies, devDependencies } = JSON.parse(read('package.json'));
    assert.deepEqual([name, scripts.check, dependencies['@biomejs/biome'], devDependencies['@biomejs/biome']], ['mine', 'mine', '1.0.0', undefined]);
    assert.match(read('AGENTS.md'), /^# My rules\n\n<!-- noslop:start -->/);
    assert.equal(read('CLAUDE.md'), '# Mine\n@AGENTS.md\n');
    assert.match(read('.gitignore'), /^\/node_modules\nsecret\.txt\n\.tools\/\n/);
    const settings = JSON.parse(read('.claude/settings.json'));
    assert.equal(settings.model, 'mine');
    assert.equal(settings.hooks.Stop.length, 2);
  });

  test('is not changed the second time', () => {
    add(...WEB, '--claude');
    const before = ['package.json', 'AGENTS.md', 'CLAUDE.md', '.gitignore', '.gitattributes', '.claude/settings.json'].map(read);
    assert.match(add(...WEB, '--claude').output, /Added 0 files\nAdded lines to: nothing/);
    assert.deepEqual(['package.json', 'AGENTS.md', 'CLAUDE.md', '.gitignore', '.gitattributes', '.claude/settings.json'].map(read), before);
  });

  test('keeps a hook of its own next to ours, and its own attribution', () => {
    const mine = { type: 'command', command: 'mine' };
    const ours = { type: 'command', command: 'node checks/hooks/claude-hook.mjs' };
    write('.claude/settings.json', JSON.stringify({ attribution: { commit: 'mine' }, hooks: { Stop: [{ hooks: [ours, mine] }] } }));
    add(...WEB, '--claude');
    const { hooks, attribution } = JSON.parse(read('.claude/settings.json'));
    assert.deepEqual(hooks.Stop[0], { hooks: [mine] });
    assert.equal(hooks.Stop.length, 2);
    assert.equal(attribution.commit, 'mine');
  });

  test('keeps the rules when CLAUDE.md and AGENTS.md are the same file', () => {
    write('AGENTS.md', '# Mine\n');
    linkSync(join(project, 'AGENTS.md'), join(project, 'CLAUDE.md'));
    add(...WEB, '--claude');
    assert.match(read('CLAUDE.md'), /^# Mine\n\n<!-- noslop:start -->/);
  });

  test('gets the rules when CLAUDE.md points to an AGENTS.md that does not exist yet', (context) => {
    try {
      symlinkSync('AGENTS.md', join(project, 'CLAUDE.md'), 'file');
    } catch (error) {
      context.skip(`links to files are not allowed on this computer: ${error.code}`);
      return;
    }
    add(...WEB, '--claude');
    assert.match(read('AGENTS.md'), /^<!-- noslop:start -->/);
  });

  test('keeps its indentation and line endings', () => {
    write('package.json', '{\r\n\t"name": "mine"\r\n}\r\n');
    add(...WEB);
    assert.match(read('package.json'), /^\{\r\n\t"name": "mine",\r\n\t"scripts"/);
  });

  test('is left alone when something is in the way', () => {
    const CASES = [['checks', 'a file', /checks is a file/], ['AGENTS.md', '<!-- noslop:start -->\nMine\n', /AGENTS\.md must have/], ['AGENTS.md', '<!-- noslop:end -->\nMine\n<!-- noslop:start -->\n', /in that order/], ['package.json', '[]', /must hold an object/], ['biome.json/mine', 'x', /biome\.json is a folder/]];
    for (const [file, text, reason] of CASES) {
      write(file, text);
      const result = add(...WEB);
      assert.equal(result.status, 1, file);
      assert.match(result.output, reason);
      assert.ok(!has('gitleaks.toml'), file);
      rmSync(join(project, file.split('/')[0]), { recursive: true });
    }
  });

  test('is left alone when a file cannot be read', () => {
    write('package.json', '{ broken');
    const result = add(...WEB);
    assert.equal(result.status, 1);
    assert.match(result.output, /package\.json could not be read/);
    assert.ok(!has('biome.json'));
  });
});

test('a folder without git and an unknown kind are refused', () => {
  assert.match(add('--for', 'cobol', '--tests', 'x', '--test-file', 'x').output, /Unknown: cobol/);
  rmSync(join(project, '.git'), { recursive: true, force: true });
  assert.match(add(...WEB).output, /Run git init/);
});

test('the list of programs has everything the project needs in one go', () => {
  const { output } = start(process.execPath, join(dirname(SCRIPT), 'check-computer.mjs'), '--for', 'web,python');
  for (const name of ['git', 'Node.js', 'pnpm', 'gitleaks', 'GitHub CLI', 'Python', 'uv']) {
    assert.ok(output.includes(name), `${name} is missing`);
  }
});

test('the list of programs refuses a kind it does not know', () => {
  assert.match(start(process.execPath, join(dirname(SCRIPT), 'check-computer.mjs'), '--for', 'typscript').output, /Unknown: typscript/);
});

test('a project without package.json does not get one, and its tools go inside .git', () => {
  rmSync(join(project, 'package.json'));
  write('requirements.txt', 'flask\n');
  const { output } = add('--for', 'web,python', '--tests', 'python test.py', '--test-file', 'python');
  assert.ok(!has('package.json') && !has('pnpm-workspace.yaml'));
  const { npm, python } = JSON.parse(read('checks/tools.json'));
  assert.deepEqual(Object.keys(npm).sort(), ['@ast-grep/cli', '@biomejs/biome', 'pyright']);
  assert.deepEqual(Object.keys(python), ['ruff']);
  assert.match(output, /node checks\/install-tools\.mjs/);
  assert.doesNotMatch(output, /pnpm install|uv add/);
});

describe('settings that the project already has in another form', () => {
  const ADD = { python: ['--for', 'python', '--tests', 'x', '--test-file', 'x'], web: WEB };
  const CASES = [
    ['python', 'pyproject.toml', '[tool.ruff.lint]\nselect = ["T201"]\n', 'ruff.toml'],
    ['python', '.ruff.toml', '[lint]\nselect = ["T201"]\n', 'ruff.toml'],
    ['python', 'pyproject.toml', '[tool.pyright]\nstrict = ["src"]\n', 'pyrightconfig.json'],
    ['web', 'biome.jsonc', '{ "linter": { "rules": { "suspicious": { "noConsole": "error" } } } }\n', 'biome.json'],
  ];

  for (const [kind, file, text, ours] of CASES) {
    test(`${file} is used, and ${ours} is not added`, () => {
      write(file, text);
      const { output } = add(...ADD[kind]);
      assert.ok(!has(ours));
      assert.equal(read(file), text);
      assert.ok(output.includes(`${file} (instead of ${ours})`), output);
    });
  }

  test('a pyproject.toml without these settings changes nothing', () => {
    write('pyproject.toml', '[project]\nname = "mine"\n');
    add(...ADD.python);
    assert.ok(has('ruff.toml') && has('pyrightconfig.json'));
  });

  test("the project's own rule still stops after the setup", () => {
    write('biome.jsonc', CASES[3][2]);
    write('src/log.js', 'console.log(1);\n');
    add(...WEB);
    linkInstalledTools(project);
    try {
      const biome = join(REPOSITORY_ROOT, 'node_modules', '@biomejs', 'biome', 'bin', 'biome');
      assert.match(start(process.execPath, biome, 'lint', 'src').output, /noConsole/);
    } finally {
      unlinkInstalledTools(project);
    }
  });
});

describe('a tool that the user says no to', () => {
  test('is left out everywhere, and the rest works', () => {
    const { status, output } = add('--for', 'web,python', '--tests', 'x', '--test-file', 'x', '--without', 'biome,ruff', '--without', 'ast-grep');
    assert.equal(status, 0, output);
    assert.deepEqual(JSON.parse(read('checks/settings.json')).tools, ['pyright', 'gitleaks']);
    assert.deepEqual(JSON.parse(read('checks/settings.json')).leftOut, ['biome', 'ruff', 'ast-grep']);
    assert.ok(!has('biome.json') && !has('checks/biome') && !has('ruff.toml') && !has('sgconfig.yml') && has('pyrightconfig.json'));
    assert.doesNotMatch(read('package.json'), /biome|ast-grep\/cli": "/);
    assert.ok(!has('checks/tools.json'));
    assert.doesNotMatch(output, /ruff/);
    assert.doesNotMatch(read('AGENTS.md'), /No comments in code/);
    assert.match(read('AGENTS.md'), /Write the test first/);
  });

  test('stays left out when the script runs again without the option', () => {
    add(...WEB, '--without', 'biome,ast-grep');
    const { status, output } = add(...WEB, '--github');
    assert.equal(status, 0, output);
    assert.match(output, /Left out, because checks\/settings\.json says so: biome, ast-grep/);
    assert.ok(!has('biome.json') && !has('sgconfig.yml') && has('.github/workflows/pull-request.yml'));
    assert.doesNotMatch(read('package.json'), /biome|ast-grep\/cli": "/);
    assert.doesNotMatch(read('AGENTS.md'), /No comments in code/);
  });

  test('is remembered when the user says no in a later run, and the rest of the settings stay', () => {
    const python = ['--for', 'web,python', '--tests', 'x', '--test-file', 'x'];
    add(...WEB);
    write('checks/settings.json', JSON.stringify({ ...JSON.parse(read('checks/settings.json')), mostMinutes: 7 }));
    const second = add(...python, '--without', 'ruff,biome');
    assert.equal(second.status, 0, second.output);
    const { leftOut, tools, mostMinutes } = JSON.parse(read('checks/settings.json'));
    assert.deepEqual({ leftOut, tools, mostMinutes }, { leftOut: ['biome', 'ruff'], tools: ['ast-grep', 'gitleaks'], mostMinutes: 7 });
    assert.match(second.output, /does not list pyright in "tools"/);
    const third = add(...python);
    assert.ok(!has('ruff.toml') && has('pyrightconfig.json'));
    assert.match(third.output, /Left out, because checks\/settings\.json says so: biome, ruff/);
    write('checks/settings.json', '{ broken');
    assert.match(add(...WEB).output, /checks\/settings\.json/);
    assert.equal(read('checks/settings.json'), '{ broken');
  });

  test('can be added later in a project without package.json, and versions that are there stay', () => {
    rmSync(join(project, 'package.json'));
    add(...WEB, '--without', 'biome');
    const [astGrep] = Object.keys(JSON.parse(read('checks/tools.json')).npm);
    write('checks/tools.json', JSON.stringify({ npm: { [astGrep]: '0.0.1' } }));
    write('checks/settings.json', JSON.stringify({ ...JSON.parse(read('checks/settings.json')), leftOut: [], tools: ['biome', 'ast-grep', 'gitleaks'] }));
    const { status, output } = add(...WEB);
    assert.equal(status, 0, output);
    const { npm } = JSON.parse(read('checks/tools.json'));
    assert.ok(npm['@biomejs/biome'], output);
    assert.equal(npm[astGrep], '0.0.1');
    assert.ok(has('biome.json'));
    write('checks/tools.json', '{ broken');
    assert.match(add(...WEB).output, /checks\/tools\.json/);
    assert.equal(read('checks/tools.json'), '{ broken');
  });

  test('is not asked for on the computer or installed on GitHub', () => {
    add(...WEB, '--github', '--without', 'gitleaks');
    assert.doesNotMatch(read('.github/workflows/pull-request.yml'), /gitleaks/);
    assert.match(read('.github/workflows/pull-request.yml'), /run: node checks\/check\.mjs/);
    const computer = (...options) => start(process.execPath, join(dirname(SCRIPT), 'check-computer.mjs'), ...options).output;
    assert.doesNotMatch(computer('--without', 'gitleaks'), /gitleaks/);
    assert.match(computer('--without', 'prettier'), /Unknown: prettier/);
  });

  test('must be a tool that exists, and one must be left', () => {
    assert.match(add(...WEB, '--without', 'prettier').output, /Unknown: prettier/);
    assert.match(add(...WEB, '--without', 'biome,ast-grep,gitleaks').output, /At least one tool must be left/);
    assert.ok(!has('checks'));
  });
});

describe('the hook that starts the dashboard', () => {
  const claudeHooks = () => JSON.parse(read('.claude/settings.json')).hooks.SessionStart.flatMap(({ hooks }) => hooks.map(({ command }) => command)).filter((command) => command.includes('start-dashboard.mjs'));
  const codexHooks = () => JSON.parse(read('.codex/hooks.json')).hooks.SessionStart.flatMap(({ hooks }) => hooks.map(({ command }) => command));

  test('is added for every agent the project has, without being asked for, and only once', () => {
    mkdirSync(join(project, '.claude'));
    mkdirSync(join(project, '.agents'));
    assert.match(add(...WEB).output, /starts with every session in Claude Code and Codex/);
    add(...WEB);
    assert.equal(claudeHooks().length, 1);
    assert.equal(codexHooks().length, 1);
  });

  test('says what to do when no agent is found', () => {
    assert.match(add(...WEB).output, /The dashboard does not start by itself[\s\S]*--claude[\s\S]*--codex/);
    assert.ok(!has('.codex') && !has('.claude'));
    add(...WEB, '--codex');
    assert.equal(codexHooks().length, 1);
  });

  test('is put next to the hooks that Codex already has', () => {
    write('.codex/hooks.json', JSON.stringify({ description: 'mine', hooks: { SessionStart: [{ hooks: [{ type: 'command', command: 'node .agents/hooks/codex.mjs' }] }], Stop: [] } }));
    add(...WEB);
    assert.equal(codexHooks()[0], 'node .agents/hooks/codex.mjs');
    assert.equal(codexHooks().length, 2);
    assert.equal(JSON.parse(read('.codex/hooks.json')).description, 'mine');
  });

  test('is found by Codex from a folder in the project, and is silent on a branch without the checks', () => {
    add(...WEB, '--codex');
    write('checks/hooks/run-dashboard.mjs', 'console.log("found");\n');
    mkdirSync(join(project, 'src'));
    const inFolder = () => spawnSync(codexHooks()[0], { cwd: join(project, 'src'), shell: true, encoding: 'utf8', input: '{}' });
    assert.equal(inFolder().stdout.trim(), 'found');
    rmSync(join(project, 'checks'), { recursive: true });
    assert.deepEqual([inFolder().status, inFolder().stdout, inFolder().stderr], [0, '', '']);
  });

  test('is added when the checks are updated', () => {
    add(...WEB, '--claude', '--codex');
    const settings = JSON.parse(read('.claude/settings.json'));
    settings.hooks.SessionStart = settings.hooks.SessionStart.filter(({ hooks }) => !hooks[0].command.includes('start-dashboard'));
    write('.claude/settings.json', JSON.stringify(settings));
    rmSync(join(project, '.codex'), { recursive: true });
    mkdirSync(join(project, '.agents'));
    const { output } = start(process.execPath, join(dirname(SCRIPT), 'update-checks.mjs'));
    assert.match(output, /starts with every session/);
    assert.deepEqual([claudeHooks().length, codexHooks().length], [1, 1]);
  });
});

test('the package manager that the project uses is kept', () => {
  write('package-lock.json', '{}');
  write('poetry.lock', '');
  const { output } = add('--for', 'web,python', '--tests', 'x', '--test-file', 'x');
  assert.match(output, /npm install[\s\S]*poetry add --group dev ruff/);
  assert.ok(!has('pnpm-workspace.yaml'));
});

describe('updating the checks', () => {
  const update = () => start(process.execPath, join(dirname(SCRIPT), 'update-checks.mjs'));

  test('replaces our files and keeps everything of the project', () => {
    add(...WEB, '--tests', 'node --test mine');
    write('checks/check.mjs', 'old');
    write('checks/rules/mine.yml', 'id: mine\n');
    write('checks/own-hooks.json', '[]');
    write('biome.json', '{ "mine": true }\n');
    rmSync(join(project, 'checks', 'verify.mjs'));
    const { status, output } = update();
    assert.equal(status, 0, output);
    assert.match(output, /Updated 2 files/);
    assert.match(read('checks/check.mjs'), /Usage: node checks\/check\.mjs/);
    assert.match(read('checks/settings.json'), /node --test mine/);
    assert.deepEqual([read('checks/rules/mine.yml'), read('checks/own-hooks.json'), read('biome.json')], ['id: mine\n', '[]', '{ "mine": true }\n']);
    assert.match(update().output, /already up to date/);
  });

  test('gives the listed tools their new versions', () => {
    rmSync(join(project, 'package.json'));
    add(...WEB);
    const newest = read('checks/tools.json');
    write('checks/tools.json', newest.replace(/"@biomejs\/biome": "[^"]+"/, '"@biomejs/biome": "1.0.0"'));
    assert.match(update().output, /install-tools\.mjs/);
    assert.equal(read('checks/tools.json'), newest);
    const chosen = newest.replace(/"@biomejs\/biome": "[^"]+"/, '"@biomejs/biome": "99.10.0"');
    write('checks/tools.json', chosen);
    update();
    assert.equal(read('checks/tools.json'), chosen);
  });

  test('refuses a project without the checks', () => {
    const { status, output } = update();
    assert.equal(status, 1);
    assert.match(output, /does not have the NoSlop checks/);
  });
});

test('the list of programs asks package managers from outside the project, and the project\'s own tools from inside it', () => {
  const fake = join(project, 'fake-programs');
  const seen = (name) => join(project, `${name}.txt`);
  const manager = { win32: 'winget', darwin: 'brew' }[process.platform] ?? 'apt';
  for (const name of [manager, 'git']) {
    write(`fake-programs/${name}.cmd`, `@echo %CD%>> "${seen(name)}"\r\n@echo 2.50.0\r\n`);
    write(`fake-programs/${name}`, `#!/bin/sh\npwd -P >> "${seen(name)}"\necho 2.50.0\n`);
    chmodSync(join(fake, name), 0o755);
  }
  spawnSync(process.execPath, [join(dirname(SCRIPT), 'check-computer.mjs')], { cwd: project, encoding: 'utf8', env: { ...process.env, PATH: `${fake}${delimiter}${process.env.PATH}` } });
  const foldersOf = (name) => readFileSync(seen(name), 'utf8').trim().split(/\r?\n/).map((folder) => realpathSync.native(folder.trim()));
  assert.deepEqual(new Set(foldersOf(manager)), new Set([realpathSync.native(tmpdir())]));
  assert.ok(foldersOf('git').includes(realpathSync.native(project)), 'git was not asked from the project');
});
