import { MEMORY_FILES, SNAPSHOT_DISCLAIMER, formatEntry, parseEntries, stripBom } from './store.js'

export const DEFAULT_IDLE_TTL_MS = 24 * 60 * 60 * 1000

/** Render the prompt section text from the two memory files' contents. */
export function renderMemorySnapshot(texts = {}) {
  const parts = []
  for (const file of MEMORY_FILES) {
    const { entries } = parseEntries(stripBom(typeof texts?.[file] === 'string' ? texts[file] : ''))
    if (entries.length === 0) continue
    parts.push(`### ${file}\n${entries.map(formatEntry).join('\n')}`)
  }
  if (parts.length === 0) return ''
  return `${SNAPSHOT_DISCLAIMER}\n\n## 记忆\n${parts.join('\n\n')}`
}

/**
 * Cache the rendered section text per sessionId. The first assembly of a
 * session takes the snapshot and active sessions keep returning that same
 * string. Entries idle longer than idleTtlMs are pruned lazily when any
 * session next reads the cache; a returning idle session is rebuilt from disk.
 */
export function createSnapshotCache(readTexts, { onError, idleTtlMs = DEFAULT_IDLE_TTL_MS, now = Date.now } = {}) {
  const cache = new Map()
  const pruneExpired = at => {
    for (const [sessionId, entry] of cache) {
      if (at - entry.lastAccessAt > idleTtlMs) cache.delete(sessionId)
    }
  }
  return {
    get(sessionId) {
      if (typeof sessionId !== 'string' || sessionId === '') return ''
      const at = now()
      pruneExpired(at)
      const cached = cache.get(sessionId)
      if (cached !== undefined) {
        cached.lastAccessAt = at
        return cached.text
      }
      let text
      try {
        text = renderMemorySnapshot(readTexts() ?? {})
      } catch (error) {
        if (typeof onError === 'function') onError(error)
        return ''
      }
      cache.set(sessionId, { text, lastAccessAt: at })
      return text
    },
    clear() {
      cache.clear()
    },
    size() {
      return cache.size
    },
  }
}
