import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { writeTextFile } from './files.mjs';
import { NOT_WRITABLE, whyNotWritable } from '../skills/noslop-setup/templates/shared/checks/places.mjs';

const LIST = 'noslop-files.json';
const BACKUP = '.noslop-backup';
const REASONS = { foreign: '', changed: ' (changed after NoSlop installed it)', ...NOT_WRITABLE };

export class OwnFilesError extends Error {}

const hashOf = (content) => createHash('sha256').update(content.toString('latin1').replaceAll('\r\n', '\n'), 'latin1').digest('hex');

function readList(path) {
  try {
    const { files = {}, kept = [] } = JSON.parse(readFileSync(path, 'utf8'));
    return { files: { ...files }, kept: [...kept] };
  } catch {
    return { files: {}, kept: [] };
  }
}

export class AgentFiles {
  constructor(projectRoot, folder, planned) {
    this.projectRoot = projectRoot;
    this.folder = folder;
    this.list = readList(this.pathOf(LIST));
    this.files = planned.map((file) => ({ ...file, hash: hashOf(file.content), state: this.stateOf(file) }));
  }

  pathOf(file) {
    return join(this.projectRoot, this.folder, file);
  }

  stateOf({ file, content }) {
    const path = this.pathOf(file);
    const problem = whyNotWritable(this.projectRoot, path);
    const present = problem !== 'blocked' && statSync(path, { throwIfNoEntry: false })?.isFile() ? hashOf(readFileSync(path)) : null;
    if (present === hashOf(content)) {
      return 'same';
    }
    if (problem || present === null) {
      return problem ?? 'new';
    }
    const recorded = this.list.files[file];
    return recorded === present ? 'ours' : recorded ? 'changed' : 'foreign';
  }

  conflicts() {
    const inTheWay = this.files.filter(({ state }) => state in REASONS);
    const worstLast = [...inTheWay.filter(({ state }) => !(state in NOT_WRITABLE)), ...inTheWay.filter(({ state }) => state in NOT_WRITABLE)];
    const reasons = new Map(worstLast.map(({ unit, state }) => [unit, state]));
    return [...reasons].map(([unit, state]) => ({ unit, state, isKept: this.list.kept.includes(unit), text: `${this.folder}/${unit}${REASONS[state]}` }));
  }

  backUp(backupFolder) {
    for (const { file } of this.files.filter(({ state }) => ['foreign', 'changed'].includes(state))) {
      const copy = join(backupFolder, this.folder.replace(/^\./, ''), file);
      mkdirSync(dirname(copy), { recursive: true });
      copyFileSync(this.pathOf(file), copy);
    }
  }

  write(replace) {
    const kept = replace ? [] : this.conflicts().map(({ unit }) => unit);
    const chosen = this.files.filter(({ unit }) => !kept.includes(unit));
    for (const { file, source, content } of chosen.filter(({ state }) => state !== 'same')) {
      mkdirSync(dirname(this.pathOf(file)), { recursive: true });
      if (source) {
        copyFileSync(source, this.pathOf(file));
      } else {
        writeFileSync(this.pathOf(file), content);
      }
    }
    const files = { ...this.list.files, ...Object.fromEntries(chosen.map(({ file, hash }) => [file, hash])) };
    const planned = new Set(this.files.map(({ unit }) => unit));
    const remembered = [...kept, ...this.list.kept.filter((unit) => !planned.has(unit))];
    if (whyNotWritable(this.projectRoot, this.pathOf(LIST)) === null) {
      writeTextFile(this.pathOf(LIST), `${JSON.stringify({ about: 'What NoSlop installed here, so an update never overwrites your own files.', kept: remembered, files }, null, 2)}\n`);
    }
    return kept;
  }
}

const nameList = (conflicts) => conflicts.map(({ text }) => `  ${text}`).join('\n');

export function stopAtConflicts(projectRoot, agents, { keepMine, replace }) {
  const conflicts = agents.flatMap((agent) => agent.conflicts());
  const impossible = conflicts.filter(({ state }) => state in NOT_WRITABLE);
  const backupProblem = whyNotWritable(projectRoot, join(projectRoot, BACKUP, 'copy'));
  if (replace && conflicts.length > 0 && backupProblem) {
    throw new OwnFilesError(`Nothing was changed. The originals cannot be copied to ${BACKUP}${NOT_WRITABLE[backupProblem]}. Move it first.`);
  }
  if (replace && impossible.length > 0) {
    throw new OwnFilesError(`Nothing was changed. NoSlop cannot replace these, so move them first, or use --keep-mine:\n${nameList(impossible)}`);
  }
  const unanswered = conflicts.filter(({ isKept }) => !isKept);
  if (!keepMine && !replace && unanswered.length > 0) {
    throw new OwnFilesError(`Nothing was changed. The project already has its own version of these, and the installation would overwrite them:
${nameList(unanswered)}

Choose, and run the same command again with one of:
  --keep-mine   Keep these as they are, and install everything else.
  --replace     Replace them. The originals are first copied to ${BACKUP}/.

If you are an agent, ask the user. If nobody has changed them, they come from an older NoSlop, and --replace is the right choice.`);
  }
}

export function backUpOwnFiles(projectRoot, agents) {
  const hasOwn = agents.some((agent) => agent.conflicts().length > 0);
  if (!hasOwn) {
    return null;
  }
  const name = `${BACKUP}/${new Date().toISOString().replace(/[:.]/g, '-')}`;
  agents.forEach((agent) => agent.backUp(join(projectRoot, name)));
  return name;
}
