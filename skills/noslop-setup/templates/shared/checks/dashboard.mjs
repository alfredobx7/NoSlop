import { createServer } from 'node:http';
import { parseArgs } from 'node:util';
import { Repository } from './git.mjs';
import { localBranches } from './log-page/branch-list.mjs';
import { renderPage } from './log-page/page.mjs';
import { Log } from './log.mjs';
import { settingsFor } from './settings-for.mjs';

const ONLY_THIS_COMPUTER = '127.0.0.1';
const NOTHING = 'There is no such check. Run node checks/check.mjs first.';

const { values } = parseArgs({ options: { port: { type: 'string', default: '4747' } } });
const port = Number(values.port);
const repository = new Repository(process.cwd());
const log = new Log(repository.mainFolder);

function findBase() {
  try {
    return repository.findBase(settingsFor(repository, 'fast').base, 'HEAD', { includeUncommitted: true }).base;
  } catch {
    return null;
  }
}

function pageFor(path) {
  const runs = log.readRuns().reverse();
  const id = /^\/runs\/([\w-]+)\.html$/.exec(path)?.[1];
  const run = id ? runs.find((candidate) => candidate.id === id) : ['/', '/latest.html'].includes(path) && runs[0];
  return run ? renderPage(run, { runs, local: log.tryTo(() => localBranches(repository, findBase()), null), isLatest: !id }) : null;
}

function answer(request, response) {
  const isFromHere = [`localhost:${port}`, `${ONLY_THIS_COMPUTER}:${port}`].includes(request.headers.host);
  const page = isFromHere ? log.tryTo(() => pageFor(new URL(request.url, 'http://localhost').pathname)) : null;
  response.writeHead(page ? 200 : 404, { 'content-type': `text/${page ? 'html' : 'plain'}; charset=utf-8`, 'cache-control': 'no-store' });
  response.end(page ?? NOTHING);
}

const isPort = /^\d+$/.test(values.port) && port > 0 && port < 65536;
const server = createServer(answer);
server.on('error', ({ code, message }) => {
  console.error(code === 'EADDRINUSE' ? `Port ${port} is already used, maybe by a dashboard that is open. Choose another: node checks/dashboard.mjs --port 4748` : message);
  process.exitCode = 1;
});
if (isPort) {
  server.listen(port, ONLY_THIS_COMPUTER, () => console.log(`The dashboard is on http://localhost:${port}. Stop it with Ctrl+C.`));
} else {
  console.error('--port is a number from 1 to 65535.');
  process.exitCode = 1;
}
