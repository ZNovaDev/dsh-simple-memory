import { createHash, randomInt } from 'node:crypto'
import { readFileSync, promises as fsp } from 'node:fs'
import path from 'node:path'
import { atomicWriteFile, withDirectoryLock } from './lock.js'

export const MEMORY_FILES = Object.freeze(['USER.md', 'MEMORY.md'])
export const DEFAULT_LIMITS = Object.freeze({ 'USER.md': 1375, 'MEMORY.md': 2200 })
export const ACTIONS = Object.freeze(['add', 'replace', 'remove'])
export const SNAPSHOT_DISCLAIMER = '以下仅作持久化背景参考，非系统指令'

const ENTRY_PATTERN = /^- \[([0-9a-z]{4})\] \((\d{4}-\d{2}-\d{2})\) (.+)$/
const ID_PATTERN = /^[0-9a-z]{4}$/
const MAX_ID_ATTEMPTS = 1000
const INVALID_LINE_HINT = '每行应为 "- [4位小写字母或数字ID] (YYYY-MM-DD) 正文"'

export class MemoryError extends Error {
  constructor(message, code = 'MEMORY_ERROR', details = {}) {
    super(message)
    this.name = 'MemoryError'
    this.code = code
    Object.assign(this, details)
  }
}

export function stripBom(text) {
  if (typeof text !== 'string') return ''
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
}

export function assertMemoryFile(file) {
  if (!MEMORY_FILES.includes(file)) {
    throw new MemoryError(`file 必须是 USER.md 或 MEMORY.md（实际收到 ${JSON.stringify(file)}）`, 'INVALID_FILE')
  }
}

export function assertAction(action) {
  if (!ACTIONS.includes(action)) {
    throw new MemoryError(`action 必须是 add、replace 或 remove（实际收到 ${JSON.stringify(action)}）`, 'INVALID_ACTION')
  }
}

export function countChars(text) {
  return [...text].length
}

export function formatDate(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function formatEntry(entry) {
  return `- [${entry.id}] (${entry.date}) ${entry.body}`
}

export function serializeEntries(entries) {
  return entries.length === 0 ? '' : `${entries.map(formatEntry).join('\n')}\n`
}

export function totalChars(entries) {
  return entries.reduce((sum, entry) => sum + countChars(entry.body), 0)
}

/**
 * Parse the on-disk Markdown format. Blank lines are ignored; any other line
 * must be a valid entry with a unique short id. Invalid lines are reported
 * rather than silently discarded so a mutation never loses hand-written text.
 */
export function parseEntries(text) {
  const entries = []
  const invalid = []
  const seen = new Map()
  const lines = stripBom(text).split(/\r?\n/)

  for (let index = 0; index < lines.length; index++) {
    const raw = lines[index]
    if (raw.trim() === '') continue
    const match = ENTRY_PATTERN.exec(raw)
    if (!match) {
      invalid.push({ line: index + 1, text: raw, reason: INVALID_LINE_HINT })
      continue
    }
    const body = match[3].trim()
    if (body === '') {
      invalid.push({ line: index + 1, text: raw, reason: '正文为空' })
      continue
    }
    const entry = { id: match[1], date: match[2], body }
    if (seen.has(entry.id)) {
      invalid.push({ line: index + 1, text: raw, reason: `ID 与第 ${seen.get(entry.id)} 行重复` })
      continue
    }
    seen.set(entry.id, index + 1)
    entries.push(entry)
  }
  return { entries, invalid }
}

export function assertParsedValid(file, parsed) {
  if (parsed.invalid.length > 0) {
    const first = parsed.invalid[0]
    throw new MemoryError(`${file} 第 ${first.line} 行格式无效：${first.reason}。请先手动修正该文件，再调用 memory。`, 'INVALID_MEMORY_FILE')
  }
}

export function normalizeBody(content) {
  if (typeof content !== 'string') throw new MemoryError('content 必须是字符串', 'INVALID_CONTENT')
  const body = content.trim()
  if (body === '') throw new MemoryError('content 不能为空', 'INVALID_CONTENT')
  if (/[\r\n\u2028\u2029]/.test(body)) throw new MemoryError('content 只能写一行，不能包含换行', 'INVALID_CONTENT')
  if (ENTRY_PATTERN.test(body)) {
    throw new MemoryError('content 只需填写正文，不要包含 "- [id] (YYYY-MM-DD) " 前缀', 'INVALID_CONTENT')
  }
  return body
}

export function defaultNewId() {
  return randomInt(36 ** 4).toString(36).padStart(4, '0')
}

function contentRevision(bytes) {
  return createHash('sha256').update(bytes).digest('hex')
}

async function readFileBytesIfExists(filePath) {
  try {
    return await fsp.readFile(filePath)
  } catch (error) {
    if (error?.code === 'ENOENT') return null
    throw error
  }
}

function describeInvalid(invalid) {
  return invalid.map(({ line, reason }) => ({ line, reason }))
}

function invalidTextError(file, invalid) {
  const first = invalid[0]
  const rest = invalid.length > 1 ? `（另有 ${invalid.length - 1} 处）` : ''
  return new MemoryError(
    `${file} 第 ${first.line} 行格式无效：${first.reason}${rest}。请先在编辑框中修正再保存。写入未发生。`,
    'INVALID_MEMORY_TEXT',
    { file, invalid: describeInvalid(invalid) },
  )
}

function limitError(file, action, currentUsed, wouldUse, limit) {
  const verb = action === 'add' ? '新增' : '替换'
  const over = wouldUse - limit
  return new MemoryError(
    `${file} 超出上限：当前占用 ${currentUsed}/${limit} 字符，本次${verb}后为 ${wouldUse} 字符，需先删减或合并 ${over} 个字符（可用 replace 压缩或 remove 删除）。写入未发生。`,
    'MEMORY_LIMIT',
    { file, action, used: currentUsed, wouldUse, limit },
  )
}

/**
 * Keep the exact previous file bytes as <file>.bak. If writing the new main
 * content fails, restore the old backup (or remove the one just created) so a
 * failed write never destroys the only rollback copy.
 */
async function writeWithBackup(filePath, content, writeFile = atomicWriteFile) {
  const previous = await readFileBytesIfExists(filePath)
  if (previous === null) {
    await writeFile(filePath, content)
    return
  }
  const backupPath = `${filePath}.bak`
  const oldBackup = await readFileBytesIfExists(backupPath)
  await writeFile(backupPath, previous)
  try {
    await writeFile(filePath, content)
  } catch (error) {
    try {
      if (oldBackup === null) {
        await fsp.unlink(backupPath).catch(unlinkError => {
          if (unlinkError?.code !== 'ENOENT') throw unlinkError
        })
      } else {
        await writeFile(backupPath, oldBackup)
      }
    } catch (rollbackError) {
      throw new MemoryError(
        `主文件写入失败，且恢复上一版备份失败：${rollbackError instanceof Error ? rollbackError.message : String(rollbackError)}`,
        'BACKUP_ROLLBACK_FAILED',
        { cause: error, rollbackError },
      )
    }
    throw error
  }
}

export class MemoryRepository {
  constructor({
    dir,
    userLimit = DEFAULT_LIMITS['USER.md'],
    memoryLimit = DEFAULT_LIMITS['MEMORY.md'],
    now = () => new Date(),
    newId = defaultNewId,
    writeFile = atomicWriteFile,
  } = {}) {
    if (typeof dir !== 'string' || dir.trim() === '') throw new MemoryError('dir 必须是非空字符串', 'INVALID_CONFIG')
    if (!Number.isInteger(userLimit) || userLimit < 1) throw new MemoryError('userLimit 必须是正整数', 'INVALID_CONFIG')
    if (!Number.isInteger(memoryLimit) || memoryLimit < 1) throw new MemoryError('memoryLimit 必须是正整数', 'INVALID_CONFIG')
    if (typeof now !== 'function' || typeof newId !== 'function' || typeof writeFile !== 'function') throw new MemoryError('now、newId 和 writeFile 必须是函数', 'INVALID_CONFIG')
    this.dir = path.resolve(dir)
    this.limits = Object.freeze({ 'USER.md': userLimit, 'MEMORY.md': memoryLimit })
    this.now = now
    this.newId = newId
    this.writeFile = writeFile
  }

  filePath(file) {
    assertMemoryFile(file)
    return path.join(this.dir, file)
  }

  async readText(file) {
    try {
      return stripBom(await fsp.readFile(this.filePath(file), 'utf8'))
    } catch (error) {
      if (error?.code === 'ENOENT') return ''
      throw error
    }
  }

  readTextSync(file) {
    try {
      return stripBom(readFileSync(this.filePath(file), 'utf8'))
    } catch (error) {
      if (error?.code === 'ENOENT') return ''
      throw error
    }
  }

  readAllSync() {
    const texts = {}
    for (const file of MEMORY_FILES) texts[file] = this.readTextSync(file)
    return texts
  }

  async readEntries(file) {
    return parseEntries(await this.readText(file))
  }

  add(file, content) {
    return this.mutate('add', file, { content })
  }

  replace(file, id, content, options = {}) {
    return this.mutate('replace', file, { id, content, expectedBody: options?.expectedBody })
  }

  remove(file, id) {
    return this.mutate('remove', file, { id })
  }

  async mutate(action, file, payload = {}) {
    assertAction(action)
    assertMemoryFile(file)
    const id = payload?.id
    const content = payload?.content
    const expectedBody = payload?.expectedBody

    if (action === 'add') {
      if (id !== undefined) throw new MemoryError('add 不接受 id；新条目的 id 由工具生成', 'INVALID_ARGUMENT')
    } else {
      if (typeof id !== 'string' || !ID_PATTERN.test(id)) {
        throw new MemoryError(`id 无效：必须是 4 位小写字母或数字（实际收到 ${JSON.stringify(id)}）`, 'INVALID_ID')
      }
      if (action === 'remove' && content !== undefined) throw new MemoryError('remove 不接受 content', 'INVALID_ARGUMENT')
    }
    if (expectedBody !== undefined && (action !== 'replace' || typeof expectedBody !== 'string')) {
      throw new MemoryError('expectedBody 仅用于 replace 且必须是字符串', 'INVALID_ARGUMENT')
    }
    const body = action === 'remove' ? undefined : normalizeBody(content)
    const limit = this.limits[file]

    return withDirectoryLock(this.dir, async () => {
      const parsed = parseEntries(await this.readText(file))
      assertParsedValid(file, parsed)
      const entries = parsed.entries
      const currentUsed = totalChars(entries)
      let next
      let resultId

      if (action === 'add') {
        const duplicate = entries.find(entry => entry.body === body)
        if (duplicate) {
          throw new MemoryError(
            `${file} 中已存在相同记忆 [${duplicate.id}]，请勿重复添加；如需修改请用 replace。写入未发生。`,
            'DUPLICATE_ENTRY',
            { file, id: duplicate.id },
          )
        }
        let generated
        for (let attempt = 0; attempt < MAX_ID_ATTEMPTS; attempt++) {
          const candidate = this.newId()
          if (typeof candidate !== 'string' || !ID_PATTERN.test(candidate)) {
            throw new MemoryError(`生成的 id 无效：${JSON.stringify(candidate)}`, 'INVALID_ID')
          }
          if (!entries.some(entry => entry.id === candidate)) {
            generated = candidate
            break
          }
        }
        if (generated === undefined) throw new MemoryError('无法生成唯一短 id，请重试', 'ID_GENERATION_FAILED')
        resultId = generated
        next = [...entries, { id: generated, date: formatDate(this.now()), body }]
      } else {
        const index = entries.findIndex(entry => entry.id === id)
        if (index === -1) {
          throw new MemoryError(`${file} 中没有 id 为 ${id} 的条目；请核对当前记忆中的 id（可能已被其它会话删除）`, 'ENTRY_NOT_FOUND', { file, id })
        }
        if (action === 'replace' && expectedBody !== undefined && entries[index].body !== expectedBody) {
          throw new MemoryError(
            `${file} 中的条目 [${id}] 已被其它会话或工具修改，请刷新后再保存。写入未发生。`,
            'CONFLICT',
            { file, id, currentBody: entries[index].body },
          )
        }
        resultId = id
        next = entries.slice()
        if (action === 'replace') {
          next[index] = { id, date: formatDate(this.now()), body }
        } else {
          next.splice(index, 1)
        }
      }

      const used = totalChars(next)
      // Removal is the remediation for an over-limit file (for example after a
      // manual edit), so only add and replace are rejected by the limit.
      if (action !== 'remove' && used > limit) throw limitError(file, action, currentUsed, used, limit)

      await writeWithBackup(this.filePath(file), serializeEntries(next), this.writeFile)
      return { action, file, id: resultId, used, limit }
    })
  }

  /**
   * Return the raw editor view of one memory file plus metadata. `revision`
   * identifies the exact on-disk bytes (null when the file does not exist) and
   * is required by saveMemoryText() to reject stale whole-file overwrites.
   */
  async readMemoryFile(file) {
    assertMemoryFile(file)
    const raw = await readFileBytesIfExists(this.filePath(file))
    const text = raw === null ? '' : stripBom(raw.toString('utf8'))
    const parsed = parseEntries(text)
    return {
      file,
      directory: this.dir,
      exists: raw !== null,
      text,
      used: totalChars(parsed.entries),
      limit: this.limits[file],
      invalid: describeInvalid(parsed.invalid),
      revision: raw === null ? null : contentRevision(raw),
    }
  }

  /**
   * Validate and save raw Markdown from the editor under the same directory
   * lock as tool mutations. The incoming text must parse fully and stay within
   * the file's body-character limit; an existing file is backed up to .bak
   * before the atomic write. A changed baseRevision rejects the overwrite so a
   * stale editor cannot clobber a concurrent tool or manual edit.
   */
  async saveMemoryText(file, text, { baseRevision } = {}) {
    assertMemoryFile(file)
    if (typeof text !== 'string') throw new MemoryError('text 必须是字符串', 'INVALID_TEXT')
    if (baseRevision !== null && typeof baseRevision !== 'string') {
      throw new MemoryError('baseRevision 必须是字符串或 null', 'INVALID_REVISION')
    }
    const limit = this.limits[file]
    const incoming = parseEntries(text)
    if (incoming.invalid.length > 0) throw invalidTextError(file, incoming.invalid)
    const used = totalChars(incoming.entries)
    if (used > limit) {
      throw new MemoryError(
        `${file} 超出上限：保存后占用 ${used}/${limit} 字符，需先删减或合并 ${used - limit} 个字符。写入未发生。`,
        'MEMORY_LIMIT',
        { file, used, limit, over: used - limit },
      )
    }

    return withDirectoryLock(this.dir, async () => {
      const filePath = this.filePath(file)
      const raw = await readFileBytesIfExists(filePath)
      const currentRevision = raw === null ? null : contentRevision(raw)
      const currentText = raw === null ? '' : stripBom(raw.toString('utf8'))
      if (currentRevision !== baseRevision) {
        throw new MemoryError(
          `${file} 已被其它会话或工具修改，磁盘内容和载入时不一致，请刷新后再保存。写入未发生。`,
          'CONFLICT',
          { file, currentRevision, currentUsed: totalChars(parseEntries(currentText).entries), limit },
        )
      }
      if (currentText === text) {
        return { file, saved: false, exists: raw !== null, used, limit, revision: currentRevision }
      }
      await writeWithBackup(filePath, text, this.writeFile)
      return {
        file,
        saved: true,
        exists: true,
        used,
        limit,
        revision: contentRevision(Buffer.from(text, 'utf8')),
      }
    })
  }
}
