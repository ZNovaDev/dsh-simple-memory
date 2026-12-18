import test from 'node:test'
import assert from 'node:assert/strict'
import { access, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createMemoryTool } from '../lib/tool.js'
import { MemoryRepository } from '../lib/store.js'

const identityDefineTool = definition => definition

test('memory tool has the agreed schema, output contract and renderer', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'dsh-simple-memory-tool-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const repo = new MemoryRepository({
    dir,
    userLimit: 20,
    memoryLimit: 30,
    now: () => new Date(2026, 11, 17, 9),
    newId: () => 'a1b2',
  })
  const tool = createMemoryTool(identityDefineTool, repo)

  assert.equal(tool.name, 'memory')
  assert.deepEqual(tool.parameters.action.enum, ['add', 'replace', 'remove'])
  assert.equal(tool.parameters.action.required, true)
  assert.deepEqual(tool.parameters.file.enum, ['USER.md', 'MEMORY.md'])
  assert.equal(tool.parameters.file.required, true)
  assert.equal(tool.parameters.id.required, undefined)
  assert.equal(tool.parameters.content.required, undefined)
  assert.match(tool.description, /上限 20 字符/)
  assert.match(tool.description, /上限 30 字符/)
  assert.match(tool.description, /必须是一行/)
  assert.equal(tool.isConcurrencySafe({}), false)
  assert.equal(typeof tool.execute, 'function')
  assert.equal(typeof tool.output.render, 'function')
  assert.equal(tool.output.schema.type, 'object')
  assert.equal(tool.output.schema.additionalProperties, false)
  assert.deepEqual(tool.output.schema.properties.file.enum, ['USER.md', 'MEMORY.md'])
  assert.deepEqual(tool.output.schema.properties.action.enum, ['add', 'replace', 'remove'])
  assert.equal(tool.output.schema.properties.id.required, true)
  assert.equal(tool.output.schema.properties.used.type, 'integer')

  const args = { action: 'add', file: 'MEMORY.md', content: '记住这个' }
  const value = await tool.execute(args, {})
  assert.deepEqual(value, { action: 'add', file: 'MEMORY.md', id: 'a1b2', used: 4, limit: 30 })
  assert.deepEqual(tool.output.render(args, value), [
    { type: 'text', text: '已新增 MEMORY.md [a1b2]；当前占用 4/30 字符。' },
  ])

  const removed = await tool.execute({ action: 'remove', file: 'MEMORY.md', id: 'a1b2' }, {})
  assert.equal(removed.used, 0)
  assert.deepEqual(tool.output.render({}, removed), [
    { type: 'text', text: '已删除 MEMORY.md [a1b2]；当前占用 0/30 字符。' },
  ])

  await assert.rejects(
    () => tool.execute({ action: 'add', file: 'MEMORY.md', content: 'x', id: 'zzzz' }, {}),
    error => error.code === 'INVALID_ARGUMENT',
  )

  await tool.execute({ action: 'add', file: 'MEMORY.md', content: '不要重复写入' }, {})
  await assert.rejects(
    () => tool.execute({ action: 'add', file: 'MEMORY.md', content: '不要重复写入' }, {}),
    error => error.code === 'DUPLICATE_ENTRY' && /\[a1b2\]/.test(error.message),
  )
  await assert.rejects(
    () => tool.execute({ action: 'add', file: 'MEMORY.md', content: '- [a1b2] (2026-12-17) 带前缀' }, {}),
    error => error.code === 'INVALID_CONTENT',
  )
})

test('subagent writes are denied by default; main sessions and the opt-in still write', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'dsh-simple-memory-tool-subagent-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  let next = 0
  const repo = new MemoryRepository({
    dir,
    now: () => new Date(2026, 11, 17, 9),
    newId: () => ['a1b2', 'b222', 'c3d4'][next++],
  })
  const subagentExec = {
    agent: { session: { header: { origin: 'subagent', parentSession: 'main', delegationDepth: 1 } } },
  }
  const mainExec = { agent: { session: { header: { delegationDepth: 0, isSeeded: true } } } }
  const tool = createMemoryTool(identityDefineTool, repo)
  assert.match(tool.description, /子代理会话只读/)

  await assert.rejects(
    () => tool.execute({ action: 'add', file: 'MEMORY.md', content: '子代理不能写' }, subagentExec),
    error => error.code === 'SUBAGENT_WRITE_DENIED' && /子代理只读/.test(error.message),
  )
  await assert.rejects(() => access(path.join(dir, 'MEMORY.md')))

  const mainResult = await tool.execute({ action: 'add', file: 'MEMORY.md', content: '主代理可写' }, mainExec)
  assert.equal(mainResult.id, 'a1b2')
  assert.equal(mainResult.used, 5)

  const permissive = createMemoryTool(identityDefineTool, repo, { allowSubagentWrites: true })
  assert.doesNotMatch(permissive.description, /子代理会话只读/)
  const subagentResult = await permissive.execute(
    { action: 'add', file: 'USER.md', content: '放开后子代理可写' },
    subagentExec,
  )
  assert.equal(subagentResult.action, 'add')
  assert.equal(subagentResult.file, 'USER.md')
  assert.match(await readFile(path.join(dir, 'USER.md'), 'utf8'), /放开后子代理可写/)
  assert.match(await readFile(path.join(dir, 'MEMORY.md'), 'utf8'), /主代理可写/)
})
