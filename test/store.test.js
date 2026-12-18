import test from 'node:test'
import assert from 'node:assert/strict'
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {
  MemoryError,
  MemoryRepository,
  parseEntries,
  serializeEntries,
} from '../lib/store.js'
import { atomicWriteFile } from '../lib/lock.js'

async function tempDir(t) {
  const dir = await mkdtemp(path.join(tmpdir(), 'dsh-simple-memory-store-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  return dir
}

const fixedNow = () => new Date(2026, 11, 17, 9, 0, 0)

function sequentialIds(...ids) {
  let index = 0
  return () => ids[Math.min(index++, ids.length - 1)]
}

test('add creates one-line Markdown entry and counts only the body', async t => {
  const dir = await tempDir(t)
  const repo = new MemoryRepository({ dir, now: fixedNow, newId: () => 'a1b2' })
  const result = await repo.add('USER.md', '  用户偏好简洁回答  ')
  assert.deepEqual(result, { action: 'add', file: 'USER.md', id: 'a1b2', used: 8, limit: 1375 })
  assert.equal(
    await readFile(path.join(dir, 'USER.md'), 'utf8'),
    '- [a1b2] (2026-12-17) 用户偏好简洁回答\n',
  )
})

test('counting uses Unicode code points and ignores metadata and newlines', async t => {
  const dir = await tempDir(t)
  const repo = new MemoryRepository({
    dir,
    userLimit: 2,
    now: fixedNow,
    newId: sequentialIds('aaaa', 'bbbb'),
  })
  const first = await repo.add('USER.md', '😀好')
  assert.equal(first.used, 2)
  await assert.rejects(
    () => repo.add('USER.md', '多'),
    error => {
      assert.ok(error instanceof MemoryError)
      assert.equal(error.code, 'MEMORY_LIMIT')
      assert.equal(error.used, 2)
      assert.equal(error.wouldUse, 3)
      assert.equal(error.limit, 2)
      assert.match(error.message, /当前占用 2\/2 字符/)
      return true
    },
  )
})

test('add over limit reports current usage and leaves the file untouched', async t => {
  const dir = await tempDir(t)
  const repo = new MemoryRepository({
    dir,
    userLimit: 5,
    now: fixedNow,
    newId: sequentialIds('a111', 'b222'),
  })
  await repo.add('USER.md', '一二三四五')
  const before = await readFile(path.join(dir, 'USER.md'), 'utf8')
  await assert.rejects(
    () => repo.add('USER.md', '六'),
    error => {
      assert.equal(error.code, 'MEMORY_LIMIT')
      assert.equal(error.used, 5)
      assert.equal(error.wouldUse, 6)
      assert.equal(error.limit, 5)
      assert.match(error.message, /当前占用 5\/5 字符/)
      assert.match(error.message, /本次新增后为 6 字符/)
      assert.match(error.message, /需先删减或合并 1 个字符/)
      assert.match(error.message, /写入未发生/)
      return true
    },
  )
  assert.equal(await readFile(path.join(dir, 'USER.md'), 'utf8'), before)
})

test('successful writes keep the previous version in a .bak file', async t => {
  const dir = await tempDir(t)
  const repo = new MemoryRepository({
    dir,
    now: fixedNow,
    newId: sequentialIds('a1b2', 'c3d4'),
  })
  const mainPath = path.join(dir, 'USER.md')
  const backupPath = path.join(dir, 'USER.md.bak')

  await repo.add('USER.md', '第一版')
  await assert.rejects(() => access(backupPath))

  await repo.add('USER.md', '第二版')
  assert.equal(await readFile(backupPath, 'utf8'), '- [a1b2] (2026-12-17) 第一版\n')
  assert.equal(
    await readFile(mainPath, 'utf8'),
    '- [a1b2] (2026-12-17) 第一版\n- [c3d4] (2026-12-17) 第二版\n',
  )

  await repo.replace('USER.md', 'a1b2', '第三版')
  assert.equal(
    await readFile(backupPath, 'utf8'),
    '- [a1b2] (2026-12-17) 第一版\n- [c3d4] (2026-12-17) 第二版\n',
  )
  assert.equal(
    await readFile(mainPath, 'utf8'),
    '- [a1b2] (2026-12-17) 第三版\n- [c3d4] (2026-12-17) 第二版\n',
  )

  await repo.remove('USER.md', 'c3d4')
  assert.equal(
    await readFile(backupPath, 'utf8'),
    '- [a1b2] (2026-12-17) 第三版\n- [c3d4] (2026-12-17) 第二版\n',
  )
  assert.equal(await readFile(mainPath, 'utf8'), '- [a1b2] (2026-12-17) 第三版\n')
})

test('failed writes leave the current file and its .bak untouched', async t => {
  const dir = await tempDir(t)
  const repo = new MemoryRepository({
    dir,
    userLimit: 5,
    now: fixedNow,
    newId: sequentialIds('a1b2', 'b222'),
  })
  const mainPath = path.join(dir, 'USER.md')
  const backupPath = path.join(dir, 'USER.md.bak')
  await repo.add('USER.md', '12345')
  await assert.rejects(() => repo.add('USER.md', '6'), error => error.code === 'MEMORY_LIMIT')
  await assert.rejects(() => access(backupPath))

  await repo.replace('USER.md', 'a1b2', '123')
  const mainBefore = await readFile(mainPath, 'utf8')
  const backupBefore = await readFile(backupPath, 'utf8')
  assert.equal(backupBefore, '- [a1b2] (2026-12-17) 12345\n')

  await assert.rejects(
    () => repo.replace('USER.md', 'a1b2', '123456'),
    error => error.code === 'MEMORY_LIMIT',
  )
  await assert.rejects(
    () => repo.replace('USER.md', 'zzzz', '1'),
    error => error.code === 'ENTRY_NOT_FOUND',
  )
  assert.equal(await readFile(mainPath, 'utf8'), mainBefore)
  assert.equal(await readFile(backupPath, 'utf8'), backupBefore)
})

test('a failed main write restores the old .bak or removes a newly created one', async t => {
  const dir = await tempDir(t)
  const mainUser = path.join(dir, 'USER.md')
  const backupUser = `${mainUser}.bak`
  const mainMemory = path.join(dir, 'MEMORY.md')
  const backupMemory = `${mainMemory}.bak`
  const failedPaths = new Set()
  const injectedFailure = error => {
    assert.match(error.message, /injected main write failure/)
    assert.equal(error.code, 'EPERM')
    return true
  }
  const writeFile = async (filePath, content) => {
    if (failedPaths.has(filePath)) {
      const error = new Error('injected main write failure')
      error.code = 'EPERM'
      throw error
    }
    return atomicWriteFile(filePath, content)
  }
  const repo = new MemoryRepository({
    dir,
    now: fixedNow,
    newId: sequentialIds('a1b2', 'c3d4', 'e5f6'),
    writeFile,
  })

  await repo.add('USER.md', '第一版')
  await repo.add('USER.md', '第二版')
  const userBefore = await readFile(mainUser, 'utf8')
  const backupBefore = await readFile(backupUser, 'utf8')
  failedPaths.add(mainUser)

  await assert.rejects(() => repo.add('USER.md', '第三版'), injectedFailure)
  assert.equal(await readFile(mainUser, 'utf8'), userBefore)
  assert.equal(await readFile(backupUser, 'utf8'), backupBefore)

  const revision = (await repo.readMemoryFile('USER.md')).revision
  await assert.rejects(
    () => repo.saveMemoryText('USER.md', '- [a1b2] (2026-12-17) 源文件新文本\n', { baseRevision: revision }),
    injectedFailure,
  )
  assert.equal(await readFile(mainUser, 'utf8'), userBefore)
  assert.equal(await readFile(backupUser, 'utf8'), backupBefore)

  const manual = '- [a1b2] (2026-12-17) 手动条目\n'
  await writeFile(mainMemory, manual)
  failedPaths.add(mainMemory)
  await assert.rejects(() => repo.replace('MEMORY.md', 'a1b2', '新正文'), injectedFailure)
  assert.equal(await readFile(mainMemory, 'utf8'), manual)
  await assert.rejects(() => access(backupMemory))
})

test('the .bak preserves the exact previous bytes, including BOM and CRLF', async t => {
  const dir = await tempDir(t)
  const previous = '\uFEFF- [a1b2] (2026-12-16) 手动条目\r\n\r\n'
  await writeFile(path.join(dir, 'USER.md'), previous)
  const repo = new MemoryRepository({ dir, now: fixedNow, newId: () => 'c3d4' })
  await repo.add('USER.md', '新增')
  assert.equal(await readFile(path.join(dir, 'USER.md.bak'), 'utf8'), previous)
  assert.equal(
    await readFile(path.join(dir, 'USER.md'), 'utf8'),
    '- [a1b2] (2026-12-16) 手动条目\n- [c3d4] (2026-12-17) 新增\n',
  )
})

test('replace keeps the id, refreshes the date, updates usage; remove deletes the line', async t => {
  const dir = await tempDir(t)
  let current = new Date(2026, 11, 17, 9)
  const repo = new MemoryRepository({
    dir,
    now: () => current,
    newId: sequentialIds('a1b2', 'c3d4'),
  })
  await repo.add('USER.md', '旧回答')
  current = new Date(2027, 0, 2, 9)
  const replaced = await repo.replace('USER.md', 'a1b2', '更简洁')
  assert.deepEqual(replaced, { action: 'replace', file: 'USER.md', id: 'a1b2', used: 3, limit: 1375 })
  assert.equal(
    await readFile(path.join(dir, 'USER.md'), 'utf8'),
    '- [a1b2] (2027-01-02) 更简洁\n',
  )
  await assert.rejects(
    () => repo.replace('USER.md', 'zzzz', '不会写入'),
    error => error.code === 'ENTRY_NOT_FOUND' && /没有 id 为 zzzz 的条目/.test(error.message),
  )
  assert.equal(
    await readFile(path.join(dir, 'USER.md'), 'utf8'),
    '- [a1b2] (2027-01-02) 更简洁\n',
  )
  const removed = await repo.remove('USER.md', 'a1b2')
  assert.deepEqual(removed, { action: 'remove', file: 'USER.md', id: 'a1b2', used: 0, limit: 1375 })
  assert.equal(await readFile(path.join(dir, 'USER.md'), 'utf8'), '')
})

test('replace over limit reports current usage and keeps the old body', async t => {
  const dir = await tempDir(t)
  const repo = new MemoryRepository({
    dir,
    userLimit: 5,
    now: fixedNow,
    newId: () => 'a1b2',
  })
  await repo.add('USER.md', '一二三')
  await assert.rejects(
    () => repo.replace('USER.md', 'a1b2', '一二三四五六'),
    error => {
      assert.equal(error.code, 'MEMORY_LIMIT')
      assert.equal(error.used, 3)
      assert.equal(error.wouldUse, 6)
      assert.match(error.message, /当前占用 3\/5 字符/)
      assert.match(error.message, /本次替换后为 6 字符/)
      return true
    },
  )
  assert.equal(
    await readFile(path.join(dir, 'USER.md'), 'utf8'),
    '- [a1b2] (2026-12-17) 一二三\n',
  )
  const ok = await repo.replace('USER.md', 'a1b2', '一二三四五')
  assert.equal(ok.used, 5)
})

test('invalid argument combinations and content are rejected before any write', async t => {
  const dir = await tempDir(t)
  const repo = new MemoryRepository({ dir, now: fixedNow, newId: () => 'a1b2' })
  const attempts = [
    [() => repo.mutate('add', 'USER.md', { content: 'x', id: 'aaaa' }), 'INVALID_ARGUMENT'],
    [() => repo.replace('USER.md', 'x', 'new'), 'INVALID_ID'],
    [() => repo.mutate('remove', 'USER.md', { id: 'aaaa', content: 'x' }), 'INVALID_ARGUMENT'],
    [() => repo.add('USER.md', '第一行\n第二行'), 'INVALID_CONTENT'],
    [() => repo.add('USER.md', '第一行\u2028第二行'), 'INVALID_CONTENT'],
    [() => repo.add('USER.md', '第一行\u2029第二行'), 'INVALID_CONTENT'],
    [() => repo.add('USER.md', '- [a1b2] (2026-12-17) 带前缀的内容'), 'INVALID_CONTENT'],
    [() => repo.add('USER.md', '   '), 'INVALID_CONTENT'],
    [() => repo.add('NOPE.md', 'x'), 'INVALID_FILE'],
    [() => repo.mutate('list', 'USER.md', {}), 'INVALID_ACTION'],
  ]
  for (const [attempt, code] of attempts) {
    await assert.rejects(attempt, error => error instanceof MemoryError && error.code === code)
  }
  await assert.rejects(() => access(path.join(dir, 'USER.md')))
})

test('invalid lines and duplicate ids block writes and name the offending line', async t => {
  const dir = await tempDir(t)
  const repo = new MemoryRepository({ dir, now: fixedNow, newId: () => 'a1b2' })
  const badHeader = '# 标题\n- [a1b2] (2026-12-17) ok\n'
  await writeFile(path.join(dir, 'USER.md'), badHeader)
  await assert.rejects(
    () => repo.add('USER.md', '新条目'),
    error => error.code === 'INVALID_MEMORY_FILE' && /USER\.md 第 1 行格式无效/.test(error.message),
  )
  assert.equal(await readFile(path.join(dir, 'USER.md'), 'utf8'), badHeader)

  const duplicate = '- [a1b2] (2026-12-17) 第一条\n- [a1b2] (2026-12-17) 第二条\n'
  await writeFile(path.join(dir, 'USER.md'), duplicate)
  await assert.rejects(
    () => repo.add('USER.md', '新条目'),
    error => error.code === 'INVALID_MEMORY_FILE' && /USER\.md 第 2 行格式无效：ID 与第 1 行重复/.test(error.message),
  )
  assert.equal(await readFile(path.join(dir, 'USER.md'), 'utf8'), duplicate)
})

test('existing manual entries are kept and generated ids skip collisions', async t => {
  const dir = await tempDir(t)
  await writeFile(path.join(dir, 'USER.md'), '- [aaaa] (2026-12-16) 旧条目\n\n')
  const repo = new MemoryRepository({
    dir,
    now: fixedNow,
    newId: sequentialIds('aaaa', 'aaaa', 'bbbb'),
  })
  const result = await repo.add('USER.md', '新条目')
  assert.equal(result.id, 'bbbb')
  assert.equal(result.used, 6)
  assert.equal(
    await readFile(path.join(dir, 'USER.md'), 'utf8'),
    '- [aaaa] (2026-12-16) 旧条目\n- [bbbb] (2026-12-17) 新条目\n',
  )
})

test('an over-limit file can still be trimmed with remove', async t => {
  const dir = await tempDir(t)
  await writeFile(
    path.join(dir, 'USER.md'),
    '- [aaaa] (2026-12-17) 12345\n- [bbbb] (2026-12-17) 12345\n',
  )
  const repo = new MemoryRepository({ dir, now: fixedNow, userLimit: 5 })
  const removed = await repo.remove('USER.md', 'aaaa')
  assert.equal(removed.used, 5)
  assert.equal(await readFile(path.join(dir, 'USER.md'), 'utf8'), '- [bbbb] (2026-12-17) 12345\n')
})

test('parseEntries accepts BOM/CRLF and serializes back canonically', () => {
  const parsed = parseEntries('\uFEFF- [a1b2] (2026-12-17) 正文一\r\n\r\n- [c3d4] (2026-12-18) 正文二\n')
  assert.equal(parsed.invalid.length, 0)
  assert.deepEqual(parsed.entries, [
    { id: 'a1b2', date: '2026-12-17', body: '正文一' },
    { id: 'c3d4', date: '2026-12-18', body: '正文二' },
  ])
  assert.equal(
    serializeEntries(parsed.entries),
    '- [a1b2] (2026-12-17) 正文一\n- [c3d4] (2026-12-18) 正文二\n',
  )
  assert.equal(serializeEntries([]), '')
})

test('add rejects duplicate body and replace enforces optional expectedBody guard', async t => {
  const dir = await tempDir(t)
  const repo = new MemoryRepository({ dir, now: fixedNow, newId: sequentialIds('a1b2', 'c3d4') })
  await repo.add('MEMORY.md', '使用 pnpm 执行脚本')
  await assert.rejects(
    () => repo.add('MEMORY.md', '  使用 pnpm 执行脚本  '),
    error => error instanceof MemoryError && error.code === 'DUPLICATE_ENTRY' && error.id === 'a1b2' && /\[a1b2\]/.test(error.message),
  )

  await assert.rejects(
    () => repo.replace('MEMORY.md', 'a1b2', '使用 pnpm 测试', { expectedBody: '过期正文' }),
    error => error instanceof MemoryError && error.code === 'CONFLICT',
  )
  assert.equal(await readFile(path.join(dir, 'MEMORY.md'), 'utf8'), '- [a1b2] (2026-12-17) 使用 pnpm 执行脚本\n')

  const ok = await repo.replace('MEMORY.md', 'a1b2', '使用 pnpm 测试', { expectedBody: '使用 pnpm 执行脚本' })
  assert.equal(ok.id, 'a1b2')
  assert.equal(await readFile(path.join(dir, 'MEMORY.md'), 'utf8'), '- [a1b2] (2026-12-17) 使用 pnpm 测试\n')
})
