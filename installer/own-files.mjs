import { createHash } from 'node:crypto';
import { copyFileSync, lstatSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { writeTextFile } from './files.mjs';
import { mergeChanges, packTexts, readTexts, readUtf8 } from './merge-changes.mjs';
import { NOT_WRITABLE, whyNotWritable } from '../skills/noslop-setup/templates/shared/checks/places.mjs';

const LIST = 'noslop-files.json';
const ORIGINALS = 'noslop-originals.json.gz';
const CAN_BE_MERGED = /\.mdc?$/;
const LEFT_ALONE = ['same', 'yours'];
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
    this.originals = readTexts(this.pathOf(ORIGINALS));
    this.files = planned.map((file) => this.withMerge({ ...file, hash: hashOf(file.content), state: this.stateOf(file) }));
  }

  pathOf(file) {
    return join(this.projectRoot, this.folder, file);
  }

  isRecorded(file) {
    return file in this.list.files;
  }

  isChanged(file) {
    const path = this.pathOf(file);
    return lstatSync(path, { throwIfNoEntry: false }) !== undefined && (whyNotWritable(this.projectRoot, path) !== null || hashOf(readFileSync(path)) !== this.list.files[file]);
  }

  forget(files) {
    files.forEach((file) => delete this.list.files[file]);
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
    if (recorded === hashOf(content)) {
      return 'yours';
    }
    return recorded === present ? 'ours' : recorded ? 'changed' : 'foreign';
  }

  withMerge(planned) {
    const { file, unit, content, state } = planned;
    if (state !== 'changed' || !CAN_BE_MERGED.test(file) || this.list.kept.includes(unit)) {
      return planned;
    }
    const original = this.originals[file];
    const mine = readUtf8(this.pathOf(file));
    const isRightOriginal = original !== undefined && hashOf(Buffer.from(original)) === this.list.files[file];
    const merged = isRightOriginal && mine !== null ? mergeChanges({ mine, original, newest: content.toString('utf8') }) : null;
    return merged === null ? planned : { ...planned, state: 'merged', merged };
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
    for (const { file, source, content, merged } of chosen.filter(({ state }) => !LEFT_ALONE.includes(state))) {
      mkdirSync(dirname(this.pathOf(file)), { recursive: true });
      if (source && merged === undefined) {
        copyFileSync(source, this.pathOf(file));
      } else {
        writeFileSync(this.pathOf(file), merged ?? content);
      }
    }
    const files = { ...this.list.files, ...Object.fromEntries(chosen.map(({ file, hash }) => [file, hash])) };
    const planned = new Set(this.files.map(({ unit }) => unit));
    const remembered = [...kept, ...this.list.kept.filter((unit) => !planned.has(unit))];
    if (whyNotWritable(this.projectRoot, this.pathOf(LIST)) === null) {
      writeTextFile(this.pathOf(LIST), `${JSON.stringify({ about: 'What NoSlop installed here, so an update never overwrites your own files.', kept: remembered, files }, null, 2)}\n`);
    }
    this.saveOriginals(chosen);
    return { kept, merged: chosen.filter(({ state }) => state === 'merged').map(({ file }) => file) };
  }

  saveOriginals(chosen) {
    const texts = { ...this.originals, ...Object.fromEntries(chosen.filter(({ file }) => CAN_BE_MERGED.test(file)).map(({ file, content }) => [file, content.toString('utf8')])) };
    const isNew = JSON.stringify(texts) !== JSON.stringify(this.originals);
    if (isNew && whyNotWritable(this.projectRoot, this.pathOf(ORIGINALS)) === null) {
      writeFileSync(this.pathOf(ORIGINALS), packTexts(texts));
    }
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
  --replace     Replace them, after copying the originals to ${BACKUP}/. Changes that can be merged stay.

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
