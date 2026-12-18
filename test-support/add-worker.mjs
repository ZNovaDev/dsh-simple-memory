import { MemoryRepository } from '../lib/store.js'

const [dir, prefix, countText] = process.argv.slice(2)
const count = Number.parseInt(countText ?? '', 10)

try {
  if (!dir || !prefix || !Number.isInteger(count) || count < 1) {
    throw new Error('usage: add-worker.mjs <dir> <prefix> <count>')
  }
  const repo = new MemoryRepository({ dir, memoryLimit: 100000 })
  for (let index = 0; index < count; index++) {
    await repo.add('MEMORY.md', `${prefix} 并发条目 ${index}`)
  }
} catch (error) {
  console.error(error?.stack ?? String(error))
  process.exitCode = 1
}
