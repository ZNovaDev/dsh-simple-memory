import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {
  MEMORY_FILES_RPC_CHANNEL,
  MEMORY_FILES_RPC_PREFIX,
  MEMORY_FILES_RPC_READ,
  MEMORY_FILES_RPC_WRITE,
  MEMORY_FILES_RPC_ADD,
  MEMORY_FILES_RPC_REPLACE,
  MEMORY_FILES_RPC_REMOVE,
  createMemoryFilesRpcHandler,
} from '../lib/rpc.js'
import { MemoryError, MemoryRepository } from '../lib/store.js'

const owner = { principal: { kind: 'owner' } }

function fakeRepo(overrides = {}) {
  const calls = []
  return {
    calls,
    readMemoryFile: async file => {
      calls.push(['read', file])
      return overrides.read ? overrides.read(file) : { file, text: '', used: 0, limit: 1375, invalid: [], revision: null }
    },
    saveMemoryText: async (file, text, options) => {
      calls.push(['write', file, text, options])
      return overrides.write ? overrides.write(file, text, options) : { file, saved: true, exists: true, used: 0, limit: 1375, revision: 'next' }
    },
  }
}

test('memory files RPC channel constant is a shared absolute path', () => {
  assert.equal(MEMORY_FILES_RPC_CHANNEL, '/dsh-simple-memory')
  assert.equal(MEMORY_FILES_RPC_PREFIX, 'dsh-simple-memory/')
})

test('memory files RPC is owner-only and never calls the repository for other callers', async () => {
  const repo = fakeRepo()
  const handler = createMemoryFilesRpcHandler({ getRepository: () => repo })
  for (const peer of [undefined, null, { principal: { kind: 'guest' } }, { principal: {} }]) {
    const result = await handler(MEMORY_FILES_RPC_READ, { file: 'USER.md' }, undefined, peer)
    assert.equal(result.ok, false)
    assert.equal(result.error.code, 'dsh-simple-memory/forbidden')
    assert.match(result.error.message, /owner/i)
  }
  assert.equal(repo.calls.length, 0)
})

test('memory files RPC read validates the endpoint and file enum, then returns the repository value', async () => {
  const repo = fakeRepo({ read: file => ({ file, directory: '/tmp/mem', exists: true, text: '- [a1b2] (2026-12-17) 你好\n', used: 2, limit: 1375, invalid: [], revision: 'rev1' }) })
  const handler = createMemoryFilesRpcHandler({ getRepository: () => repo })
  const good = await handler(MEMORY_FILES_RPC_READ, { file: 'USER.md', ignored: 'ok' }, undefined, owner)
  assert.equal(good.ok, true)
  assert.equal(good.value.file, 'USER.md')
  assert.equal(good.value.text, '- [a1b2] (2026-12-17) 你好\n')
  assert.equal(good.value.revision, 'rev1')
  assert.deepEqual(repo.calls, [['read', 'USER.md']])

  for (const [endpoint, payload, code] of [
    ['delete', { file: 'USER.md' }, 'bad-request'],
    [MEMORY_FILES_RPC_READ, null, 'bad-request'],
    [MEMORY_FILES_RPC_READ, [], 'bad-request'],
    [MEMORY_FILES_RPC_READ, { file: 'MEMORY.txt' }, 'INVALID_FILE'],
    [MEMORY_FILES_RPC_READ, { file: '../USER.md' }, 'INVALID_FILE'],
    [MEMORY_FILES_RPC_READ, { file: 'C:\\secret\\USER.md' }, 'INVALID_FILE'],
    [MEMORY_FILES_RPC_READ, { file: 7 }, 'INVALID_FILE'],
  ]) {
    const result = await handler(endpoint, payload, undefined, owner)
    assert.equal(result.ok, false, JSON.stringify({ endpoint, payload }))
    assert.equal(result.error.code, `dsh-simple-memory/${code}`, JSON.stringify({ endpoint, payload }))
  }
  assert.equal(repo.calls.length, 1)
})

test('memory files RPC write forwards only the enum file, text and baseRevision', async () => {
  const repo = fakeRepo()
  const handler = createMemoryFilesRpcHandler({ getRepository: () => repo })
  const text = '- [a1b2] (2026-12-17) 改写\n'
  const good = await handler(MEMORY_FILES_RPC_WRITE, { file: 'MEMORY.md', text, baseRevision: 'rev-old', path: 'C:\\elsewhere' }, undefined, owner)
  assert.equal(good.ok, true)
  assert.deepEqual(good.value, { file: 'MEMORY.md', saved: true, exists: true, used: 0, limit: 1375, revision: 'next' })
  assert.deepEqual(repo.calls, [['write', 'MEMORY.md', text, { baseRevision: 'rev-old' }]])

  for (const payload of [
    { file: 'MEMORY.md', text: 7, baseRevision: null },
    { file: 'MEMORY.md', text, baseRevision: 7 },
    { file: 'MEMORY.md', text },
    { file: 'MEMORY.md', text, baseRevision: undefined },
  ]) {
    const result = await handler(MEMORY_FILES_RPC_WRITE, payload, undefined, owner)
    assert.equal(result.ok, false, JSON.stringify(payload))
    assert.equal(result.error.code, 'dsh-simple-memory/bad-request')
  }
  assert.equal(repo.calls.length, 1)
})

test('memory files RPC maps MemoryError codes/details and hides unexpected internal errors behind a failure value', async () => {
  const errors = {
    invalid: new MemoryError('USER.md 第 2 行格式无效：坏行。写入未发生。', 'INVALID_MEMORY_TEXT', { invalid: [{ line: 2, reason: '坏行' }] }),
    conflict: new MemoryError('USER.md 已被其它会话或工具修改。', 'CONFLICT', { currentRevision: 'rev2' }),
  }
  let mode = 'invalid'
  const handler = createMemoryFilesRpcHandler({
    getRepository: () => fakeRepo({ write: async () => { throw errors[mode] } }),
  })
  const invalid = await handler(MEMORY_FILES_RPC_WRITE, { file: 'USER.md', text: 'bad', baseRevision: 'rev1' }, undefined, owner)
  assert.equal(invalid.ok, false)
  assert.equal(invalid.error.code, 'dsh-simple-memory/INVALID_MEMORY_TEXT')
  assert.equal(invalid.error.message, errors.invalid.message)
  assert.deepEqual(invalid.error.details, { invalid: [{ line: 2, reason: '坏行' }] })

  mode = 'conflict'
  const conflict = await handler(MEMORY_FILES_RPC_WRITE, { file: 'USER.md', text: 'x', baseRevision: 'rev1' }, undefined, owner)
  assert.equal(conflict.ok, false)
  assert.equal(conflict.error.code, 'dsh-simple-memory/CONFLICT')
  assert.deepEqual(conflict.error.details, {})

  const unexpected = createMemoryFilesRpcHandler({ getRepository: () => { throw new Error('boom') } })
  const internal = await unexpected(MEMORY_FILES_RPC_READ, { file: 'USER.md' }, undefined, owner)
  assert.deepEqual(internal, { ok: false, error: { code: 'dsh-simple-memory/internal', message: 'boom', details: {} } })
})

test('memory files RPC works end-to-end against a real repository in a temp directory', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'dsh-simple-memory-rpc-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const repo = new MemoryRepository({ dir, userLimit: 50 })
  const handler = createMemoryFilesRpcHandler({ getRepository: () => repo })
  const empty = await handler(MEMORY_FILES_RPC_READ, { file: 'MEMORY.md' }, undefined, owner)
  assert.equal(empty.ok, true)
  assert.equal(empty.value.exists, false)
  assert.equal(empty.value.revision, null)

  const text = '- [a1b2] (2026-12-17) 从界面写入\n'
  const saved = await handler(MEMORY_FILES_RPC_WRITE, { file: 'MEMORY.md', text, baseRevision: null }, undefined, owner)
  assert.equal(saved.ok, true)
  assert.equal(saved.value.saved, true)
  assert.equal(saved.value.used, 5)
  assert.equal(await readFile(path.join(dir, 'MEMORY.md'), 'utf8'), text)

  const read = await handler(MEMORY_FILES_RPC_READ, { file: 'MEMORY.md' }, undefined, owner)
  assert.equal(read.value.text, text)
  assert.equal(read.value.revision, saved.value.revision)

  // A stale editor revision from before another write is refused by the real store.
  await writeFile(path.join(dir, 'MEMORY.md'), `${text}- [b222] (2026-12-17) 外部追加\n`, 'utf8')
  const conflict = await handler(MEMORY_FILES_RPC_WRITE, { file: 'MEMORY.md', text: '- [a1b2] (2026-12-17) 旧草稿\n', baseRevision: read.value.revision }, undefined, owner)
  assert.equal(conflict.ok, false)
  assert.equal(conflict.error.code, 'dsh-simple-memory/CONFLICT')
  assert.match(await readFile(path.join(dir, 'MEMORY.md'), 'utf8'), /外部追加/)
})

test('memory files RPC add and remove reuse repository rules and return fresh file state', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'dsh-simple-memory-rpc-entry-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const repo = new MemoryRepository({ dir, userLimit: 20, newId: () => 'z9x8', now: () => new Date(2026, 11, 17) })
  const handler = createMemoryFilesRpcHandler({ getRepository: () => repo })

  const added = await handler(MEMORY_FILES_RPC_ADD, { file: 'USER.md', content: '  新偏好  ' }, undefined, owner)
  assert.equal(added.ok, true)
  assert.equal(added.value.action, 'add')
  assert.equal(added.value.entryId, 'z9x8')
  assert.equal(added.value.state.file, 'USER.md')
  assert.equal(added.value.state.text, '- [z9x8] (2026-12-17) 新偏好\n')
  assert.equal(added.value.state.used, 3)
  assert.equal(added.value.state.limit, 20)
  assert.equal(added.value.state.invalid.length, 0)
  assert.match(added.value.state.revision, /^[0-9a-f]{64}$/)
  assert.equal(await readFile(path.join(dir, 'USER.md'), 'utf8'), added.value.state.text)

  const removed = await handler(MEMORY_FILES_RPC_REMOVE, { file: 'USER.md', id: 'z9x8' }, undefined, owner)
  assert.equal(removed.ok, true)
  assert.equal(removed.value.action, 'remove')
  assert.equal(removed.value.entryId, 'z9x8')
  assert.equal(removed.value.state.text, '')
  assert.equal(removed.value.state.used, 0)
  assert.equal(removed.value.state.exists, true)
  assert.notEqual(removed.value.state.revision, added.value.state.revision)
  assert.equal(await readFile(path.join(dir, 'USER.md'), 'utf8'), '')
  assert.equal(await readFile(path.join(dir, 'USER.md.bak'), 'utf8'), '- [z9x8] (2026-12-17) 新偏好\n')

  for (const [endpoint, payload, code] of [
    [MEMORY_FILES_RPC_ADD, { file: 'USER.md' }, 'bad-request'],
    [MEMORY_FILES_RPC_ADD, { file: 'USER.md', content: 7 }, 'bad-request'],
    [MEMORY_FILES_RPC_REMOVE, { file: 'USER.md' }, 'bad-request'],
    [MEMORY_FILES_RPC_REMOVE, { file: 'USER.md', id: 7 }, 'bad-request'],
    [MEMORY_FILES_RPC_REMOVE, { file: 'USER.md', id: 'xxxx' }, 'ENTRY_NOT_FOUND'],
  ]) {
    const result = await handler(endpoint, payload, undefined, owner)
    assert.equal(result.ok, false, JSON.stringify({ endpoint, payload }))
    assert.equal(result.error.code, `dsh-simple-memory/${code}`)
  }
  const overLimit = await handler(MEMORY_FILES_RPC_ADD, { file: 'USER.md', content: '一二三四五六七八九十一二三四五六七八九十一' }, undefined, owner)
  assert.equal(overLimit.ok, false)
  assert.equal(overLimit.error.code, 'dsh-simple-memory/MEMORY_LIMIT')
  assert.equal(await readFile(path.join(dir, 'USER.md'), 'utf8'), '')
})

test('memory files RPC replace requires expectedBody and rejects concurrent edits to the same entry', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'dsh-simple-memory-rpc-replace-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  let now = new Date(2026, 11, 17)
  const repo = new MemoryRepository({ dir, userLimit: 50, newId: () => 'a1b2', now: () => now })
  const handler = createMemoryFilesRpcHandler({ getRepository: () => repo })

  await handler(MEMORY_FILES_RPC_ADD, { file: 'USER.md', content: '初始正文' }, undefined, owner)

  for (const badPayload of [
    { file: 'USER.md', id: 'a1b2', content: '改后' },
    { file: 'USER.md', id: 'a1b2', content: '改后', expectedBody: null },
    { file: 'USER.md', id: 123, content: '改后', expectedBody: '初始正文' },
    { file: 'USER.md', id: 'a1b2', content: 123, expectedBody: '初始正文' },
  ]) {
    const res = await handler(MEMORY_FILES_RPC_REPLACE, badPayload, undefined, owner)
    assert.equal(res.ok, false)
    assert.equal(res.error.code, 'dsh-simple-memory/bad-request')
  }

  // Concurrent edit from another tool leaves expectedBody stale -> CONFLICT.
  await repo.replace('USER.md', 'a1b2', '其它会话修改了')
  const stale = await handler(MEMORY_FILES_RPC_REPLACE, {
    file: 'USER.md',
    id: 'a1b2',
    content: '界面旧草稿',
    expectedBody: '初始正文',
  }, undefined, owner)
  assert.equal(stale.ok, false)
  assert.equal(stale.error.code, 'dsh-simple-memory/CONFLICT')

  now = new Date(2026, 11, 18)
  const ok = await handler(MEMORY_FILES_RPC_REPLACE, {
    file: 'USER.md',
    id: 'a1b2',
    content: '界面新正文',
    expectedBody: '其它会话修改了',
  }, undefined, owner)
  assert.equal(ok.ok, true)
  assert.equal(ok.value.action, 'replace')
  assert.equal(ok.value.entryId, 'a1b2')
  assert.equal(ok.value.state.text, '- [a1b2] (2026-12-18) 界面新正文\n')
})
