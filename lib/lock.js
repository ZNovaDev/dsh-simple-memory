import { randomBytes } from 'node:crypto'
import { mkdir, open, readFile, rename, stat, unlink } from 'node:fs/promises'
import path from 'node:path'

export const LOCK_FILE_NAME = '.dsh-simple-memory.lock'

const DEFAULT_TIMEOUT_MS = 5000
const DEFAULT_STALE_MS = 15000
const DEFAULT_RETRY_MS = 15
const RENAME_RETRY_DELAYS_MS = [15, 30, 60]
const TRANSIENT_RENAME_ERRORS = new Set(['EPERM', 'EBUSY', 'EACCES'])
const queues = new Map()

export class MemoryLockError extends Error {
  constructor(message) {
    super(message)
    this.name = 'MemoryLockError'
    this.code = 'MEMORY_LOCK_TIMEOUT'
  }
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function queueKey(dir) {
  const resolved = path.resolve(dir)
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved
}

function enqueue(dir, task) {
  const key = queueKey(dir)
  const previous = queues.get(key) ?? Promise.resolve()
  const run = previous.then(task)
  const tail = run.then(() => undefined, () => undefined)
  queues.set(key, tail)
  tail.then(() => {
    if (queues.get(key) === tail) queues.delete(key)
  })
  return run
}

/**
 * Serialize work for one memory directory: an in-process queue first, then an
 * exclusive lock file so separate DSH processes also exclude each other.
 *
 * Pure Node fs locking has a theoretical microsecond TOCTOU window when
 * multiple processes simultaneously detect and unlink an expired lock; normal
 * writes finish well within staleMs, keeping stale takeover a crash-only path.
 */
export function withDirectoryLock(dir, fn, options = {}) {
  const resolvedDir = path.resolve(dir)
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const staleMs = options.staleMs ?? DEFAULT_STALE_MS
  const retryDelayMs = options.retryDelayMs ?? DEFAULT_RETRY_MS

  return enqueue(resolvedDir, async () => {
    // Create the memory directory before touching the lock path; the first add
    // must work even when neither the directory nor the target file exists.
    await mkdir(resolvedDir, { recursive: true })
    const lockPath = path.join(resolvedDir, LOCK_FILE_NAME)
    const token = randomBytes(12).toString('hex')
    const deadline = Date.now() + timeoutMs

    for (;;) {
      let handle
      try {
        handle = await open(lockPath, 'wx')
      } catch (error) {
        if (error?.code !== 'EEXIST') throw error
        let info
        try {
          info = await stat(lockPath)
        } catch (statError) {
          if (statError?.code === 'ENOENT') continue
          throw statError
        }
        if (Date.now() - info.mtimeMs > staleMs) {
          try {
            await unlink(lockPath)
          } catch (unlinkError) {
            if (unlinkError?.code !== 'ENOENT') throw unlinkError
          }
          continue
        }
        if (Date.now() >= deadline) {
          throw new MemoryLockError(`记忆目录正忙：等待 ${timeoutMs}ms 后仍未获得锁（${lockPath}）`)
        }
        await delay(retryDelayMs + Math.floor(Math.random() * retryDelayMs))
        continue
      }

      try {
        await handle.writeFile(JSON.stringify({ pid: process.pid, token, at: Date.now() }), 'utf8')
        await handle.sync()
        await handle.close()
      } catch (error) {
        await handle.close().catch(() => {})
        await unlink(lockPath).catch(() => {})
        throw error
      }
      break
    }

    try {
      return await fn()
    } finally {
      // Never mask the original error; a failed release is recoverable through
      // the stale-lock takeover path.
      await releaseLock(lockPath, token).catch(() => {})
    }
  })
}

async function releaseLock(lockPath, token) {
  let text
  try {
    text = await readFile(lockPath, 'utf8')
  } catch (error) {
    if (error?.code === 'ENOENT') return
    throw error
  }
  let owner
  try {
    owner = JSON.parse(text)
  } catch {
    return
  }
  if (owner?.token !== token) return
  try {
    await unlink(lockPath)
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error
  }
}

/** Temp file in the target directory, fsync, then rename over the target. */
export async function atomicWriteFile(filePath, content, { rename: renameFn = rename } = {}) {
  const dir = path.dirname(filePath)
  await mkdir(dir, { recursive: true })
  const tempPath = path.join(dir, `.${path.basename(filePath)}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`)
  let handle
  let renamed = false
  try {
    handle = await open(tempPath, 'wx', 0o600)
    await handle.writeFile(content, 'utf8')
    await handle.sync()
    await handle.close()
    handle = undefined
    for (let attempt = 0; ; attempt++) {
      try {
        await renameFn(tempPath, filePath)
        break
      } catch (error) {
        if (!TRANSIENT_RENAME_ERRORS.has(error?.code) || attempt >= RENAME_RETRY_DELAYS_MS.length) {
          throw error
        }
        await delay(RENAME_RETRY_DELAYS_MS[attempt])
      }
    }
    renamed = true
  } finally {
    if (handle) await handle.close().catch(() => {})
    if (!renamed) await unlink(tempPath).catch(() => {})
  }
}
