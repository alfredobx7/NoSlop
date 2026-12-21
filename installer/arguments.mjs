import { UsageError } from './usage-error.mjs';

export const PACKAGE_SPEC = 'github:alfredobx7/NoSlop';

export const HELP_TEXT = `Usage: npx ${PACKAGE_SPEC} <agent...> [options]

Agents: claude, codex, cursor, grok, opencode, all.
Name several with spaces or commas, for example: claude cursor

Options:
  --project <folder>    Install into this folder instead of the current one.
  --with-instructions   Also install the personal instructions, which the agent loads every session.
  --without-hooks       Do not install the hooks that stop code edits until pstack is read (Codex).
  -h, --help            Show this help.`;

function requireFolder(value, option) {
  const folder = (value ?? '').trim().replace(/"+$/, '');
  if (folder === '' || folder.startsWith('-')) {
    throw new UsageError(`${option} needs a folder after it.`);
  }
  return folder;
}

export function parseArguments(argv, currentFolder) {
  const parsed = { agents: [], project: currentFolder, withInstructions: false, withHooks: true, help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '-h' || argument === '--help') {
      parsed.help = true;
    } else if (argument === '--with-instructions') {
      parsed.withInstructions = true;
    } else if (argument === '--without-hooks') {
      parsed.withHooks = false;
    } else if (argument === '--project') {
      parsed.project = requireFolder(argv[index + 1], '--project');
      index += 1;
    } else if (argument.startsWith('--project=')) {
      parsed.project = requireFolder(argument.slice('--project='.length), '--project');
    } else if (argument.startsWith('-')) {
      throw new UsageError(`Unknown option: ${argument}`);
    } else {
      parsed.agents.push(argument);
    }
  }
  if (!parsed.help && parsed.agents.length === 0) {
    throw new UsageError('Name at least one agent.');
  }
  return parsed;
}
