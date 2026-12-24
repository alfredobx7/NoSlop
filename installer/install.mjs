import { join } from 'node:path';
import { HELP_TEXT, parseArguments } from './arguments.mjs';
import { appendLineIfMissing } from './files.mjs';
import { registerInstructionsInConfig } from './opencode.mjs';
import { removeOldGate } from './old-gate.mjs';
import { AgentFiles, backUpOwnFiles, stopAtConflicts } from './own-files.mjs';
import { NOT_WRITABLE, whyNotWritable } from '../skills/noslop-setup/templates/shared/checks/places.mjs';
import { plannedFiles } from './planned-files.mjs';
import { resolveProjectRoot } from './project.mjs';
import { loadTarget, resolveAgentNames } from './targets.mjs';

function addToAgentsMd(projectRoot, line) {
  const path = join(projectRoot, 'AGENTS.md');
  const problem = whyNotWritable(projectRoot, path);
  if (problem) {
    return `AGENTS.md NOT changed${NOT_WRITABLE[problem]}: add this line yourself: ${line}`;
  }
  return appendLineIfMissing(path, line) ? 'AGENTS.md updated' : 'AGENTS.md already up to date';
}

function registerInstructions(target, projectRoot) {
  const notes = ['personal instructions installed'];
  if (target.agentsMdLine) {
    notes.push(addToAgentsMd(projectRoot, target.agentsMdLine));
  }
  if (target.configFiles) {
    const reference = `${target.folder}/${target.instructionsPath}`;
    notes.push(registerInstructionsInConfig(projectRoot, join(projectRoot, target.folder), target.configFiles, reference));
  }
  return notes;
}

function planAgent({ repositoryRoot, projectRoot, agentName, withInstructions }) {
  const target = loadTarget(repositoryRoot, agentName);
  const agentFiles = new AgentFiles(projectRoot, target.folder, plannedFiles({ repositoryRoot, target, withInstructions }));
  return { target, agentFiles };
}

function installAgent({ target, agentFiles }, { projectRoot, withInstructions, replace }) {
  const gateNotes = removeOldGate(projectRoot, agentFiles);
  const { kept, merged } = agentFiles.write(replace);
  const inAgentFolder = (names) => names.map((name) => `${target.folder}/${name}`).join(', ');
  const notes = [
    ...(withInstructions && !kept.includes(target.instructionsPath) ? registerInstructions(target, projectRoot) : []),
    ...gateNotes,
    ...(merged.length > 0 ? [`merged with your changes: ${inAgentFolder(merged)}`] : []),
    ...(kept.length > 0 ? [`kept yours: ${inAgentFolder(kept)}`] : []),
  ];
  return [`${target.displayName.padEnd(12)} -> ${join(projectRoot, target.folder)}`, ...notes].join(', ');
}

export function runInstaller({ argv, currentFolder, repositoryRoot, log }) {
  const options = parseArguments(argv, currentFolder);
  if (options.help) {
    log(HELP_TEXT);
    return;
  }
  const agentNames = resolveAgentNames(options.agents);
  const projectRoot = resolveProjectRoot(currentFolder, options.project);
  const context = { ...options, repositoryRoot, projectRoot };
  const agents = agentNames.map((agentName) => planAgent({ ...context, agentName }));
  const agentFiles = agents.map((agent) => agent.agentFiles);
  stopAtConflicts(projectRoot, agentFiles, options);
  log(`Installing into ${projectRoot}`);
  const backup = options.replace ? backUpOwnFiles(projectRoot, agentFiles) : null;
  if (backup) {
    log(`Your own versions were copied to ${backup}`);
  }
  for (const agent of agents) {
    log(installAgent(agent, context));
  }
  log('Done. Start a new agent session in the project to load the changes.');
}
