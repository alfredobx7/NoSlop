import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { runInstaller } from './install.mjs';

const REPOSITORY_ROOT = fileURLToPath(new URL('..', import.meta.url));
const CONFIG = '.codex/hooks.json';
const GATE = '.agents/hooks/codex.mjs';
const SHARED = '.agents/hooks/pstack-gate.mjs';
const LIST = '.agents/noslop-files.json';
const OUR_COMMAND = `node -e "const g=p.join('.agents','hooks','codex.mjs')"`;
const ours = { type: 'command', command: OUR_COMMAND };
const mine = { type: 'command', command: 'node mine.mjs' };
const OUR_EVENTS = { SessionStart: [{ hooks: [ours] }], PreToolUse: [{ matcher: '^Bash$', hooks: [ours] }] };
let project;

const path = (file) => join(project, file);
const read = (file) => readFileSync(path(file), 'utf8');
const readHooks = () => JSON.parse(read(CONFIG));
const put = (file, text) => {
  mkdirSync(dirname(path(file)), { recursive: true });
  writeFileSync(path(file), text);
};

function install(...argv) {
  const output = [];
  runInstaller({ argv, currentFolder: project, repositoryRoot: REPOSITORY_ROOT, log: (line) => output.push(line) });
  return output.join('\n');
}

function putOldGate(hooks = OUR_EVENTS) {
  const files = { 'hooks/codex.mjs': 'gate\n', 'hooks/pstack-gate.mjs': 'shared\n' };
  Object.entries(files).forEach(([file, text]) => put(`.agents/${file}`, text));
  const hashes = Object.entries(files).map(([file, text]) => [file, createHash('sha256').update(text).digest('hex')]);
  put(LIST, JSON.stringify({ kept: [], files: Object.fromEntries(hashes) }));
  put(CONFIG, JSON.stringify({ hooks }));
}

beforeEach(() => {
  project = mkdtempSync(join(tmpdir(), 'noslop-gate-'));
});

afterEach(() => rmSync(project, { recursive: true, force: true }));

test('no agent gets a hook from the installer', () => {
  install('all');
  for (const folder of ['.claude', '.agents', '.cursor', '.grok', '.opencode']) {
    assert.ok(existsSync(path(`${folder}/skills/noslop-setup/SKILL.md`)), folder);
    assert.ok(!existsSync(path(`${folder}/hooks`)), folder);
  }
  assert.ok(!existsSync(path('.codex')) && !existsSync(path('.claude/settings.json')));
});

test('the scripts of the skills are still installed', () => {
  install('claude');
  for (const script of [
    'statechart/scripts/statechart.ts',
    'ui-ux-pro-max/scripts/search.py',
    'noslop-setup/scripts/flow.mjs',
  ]) {
    assert.ok(existsSync(path(`.claude/skills/${script}`)), script);
  }
});

describe('the pstack gate from an older NoSlop', () => {
  test('is removed by an update, which says so once', () => {
    putOldGate();
    assert.match(install('codex'), /removed the pstack gate/);
    assert.ok(!existsSync(path('.agents/hooks')) && !existsSync(path('.codex')));
    assert.ok(!('hooks/codex.mjs' in JSON.parse(read(LIST)).files));
    assert.doesNotMatch(install('codex'), /pstack gate/);
  });

  test('goes without the hooks and settings of the user', () => {
    putOldGate({
      PreToolUse: [{ matcher: '^Bash$', hooks: [mine, ours] }, { hooks: [ours] }],
      SessionStart: [{ hooks: [ours] }],
      Stop: [{ hooks: [mine] }],
    });
    put(CONFIG, JSON.stringify({ description: 'mine', ...readHooks() }));
    put('.agents/hooks/own.mjs', 'mine');
    install('codex');
    assert.deepEqual(readHooks(), {
      description: 'mine',
      hooks: { PreToolUse: [{ matcher: '^Bash$', hooks: [mine] }], Stop: [{ hooks: [mine] }] },
    });
    assert.deepEqual(readdirSync(path('.agents/hooks')), ['own.mjs']);
  });

  test('is turned off also when its files are already gone', () => {
    putOldGate();
    rmSync(path('.agents/hooks'), { recursive: true });
    assert.match(install('codex'), /removed the pstack gate/);
    assert.ok(!existsSync(path(CONFIG)));
  });

  test('stays when the user has changed it, and is theirs from then on', () => {
    putOldGate();
    put(GATE, 'changed');
    assert.match(install('codex'), /kept the pstack gate, because you have changed it/);
    assert.equal(read(GATE), 'changed');
    assert.ok(existsSync(path(SHARED)));
    assert.deepEqual(readHooks().hooks, OUR_EVENTS);
    assert.doesNotMatch(install('codex'), /pstack gate/);
  });

  test('stays when the hooks file cannot be read or changed, and is tried again', () => {
    putOldGate();
    const elsewhere = `${project}-elsewhere.json`;
    for (const text of ['{ not json', '{"hooks":{"Stop":"node stop.mjs"}}', '[]', 'null']) {
      put(CONFIG, text);
      assert.match(
        install('codex'),
        /could not change \.codex\/hooks\.json, so the old pstack gate is still there/,
        text,
      );
      assert.equal(read(CONFIG), text);
      assert.ok(existsSync(path(GATE)));
    }
    put(CONFIG, JSON.stringify({ hooks: OUR_EVENTS }));
    linkSync(path(CONFIG), elsewhere);
    try {
      assert.match(install('codex'), /could not change/);
      assert.deepEqual(readHooks().hooks, OUR_EVENTS);
    } finally {
      rmSync(elsewhere);
    }
    assert.match(install('codex'), /removed the pstack gate/);
  });

  test('has its files removed when the user has already taken its hooks away', () => {
    const elsewhere = `${project}-elsewhere.json`;
    for (const text of ['{}', '{"description":"mine"}', '{"hooks":{}}', '{"hooks":{"Stop":[]}}']) {
      putOldGate();
      put(CONFIG, text);
      linkSync(path(CONFIG), elsewhere);
      try {
        assert.match(install('codex'), /removed the pstack gate/, text);
        assert.equal(read(CONFIG), text);
        assert.ok(!existsSync(path('.agents/hooks')));
      } finally {
        rmSync(elsewhere);
      }
    }
  });

  test('reads a hooks file that starts with a byte order mark', () => {
    putOldGate();
    put(CONFIG, `\uFEFF${read(CONFIG)}`);
    assert.match(install('codex'), /removed the pstack gate/);
  });

  test('is not confused with a hook of the user that has the same name', () => {
    put(GATE, 'mine');
    const own = JSON.stringify({
      hooks: { PreToolUse: [{ hooks: [{ type: 'command', command: 'node .agents/hooks/codex.mjs' }] }] },
    });
    put(CONFIG, own);
    assert.doesNotMatch(install('codex'), /pstack gate/);
    assert.equal(read(GATE), 'mine');
    assert.equal(read(CONFIG), own);
  });
});
