import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createRuntimeManager } from '../lib/runtime.js'

test('runtime manager reuses unchanged settings, clears cache on change, and falls back when invalid', async t => {
  const dir1 = await mkdtemp(path.join(tmpdir(), 'dsh-simple-memory-rt1-'))
  const dir2 = await mkdtemp(path.join(tmpdir(), 'dsh-simple-memory-rt2-'))
  t.after(async () => {
    await rm(dir1, { recursive: true, force: true })
    await rm(dir2, { recursive: true, force: true })
  })

  let config = { dir: dir1, userLimit: 100, memoryLimit: 200, allowSubagentWrites: false, injectSubagents: true }
  const warnings = []
  const manager = createRuntimeManager({
    readConfig: () => config,
    onWarn: message => warnings.push(message),
  })

  const first = manager.current()
  assert.equal(first.settings.dir, path.resolve(dir1))
  assert.equal(manager.current(), first)

  await first.repository.add('USER.md', '第一条')
  assert.match(first.snapshots.get('s1'), /第一条/)
  assert.equal(first.snapshots.size(), 1)

  // Invalid update keeps the previous runtime and logs once per distinct message.
  config = { dir: '', userLimit: 0 }
  assert.equal(manager.current(), first)
  assert.equal(manager.current(), first)
  assert.equal(warnings.length, 1)
  assert.match(warnings[0], /保留上一份配置/)

  // Valid update swaps to a new runtime and clears the old snapshot cache.
  config = { dir: dir2, userLimit: 50, memoryLimit: 80, allowSubagentWrites: true, injectSubagents: false }
  const second = manager.current()
  assert.notEqual(second, first)
  assert.equal(first.snapshots.size(), 0)
  assert.equal(second.settings.dir, path.resolve(dir2))
  assert.equal(second.settings.allowSubagentWrites, true)
  assert.equal(second.settings.injectSubagents, false)

  manager.clear()
})

test('runtime manager throws on invalid initial config when no fallback exists', () => {
  const manager = createRuntimeManager({
    readConfig: () => ({ dir: '   ', userLimit: 10 }),
  })
  assert.throws(() => manager.current(), /dir 必须是非空字符串/)
})
