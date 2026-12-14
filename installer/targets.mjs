import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { UsageError } from './usage-error.mjs';

export const AGENT_NAMES = ['claude', 'codex', 'cursor', 'grok', 'opencode'];
const EVERY_AGENT = 'all';

export function resolveAgentNames(requested) {
  const names = requested
    .flatMap((value) => value.split(','))
    .map((name) => name.trim().toLowerCase())
    .filter((name) => name.length > 0);
  if (names.length === 0) {
    throw new UsageError('Name at least one agent.');
  }
  const unknown = names.filter((name) => name !== EVERY_AGENT && !AGENT_NAMES.includes(name));
  if (unknown.length > 0) {
    throw new UsageError(`Unknown agent: ${unknown.join(', ')}. Use one or more of: ${AGENT_NAMES.join(', ')}, ${EVERY_AGENT}.`);
  }
  if (names.includes(EVERY_AGENT)) {
    return [...AGENT_NAMES];
  }
  return [...new Set(names)];
}

export function loadTarget(repositoryRoot, agentName) {
  return JSON.parse(readFileSync(join(repositoryRoot, agentName, 'target.json'), 'utf8'));
}
