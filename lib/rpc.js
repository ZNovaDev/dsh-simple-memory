import { MemoryError } from './store.js'

/** Shared path of the owner-only Client↔Host channel used by the memory view. */
export const MEMORY_FILES_RPC_CHANNEL = '/dsh-simple-memory'
export const MEMORY_FILES_RPC_READ = 'read'
export const MEMORY_FILES_RPC_WRITE = 'write'
export const MEMORY_FILES_RPC_ADD = 'add'
export const MEMORY_FILES_RPC_REPLACE = 'replace'
export const MEMORY_FILES_RPC_REMOVE = 'remove'
export const MEMORY_FILES_RPC_PREFIX = 'dsh-simple-memory/'

const FILES = new Set(['USER.md', 'MEMORY.md'])
const ENDPOINTS = new Set([
  MEMORY_FILES_RPC_READ,
  MEMORY_FILES_RPC_WRITE,
  MEMORY_FILES_RPC_ADD,
  MEMORY_FILES_RPC_REPLACE,
  MEMORY_FILES_RPC_REMOVE,
])

function rpcError(code, message, details = {}) {
  return { ok: false, error: { code: `${MEMORY_FILES_RPC_PREFIX}${code}`, message, details } }
}

/**
 * Build the Host half of the memory-file RPC. The channel is wired through
 * DSH's connection service by index.js; this factory stays free of framework
 * imports so tests can exercise payload validation and error mapping directly.
 *
 * Payloads never carry a path: the only accepted names are the two enum values,
 * and the repository always resolves them under the plugin's configured dir.
 */
export function createMemoryFilesRpcHandler({ getRepository }) {
  return async (endpoint, payload, _signal, peer) => {
    if (peer?.principal?.kind !== 'owner') return rpcError('forbidden', 'Only the local owner can read or edit memory files.')
    if (!ENDPOINTS.has(endpoint)) {
      return rpcError('bad-request', `Unknown endpoint ${JSON.stringify(String(endpoint))}.`)
    }
    if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) return rpcError('bad-request', 'Expected an object payload.')
    if (typeof payload.file !== 'string' || !FILES.has(payload.file)) {
      return rpcError('INVALID_FILE', 'file must be USER.md or MEMORY.md.')
    }

    try {
      if (typeof getRepository !== 'function') throw new Error('memory repository is not ready')
      const repository = getRepository()
      if (endpoint === MEMORY_FILES_RPC_READ) {
        return { ok: true, value: await repository.readMemoryFile(payload.file) }
      }
      if (endpoint === MEMORY_FILES_RPC_WRITE) {
        if (typeof payload.text !== 'string') return rpcError('bad-request', 'text must be a string.')
        if (payload.baseRevision !== null && typeof payload.baseRevision !== 'string') {
          return rpcError('bad-request', 'baseRevision must be a string or null.')
        }
        return {
          ok: true,
          value: await repository.saveMemoryText(payload.file, payload.text, { baseRevision: payload.baseRevision }),
        }
      }
      if (endpoint === MEMORY_FILES_RPC_ADD) {
        if (typeof payload.content !== 'string') return rpcError('bad-request', 'content must be a string.')
        const added = await repository.add(payload.file, payload.content)
        return {
          ok: true,
          value: { action: 'add', entryId: added.id, state: await repository.readMemoryFile(payload.file) },
        }
      }
      if (endpoint === MEMORY_FILES_RPC_REPLACE) {
        if (typeof payload.id !== 'string') return rpcError('bad-request', 'id must be a string.')
        if (typeof payload.content !== 'string') return rpcError('bad-request', 'content must be a string.')
        if (typeof payload.expectedBody !== 'string') return rpcError('bad-request', 'expectedBody must be a string.')
        const replaced = await repository.replace(payload.file, payload.id, payload.content, {
          expectedBody: payload.expectedBody,
        })
        return {
          ok: true,
          value: { action: 'replace', entryId: replaced.id, state: await repository.readMemoryFile(payload.file) },
        }
      }
      if (endpoint === MEMORY_FILES_RPC_REMOVE) {
        if (typeof payload.id !== 'string') return rpcError('bad-request', 'id must be a string.')
        const removed = await repository.remove(payload.file, payload.id)
        return {
          ok: true,
          value: { action: 'remove', entryId: removed.id, state: await repository.readMemoryFile(payload.file) },
        }
      }
      return rpcError('bad-request', `Unknown endpoint ${JSON.stringify(String(endpoint))}.`)
    } catch (error) {
      if (error instanceof MemoryError) {
        const details = error.invalid === undefined ? {} : { invalid: error.invalid }
        return rpcError(error.code, error.message, details)
      }
      return rpcError('internal', error instanceof Error ? error.message : String(error))
    }
  }
}
