import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { access, mkdir, mkdtemp, readdir, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  LOCK_FILE_NAME,
  MemoryLockError,
  atomicWriteFile,
  withDirectoryLock,
} from '../lib/lock.js'
import { parseEntries } from '../lib/store.js'

async function tempDir(t) {
  const dir = await mkdtemp(path.join(tmpdir(), 'dsh-simple-memory-lock-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  return dir
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

test('lock creates a missing nested directory and releases its lock file', async t => {
  const base = await tempDir(t)
  const dir = path.join(base, 'a', 'b', 'memory')
  let ran = false
  await withDirectoryLock(dir, async () => {
    ran = true
    await access(path.join(dir, LOCK_FILE_NAME))
  })
  assert.equal(ran, true)
  await assert.rejects(() => access(path.join(dir, LOCK_FILE_NAME)))
})

test('in-process calls for one directory are serialized by the queue', async t => {
  const dir = await tempDir(t)
  const statePath = path.join(dir, 'state.txt')
  await writeFile(statePath, '0')
  let active = 0
  let maxActive = 0
  await Promise.all(
    Array.from({ length: 20 }, () =>
      withDirectoryLock(dir, async () => {
        active++
        maxActive = Math.max(maxActive, active)
        const value = Number(await readFile(statePath, 'utf8'))
        await delay(3)
        await writeFile(statePath, String(value + 1))
        active--
      }),
    ),
  )
  assert.equal(await readFile(statePath, 'utf8'), '20')
  assert.equal(maxActive, 1)
})

test('a stale lock is taken over and a live lock causes a timeout', async t => {
  const dir = await tempDir(t)
  await mkdir(dir, { recursive: true })
  const lockPath = path.join(dir, LOCK_FILE_NAME)
  await writeFile(lockPath, JSON.stringify({ pid: 1, token: 'stale' }))
  const old = new Date(Date.now() - 60000)
  await utimes(lockPath, old, old)
  let ran = 0
  await withDirectoryLock(dir, async () => {
    ran++
  }, { staleMs: 100, timeoutMs: 1000, retryDelayMs: 5 })
  assert.equal(ran, 1)
  await assert.rejects(() => access(lockPath))

  await writeFile(lockPath, JSON.stringify({ pid: process.pid, token: 'busy' }))
  await assert.rejects(
    () => withDirectoryLock(dir, async () => {}, { timeoutMs: 60, staleMs: 60000, retryDelayMs: 5 }),
    error => error instanceof MemoryLockError && error.code === 'MEMORY_LOCK_TIMEOUT',
  )
  await rm(lockPath, { force: true })
})

test('separate processes adding to MEMORY.md lose no entries', { timeout: 60000 }, async t => {
  const dir = await tempDir(t)
  const worker = fileURLToPath(new URL('../test-support/add-worker.mjs', import.meta.url))
  const prefixList = ['alpha', 'bravo', 'charlie', 'delta']
  const count = 6

  function runWorker(prefix) {
    return new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [worker, dir, prefix, String(count)], {
        stdio: ['ignore', 'ignore', 'pipe'],
      })
      let stderr = ''
      child.stderr.setEncoding('utf8')
      child.stderr.on('data', chunk => {
        stderr += chunk
      })
      child.on('error', reject)
      child.on('close', code => {
        if (code === 0) resolve()
        else reject(new Error(`worker ${prefix} exited ${code}: ${stderr}`))
      })
    })
  }

  await Promise.all(prefixList.map(runWorker))
  const parsed = parseEntries(await readFile(path.join(dir, 'MEMORY.md'), 'utf8'))
  assert.equal(parsed.invalid.length, 0)
  assert.equal(parsed.entries.length, prefixList.length * count)
  assert.equal(new Set(parsed.entries.map(entry => entry.id)).size, parsed.entries.length)
  const bodies = parsed.entries.map(entry => entry.body)
  for (const prefix of prefixList) {
    for (let index = 0; index < count; index++) {
      assert.ok(bodies.includes(`${prefix} 并发条目 ${index}`))
    }
  }
  const leftovers = (await readdir(dir)).filter(name => name.endsWith('.tmp') || name === LOCK_FILE_NAME)
  assert.deepEqual(leftovers, [])
})

test('atomicWriteFile replaces content without leaving temp files', async t => {
  const dir = await tempDir(t)
  const target = path.join(dir, 'MEMORY.md')
  await atomicWriteFile(target, 'old')
  await atomicWriteFile(target, 'new')
  assert.equal(await readFile(target, 'utf8'), 'new')
  assert.deepEqual((await readdir(dir)).filter(name => name.endsWith('.tmp')), [])
})

test('atomicWriteFile cleans its temp file when the rename fails', async t => {
  const dir = await tempDir(t)
  const target = path.join(dir, 'USER.md')
  await mkdir(target)
  await assert.rejects(() => atomicWriteFile(target, 'content'))
  assert.equal((await stat(target)).isDirectory(), true)
  assert.deepEqual((await readdir(dir)).filter(name => name.endsWith('.tmp')), [])
})

test('atomicWriteFile retries transient EBUSY/EPERM rename errors and succeeds', async t => {
  const dir = await tempDir(t)
  const target = path.join(dir, 'MEMORY.md')
  const { rename: fsRename } = await import('node:fs/promises')
  let attempts = 0
  await atomicWriteFile(target, 'retried', {
    async rename(from, to) {
      attempts++
      if (attempts === 1) throw Object.assign(new Error('busy'), { code: 'EBUSY' })
      if (attempts === 2) throw Object.assign(new Error('perm'), { code: 'EPERM' })
      return fsRename(from, to)
    },
  })
  assert.equal(attempts, 3)
  assert.equal(await readFile(target, 'utf8'), 'retried')
  assert.deepEqual((await readdir(dir)).filter(name => name.endsWith('.tmp')), [])
})

test('three workers with a pre-seeded expired lock lose no entries and leave no lock behind', { timeout: 60000 }, async t => {
  const dir = await tempDir(t)
  const lockPath = path.join(dir, LOCK_FILE_NAME)
  await writeFile(lockPath, JSON.stringify({ pid: 999999, token: 'expired', at: Date.now() - 60000 }))
  const old = new Date(Date.now() - 60000)
  await utimes(lockPath, old, old)

  const worker = fileURLToPath(new URL('../test-support/add-worker.mjs', import.meta.url))
  const prefixes = ['one', 'two', 'three']
  const count = 4

  await Promise.all(prefixes.map(prefix => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [worker, dir, prefix, String(count)], {
      stdio: ['ignore', 'ignore', 'pipe'],
    })
    let stderr = ''
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', chunk => { stderr += chunk })
    child.on('error', reject)
    child.on('close', code => {
      if (code === 0) resolve()
      else reject(new Error(`worker ${prefix} exited ${code}: ${stderr}`))
    })
  })))

  const parsed = parseEntries(await readFile(path.join(dir, 'MEMORY.md'), 'utf8'))
  assert.equal(parsed.invalid.length, 0)
  assert.equal(parsed.entries.length, prefixes.length * count)
  assert.equal(new Set(parsed.entries.map(entry => entry.id)).size, parsed.entries.length)
  const leftovers = (await readdir(dir)).filter(name => name.endsWith('.tmp') || name === LOCK_FILE_NAME)
  assert.deepEqual(leftovers, [])
})
