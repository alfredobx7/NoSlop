import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomInt } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, rmSync } from 'node:fs';
import { createServer as createWebServer, request } from 'node:http';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { sampleProject } from './sample-change.mjs';

const LOWEST_TEST_PORT = 20_000;
const HIGHEST_TEST_PORT = 30_000;
const HOOK = join('checks', 'hooks', 'start-dashboard.mjs');

let projects;
let firstPort;

const isFree = async (port) => {
  const server = createServer().listen(port, '127.0.0.1');
  const result = await once(server, 'listening').then(
    () => true,
    () => false,
  );
  if (result) {
    server.close();
    await once(server, 'close');
  }
  return result;
};

async function takePort(port) {
  const server = createServer().listen(port, '127.0.0.1');
  await once(server, 'listening');
  return server;
}

async function freePorts() {
  const port = randomInt(LOWEST_TEST_PORT, HIGHEST_TEST_PORT);
  return (await isFree(port)) && (await isFree(port + 1)) ? port : freePorts();
}

const run = (project, script, args = [], more = {}) =>
  project.start(process.execPath, [script, ...args], {
    variables: { NOSLOP_DASHBOARD_PORT: String(firstPort), ...more },
    input: '{ "hook_event_name": "SessionStart" }',
  });
const startSession = (project, more) => run(project, HOOK, [], more);
const stop = (project) => run(project, join('checks', 'dashboard.mjs'), ['--stop']);
const contextIn = ({ answer }) => JSON.parse(answer).hookSpecificOutput;
const addressIn = ({ output }) => /http:\/\/localhost:\d+/.exec(output)?.[0];
const statusOf = async (address, options) => (await fetch(address.replace('localhost', '127.0.0.1'), options)).status;

beforeEach(async () => {
  firstPort = await freePorts();
  projects = [sampleProject()];
});

afterEach(() => {
  for (const project of projects) {
    stop(project);
    project.remove();
  }
});

describe('a new session', () => {
  test('starts the dashboard, and the next session uses the same one', async () => {
    const first = startSession(projects[0]);
    assert.equal(first.status, 0, first.output);
    assert.equal(contextIn(first).hookEventName, 'SessionStart');
    assert.equal(addressIn(first), `http://localhost:${firstPort}`, first.output);
    assert.equal(await statusOf(addressIn(first)), 200);
    assert.equal(addressIn(startSession(projects[0])), addressIn(first));
    assert.ok(await isFree(firstPort + 1));
  });

  test('opens the page when the dashboard starts, not when it is already there or when the settings say no', {
    timeout: 120_000,
  }, async (context) => {
    const [project] = projects;
    const opened = [];
    const browser = createWebServer(({ headers }, response) => {
      response.end();
      if (headers.session) {
        opened.push(`${headers.session} ${headers.page}`);
        browser.emit('opened');
      }
    }).listen(0, '127.0.0.1');
    context.after(() => browser.close());
    await once(browser, 'listening');
    const start = (session, openLog = true) => {
      project.changeSettings({ openLog });
      const program = `fetch("http://127.0.0.1:${browser.address().port}", { headers: { session: "${session}", page: process.argv[1] } })`;
      startSession(project, { NOSLOP_BROWSER: JSON.stringify([process.execPath, '-e', program]) });
    };
    start('first');
    await once(browser, 'opened');
    start('second');
    stop(project);
    start('quiet', false);
    stop(project);
    start('last');
    await once(browser, 'opened');
    assert.deepEqual(opened, [`first http://localhost:${firstPort}`, `last http://localhost:${firstPort}`]);
  });

  test('shows a page that explains itself when nothing has been checked', async () => {
    const address = addressIn(startSession(projects[0]));
    const page = await (await fetch(address.replace('localhost', '127.0.0.1'))).text();
    assert.match(page, /<h1>No checks yet<\/h1>[\s\S]*node checks\/check\.mjs/);
    assert.match(page, /http-equiv="refresh"/);
    assert.equal(await statusOf(`${address}/runs/none.html`), 404);
  });

  test('of another project gets a dashboard of its own', async () => {
    projects.push(sampleProject());
    const [first, second] = projects.map((project) => addressIn(startSession(project)));
    assert.deepEqual([first, second], [`http://localhost:${firstPort}`, `http://localhost:${firstPort + 1}`]);
  });

  test('finds the dashboard of the project also when an earlier port has become free', async () => {
    projects.push(sampleProject());
    const [, second] = projects.map((project) => addressIn(startSession(project)));
    stop(projects[0]);
    assert.equal(addressIn(startSession(projects[1])), second);
    assert.ok(await isFree(firstPort));
  });

  test('takes the next port when another program has the first', async () => {
    const other = await takePort(firstPort);
    other.on('connection', (socket) => socket.end('HTTP/1.1 200 OK\r\ncontent-length: 0\r\n\r\n'));
    try {
      assert.equal(addressIn(startSession(projects[0])), `http://localhost:${firstPort + 1}`);
    } finally {
      other.close();
    }
  });

  test('in a worktree uses the dashboard of the project, which does not lock the worktree', () => {
    const [project] = projects;
    const main = addressIn(startSession(project));
    stop(project);
    const worktree = join(project.temporary, 'tree');
    project.git('worktree', 'add', '--quiet', '--detach', worktree);
    assert.equal(addressIn(run(project, join(worktree, HOOK))), main);
    rmSync(worktree, { recursive: true });
    assert.ok(!existsSync(worktree));
    assert.equal(addressIn(startSession(project)), main);
  });

  test('goes on, and says why, when the dashboard cannot start', () => {
    const result = startSession(projects[0], { NOSLOP_DASHBOARD_PORT: 'wrong' });
    assert.equal(result.status, 0);
    assert.match(contextIn(result).additionalContext, /The dashboard could not start: .+from 1 to 65535/);
  });

  test('that is already gone does not take the dashboard with it', async () => {
    const [project] = projects;
    const dashboard = spawn(process.execPath, [join('checks', 'dashboard.mjs'), '--background'], {
      cwd: project.folder,
      env: { ...process.env, NOSLOP_DASHBOARD_PORT: String(firstPort) },
      stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    });
    dashboard.disconnect();
    const stateOf = () =>
      statusOf(`http://localhost:${firstPort}`).catch(() => (dashboard.exitCode === null ? stateOf() : 'stopped'));
    assert.equal(await stateOf(), 200);
    stop(project);
    await once(dashboard, 'exit');
  });

  test('on a build server starts nothing', async () => {
    assert.equal(startSession(projects[0], { CI: '1' }).output, '');
    assert.ok(await isFree(firstPort));
  });
});

describe('a Codex session, which closes what its hooks leave running', () => {
  const openSession = (project) =>
    spawn(process.execPath, [join('checks', 'hooks', 'run-dashboard.mjs')], {
      cwd: project.folder,
      env: { ...process.env, CI: '', NOSLOP_DASHBOARD_PORT: String(firstPort) },
      stdio: 'ignore',
    });
  const waitForTheEnd = async () => {
    const question = request({
      host: '127.0.0.1',
      port: firstPort,
      path: '/until-stopped',
      agent: false,
      headers: { 'x-noslop-stay': 'this session' },
    }).end();
    await once(question, 'finish');
    return {
      end: once(question, 'response').then(
        ([{ statusCode }]) => statusCode,
        () => 'closed',
      ),
    };
  };
  const address = (project) => addressIn(run(project, join('checks', 'dashboard.mjs'), ['--address']));
  const firstAnswer = (project) => {
    const found = Array.from({ length: 30 }).reduce((known) => known ?? address(project), undefined);
    assert.ok(found, 'the dashboard did not start');
    return found;
  };

  test('has the dashboard while it is open, and the next session takes over', async () => {
    const [project] = projects;
    const first = openSession(project);
    firstAnswer(project);
    const second = openSession(project);
    const { end } = await waitForTheEnd();
    first.kill();
    assert.equal(await end, 'closed');
    assert.equal(firstAnswer(project), `http://localhost:${firstPort}`);
    assert.equal(second.exitCode, null);
    stop(project);
    await once(second, 'exit');
    assert.equal(second.exitCode, 0);
  });

  test('leaves the dashboard to a Claude Code session, which keeps it open for good', async () => {
    const [project] = projects;
    const codex = openSession(project);
    firstAnswer(project);
    for (const session of ['first', 'second']) {
      assert.equal(addressIn(startSession(project)), `http://localhost:${firstPort}`, session);
    }
    codex.kill();
    await once(codex, 'exit');
    assert.equal(firstAnswer(project), `http://localhost:${firstPort}`);
  });

  test('is told when the user stops the dashboard, so it does not start again', async () => {
    startSession(projects[0]);
    const { end } = await waitForTheEnd();
    stop(projects[0]);
    assert.equal(await end, 200);
    assert.ok(await isFree(firstPort));
  });
});

describe('the dashboard in the background', () => {
  test('is stopped with --stop', async () => {
    startSession(projects[0]);
    assert.match(stop(projects[0]).output, /The dashboard is stopped/);
    assert.ok(await isFree(firstPort));
    assert.match(stop(projects[0]).output, /No dashboard is running for this project/);
  });

  test('cannot be stopped by a web page', async () => {
    const address = addressIn(startSession(projects[0]));
    await statusOf(`${address}/stop`, { method: 'POST' });
    assert.equal(await statusOf(`${address}/until-stopped`), 404);
    assert.equal(await statusOf(address, { method: 'POST', headers: { 'x-noslop-stop': 'guess' } }), 404);
    assert.equal(addressIn(startSession(projects[0])), address);
  });
});
