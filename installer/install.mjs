import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HELP_TEXT, parseArguments } from './arguments.mjs';
import { installHooks } from './agent-hooks.mjs';
import { appendLineIfMissing, copyFolderContents, writeTextFile } from './files.mjs';
import { readOpenCodeSubagents, registerInstructionsInConfig } from './opencode.mjs';
import { resolveProjectRoot } from './project.mjs';
import { loadTarget, resolveAgentNames } from './targets.mjs';

function installSubagents(repositoryRoot, target, agentRoot) {
  const source = join(repositoryRoot, 'agents');
  const destination = join(agentRoot, 'agents');
  if (target.subagentFormat !== 'opencode') {
    copyFolderContents(source, destination);
    return;
  }
  for (const subagent of readOpenCodeSubagents(source)) {
    writeTextFile(join(destination, subagent.fileName), subagent.text);
  }
}

function installInstructions(repositoryRoot, target, projectRoot, agentRoot) {
  const instructions = readFileSync(join(repositoryRoot, 'instructions', 'personal-instructions.md'), 'utf8');
  writeTextFile(join(agentRoot, target.instructionsPath), (target.instructionsHeader ?? '') + instructions);
  const notes = ['personal instructions installed'];
  if (target.agentsMdLine) {
    const added = appendLineIfMissing(join(projectRoot, 'AGENTS.md'), target.agentsMdLine);
    notes.push(added ? 'AGENTS.md updated' : 'AGENTS.md already up to date');
  }
  if (target.configFiles) {
    const reference = `${target.folder}/${target.instructionsPath}`;
    notes.push(registerInstructionsInConfig(agentRoot, target.configFiles, reference));
  }
  return notes;
}

export function installAgent({ repositoryRoot, projectRoot, agentName, withInstructions, withHooks = true }) {
  const target = loadTarget(repositoryRoot, agentName);
  const agentRoot = join(projectRoot, target.folder);
  installSubagents(repositoryRoot, target, agentRoot);
  copyFolderContents(join(repositoryRoot, 'skills'), join(agentRoot, 'skills'));
  copyFolderContents(join(repositoryRoot, 'docs'), join(agentRoot, 'docs'));
  const notes = withInstructions ? installInstructions(repositoryRoot, target, projectRoot, agentRoot) : [];
  if (withHooks && target.hooks) {
    notes.push(installHooks({ repositoryRoot, target, projectRoot, agentRoot }));
  }
  return [`${target.displayName.padEnd(12)} -> ${agentRoot}`, ...notes].join(', ');
}

export function runInstaller({ argv, currentFolder, repositoryRoot, log }) {
  const options = parseArguments(argv, currentFolder);
  if (options.help) {
    log(HELP_TEXT);
    return;
  }
  const agentNames = resolveAgentNames(options.agents);
  const projectRoot = resolveProjectRoot(currentFolder, options.project);
  log(`Installing into ${projectRoot}`);
  for (const agentName of agentNames) {
    log(installAgent({ repositoryRoot, projectRoot, agentName, withInstructions: options.withInstructions, withHooks: options.withHooks }));
  }
  log('Done. Start a new agent session in the project to load the changes.');
}
