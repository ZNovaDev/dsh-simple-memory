import test from 'node:test'
import assert from 'node:assert/strict'
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { MemoryError, MemoryRepository } from '../lib/store.js'

async function tempDir(t) {
  const dir = await mkdtemp(path.join(tmpdir(), 'dsh-simple-memory-editor-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  return dir
}

async function missing(filePath) {
  try {
    await access(filePath)
    return false
  } catch (error) {
    if (error?.code === 'ENOENT') return true
    throw error
  }
}

test('readMemoryFile reports a missing file as empty with no revision', async t => {
  const dir = await tempDir(t)
  const repo = new MemoryRepository({ dir })
  const state = await repo.readMemoryFile('MEMORY.md')
  assert.deepEqual(state, {
    file: 'MEMORY.md',
    directory: path.resolve(dir),
    exists: false,
    text: '',
    used: 0,
    limit: 2200,
    invalid: [],
    revision: null,
  })
})

test('readMemoryFile returns raw text, usage, invalid lines and a content revision', async t => {
  const dir = await tempDir(t)
  const bytes = '\uFEFF- [a1b2] (2026-12-17) 你好\r\n坏行\r\n- [a1b2] (2026-12-17) 重复\r\n'
  await writeFile(path.join(dir, 'USER.md'), bytes, 'utf8')
  const repo = new MemoryRepository({ dir, userLimit: 20 })
  const state = await repo.readMemoryFile('USER.md')
  assert.equal(state.exists, true)
  assert.equal(state.text, '- [a1b2] (2026-12-17) 你好\r\n坏行\r\n- [a1b2] (2026-12-17) 重复\r\n')
  assert.equal(state.used, 2)
  assert.equal(state.limit, 20)
  assert.match(state.revision, /^[0-9a-f]{64}$/)
  assert.deepEqual(state.invalid, [
    { line: 2, reason: '每行应为 "- [4位小写字母或数字ID] (YYYY-MM-DD) 正文"' },
    { line: 3, reason: 'ID 与第 1 行重复' },
  ])
})

test('saveMemoryText creates a valid file without a backup and returns its new revision', async t => {
  const dir = await tempDir(t)
  const repo = new MemoryRepository({ dir })
  const text = '- [a1b2] (2026-12-17) 用户偏好简洁回答\n- [c3d4] (2026-12-17) 喜欢深色主题\n'
  const result = await repo.saveMemoryText('USER.md', text, { baseRevision: null })
  assert.equal(result.saved, true)
  assert.equal(result.exists, true)
  assert.equal(result.used, 14)
  assert.equal(result.limit, 1375)
  assert.match(result.revision, /^[0-9a-f]{64}$/)
  assert.equal(await readFile(path.join(dir, 'USER.md'), 'utf8'), text)
  assert.equal(await missing(path.join(dir, 'USER.md.bak')), true)
  const state = await repo.readMemoryFile('USER.md')
  assert.equal(state.revision, result.revision)
  assert.equal(state.text, text)
  assert.equal(state.used, 14)
})

test('saveMemoryText rejects invalid or duplicate lines and leaves the old file untouched', async t => {
  const dir = await tempDir(t)
  const filePath = path.join(dir, 'USER.md')
  const original = '- [a1b2] (2026-12-17) 原来\n'
  await writeFile(filePath, original, 'utf8')
  const repo = new MemoryRepository({ dir })
  const state = await repo.readMemoryFile('USER.md')
  for (const text of [
    '- [a1b2] 没有日期和括号\n',
    '- [a1b2] (2026-12-17) 一\n- [a1b2] (2026-12-17) 二\n',
    '- [a1b2] (2026-12-17) \n',
  ]) {
    await assert.rejects(
      () => repo.saveMemoryText('USER.md', text, { baseRevision: state.revision }),
      error => {
        assert.ok(error instanceof MemoryError)
        assert.equal(error.code, 'INVALID_MEMORY_TEXT')
        assert.equal(error.file, 'USER.md')
        assert.ok(error.invalid.length >= 1)
        assert.equal(typeof error.invalid[0].line, 'number')
        assert.equal(typeof error.invalid[0].reason, 'string')
        assert.match(error.message, /写入未发生/)
        return true
      },
    )
  }
  assert.equal(await readFile(filePath, 'utf8'), original)
  assert.equal(await missing(`${filePath}.bak`), true)
})

test('saveMemoryText rejects text over the body limit without writing', async t => {
  const dir = await tempDir(t)
  const repo = new MemoryRepository({ dir, userLimit: 3 })
  await repo.saveMemoryText('USER.md', '- [a1b2] (2026-12-17) 一二\n', { baseRevision: null })
  const before = await readFile(path.join(dir, 'USER.md'), 'utf8')
  const state = await repo.readMemoryFile('USER.md')
  await assert.rejects(
    () => repo.saveMemoryText('USER.md', '- [a1b2] (2026-12-17) 一二三四\n', { baseRevision: state.revision }),
    error => {
      assert.equal(error.code, 'MEMORY_LIMIT')
      assert.equal(error.used, 4)
      assert.equal(error.limit, 3)
      assert.equal(error.over, 1)
      assert.match(error.message, /保存后占用 4\/3 字符/)
      assert.match(error.message, /写入未发生/)
      return true
    },
  )
  assert.equal(await readFile(path.join(dir, 'USER.md'), 'utf8'), before)
  assert.equal(await missing(path.join(dir, 'USER.md.bak')), true)
})

test('saveMemoryText backs up the exact previous bytes before replacing a file', async t => {
  const dir = await tempDir(t)
  const filePath = path.join(dir, 'MEMORY.md')
  const original = '\uFEFF- [a1b2] (2026-12-17) 旧版\r\n'
  await writeFile(filePath, original, 'utf8')
  const repo = new MemoryRepository({ dir })
  const state = await repo.readMemoryFile('MEMORY.md')
  const next = '- [a1b2] (2026-12-17) 新版\n'
  const result = await repo.saveMemoryText('MEMORY.md', next, { baseRevision: state.revision })
  assert.equal(result.saved, true)
  assert.notEqual(result.revision, state.revision)
  assert.equal(await readFile(filePath, 'utf8'), next)
  assert.equal(await readFile(`${filePath}.bak`, 'utf8'), original)
  const after = await repo.readMemoryFile('MEMORY.md')
  assert.equal(after.revision, result.revision)
  assert.equal(after.text, next)
  assert.equal(after.invalid.length, 0)
})

test('saveMemoryText can empty an existing file and keeps the previous content as .bak', async t => {
  const dir = await tempDir(t)
  const filePath = path.join(dir, 'USER.md')
  const original = '- [a1b2] (2026-12-17) 只剩这一条\n'
  await writeFile(filePath, original, 'utf8')
  const repo = new MemoryRepository({ dir })
  const state = await repo.readMemoryFile('USER.md')
  const result = await repo.saveMemoryText('USER.md', '', { baseRevision: state.revision })
  assert.equal(result.saved, true)
  assert.equal(result.exists, true)
  assert.equal(result.used, 0)
  assert.equal(await readFile(filePath, 'utf8'), '')
  assert.equal(await readFile(`${filePath}.bak`, 'utf8'), original)
})

test('saveMemoryText treats missing-file empty text and unchanged content as no-ops', async t => {
  const dir = await tempDir(t)
  const repo = new MemoryRepository({ dir })
  const missingResult = await repo.saveMemoryText('USER.md', '', { baseRevision: null })
  assert.deepEqual(missingResult, { file: 'USER.md', saved: false, exists: false, used: 0, limit: 1375, revision: null })
  assert.equal(await missing(path.join(dir, 'USER.md')), true)
  assert.equal(await missing(path.join(dir, 'USER.md.bak')), true)

  const created = await repo.saveMemoryText('USER.md', '- [a1b2] (2026-12-17) 保留\n', { baseRevision: null })
  const unchanged = await repo.saveMemoryText('USER.md', '- [a1b2] (2026-12-17) 保留\n', { baseRevision: created.revision })
  assert.equal(unchanged.saved, false)
  assert.equal(unchanged.exists, true)
  assert.equal(unchanged.revision, created.revision)
  assert.equal(unchanged.used, 2)
  assert.equal(await missing(path.join(dir, 'USER.md.bak')), true)
})

test('saveMemoryText rejects a stale revision and never clobbers a concurrent tool or manual write', async t => {
  const dir = await tempDir(t)
  const filePath = path.join(dir, 'USER.md')
  const repo = new MemoryRepository({ dir, newId: () => 'b222' })
  const created = await repo.saveMemoryText('USER.md', '- [a1b2] (2026-12-17) 第一版\n', { baseRevision: null })
  // Simulate another session's memory tool adding an entry after the editor loaded.
  await repo.add('USER.md', '别处刚写入的内容')
  const onDisk = await readFile(filePath, 'utf8')
  await assert.rejects(
    () => repo.saveMemoryText('USER.md', '- [a1b2] (2026-12-17) 编辑器里的旧草稿\n', { baseRevision: created.revision }),
    error => {
      assert.equal(error.code, 'CONFLICT')
      assert.equal(error.file, 'USER.md')
      assert.match(error.message, /已被其它会话或工具修改/)
      assert.match(error.currentRevision, /^[0-9a-f]{64}$/)
      return true
    },
  )
  assert.equal(await readFile(filePath, 'utf8'), onDisk)
  assert.match(onDisk, /别处刚写入的内容/)
  const refreshed = await repo.readMemoryFile('USER.md')
  assert.notEqual(refreshed.revision, created.revision)
  assert.equal(refreshed.invalid.length, 0)
  // After refreshing, an explicit save with the new revision is accepted.
  const saved = await repo.saveMemoryText('USER.md', refreshed.text, { baseRevision: refreshed.revision })
  assert.equal(saved.saved, false)
})

test('saveMemoryText validates text and baseRevision types before touching disk', async t => {
  const dir = await tempDir(t)
  const repo = new MemoryRepository({ dir })
  for (const [text, options, code] of [
    [42, { baseRevision: null }, 'INVALID_TEXT'],
    ['', {}, 'INVALID_REVISION'],
    ['', { baseRevision: 7 }, 'INVALID_REVISION'],
  ]) {
    await assert.rejects(
      () => repo.saveMemoryText('USER.md', text, options),
      error => error instanceof MemoryError && error.code === code,
    )
  }
  await assert.rejects(
    () => repo.saveMemoryText('../USER.md', '', { baseRevision: null }),
    error => error instanceof MemoryError && error.code === 'INVALID_FILE',
  )
  assert.equal(await missing(path.join(dir, 'USER.md')), true)
})

test('saveMemoryText can trim an over-limit manual file back under the limit', async t => {
  const dir = await tempDir(t)
  const filePath = path.join(dir, 'USER.md')
  const original = '- [a1b2] (2026-12-17) 四五六七八九\n'
  await writeFile(filePath, original, 'utf8')
  const repo = new MemoryRepository({ dir, userLimit: 3 })
  const stale = await repo.readMemoryFile('USER.md')
  assert.equal(stale.used, 6)
  assert.ok(stale.used > stale.limit)
  const next = '- [a1b2] (2026-12-17) 四五六\n'
  const saved = await repo.saveMemoryText('USER.md', next, { baseRevision: stale.revision })
  assert.equal(saved.saved, true)
  assert.equal(saved.used, 3)
  assert.equal(await readFile(filePath, 'utf8'), next)
  assert.equal(await readFile(`${filePath}.bak`, 'utf8'), original)
})
