import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gateFiles } from './agent-hooks.mjs';
import { readOpenCodeSubagents } from './opencode.mjs';

const SKILL_FOLDER = /^skills\/[^/]+(?=\/)/;

function filesIn(folder, name) {
  return readdirSync(join(folder, name), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath ?? entry.path, entry.name))
    .map((source) => ({ file: relative(folder, source).replaceAll('\\', '/'), source }));
}

function subagentFiles(repositoryRoot, target) {
  return target.subagentFormat === 'opencode'
    ? readOpenCodeSubagents(join(repositoryRoot, 'agents')).map(({ fileName, text }) => ({ file: `agents/${fileName}`, text }))
    : filesIn(repositoryRoot, 'agents');
}

function instructionFile(repositoryRoot, target) {
  const text = readFileSync(join(repositoryRoot, 'instructions', 'personal-instructions.md'), 'utf8');
  return { file: target.instructionsPath, text: (target.instructionsHeader ?? '') + text };
}

export function plannedFiles({ repositoryRoot, target, withInstructions, withGate }) {
  const files = [
    ...filesIn(repositoryRoot, 'skills').map((planned) => ({ ...planned, unit: SKILL_FOLDER.exec(planned.file)?.[0] })),
    ...subagentFiles(repositoryRoot, target),
    ...filesIn(repositoryRoot, 'docs'),
    ...(withInstructions ? [instructionFile(repositoryRoot, target)] : []),
    ...(withGate ? gateFiles(repositoryRoot, target) : []),
  ];
  return files.map((planned) => ({ ...planned, unit: planned.unit ?? planned.file, content: planned.source ? readFileSync(planned.source) : Buffer.from(planned.text) }));
}
