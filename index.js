import Schema from '@deepseek-ai/schemastery'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { createMemoryTool } from './lib/tool.js'
import { shouldInjectSnapshot } from './lib/subagent.js'
import { MEMORY_FILES_RPC_CHANNEL, createMemoryFilesRpcHandler } from './lib/rpc.js'
import { FIELD_NAMES, createRuntimeManager, readSettings } from './lib/runtime.js'

export const name = 'dsh-simple-memory'
export const inject = ['tools', 'systemPrompt']

/** Built-in sections end at 10200; keep the private memory text after them. */
export const SECTION_ORDER = 10500

export const Config = Schema.object({
  dir: Schema.string().default('~/.dsh/memories').description('USER.md 与 MEMORY.md 所在目录，支持 ~ 展开').volatile(),
  userLimit: Schema.natural().min(1).default(1375).description('USER.md 正文字符上限（至少 1）').volatile(),
  memoryLimit: Schema.natural().min(1).default(2200).description('MEMORY.md 正文字符上限（至少 1）').volatile(),
  allowSubagentWrites: Schema.boolean().default(false).description('是否允许子代理调用 memory 写入；默认只读，由主代理保存').volatile(),
  injectSubagents: Schema.boolean().default(true).description('是否把记忆快照注入子代理会话；关闭只影响子代理').volatile(),
})

export function apply(ctx, config) {
  const manager = createRuntimeManager({
    readConfig: () => config,
    onWarn: message => ctx.logger?.warn?.(message),
  })

  function registerTool(runtime) {
    return ctx.tools.register(createMemoryTool(defineTool, runtime.repository, {
      allowSubagentWrites: runtime.settings.allowSubagentWrites,
    }))
  }

  let current = manager.current()
  let disposeTool = registerTool(current)

  ctx.systemPrompt.section({
    name: 'dsh-simple-memory',
    order: SECTION_ORDER,
    interpolate: false,
    text: context => {
      const session = context?.session
      const runtime = manager.current()
      if (!shouldInjectSnapshot(session, runtime.settings.injectSubagents)) return ''
      return runtime.snapshots.get(session?.id)
    },
  })

  // Volatile Config fields are editable from the settings-backed plugin page.
  // A committed change updates the refs in place; refresh the runtime snapshot
  // cache and the tool definition (limits and read-only note) without a restart.
  ctx.on('loader/volatile-update', paths => {
    const changed = Array.isArray(paths) && paths.some(path => {
      const key = Array.isArray(path) ? path[0] : String(path).split('.')[0]
      return FIELD_NAMES.includes(key)
    })
    if (!changed) return
    try {
      readSettings(config)
    } catch (error) {
      ctx.logger?.warn?.(`dsh-simple-memory: 保留上一份配置：${error instanceof Error ? error.message : String(error)}`)
      return
    }
    current = manager.current()
    disposeTool()
    disposeTool = registerTool(current)
  })

  // The "记忆" conversation view reads and edits the two raw Markdown files
  // through this owner-only RPC channel. It accepts only the two file names;
  // the directory always comes from the current volatile Config above.
  ctx.inject(['connection', 'webServer'], scope => {
    scope.connection.rpc.handle(
      MEMORY_FILES_RPC_CHANNEL,
      createMemoryFilesRpcHandler({
        getRepository: () => manager.current().repository,
      }),
    )
  })

  ctx.effect(() => () => {
    disposeTool()
    manager.clear()
  })
}
