/**
 * Delegated subagents carry origin === 'subagent' and a positive
 * delegationDepth in their session header. A user fork or rewind can have a
 * parentSession too, so parentSession alone must not decide this.
 */
export function isSubagentSession(session) {
  const header = session?.header
  if (!header) return false
  if (header.origin === 'subagent') return true
  return typeof header.delegationDepth === 'number' && header.delegationDepth > 0
}

/** injectSubagents=false removes the snapshot from subagent prompts only. */
export function shouldInjectSnapshot(session, injectSubagents) {
  return injectSubagents !== false || !isSubagentSession(session)
}
