import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export function copyFolderContents(source, destination) {
  mkdirSync(destination, { recursive: true });
  cpSync(source, destination, { recursive: true, force: true });
}

export function writeTextFile(path, text) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text, 'utf8');
}

export function appendLineIfMissing(path, line) {
  if (!existsSync(path)) {
    writeTextFile(path, `${line}\n`);
    return true;
  }
  const existing = readFileSync(path, 'utf8');
  if (existing.includes(line)) {
    return false;
  }
  const newline = existing.includes('\r\n') ? '\r\n' : '\n';
  const separator = existing.length > 0 && !existing.endsWith('\n') ? newline : '';
  appendFileSync(path, separator + line + newline, 'utf8');
  return true;
}
