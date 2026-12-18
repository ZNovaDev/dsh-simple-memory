import { MEMORY_FILES, MemoryError } from './store.js'
import { isSubagentSession } from './subagent.js'
import { DEFAULT_IDLE_TTL_MS } from './snapshot.js'

/**
 * Build the single `memory` tool with the host-provided defineTool. Keeping the
 * builder injectable lets unit tests exercise the definition without importing
 * host packages.
 */
export function createMemoryTool(defineTool, repository, { allowSubagentWrites = false } = {}) {
  const { limits } = repository
  const description = [
    '维护跨会话的持久记忆（会话开始时注入的背景资料）。',
    `USER.md 记录用户的稳定事实和长期偏好（上限 ${limits['USER.md']} 字符）；MEMORY.md 记录环境、项目约定和学到的经验（上限 ${limits['MEMORY.md']} 字符）。`,
    '用 action=add 新增、replace 按 id 改写、remove 按 id 删除。每条正文必须是一行；上限只统计正文，不含 "- [id] (YYYY-MM-DD) " 前缀。',
    'id 必须原样取自当前记忆列表，仅 replace/remove 传入；content 仅 add/replace 传入，只填正文不要带 "- [id] (YYYY-MM-DD) " 前缀。',
    '不要重复 add 已有内容，修改已有条目请用 replace；上限不足时先删减、合并旧条目再写入。不要保存临时信息、猜测或敏感凭据。',
    `当前会话活跃期间记忆快照保持冻结；新写入的条目要到新会话或重载后才会读到。会话空闲超过 ${DEFAULT_IDLE_TTL_MS / 3_600_000} 小时后再次组装提示词会重新读盘，可能看到新的记忆。`,
  ]
  if (allowSubagentWrites !== true) {
    description.push('子代理会话只读，不能写入；需要保存时请把内容告诉主代理。')
  }
  return defineTool({
    name: 'memory',
    description: description.join(''),
    parameters: {
      action: {
        type: 'string',
        enum: ['add', 'replace', 'remove'],
        required: true,
        description: 'add 追加一条；replace 改写指定 id 的正文；remove 删除指定 id。',
      },
      file: {
        type: 'string',
        enum: MEMORY_FILES,
        required: true,
        description: 'USER.md 存用户长期偏好和稳定事实；MEMORY.md 存环境、项目约定与经验。',
      },
      id: {
        type: 'string',
        description: '4 位短 ID，按原样精确匹配。replace/remove 必填，add 必须省略。',
      },
      content: {
        type: 'string',
        description: '新的记忆正文，必须单行。add/replace 必填，remove 必须省略。',
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          action: { type: 'string', enum: ['add', 'replace', 'remove'], required: true },
          file: { type: 'string', enum: MEMORY_FILES, required: true },
          id: { type: 'string', required: true },
          used: { type: 'integer', required: true },
          limit: { type: 'integer', required: true },
        },
      },
      render(_args, value) {
        const verb = { add: '已新增', replace: '已改写', remove: '已删除' }[value.action]
        return [{ type: 'text', text: `${verb} ${value.file} [${value.id}]；当前占用 ${value.used}/${value.limit} 字符。` }]
      },
    },
    // Mutations share one directory lock, so running them sequentially through
    // the scheduler as well keeps the intent obvious.
    isConcurrencySafe: () => false,
    async execute(args, exec) {
      if (allowSubagentWrites !== true && isSubagentSession(exec?.agent?.session)) {
        throw new MemoryError('子代理只读：不能写入持久记忆，请把值得保存的内容交给主代理处理。', 'SUBAGENT_WRITE_DENIED')
      }
      return repository.mutate(args.action, args.file, { id: args.id, content: args.content })
    },
  })
}
