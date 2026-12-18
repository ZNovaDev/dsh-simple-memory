import { homedir } from 'node:os'
import path from 'node:path'
import { MemoryRepository } from './store.js'
import { createSnapshotCache } from './snapshot.js'

export const FIELD_NAMES = Object.freeze([
  'dir',
  'userLimit',
  'memoryLimit',
  'allowSubagentWrites',
  'injectSubagents',
])

export function expandHome(value) {
  if (value === '~') return homedir()
  if (value.startsWith('~/') || value.startsWith('~\\')) return path.join(homedir(), value.slice(2))
  return path.resolve(value)
}

export function resolveSettings(config) {
  const rawDir = config?.dir ?? '~/.dsh/memories'
  if (typeof rawDir !== 'string' || rawDir.trim() === '') {
    throw new Error('dsh-simple-memory: dir 必须是非空字符串')
  }
  const dir = expandHome(rawDir.trim())
  const userLimit = config?.userLimit ?? 1375
  const memoryLimit = config?.memoryLimit ?? 2200
  const allowSubagentWrites = config?.allowSubagentWrites ?? false
  const injectSubagents = config?.injectSubagents ?? true
  if (!Number.isInteger(userLimit) || userLimit < 1) {
    throw new Error('dsh-simple-memory: userLimit 必须是正整数')
  }
  if (!Number.isInteger(memoryLimit) || memoryLimit < 1) {
    throw new Error('dsh-simple-memory: memoryLimit 必须是正整数')
  }
  if (typeof allowSubagentWrites !== 'boolean') {
    throw new Error('dsh-simple-memory: allowSubagentWrites 必须是布尔值')
  }
  if (typeof injectSubagents !== 'boolean') {
    throw new Error('dsh-simple-memory: injectSubagents 必须是布尔值')
  }
  return { dir, userLimit, memoryLimit, allowSubagentWrites, injectSubagents }
}

export function readField(config, key, fallback) {
  const field = config?.[key]
  if (field !== null && typeof field === 'object' && typeof field.get === 'function') {
    const value = field.get()
    return value === undefined ? fallback : value
  }
  return field === undefined ? fallback : field
}

export function readSettings(config) {
  return resolveSettings({
    dir: readField(config, 'dir', '~/.dsh/memories'),
    userLimit: readField(config, 'userLimit', 1375),
    memoryLimit: readField(config, 'memoryLimit', 2200),
    allowSubagentWrites: readField(config, 'allowSubagentWrites', false),
    injectSubagents: readField(config, 'injectSubagents', true),
  })
}

/**
 * Manage the active repository and session snapshot cache, keeping the last
 * valid runtime if volatile config temporarily holds an invalid value.
 */
export function createRuntimeManager({
  readConfig,
  createRepository = settings => new MemoryRepository(settings),
  createCache = (readAll, options) => createSnapshotCache(readAll, options),
  onWarn,
} = {}) {
  let runtime
  let lastWarnMessage

  function runtimeFor(settings) {
    const signature = JSON.stringify(settings)
    if (runtime && runtime.signature === signature) return runtime
    if (runtime) runtime.snapshots.clear()
    const repository = createRepository(settings)
    runtime = {
      signature,
      settings,
      repository,
      snapshots: createCache(() => repository.readAllSync(), {
        onError(error) {
          onWarn?.(`dsh-simple-memory: 读取记忆失败：${error instanceof Error ? error.message : String(error)}`)
        },
      }),
    }
    return runtime
  }

  function current() {
    let settings
    try {
      settings = readSettings(typeof readConfig === 'function' ? readConfig() : readConfig)
    } catch (error) {
      if (!runtime) throw error
      const message = error instanceof Error ? error.message : String(error)
      if (message !== lastWarnMessage) {
        lastWarnMessage = message
        onWarn?.(`dsh-simple-memory: 保留上一份配置：${message}`)
      }
      return runtime
    }
    lastWarnMessage = undefined
    return runtimeFor(settings)
  }

  function clear() {
    if (runtime) {
      runtime.snapshots.clear()
      runtime = undefined
    }
    lastWarnMessage = undefined
  }

  return { current, clear }
}
