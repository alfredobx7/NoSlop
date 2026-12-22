import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';

const plain = (text) => text.replaceAll('\r\n', '\n');

export function readUtf8(path) {
  const content = readFileSync(path);
  const text = content.toString('utf8');
  return Buffer.from(text).equals(content) ? text : null;
}

export function mergeChanges({ mine, original, newest }) {
  const folder = mkdtempSync(join(tmpdir(), 'noslop-merge-'));
  try {
    const files = [mine, original, newest].map((text, index) => {
      const path = join(folder, String(index));
      writeFileSync(path, plain(text));
      return path;
    });
    const { status, stdout } = spawnSync('git', ['merge-file', '--stdout', '--quiet', ...files], { cwd: folder, encoding: 'utf8', windowsHide: true });
    if (status !== 0) {
      return null;
    }
    return mine.includes('\r\n') ? stdout.replaceAll('\n', '\r\n') : stdout;
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

export const packTexts = (texts) => gzipSync(JSON.stringify(texts));

export function readTexts(path) {
  try {
    return JSON.parse(gunzipSync(readFileSync(path)).toString('utf8')) ?? {};
  } catch {
    return {};
  }
}
