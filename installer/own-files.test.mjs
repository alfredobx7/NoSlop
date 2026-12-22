import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, afterEach, before, beforeEach, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { runInstaller } from './install.mjs';

const REPOSITORY_ROOT = fileURLToPath(new URL('..', import.meta.url));
const SKILL = '.claude/skills/tdd/SKILL.md';

const PARTS = ['skills/tdd', 'skills/poteto-mode', 'skills/noslop-setup/SKILL.md', 'skills/noslop-setup/references', 'skills/noslop-setup/scripts', 'agents', 'docs', 'hooks', 'instructions', 'claude', 'codex', 'cursor', 'opencode'];

let noslop;
let project;
let output;

function copyNoSlop(name) {
  const folder = mkdtempSync(join(tmpdir(), name));
  PARTS.forEach((part) => cpSync(join(REPOSITORY_ROOT, part), join(folder, part), { recursive: true }));
  return folder;
}

before(() => {
  noslop = copyNoSlop('noslop-small-');
});

after(() => rmSync(noslop, { recursive: true, force: true }));

const path = (file) => join(project, file);
const read = (file) => readFileSync(path(file), 'utf8');
const put = (file, text) => {
  mkdirSync(dirname(path(file)), { recursive: true });
  writeFileSync(path(file), text);
};
const install = (...argv) => {
  output = [];
  runInstaller({ argv, currentFolder: project, repositoryRoot: noslop, log: (line) => output.push(line) });
  return output.join('\n');
};
const everyFile = () => Object.fromEntries(readdirSync(project, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath ?? entry.path, entry.name)).map((file) => [file, readFileSync(file, 'utf8')]));
const backups = () => readdirSync(path('.noslop-backup')).map((name) => `.noslop-backup/${name}`);

beforeEach(() => {
  project = mkdtempSync(join(tmpdir(), 'noslop-own-'));
});

afterEach(() => rmSync(project, { recursive: true, force: true }));

describe('files of the user with the same name', () => {
  test('stop the installation before anything is written, and are all named', () => {
    const own = [SKILL, '.claude/agents/poteto-agent.md', '.claude/docs/harness/claude-code.md', '.agents/hooks/codex.mjs', '.agents/personal-instructions.md'];
    own.forEach((file) => put(file, 'mine'));
    put('.claude/skills/my-own/SKILL.md', 'mine too');
    const before = everyFile();
    assert.throws(() => install('claude', 'codex', '--with-instructions'), ({ message }) => {
      assert.match(message, /Nothing was changed/);
      for (const name of ['.claude/skills/tdd', '.claude/agents/poteto-agent.md', '.claude/docs/harness/claude-code.md', '.agents/hooks', '.agents/personal-instructions.md', '--keep-mine', '--replace']) {
        assert.ok(message.includes(name), name);
      }
      return !message.includes('my-own');
    });
    assert.deepEqual(everyFile(), before);
  });

  test('stay with --keep-mine, and the choice is remembered', () => {
    put(SKILL, 'mine');
    assert.match(install('claude', '--keep-mine'), /kept yours: \.claude\/skills\/tdd/);
    assert.equal(read(SKILL), 'mine');
    assert.deepEqual(readdirSync(path('.claude/skills/tdd')), ['SKILL.md']);
    assert.ok(existsSync(path('.claude/skills/poteto-mode/SKILL.md')));
    assert.match(install('claude'), /kept yours: \.claude\/skills\/tdd/);
    assert.equal(read(SKILL), 'mine');
  });

  test('are copied before --replace replaces them', () => {
    put(SKILL, 'mine');
    assert.match(install('claude', '--replace'), /copied to \.noslop-backup/);
    assert.match(read(SKILL), /name: tdd/);
    assert.equal(read(`${backups()[0]}/claude/skills/tdd/SKILL.md`), 'mine');
    install('claude');
    assert.equal(backups().length, 1);
  });

  test('keep the pstack gate out completely when the hook is theirs', () => {
    put('.agents/hooks/codex.mjs', 'mine');
    install('codex', '--keep-mine');
    install('codex', '--without-hooks');
    install('codex');
    assert.equal(read('.agents/hooks/codex.mjs'), 'mine');
    assert.ok(!existsSync(path('.codex')) && !existsSync(path('.agents/hooks/pstack-gate.mjs')));
  });

  test('cannot be both kept and replaced', () => {
    assert.throws(() => install('claude', '--keep-mine', '--replace'), /one of --keep-mine and --replace/);
  });
});

describe('AGENTS.md', () => {
  test('gets its line also when CLAUDE.md is the same file, and not when the file has a name outside', () => {
    put('AGENTS.md', 'mine\n');
    linkSync(path('AGENTS.md'), path('CLAUDE.md'));
    install('codex', '--with-instructions');
    assert.match(read('CLAUDE.md'), /^mine\nAlways read/);
    linkSync(path('AGENTS.md'), `${project}-elsewhere.md`);
    try {
      put('AGENTS.md', 'mine\n');
      assert.match(install('codex', '--with-instructions'), /AGENTS\.md NOT changed \(a hard link/);
      assert.equal(read('AGENTS.md'), 'mine\n');
    } finally {
      rmSync(`${project}-elsewhere.md`);
    }
  });
});

describe('an update', () => {
  test('replaces the files that NoSlop installed without a question', () => {
    const older = copyNoSlop('noslop-older-');
    try {
      writeFileSync(join(older, 'skills', 'tdd', 'SKILL.md'), 'an older version\n');
      runInstaller({ argv: ['claude'], currentFolder: project, repositoryRoot: older, log: () => {} });
      assert.equal(read(SKILL), 'an older version\n');
      install('claude');
      assert.match(read(SKILL), /name: tdd/);
      assert.ok(!existsSync(path('.noslop-backup')));
    } finally {
      rmSync(older, { recursive: true, force: true });
    }
  });

  test('stops at a NoSlop file that the user has changed', () => {
    install('claude');
    put(SKILL, `${read(SKILL)}\nMy own rule.\n`);
    assert.throws(() => install('claude'), /\.claude\/skills\/tdd \(changed after NoSlop installed it\)/);
    assert.match(read(SKILL), /My own rule/);
  });

  test('does not see other line endings as a change', () => {
    install('claude');
    put(SKILL, read(SKILL).replaceAll('\n', '\r\n'));
    install('claude');
  });
});

describe('a place where NoSlop cannot write', () => {
  const withElsewhere = (work) => {
    const elsewhere = mkdtempSync(join(tmpdir(), 'noslop-elsewhere-'));
    const links = [];
    const link = (file) => {
      mkdirSync(dirname(path(file)), { recursive: true });
      symlinkSync(elsewhere, path(file), 'junction');
      links.push(path(file));
    };
    try {
      work(elsewhere, link);
    } finally {
      links.forEach((file) => rmSync(file, { force: true, recursive: false }));
      rmSync(elsewhere, { recursive: true, force: true });
    }
  };

  test('stops a skill where only one folder leads out, also when other files are the user\'s own', () => {
    withElsewhere((elsewhere, link) => {
      writeFileSync(join(elsewhere, 'checks.md'), 'shared');
      link('.claude/skills/noslop-setup/references');
      put('.claude/skills/noslop-setup/scripts/merge.mjs', 'mine');
      assert.throws(() => install('claude', '--replace'), /noslop-setup \(leads out of the project\)/);
      assert.equal(readFileSync(join(elsewhere, 'checks.md'), 'utf8'), 'shared');
      assert.equal(read('.claude/skills/noslop-setup/scripts/merge.mjs'), 'mine');
    });
  });

  test('is not used for the settings that NoSlop adds lines to', () => {
    withElsewhere((elsewhere, link) => {
      link('.codex');
      writeFileSync(join(elsewhere, 'hooks.json'), '{"hooks":{}}');
      assert.match(install('codex'), /could not use \.codex\/hooks\.json/);
      assert.equal(readFileSync(join(elsewhere, 'hooks.json'), 'utf8'), '{"hooks":{}}');
      assert.ok(!existsSync(path('.agents/hooks')));
    });
  });

  test('is not used for a new OpenCode config, even when everything else is already there', () => {
    withElsewhere((elsewhere, link) => {
      runInstaller({ argv: ['opencode', '--with-instructions'], currentFolder: project, repositoryRoot: noslop, log: () => {} });
      cpSync(path('.opencode'), elsewhere, { recursive: true });
      rmSync(join(elsewhere, 'opencode.json'));
      rmSync(path('.opencode'), { recursive: true });
      link('.opencode');
      assert.match(install('opencode', '--with-instructions'), /opencode\.json NOT changed \(leads out of the project\)/);
      assert.ok(!existsSync(join(elsewhere, 'opencode.json')));
    });
  });

  test('can be a link to a folder where a file should be', () => {
    withElsewhere((elsewhere, link) => {
      link(SKILL);
      assert.throws(() => install('claude'), /skills\/tdd \(leads out of the project\)/);
      install('claude', '--keep-mine');
      assert.deepEqual(readdirSync(elsewhere), []);
    });
  });

  test('is not used for the copies of the originals', () => {
    withElsewhere((elsewhere, link) => {
      link('.noslop-backup');
      put(SKILL, 'mine');
      assert.throws(() => install('claude', '--replace'), /\.noslop-backup/);
      assert.equal(read(SKILL), 'mine');
      assert.deepEqual(readdirSync(elsewhere), []);
    });
  });

  test('is found before anything is written when a file is write-protected', () => {
    put(SKILL, 'mine');
    chmodSync(path(SKILL), 0o444);
    const before = everyFile();
    try {
      assert.throws(() => install('claude', '--replace'), /tdd \(write-protected\)/);
      assert.deepEqual(everyFile(), before);
    } finally {
      chmodSync(path(SKILL), 0o644);
    }
  });

  test('is never written through a link that leaves the project, also with --replace', () => {
    const elsewhere = mkdtempSync(join(tmpdir(), 'noslop-elsewhere-'));
    try {
      writeFileSync(join(elsewhere, 'SKILL.md'), 'shared by all my projects');
      mkdirSync(path('.claude/skills'), { recursive: true });
      symlinkSync(elsewhere, path('.claude/skills/tdd'), 'junction');
      for (const choice of [[], ['--replace']]) {
        assert.throws(() => install('claude', ...choice), /\.claude\/skills\/tdd \(leads out of the project\)/);
      }
      install('claude', '--keep-mine');
      assert.deepEqual(readdirSync(elsewhere).map((name) => readFileSync(join(elsewhere, name), 'utf8')), ['shared by all my projects']);
    } finally {
      rmSync(path('.claude/skills/tdd'), { force: true, recursive: false });
      rmSync(elsewhere, { recursive: true, force: true });
    }
  });

  test('is left alone when the whole agent folder is a link out of the project', () => {
    const elsewhere = mkdtempSync(join(tmpdir(), 'noslop-elsewhere-'));
    try {
      symlinkSync(elsewhere, path('.claude'), 'junction');
      install('claude', '--keep-mine');
      assert.deepEqual(readdirSync(elsewhere), []);
    } finally {
      rmSync(path('.claude'), { force: true, recursive: false });
      rmSync(elsewhere, { recursive: true, force: true });
    }
  });

  test('stops everything when a file is where a folder should be', () => {
    put('.cursor/skills', 'a file');
    const before = everyFile();
    assert.throws(() => install('claude', 'cursor', '--replace'), /\.cursor\/skills/);
    assert.deepEqual(everyFile(), before);
  });

  test('is explained by the command line, without the long help', () => {
    put(SKILL, 'mine');
    const { status, stderr } = spawnSync(process.execPath, [join(REPOSITORY_ROOT, 'installer', 'cli.mjs'), 'claude'], { cwd: project, encoding: 'utf8' });
    assert.equal(status, 1);
    assert.match(stderr, /^Nothing was changed/);
    assert.doesNotMatch(stderr, /Usage: npx/);
  });
});
