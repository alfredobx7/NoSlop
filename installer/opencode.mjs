import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { writeTextFile } from './files.mjs';
import { NOT_WRITABLE, whyNotWritable } from '../skills/noslop-setup/templates/shared/checks/places.mjs';

const FRONTMATTER = /^---\n(?<header>[\s\S]*?)\n---(?:\n(?<body>[\s\S]*))?$/;
const ONE_LINE_DESCRIPTION = /^description:[ \t]+[^\s>|].*$/m;
const BYTE_ORDER_MARK = /^\uFEFF/;

export function convertToOpenCodeSubagent(text, fileName) {
  const match = FRONTMATTER.exec(text.replace(/\r\n/g, '\n'));
  const description = match?.groups.header.match(ONE_LINE_DESCRIPTION)?.[0];
  if (!description) {
    throw new Error(`Subagent ${fileName} needs a frontmatter block with a one-line description. Nothing was installed for this agent.`);
  }
  return `---\n${description}\nmode: subagent\n---\n${match.groups.body ?? ''}`;
}

export function readOpenCodeSubagents(sourceFolder) {
  return readdirSync(sourceFolder, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
    .map((entry) => ({
      fileName: entry.name,
      text: convertToOpenCodeSubagent(readFileSync(join(sourceFolder, entry.name), 'utf8'), entry.name),
    }));
}

function readInstructionsListing(configPath, instructionsReference) {
  try {
    const config = JSON.parse(readFileSync(configPath, 'utf8').replace(BYTE_ORDER_MARK, ''));
    const listed = Array.isArray(config.instructions) && config.instructions.includes(instructionsReference);
    return listed ? 'listed' : 'missing';
  } catch {
    return 'unreadable';
  }
}

function createConfig(projectRoot, agentRoot, configName, instructionsReference) {
  const problem = whyNotWritable(projectRoot, join(agentRoot, configName));
  if (problem) {
    return `${configName} NOT changed${NOT_WRITABLE[problem]}: add "${instructionsReference}" to its "instructions" list yourself`;
  }
  const config = { $schema: 'https://opencode.ai/config.json', instructions: [instructionsReference] };
  writeTextFile(join(agentRoot, configName), `${JSON.stringify(config, null, 2)}\n`);
  return `${configName} created`;
}

export function registerInstructionsInConfig(projectRoot, agentRoot, configFiles, instructionsReference) {
  const existingConfig = configFiles
    .map((configName) => join(agentRoot, configName))
    .find((configPath) => existsSync(configPath));
  if (!existingConfig) {
    return createConfig(projectRoot, agentRoot, configFiles[0], instructionsReference);
  }
  const configName = basename(existingConfig);
  const listing = readInstructionsListing(existingConfig, instructionsReference);
  if (listing === 'listed') {
    return `${configName} already up to date`;
  }
  if (listing === 'unreadable') {
    return `${configName} NOT changed and could not be read (comments?): check that its "instructions" list has "${instructionsReference}"`;
  }
  return `${configName} NOT changed: add "${instructionsReference}" to its "instructions" list yourself`;
}
