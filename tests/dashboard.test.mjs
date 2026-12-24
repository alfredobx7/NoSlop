import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { rmSync } from 'node:fs';
import { request } from 'node:http';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { assertGreen, GOOD_CHANGE, sampleProject } from './sample-change.mjs';

let project;
let dashboard;
let port;

async function freePort() {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port: found } = server.address();
  server.close();
  await once(server, 'close');
  return found;
}

const open = () =>
  spawn(process.execPath, [join('checks', 'dashboard.mjs'), '--port', String(port)], {
    cwd: project.folder,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

async function get(path, host = `localhost:${port}`) {
  const [response] = await once(
    request({ host: '127.0.0.1', port, path, agent: false, headers: { host } }).end(),
    'response',
  );
  const parts = await response.toArray();
  return { status: response.statusCode, text: Buffer.concat(parts).toString('utf8') };
}

before(async () => {
  project = sampleProject();
  project.commit('Add double', GOOD_CHANGE);
  assertGreen(project.check());
  port = await freePort();
  dashboard = open();
  await once(dashboard.stdout, 'data');
});

after(async () => {
  dashboard.kill();
  await once(dashboard, 'exit');
  project.remove();
});

describe('the dashboard', () => {
  test('shows the newest check, and every link on it works', async () => {
    const { status, text } = await get('/');
    assert.equal(status, 200);
    assert.match(text, /Ready to push[\s\S]*src\/double\.js/);
    for (const [, link] of text.matchAll(/href="(runs\/[^"]+)"/g)) {
      assert.equal((await get(`/${link}`)).status, 200, link);
    }
  });

  test('shows a new check without a restart', async () => {
    project.git('switch', '--quiet', '--create', 'second');
    project.commit('Explain', { 'README.md': '# Hi\n' });
    assertGreen(project.check());
    assert.match((await get('/')).text, /<h1>Explain<\/h1>/);
  });

  test('shows a check while it runs', async () => {
    const run = {
      title: 'Still going',
      branch: 'second',
      mode: 'full',
      result: 'running',
      attempt: 1,
      commit: null,
      comparedWith: 'main',
      started: '2098-01-01T00:00:00Z',
      lookAt: [],
      decisions: [],
      checks: [
        {
          name: 'Tests',
          state: 'running',
          summary: 'started',
          command: '',
          findings: [],
          output: '',
          seconds: 0,
          exitCode: null,
        },
      ],
    };
    project.write({ '.checks/runs/2098-01-01.json': JSON.stringify(run) });
    const { text } = await get('/');
    assert.match(
      text,
      /http-equiv="refresh"[\s\S]*Running, [\s\S]*Checks are running[\s\S]*Shown when the check is done/,
    );
    assert.doesNotMatch(text, /older version/);
    project.write({
      '.checks/runs/2098-01-02.json': JSON.stringify({
        ...run,
        title: 'Later',
        mode: 'fast',
        result: 'green',
        started: '2098-01-02T00:00:00Z',
      }),
    });
    assert.doesNotMatch((await get('/')).text.split('</nav>')[0], /Running, /);
    rmSync(join(project.folder, '.checks/runs/2098-01-02.json'));
    rmSync(join(project.folder, '.checks/runs/2098-01-01.json'));
  });

  test('answers only this computer, and only with checks', async () => {
    assert.equal((await get('/', 'evil.example')).status, 404);
    for (const path of ['/runs/nothing.html', '/runs/..%2f..%2fpackage.json', '/package.json', '/%']) {
      assert.equal((await get(path)).status, 404, path);
    }
  });

  test('survives a saved check that is broken', async () => {
    project.write({
      '.checks/runs/2099-01-01.json': '{ "started": "2099-01-01T00:00:00Z", "checks": [{}] }',
      '.checks/runs/2099-01-02.json': '{ broken',
      '.checks/runs/2099-01-03.json': '{ "started": 5, "checks": [] }',
    });
    const whole = {
      title: 'Wrong',
      branch: 'x',
      mode: 'full',
      result: 'green',
      started: '2099-02-01T00:00:00Z',
      commit: null,
      checks: [],
    };
    const wrong = [
      { tests: [{}] },
      { files: [{}] },
      { commit: 5 },
      { checks: [{ name: 'a', state: 'passed', output: '', findings: [], seconds: '1' }] },
    ];
    wrong.forEach((change, index) =>
      project.write({ [`.checks/runs/2099-02-0${index}.json`]: JSON.stringify({ ...whole, ...change }) }),
    );
    assert.equal((await get('/')).status, 200);
    assert.equal((await get('/runs/2099-01-01.html')).status, 404);
    assert.equal((await get('/nothing')).status, 404);
    assert.equal(dashboard.exitCode, null);
  });

  test('refuses a port that cannot be used', async () => {
    for (const wrong of ['abc', '99999', '']) {
      const other = spawn(process.execPath, [join('checks', 'dashboard.mjs'), `--port=${wrong}`], {
        cwd: project.folder,
        stdio: ['ignore', 'ignore', 'pipe'],
      });
      const [message] = await once(other.stderr, 'data');
      assert.match(String(message), /from 1 to 65535/);
    }
  });

  test('says so when it is already open, or when another program has the port', async () => {
    const again = open();
    const [answer] = await Promise.race([once(again.stdout, 'data'), once(again, 'exit')]);
    assert.match(String(answer), new RegExp(`already on http://localhost:${port}`));
    const program = createServer((socket) => socket.end()).listen(0, '127.0.0.1');
    await once(program, 'listening');
    const other = spawn(process.execPath, [join('checks', 'dashboard.mjs'), '--port', String(program.address().port)], {
      cwd: project.folder,
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    const [message] = await once(other.stderr, 'data');
    assert.match(String(message), /already used[\s\S]*--port/);
    await once(other, 'exit');
    assert.equal(other.exitCode, 1);
    program.close();
  });
});
