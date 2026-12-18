window.__ModuleLoader__.load({
  id: 'dsh-simple-memory',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'dsh-simple-memory'
    const ROW_KEY = 'dsh-simple-memory#dsh-simple-memory'
    const FIELD_KEYS = ['dir', 'userLimit', 'memoryLimit', 'allowSubagentWrites', 'injectSubagents']
    const MEMORY_FILES = ['USER.md', 'MEMORY.md']
    const FILES_RPC_CHANNEL = '/dsh-simple-memory'
    const FILES_RPC_READ = 'read'
    const FILES_RPC_WRITE = 'write'
    const FILES_RPC_ADD = 'add'
    const FILES_RPC_REPLACE = 'replace'
    const FILES_RPC_REMOVE = 'remove'
    const FILES_RPC_PREFIX = 'dsh-simple-memory/'
    const MEMORY_ENTRY_PATTERN = /^- \[([0-9a-z]{4})\] \((\d{4}-\d{2}-\d{2})\) (.+)$/
    // Keep a dirty draft only in this page's memory, so leaving the View tab
    // and coming back can restore it. A page reload or plugin reload clears it.
    let rememberedDraft = null

    const en = {
      summary: 'Directory, character limits for both memory files, and subagent read/write policy.',
      loading: 'Loading the current configuration…',
      unavailable: 'Configuration is unavailable right now.',
      readOnly: 'This profile does not allow configuration writes.',
      intro: 'These settings are stored in the current profile. Saving applies them immediately and clears cached snapshots for live sessions, so they read the memory files again on their next assembly. Restoring defaults removes your custom overrides immediately as well.',
      dirLabel: 'Memory directory',
      dirHint: 'Directory containing USER.md and MEMORY.md. A leading ~ expands to your home directory.',
      dirRequired: 'Enter a non-empty directory.',
      userLimitLabel: 'USER.md character limit',
      memoryLimitLabel: 'MEMORY.md character limit',
      limitHint: 'Counts body text only. Must be a whole number of at least 1.',
      limitInteger: 'Enter a whole number of at least 1.',
      subagentGroup: 'Subagents',
      allowWritesLabel: 'Allow subagents to write',
      allowWritesHint: 'When off, subagents are read-only and the main agent saves memory.',
      injectLabel: 'Inject the memory snapshot into subagents',
      injectHint: 'When off, subagents receive no memory section; main sessions are unchanged.',
      save: 'Save',
      saving: 'Saving…',
      reset: 'Restore defaults',
      resetting: 'Restoring…',
      savedNotice: 'Saved and applied. Live sessions will read memory again on their next assembly.',
      resetDoneNotice: 'Defaults restored.',
      saveFailed: 'Save failed: the configuration was rejected or changed. Check the values and try again.',
      resetFailed: 'Could not restore defaults. Please try again.',
      dirtyNotice: 'Unsaved changes.',
      invalidSummary: 'Fix the highlighted fields first.',
      externalChange: 'The configuration was updated elsewhere. Your unsaved edits were kept; review them and save again.',
      viewLabel: 'Memory',
      viewTitle: 'Memory files',
      viewGlobal: 'Global · shared by all sessions',
      viewIntro: 'USER.md and MEMORY.md are global long-term memory shared by every session. Saving only writes them to disk and does not refresh the prompt snapshot already loaded for the current active session; new sessions, a reload, or rejoining after 24 hours idle will read the edit.',
      viewDirectory: 'Directory: {directory}',
      viewTabsLabel: 'Choose a memory file',
      viewUsage: 'Body text {used} / {limit} characters',
      viewInvalidCount: '{count} invalid lines',
      viewOverBy: '{over} characters over the limit',
      viewLoading: 'Reading from disk…',
      viewLoadFailed: 'Could not load the file:',
      viewRetry: 'Retry',
      viewRefresh: 'Refresh',
      viewRefreshedNotice: 'Reloaded from disk.',
      viewEmptyExisting: 'This file is empty. Choose Edit to start writing; one entry per line, with format and the character limit checked on save.',
      viewEmptyMissing: 'This file does not exist yet. Choose Edit to write the first entry; saving will create it.',
      viewInvalidWarning: 'These lines do not match the memory format. Choose Edit to correct them before saving; the memory tool cannot write this file until they are fixed.',
      viewInvalidLine: 'Line {line}: {reason}',
      viewEdit: 'Edit',
      viewEditorLabel: 'Edit raw {file}',
      viewEditHint: 'One entry per line: "- [4 lowercase letters or digits] (YYYY-MM-DD) body". Saving checks the format, duplicate IDs and the body character limit.',
      viewCancelEdit: 'Cancel editing',
      viewDirty: 'Unsaved changes.',
      viewDraftRestored: 'Restored the unsaved draft. It has not been saved.',
      viewSavedNotice: 'Saved to disk. This active session keeps its loaded prompt snapshot; new sessions, a reload, or rejoining after 24 hours idle will read the change.',
      viewSaveFailed: 'Could not save:',
      viewConflictNotice: 'This file changed on disk after your draft was loaded. Saving is disabled so the draft will not overwrite it, and your draft is still here. Reloading from disk will discard the draft and read the latest version.',
      viewReloadAction: 'Reload from disk',
      viewSaveFailedNearButton: 'Save failed. See the message above.',
      viewConflictNearButton: 'The file on disk changed. Saving is disabled; reload to see the latest version.',
      viewDiscardCancelConfirm: 'This draft has unsaved changes. Discarding them cannot be undone.',
      viewDiscardReloadConfirm: 'Reloading from disk will discard your unsaved draft and show the latest version on disk. Continue?',
      viewKeepEditing: 'Keep editing',
      viewDiscardCancelAction: 'Discard draft',
      viewDiscardReloadAction: 'Discard draft and reload',
      viewModeLabel: 'Display mode',
      viewModeEntries: 'Memory list',
      viewModeSource: 'Source file',
      viewEntriesEmptyExisting: 'No memories to show yet. Choose Add entry to write the first one, or switch to Source file to edit the raw file.',
      viewEntriesEmptyMissing: 'This file does not exist yet. Choose Add entry to write the first one; saving will create it.',
      viewInvalidEmpty: 'No valid memories to show. Switch to Source file and fix the format errors listed above first.',
      viewInvalidWarningList: 'Some lines do not match the memory format. Switch to Source file to fix them before adding, removing or saving; the memory tool cannot write this file until they are fixed.',
      viewAddEntry: 'Add entry',
      viewAddLabel: 'Add to {file}',
      viewAddHint: 'Write only the content. The plugin generates the 4-character ID and uses today as the date.',
      viewAddUsage: 'This entry: {count} characters. After saving: {after} / {limit} characters, {remaining} left',
      viewAddPlaceholder: 'One thing worth remembering…',
      viewAddSubmit: 'Add',
      viewAdding: 'Adding…',
      viewAddCancel: 'Cancel',
      viewAddedNotice: 'Added memory [{id}] and saved it to disk. This active session keeps its loaded prompt snapshot; new sessions, a reload, or rejoining after 24 hours idle will read it.',
      viewAddFailed: 'Could not add the entry:',
      viewDelete: 'Delete',
      viewDeleteAria: 'Delete memory {id}',
      viewDeleteConfirm: 'Delete this entry?',
      viewDeleting: 'Deleting…',
      viewRemovedNotice: 'Deleted memory [{id}] from disk; the previous version is kept in the .bak file.',
      viewDeleteFailed: 'Could not delete the entry:',
      viewActionFailedNearButton: 'Action failed. See the message above.',
      viewDiscardEntriesConfirm: 'Returning to the memory list will discard your unsaved source draft. Continue?',
      rpcUnavailable: 'Memory file connection is not ready. Reload the plugin or restart DeepSeek Harness and try again.',
      rpcBadResponse: 'The memory file channel returned an unexpected response.',
      viewSingleLineError: 'Single line only; remove line breaks before saving.',
      viewEntryPrefixError: 'Enter only the entry body; leave out the "- [id] (YYYY-MM-DD) " prefix.',
      viewDraftVerifying: 'Verifying the latest file on disk before enabling Save…',
      viewDraftVerifyFailed: 'Could not verify the file on disk; saving is disabled until verification succeeds or you discard the draft.',
      viewDraftDirChanged: 'The memory directory changed elsewhere. Discard this draft to load the new directory.',
      viewRetryVerify: 'Retry verification',
      viewEditEntry: 'Edit',
      viewEditEntryAria: 'Edit memory {id}',
      viewEditEntryLabel: 'Edit memory [{id}]',
      viewEditEntryHint: 'Single line only. Saving updates this entry\'s date to today.',
      viewEditEntryUsage: 'Edited: {count} characters. After saving: {after} / {limit} characters, {remaining} left',
      viewReplacedNotice: 'Updated memory [{id}] and saved it to disk. This active session keeps its loaded prompt snapshot; new sessions, a reload, or rejoining after 24 hours idle will read it.',
      viewReplaceFailed: 'Could not update the entry:',
    }

    const zh = {
      summary: '记忆目录、两份文件的字数上限，以及子代理的读写策略。',
      loading: '正在读取当前配置…',
      unavailable: '配置暂时不可用。',
      readOnly: '当前 profile 不允许写入配置。',
      intro: '这些配置保存在当前 profile。保存后立即生效，并清空已有会话的快照缓存；它们下次组装提示词时会重新读取记忆。恢复默认也会立即移除你的自定义覆盖。',
      dirLabel: '记忆目录',
      dirHint: 'USER.md 与 MEMORY.md 所在目录；开头的 ~ 会展开为用户主目录。',
      dirRequired: '请填写非空目录。',
      userLimitLabel: 'USER.md 字数上限',
      memoryLimitLabel: 'MEMORY.md 字数上限',
      limitHint: '只统计正文，必须是不小于 1 的整数。',
      limitInteger: '请填写不小于 1 的整数。',
      subagentGroup: '子代理',
      allowWritesLabel: '允许子代理写入',
      allowWritesHint: '关闭时子代理只读，由主代理保存记忆。',
      injectLabel: '向子代理注入记忆快照',
      injectHint: '关闭后子代理收不到记忆段，主会话不受影响。',
      save: '保存',
      saving: '保存中…',
      reset: '恢复默认',
      resetting: '恢复中…',
      savedNotice: '已保存并生效；已有会话下次组装时会重新读取记忆。',
      resetDoneNotice: '已恢复默认值。',
      saveFailed: '保存未成功：配置被拒绝或已发生变化，请检查后重试。',
      resetFailed: '恢复默认未成功，请重试。',
      dirtyNotice: '有未保存的修改。',
      invalidSummary: '请先修正标红的字段。',
      externalChange: '配置已在别处更新；你的未保存修改仍保留，请检查后重新保存。',
      viewLabel: '记忆',
      viewTitle: '记忆文件',
      viewGlobal: '全局 · 所有会话共用',
      viewIntro: 'USER.md 与 MEMORY.md 是所有会话共用的全局长期记忆。保存只写入磁盘，不刷新当前活跃会话已装载的提示词快照；新会话、重新加载，或空闲超过 24 小时后重新组装时会读到改动。',
      viewDirectory: '目录：{directory}',
      viewTabsLabel: '选择记忆文件',
      viewUsage: '正文占用 {used} / {limit} 字符',
      viewInvalidCount: '格式无效 {count} 行',
      viewOverBy: '超出 {over} 字符',
      viewLoading: '正在读取磁盘内容…',
      viewLoadFailed: '读取失败：',
      viewRetry: '重试',
      viewRefresh: '刷新',
      viewRefreshedNotice: '已从磁盘重新读取。',
      viewEmptyExisting: '这个文件目前还是空的。点“编辑”开始写入；每行一条记忆，保存时会校验格式、重复 ID 和字数上限。',
      viewEmptyMissing: '文件尚未创建。点“编辑”写第一条记忆，保存时会创建文件。',
      viewInvalidWarning: '以下行不符合记忆格式，先点“编辑”修正后才能保存；写入工具暂时也无法修改这个文件。',
      viewInvalidLine: '第 {line} 行：{reason}',
      viewEdit: '编辑',
      viewEditorLabel: '编辑 {file} 原文',
      viewEditHint: '每行一条：- [4 位小写字母或数字 ID] (YYYY-MM-DD) 正文。保存前会校验格式、重复 ID 和正文上限。',
      viewCancelEdit: '取消编辑',
      viewDirty: '有未保存的修改。',
      viewDraftRestored: '已恢复未保存的草稿；它还没有写入磁盘。',
      viewSavedNotice: '已保存到磁盘；当前活跃会话的提示词快照暂不更新，新会话、重新加载，或空闲超过 24 小时后会读到改动。',
      viewSaveFailed: '保存未成功：',
      viewConflictNotice: '磁盘上的文件在草稿载入后已被其它会话、工具或手动编辑修改。为避免覆盖，保存已禁用，你的草稿仍然保留；点“重新载入磁盘内容”会放弃草稿并读取最新版本。',
      viewReloadAction: '重新载入磁盘内容',
      viewSaveFailedNearButton: '保存未成功，详情见上方提示。',
      viewConflictNearButton: '磁盘内容已变化，保存已禁用，请重新载入。',
      viewDiscardCancelConfirm: '当前草稿还有未保存的修改，放弃后这些修改会丢失。',
      viewDiscardReloadConfirm: '重新载入会放弃当前未保存的草稿，改为显示磁盘上的最新内容。继续吗？',
      viewKeepEditing: '继续编辑',
      viewDiscardCancelAction: '放弃修改',
      viewDiscardReloadAction: '放弃草稿并重新载入',
      viewModeLabel: '显示方式',
      viewModeEntries: '记忆列表',
      viewModeSource: '源文件',
      viewEntriesEmptyExisting: '这里还没有可显示的记忆。点“添加一条”写第一条，或切到“源文件”直接编辑。',
      viewEntriesEmptyMissing: '文件尚未创建。点“添加一条”写第一条记忆，保存时会创建文件。',
      viewInvalidEmpty: '没有可显示的有效记忆；请先切到“源文件”修正上面的格式错误。',
      viewInvalidWarningList: '以下行不符合记忆格式，请切到“源文件”修正后再增删或保存；写入工具暂时也无法修改这个文件。',
      viewAddEntry: '添加一条',
      viewAddLabel: '添加到 {file}',
      viewAddHint: '只填正文；插件会自动生成 4 位短 ID，日期用今天。',
      viewAddUsage: '本条正文 {count} 字符；保存后占用 {after} / {limit}，还剩 {remaining} 字符',
      viewAddPlaceholder: '写一条值得长期记住的内容…',
      viewAddSubmit: '添加',
      viewAdding: '添加中…',
      viewAddCancel: '取消',
      viewAddedNotice: '已添加记忆 [{id}] 并保存到磁盘；当前活跃会话的提示词快照暂不更新，新会话、重新加载，或空闲超过 24 小时后会读到。',
      viewAddFailed: '添加未成功：',
      viewDelete: '删除',
      viewDeleteAria: '删除记忆 {id}',
      viewDeleteConfirm: '删除这一条？',
      viewDeleting: '删除中…',
      viewRemovedNotice: '已删除记忆 [{id}] 并保存到磁盘；上一版保留在 .bak 文件里。',
      viewDeleteFailed: '删除未成功：',
      viewActionFailedNearButton: '操作未成功，详情见上方提示。',
      viewDiscardEntriesConfirm: '切回记忆列表会放弃当前未保存的源文件草稿。继续吗？',
      rpcUnavailable: '记忆文件连接尚未就绪，请重新加载插件或重启 DeepSeek Harness 后重试。',
      rpcBadResponse: '记忆文件通道返回了意外响应。',
      viewSingleLineError: '仅支持单行正文，请先去除换行。',
      viewEntryPrefixError: '只填正文，不要包含“- [id] (YYYY-MM-DD) ”前缀。',
      viewDraftVerifying: '正在校验磁盘最新状态，校验完成前暂不能保存…',
      viewDraftVerifyFailed: '校验磁盘文件失败；在重试校验或放弃草稿前暂不能保存。',
      viewDraftDirChanged: '记忆目录已在别处变更，请先放弃当前草稿并重新载入新目录。',
      viewRetryVerify: '重试校验',
      viewEditEntry: '编辑',
      viewEditEntryAria: '编辑记忆 {id}',
      viewEditEntryLabel: '编辑记忆 [{id}]',
      viewEditEntryHint: '仅支持单行；保存后该条目的日期会刷新为今天。',
      viewEditEntryUsage: '改后正文 {count} 字符；保存后占用 {after} / {limit}，还剩 {remaining} 字符',
      viewReplacedNotice: '已更新记忆 [{id}] 并保存到磁盘；当前活跃会话的提示词快照暂不更新，新会话、重新加载，或空闲超过 24 小时后会读到。',
      viewReplaceFailed: '更新未成功：',
    }

    const CONFIG_CSS = `
.dsm-root { display: flex; flex-direction: column; gap: 12px; }
.dsm-note { margin: 0; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-tertiary); }
.dsm-fields { display: flex; flex-direction: column; }
.dsm-field { display: flex; flex-direction: column; gap: 6px; padding: 12px 0; }
.dsm-field + .dsm-field { border-top: 0.5px solid var(--dsw-alias-border-l2); }
.dsm-label { font-size: 13px; font-weight: 500; line-height: 1.5; color: var(--dsw-alias-label-primary); }
.dsm-input { height: 34px; padding: 0 12px; border: 0.5px solid var(--dsw-alias-border-l4); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-layer-3); color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; line-height: 1.5; }
.dsm-input:focus-visible { outline: none; border-color: var(--dsw-alias-state-business-primary); }
.dsm-input:disabled { color: var(--dsw-alias-label-tertiary); cursor: default; }
.dsm-input[aria-invalid='true'] { border-color: var(--dsw-alias-state-error-primary); }
.dsm-hint { margin: 0; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-tertiary); }
.dsm-error { margin: 0; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-state-error-primary); }
.dsm-group-title { margin: 4px 0 0; padding-top: 12px; border-top: 0.5px solid var(--dsw-alias-border-l2); font-size: 12px; font-weight: 500; line-height: 1.5; color: var(--dsw-alias-label-secondary); }
.dsm-switch-field { display: flex; flex-direction: column; gap: 6px; padding: 12px 0; }
.dsm-switch-field + .dsm-switch-field { border-top: 0.5px solid var(--dsw-alias-border-l2); }
.dsm-switch-head { display: flex; align-items: center; gap: 8px; }
.dsm-switch-head .dsm-label { flex: 1; min-width: 0; }
.dsm-switch { box-sizing: border-box; position: relative; flex: 0 0 auto; width: 36px; height: 20px; padding: 2px; border: 0; border-radius: 999px; background: var(--dsw-alias-border-l3); cursor: pointer; }
.dsm-switch[aria-checked='true'] { background: var(--dsw-alias-brand-primary); }
.dsm-switch:disabled { cursor: default; opacity: 0.5; }
.dsm-switch:focus-visible { outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 2px; }
.dsm-thumb { display: block; width: 16px; height: 16px; border-radius: 50%; background: var(--dsw-alias-label-primary-foreground); transition: transform 120ms ease; }
.dsm-switch[aria-checked='false'] .dsm-thumb { background: var(--dsw-alias-switch-thumb); }
.dsm-switch[aria-checked='true'] .dsm-thumb { transform: translateX(16px); }
.dsm-footer { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding-top: 16px; }
.dsm-status { flex: 1 1 160px; min-width: 0; margin: 0; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }
.dsm-status[data-kind='error'] { color: var(--dsw-alias-label-error); }
.dsm-actions { display: flex; align-items: center; gap: 8px; margin-left: auto; }
.dsm-save, .dsm-reset { appearance: none; border-radius: var(--dsw-radius-md); padding: 5px 14px; font: inherit; font-size: 13px; line-height: 1.5; cursor: pointer; white-space: nowrap; }
.dsm-save { border: 1px solid transparent; background: var(--dsw-alias-label-primary); color: var(--dsw-alias-bg-layer-3); }
.dsm-reset { border: 0.5px solid var(--dsw-alias-border-l4); background: transparent; color: var(--dsw-alias-label-primary); }
.dsm-save:disabled, .dsm-reset:disabled { opacity: 0.4; cursor: default; }
.dsm-save:focus-visible, .dsm-reset:focus-visible { outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 1px; }
`
    const VIEW_CSS = `
.dsmv-root { box-sizing: border-box; display: flex; flex-direction: column; gap: 14px; width: 100%; max-width: 960px; margin: 0 auto; padding: 20px 24px 28px; color: var(--dsw-alias-label-primary); }
.dsmv-head { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.dsmv-title-row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.dsmv-title { margin: 0; font-size: 18px; font-weight: 600; line-height: 1.4; color: var(--dsw-alias-label-primary); }
.dsmv-badge { display: inline-flex; align-items: center; padding: 1px 8px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 999px; background: var(--dsw-alias-bg-layer-3); color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.6; white-space: nowrap; }
.dsmv-badge-error { border-color: var(--dsw-alias-state-error-primary); color: var(--dsw-alias-label-error); }
.dsmv-intro { margin: 0; max-width: 840px; font-size: 13px; line-height: 1.65; color: var(--dsw-alias-label-secondary); }
.dsmv-directory { margin: 0; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-tertiary); overflow-wrap: anywhere; }
.dsmv-panel { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.dsmv-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; min-width: 0; }
.dsmv-tabs { display: inline-flex; align-items: center; gap: 4px; }
.dsmv-mode { display: inline-flex; align-items: center; gap: 4px; margin-left: 2px; padding-left: 8px; border-left: 0.5px solid var(--dsw-alias-border-l2); }
.dsmv-file { appearance: none; height: 30px; padding: 0 12px; border: 0.5px solid transparent; border-radius: var(--dsw-radius-md); background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 13px; font-weight: 500; line-height: 1.5; cursor: pointer; }
.dsmv-file[aria-selected='true'], .dsmv-file[aria-pressed='true'] { border-color: var(--dsw-alias-border-l3); background: var(--dsw-alias-bg-layer-3); color: var(--dsw-alias-label-primary); }
.dsmv-file:disabled { opacity: 0.55; cursor: default; }
.dsmv-file:focus-visible { outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 1px; }
.dsmv-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin-left: auto; min-width: 0; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-tertiary); }
.dsmv-usage { font-variant-numeric: tabular-nums; white-space: nowrap; }
.dsmv-usage[data-over='true'] { color: var(--dsw-alias-label-error); font-weight: 500; }
.dsmv-content { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.dsmv-preview { box-sizing: border-box; width: 100%; min-height: 180px; max-height: 60vh; margin: 0; padding: 16px 18px; overflow: auto; border: 0.5px solid var(--dsw-alias-border-l3); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-layer-3); color: var(--dsw-alias-label-primary); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace; font-size: 13px; line-height: 1.7; white-space: pre-wrap; overflow-wrap: anywhere; tab-size: 2; }
.dsmv-preview:focus-visible { outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 1px; }
.dsmv-empty { box-sizing: border-box; display: flex; align-items: center; justify-content: center; width: 100%; min-height: 180px; padding: 24px; border: 0.5px dashed var(--dsw-alias-border-l4); border-radius: var(--dsw-radius-md); color: var(--dsw-alias-label-tertiary); font-size: 13px; line-height: 1.65; text-align: center; }
.dsmv-editor-label { margin: 0; font-size: 13px; font-weight: 500; line-height: 1.5; color: var(--dsw-alias-label-primary); }
.dsmv-hint { margin: 0; font-size: 12px; line-height: 1.55; color: var(--dsw-alias-label-tertiary); }
.dsmv-inline-error { margin: 0; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-error); }
.dsmv-editor { box-sizing: border-box; display: block; width: 100%; min-height: 320px; height: 48vh; max-height: 70vh; resize: vertical; padding: 16px 18px; border: 0.5px solid var(--dsw-alias-border-l4); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-layer-3); color: var(--dsw-alias-label-primary); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace; font-size: 13px; line-height: 1.7; tab-size: 2; caret-color: var(--dsw-alias-label-primary); }
.dsmv-editor:focus-visible { outline: none; border-color: var(--dsw-alias-state-business-primary); }
.dsmv-editor:disabled { opacity: 0.6; cursor: default; }
.dsmv-list { display: flex; flex-direction: column; gap: 8px; list-style: none; margin: 0; padding: 0; }
.dsmv-entry { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 12px 14px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-layer-3); }
.dsmv-entry-main { display: flex; flex: 1 1 auto; flex-direction: column; gap: 4px; min-width: 0; }
.dsmv-entry-body { margin: 0; font-size: 13px; line-height: 1.65; color: var(--dsw-alias-label-primary); white-space: pre-wrap; overflow-wrap: anywhere; }
.dsmv-entry-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; font-size: 11px; line-height: 1.5; color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums; }
.dsmv-entry-id { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace; }
.dsmv-entry-actions { display: flex; flex: 0 1 auto; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 6px; }
.dsmv-entry-confirm { margin: 0; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }
.dsmv-entry-delete { appearance: none; padding: 2px 10px; border: 0.5px solid var(--dsw-alias-border-l4); border-radius: var(--dsw-radius-md); background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; line-height: 1.6; cursor: pointer; }
.dsmv-entry-delete:disabled { opacity: 0.4; cursor: default; }
.dsmv-entry-delete:focus-visible { outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 1px; }
.dsmv-add-card { display: flex; flex-direction: column; gap: 8px; padding: 12px 14px; border: 0.5px solid var(--dsw-alias-border-l3); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-layer-3); }
.dsmv-add-input { box-sizing: border-box; display: block; width: 100%; min-height: 58px; padding: 8px 12px; border: 0.5px solid var(--dsw-alias-border-l4); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-layer-3); color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; resize: vertical; }
.dsmv-add-input:focus-visible { outline: none; border-color: var(--dsw-alias-state-business-primary); }
.dsmv-add-input:disabled { opacity: 0.6; cursor: default; }
.dsmv-add-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin: 0; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums; }
.dsmv-add-meta[data-over='true'] { color: var(--dsw-alias-label-error); }
.dsmv-add-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px; }
.dsmv-footer { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; min-width: 0; }
.dsmv-footer-status { flex: 1 1 120px; min-width: 0; margin: 0; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }
.dsmv-actions { display: flex; align-items: center; gap: 8px; margin-left: auto; }
.dsmv-btn { appearance: none; border: 1px solid transparent; border-radius: var(--dsw-radius-md); padding: 5px 14px; font: inherit; font-size: 13px; line-height: 1.5; white-space: nowrap; cursor: pointer; }
.dsmv-btn-primary { background: var(--dsw-alias-label-primary); color: var(--dsw-alias-bg-layer-3); }
.dsmv-btn-secondary { border: 0.5px solid var(--dsw-alias-border-l4); background: transparent; color: var(--dsw-alias-label-primary); }
.dsmv-btn-danger { border: 0.5px solid var(--dsw-alias-state-error-primary); background: transparent; color: var(--dsw-alias-label-error); }
.dsmv-btn-small { padding: 2px 10px; font-size: 12px; }
.dsmv-btn:disabled { opacity: 0.4; cursor: default; }
.dsmv-btn:focus-visible { outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 1px; }
.dsmv-banner { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 8px 12px; padding: 10px 12px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-layer-3); }
.dsmv-banner-text { flex: 1 1 240px; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.dsmv-banner-message { margin: 0; font-size: 12px; line-height: 1.6; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.dsmv-banner[data-kind='success'] .dsmv-banner-message { color: var(--dsw-alias-label-primary); }
.dsmv-banner[data-kind='error'] .dsmv-banner-message { color: var(--dsw-alias-label-error); }
.dsmv-invalid-list { margin: 0; padding-left: 18px; font-size: 12px; line-height: 1.6; color: var(--dsw-alias-label-error); overflow-wrap: anywhere; }
.dsmv-state { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; padding: 24px 0; }
.dsmv-state-text { margin: 0; font-size: 13px; line-height: 1.6; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.dsmv-state[data-kind='error'] .dsmv-state-text { color: var(--dsw-alias-label-error); }
.dsmv-banner:focus-visible { outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary)); outline-offset: 1px; }
.dsmv-sr { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
@media (max-width: 640px) { .dsmv-root { padding: 16px 14px 24px; } .dsmv-meta { margin-left: 0; } .dsmv-actions { margin-left: 0; } }
`
    const CSS = `${CONFIG_CSS}\n${VIEW_CSS}`

    function normalizeSaved(value) {
      const v = value && typeof value === 'object' ? value : {}
      return {
        dir: typeof v.dir === 'string' ? v.dir : '~/.dsh/memories',
        userLimit: Number.isInteger(v.userLimit) ? v.userLimit : 1375,
        memoryLimit: Number.isInteger(v.memoryLimit) ? v.memoryLimit : 2200,
        allowSubagentWrites: typeof v.allowSubagentWrites === 'boolean' ? v.allowSubagentWrites : false,
        injectSubagents: typeof v.injectSubagents === 'boolean' ? v.injectSubagents : true,
      }
    }

    function draftFromSaved(saved) {
      return {
        dir: saved.dir,
        userLimit: String(saved.userLimit),
        memoryLimit: String(saved.memoryLimit),
        allowSubagentWrites: saved.allowSubagentWrites,
        injectSubagents: saved.injectSubagents,
      }
    }

    function validateDraft(draft) {
      const errors = {}
      if (typeof draft.dir !== 'string' || draft.dir.trim() === '') errors.dir = 'dirRequired'
      for (const key of ['userLimit', 'memoryLimit']) {
        const text = String(draft[key]).trim()
        if (!/^[0-9]+$/.test(text) || !Number.isSafeInteger(Number(text)) || Number(text) < 1) {
          errors[key] = 'limitInteger'
        }
      }
      return errors
    }

    function valuesFromDraft(draft) {
      return {
        dir: draft.dir.trim(),
        userLimit: Number(draft.userLimit),
        memoryLimit: Number(draft.memoryLimit),
        allowSubagentWrites: draft.allowSubagentWrites === true,
        injectSubagents: draft.injectSubagents === true,
      }
    }

    function buildSaveOps(draft, saved, keys = FIELD_KEYS) {
      const values = valuesFromDraft(draft)
      const ops = []
      for (const key of keys) {
        if (values[key] !== saved[key]) ops.push({ op: 'set', path: [key], value: values[key] })
      }
      return ops
    }

    function buildResetOps(user) {
      const ops = []
      if (!user || typeof user !== 'object') return ops
      for (const key of FIELD_KEYS) {
        if (Object.prototype.hasOwnProperty.call(user, key)) ops.push({ op: 'unset', path: [key] })
      }
      return ops
    }

    function describeError(error) {
      const message = error && typeof error.message === 'string' ? error.message : String(error)
      return message.slice(0, 200)
    }

    function formatMessage(template, values) {
      return String(template).replace(/\{(\w+)\}/g, (match, key) => {
        return values && Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : match
      })
    }

    function analyzeDraftText(text, limit) {
      const seen = new Map()
      let used = 0
      let invalidCount = 0
      const lines = String(text ?? '').replace(/^\uFEFF/, '').split(/\r?\n/)
      for (let index = 0; index < lines.length; index++) {
        const raw = lines[index]
        if (raw.trim() === '') continue
        const match = MEMORY_ENTRY_PATTERN.exec(raw)
        if (!match) {
          invalidCount++
          continue
        }
        const body = match[3].trim()
        if (body === '') {
          invalidCount++
          continue
        }
        const id = match[1]
        if (seen.has(id)) {
          invalidCount++
          continue
        }
        seen.set(id, index + 1)
        used += [...body].length
      }
      return { used, limit, over: Math.max(0, used - limit), invalidCount }
    }

    function parseMemoryEntries(text) {
      const entries = []
      const seen = new Set()
      const lines = String(text ?? '').replace(/^\uFEFF/, '').split(/\r?\n/)
      for (const raw of lines) {
        if (raw.trim() === '') continue
        const match = MEMORY_ENTRY_PATTERN.exec(raw)
        if (!match) continue
        const body = match[3].trim()
        if (body === '' || seen.has(match[1])) continue
        seen.add(match[1])
        entries.push({ id: match[1], date: match[2], body })
      }
      return entries
    }

    function normalizeLineEndings(text) {
      return String(text ?? '').replace(/\r\n/g, '\n')
    }

    function validateSingleLineEntry(rawText, currentUsed, limit, previousBody = '') {
      const source = String(rawText ?? '')
      const hasNewline = /[\r\n\u2028\u2029]/.test(source)
      const trimmed = source.trim()
      const hasPrefix = MEMORY_ENTRY_PATTERN.test(trimmed)
      const count = [...trimmed].length
      const prevCount = previousBody ? [...previousBody].length : 0
      const after = Math.max(0, currentUsed - prevCount + count)
      const over = Math.max(0, after - limit)
      const remaining = Math.max(0, limit - after)
      const unchanged = previousBody !== '' && trimmed === previousBody
      const canSubmit = trimmed !== '' && !hasNewline && !hasPrefix && over === 0 && !unchanged
      return { trimmed, hasNewline, hasPrefix, count, after, over, remaining, unchanged, canSubmit }
    }

    function reconcileConfigSavedChange({ saved, savedSig, prevEdited, prevDraft, pendingExpectedSig }) {
      if (pendingExpectedSig !== null && savedSig === pendingExpectedSig) {
        return {
          kind: 'own',
          clearPending: true,
          edited: {},
          draft: draftFromSaved(saved),
          noticeKey: null,
        }
      }
      const editedKeys = FIELD_KEYS.filter(key => prevEdited[key] === true)
      const prevValues = valuesFromDraft(prevDraft)
      const dirty = editedKeys.some(key => prevValues[key] !== saved[key])
      if (dirty) {
        const nextDraft = draftFromSaved(saved)
        for (const key of editedKeys) nextDraft[key] = prevDraft[key]
        return {
          kind: 'external-dirty',
          clearPending: false,
          edited: prevEdited,
          draft: nextDraft,
          noticeKey: 'externalChange',
        }
      }
      return {
        kind: 'external-clean',
        clearPending: false,
        edited: {},
        draft: draftFromSaved(saved),
        noticeKey: null,
      }
    }

    function shouldClearPendingOnMutateResult(accepted, currentSavedSig, expectedSig) {
      if (!accepted) return true
      return currentSavedSig === expectedSig
    }

    function reconcileRestoredDraft(restoredLoaded, rpcResult) {
      if (!rpcResult || rpcResult.ok !== true) {
        const message = rpcResult && rpcResult.error && typeof rpcResult.error.message === 'string'
          ? rpcResult.error.message
          : ''
        return { status: 'verify-failed', canSave: false, conflict: false, loaded: restoredLoaded, errorMessage: message }
      }
      const latest = rpcResult.value
      if (latest.directory !== restoredLoaded.directory) {
        return { status: 'dir-changed', canSave: false, conflict: false, loaded: latest }
      }
      if (latest.revision !== restoredLoaded.revision) {
        // Keep the original baseline until the user explicitly discards the
        // draft. Saving against latest.revision here would silently overwrite
        // whatever another session or tool wrote while this draft was parked.
        return { status: 'conflict', canSave: false, conflict: true, loaded: restoredLoaded }
      }
      return { status: 'ready', canSave: true, conflict: false, loaded: latest }
    }

    function canSaveSourceDraft({ busy = null, dirty = false, verifyState = 'idle', conflict = false } = {}) {
      return busy === null && dirty === true && verifyState === 'idle' && conflict !== true
    }

    function isStaleEntryError(code) {
      return code === `${FILES_RPC_PREFIX}CONFLICT` || code === `${FILES_RPC_PREFIX}ENTRY_NOT_FOUND`
    }

    const helpers = {
      dictionaries: { en, zh },
      normalizeSaved,
      draftFromSaved,
      validateDraft,
      valuesFromDraft,
      buildSaveOps,
      buildResetOps,
      formatMessage,
      analyzeDraftText,
      parseMemoryEntries,
      normalizeLineEndings,
      validateSingleLineEntry,
      reconcileConfigSavedChange,
      shouldClearPendingOnMutateResult,
      reconcileRestoredDraft,
      canSaveSourceDraft,
      isStaleEntryError,
      filesRpc: {
        channel: FILES_RPC_CHANNEL,
        read: FILES_RPC_READ,
        write: FILES_RPC_WRITE,
        add: FILES_RPC_ADD,
        replace: FILES_RPC_REPLACE,
        remove: FILES_RPC_REMOVE,
      },
      css: CSS,
    }

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { en, zh }), 'dsh-simple-memory: dictionaries')
      const t = ctx.locale.bind(NS)

      let rpcCaller
      ctx.inject(['connection'], scope => {
        scope.effect(() => {
          const caller = scope.connection ? scope.connection.rpc : undefined
          rpcCaller = caller
          return () => {
            if (rpcCaller === caller) rpcCaller = undefined
          }
        })
      })

      function bridgeFailure(code, message) {
        return { ok: false, error: { code: `${FILES_RPC_PREFIX}${code}`, message, details: {} } }
      }

      async function callFilesRpc(endpoint, payload) {
        const caller = rpcCaller
        if (!caller || typeof caller.call !== 'function') {
          return bridgeFailure('unavailable', t('rpcUnavailable'))
        }
        try {
          const response = await caller.call(FILES_RPC_CHANNEL, endpoint, payload)
          if (response && response.ok === true) return { ok: true, value: response.value }
          const error = response && response.error
          if (error && typeof error.message === 'string') {
            return {
              ok: false,
              error: {
                code: typeof error.code === 'string' ? error.code : `${FILES_RPC_PREFIX}unknown`,
                message: error.message,
                details: error.details && typeof error.details === 'object' ? error.details : {},
              },
            }
          }
          return bridgeFailure('bad-response', t('rpcBadResponse'))
        } catch (error) {
          return bridgeFailure('transport', describeError(error))
        }
      }

      const readMemoryFileRpc = file => callFilesRpc(FILES_RPC_READ, { file })
      const writeMemoryFileRpc = (file, text, baseRevision) => callFilesRpc(FILES_RPC_WRITE, { file, text, baseRevision })
      const addMemoryEntryRpc = (file, content) => callFilesRpc(FILES_RPC_ADD, { file, content })
      const replaceMemoryEntryRpc = (file, id, content, expectedBody) => callFilesRpc(FILES_RPC_REPLACE, { file, id, content, expectedBody })
      const removeMemoryEntryRpc = (file, id) => callFilesRpc(FILES_RPC_REMOVE, { file, id })

      function MemoryConfigPage(props) {
        const view = props.view
        const form = props.form
        const snapshot = form && form.state ? form.state : undefined
        const saved = normalizeSaved(snapshot ? snapshot.value : undefined)
        const savedSig = JSON.stringify(saved)
        const [draft, setDraft] = React.useState(() => draftFromSaved(saved))
        const [edited, setEdited] = React.useState({})
        const [busy, setBusy] = React.useState(null)
        const [notice, setNotice] = React.useState(null)
        const idPrefix = React.useId()
        const lastSavedSig = React.useRef(savedSig)
        const pendingExpectedSigRef = React.useRef(null)
        const editedKeys = FIELD_KEYS.filter(key => edited[key] === true)
        const values = valuesFromDraft(draft)
        const saveOps = editedKeys
          .filter(key => values[key] !== saved[key])
          .map(key => ({ op: 'set', path: [key], value: values[key] }))
        const dirty = saveOps.length > 0

        React.useEffect(() => {
          if (lastSavedSig.current === savedSig) return
          lastSavedSig.current = savedSig
          const outcome = reconcileConfigSavedChange({
            saved,
            savedSig,
            prevEdited: edited,
            prevDraft: draft,
            pendingExpectedSig: pendingExpectedSigRef.current,
          })
          if (outcome.clearPending) pendingExpectedSigRef.current = null
          setEdited(outcome.edited)
          setDraft(outcome.draft)
          if (outcome.noticeKey) setNotice({ kind: 'info', text: t(outcome.noticeKey) })
        }, [savedSig])

        if (view === 'summary') return t('summary')
        if (!form || !snapshot) return h('p', { className: 'dsm-note', role: 'status' }, t('unavailable'))
        if (snapshot.status === 'loading') return h('p', { className: 'dsm-note', role: 'status' }, t('loading'))
        if (snapshot.status === 'unavailable' || typeof snapshot.value !== 'object' || snapshot.value === null) {
          return h('p', { className: 'dsm-note', role: 'status' }, t('unavailable'))
        }

        const writable = snapshot.writable === true
        const locked = busy !== null || !writable
        const errors = validateDraft(draft)
        const invalid = Object.keys(errors).length > 0
        const resetOps = buildResetOps(snapshot.user)
        const idFor = suffix => `${idPrefix}-${suffix}`

        const update = (key, value) => {
          setNotice(null)
          setEdited(prev => prev[key] === true ? prev : { ...prev, [key]: true })
          setDraft(prev => ({ ...prev, [key]: value }))
        }

        const save = async () => {
          if (locked || invalid || saveOps.length === 0) return
          const ops = editedKeys
            .filter(key => values[key] !== saved[key])
            .map(key => ({ op: 'set', path: [key], value: values[key] }))
          const expectedSaved = { ...saved }
          for (const op of ops) expectedSaved[op.path[0]] = op.value
          const expectedSig = JSON.stringify(expectedSaved)
          pendingExpectedSigRef.current = expectedSig
          setBusy('save')
          setNotice(null)
          try {
            const accepted = await form.mutate(ops, snapshot.revision)
            if (accepted) {
              if (shouldClearPendingOnMutateResult(true, lastSavedSig.current, expectedSig)) {
                pendingExpectedSigRef.current = null
                setEdited({})
              }
              setNotice({ kind: 'success', text: t('savedNotice') })
            } else {
              pendingExpectedSigRef.current = null
              setNotice({ kind: 'error', text: t('saveFailed') })
            }
          } catch (error) {
            pendingExpectedSigRef.current = null
            setNotice({ kind: 'error', text: `${t('saveFailed')} ${describeError(error)}` })
          } finally {
            setBusy(null)
          }
        }

        const resetDefaults = async () => {
          const ops = buildResetOps(snapshot.user)
          if (locked || ops.length === 0) return
          const target = normalizeSaved(snapshot.base)
          const expectedSig = JSON.stringify(target)
          pendingExpectedSigRef.current = expectedSig
          setBusy('reset')
          setNotice(null)
          try {
            const accepted = await form.mutate(ops, snapshot.revision)
            if (accepted) {
              if (shouldClearPendingOnMutateResult(true, lastSavedSig.current, expectedSig)) {
                pendingExpectedSigRef.current = null
                setEdited({})
                setDraft(draftFromSaved(target))
              }
              setNotice({ kind: 'success', text: t('resetDoneNotice') })
            } else {
              pendingExpectedSigRef.current = null
              setNotice({ kind: 'error', text: t('resetFailed') })
            }
          } catch (error) {
            pendingExpectedSigRef.current = null
            setNotice({ kind: 'error', text: `${t('resetFailed')} ${describeError(error)}` })
          } finally {
            setBusy(null)
          }
        }

        const textField = (key, label, hint, error, inputProps) => h('div', { className: 'dsm-field', key },
          h('label', { className: 'dsm-label', htmlFor: idFor(key) }, label),
          h('input', {
            id: idFor(key),
            className: 'dsm-input',
            disabled: locked,
            'aria-invalid': error ? 'true' : undefined,
            'aria-describedby': `${idFor(key)}-hint`,
            ...inputProps,
          }),
          h('p', { className: 'dsm-hint', id: `${idFor(key)}-hint` }, hint),
          error ? h('p', { className: 'dsm-error', role: 'status' }, error) : null,
        )

        const checkField = (key, label, hint) => h('div', { className: 'dsm-switch-field', key },
          h('div', { className: 'dsm-switch-head' },
            h('span', { className: 'dsm-label' }, label),
            h('button', {
              type: 'button',
              role: 'switch',
              className: 'dsm-switch',
              'aria-checked': draft[key] === true,
              'aria-label': label,
              'aria-describedby': `${idFor(key)}-hint`,
              disabled: locked,
              onClick: () => update(key, draft[key] !== true),
            }, h('span', { className: 'dsm-thumb' })),
          ),
          h('p', { className: 'dsm-hint', id: `${idFor(key)}-hint` }, hint),
        )

        const statusText = notice
          ? notice.text
          : invalid
            ? t('invalidSummary')
            : dirty
              ? t('dirtyNotice')
              : ''
        const statusKind = notice && notice.kind === 'error' ? 'error' : 'info'

        return h('section', { className: 'dsm-root', 'aria-busy': busy ? 'true' : 'false' },
          h('style', null, CONFIG_CSS),
          h('p', { className: 'dsm-note' }, t('intro')),
          !writable ? h('p', { className: 'dsm-status', role: 'status' }, t('readOnly')) : null,
          h('div', { className: 'dsm-fields' },
            textField('dir', t('dirLabel'), t('dirHint'), errors.dir ? t(errors.dir) : null, {
              type: 'text',
              value: draft.dir,
              spellCheck: false,
              autoComplete: 'off',
              onChange: event => update('dir', event.target.value),
            }),
            textField('userLimit', t('userLimitLabel'), t('limitHint'), errors.userLimit ? t(errors.userLimit) : null, {
              type: 'text',
              inputMode: 'numeric',
              value: draft.userLimit,
              onChange: event => update('userLimit', event.target.value),
            }),
            textField('memoryLimit', t('memoryLimitLabel'), t('limitHint'), errors.memoryLimit ? t(errors.memoryLimit) : null, {
              type: 'text',
              inputMode: 'numeric',
              value: draft.memoryLimit,
              onChange: event => update('memoryLimit', event.target.value),
            }),
          ),
          h('p', { className: 'dsm-group-title' }, t('subagentGroup')),
          h('div', { className: 'dsm-fields' },
            checkField('allowSubagentWrites', t('allowWritesLabel'), t('allowWritesHint')),
            checkField('injectSubagents', t('injectLabel'), t('injectHint')),
          ),
          h('div', { className: 'dsm-footer' },
            h('p', { className: 'dsm-status', 'data-kind': statusKind, role: statusKind === 'error' ? 'alert' : 'status' }, statusText),
            h('div', { className: 'dsm-actions' },
              h('button', {
                type: 'button',
                className: 'dsm-reset',
                disabled: locked || resetOps.length === 0,
                onClick: () => { void resetDefaults() },
              }, busy === 'reset' ? t('resetting') : t('reset')),
              h('button', {
                type: 'button',
                className: 'dsm-save',
                disabled: locked || invalid || saveOps.length === 0,
                onClick: () => { void save() },
              }, busy === 'save' ? t('saving') : t('save')),
            ),
          ),
        )
      }

      function MemoryFilesView() {
        const restoredDraft = rememberedDraft
        const [activeFile, setActiveFile] = React.useState(restoredDraft ? restoredDraft.loaded.file : MEMORY_FILES[0])
        const [reloadToken, setReloadToken] = React.useState(0)
        const [file, setFile] = React.useState(restoredDraft ? restoredDraft.loaded : null)
        const [phase, setPhase] = React.useState(restoredDraft ? 'ready' : 'loading')
        const [mode, setMode] = React.useState(restoredDraft ? 'edit' : 'preview')
        const [draft, setDraft] = React.useState(restoredDraft ? restoredDraft.text : '')
        const [verifyState, setVerifyState] = React.useState(restoredDraft ? 'verifying' : 'idle')
        const [verifyToken, setVerifyToken] = React.useState(0)
        const [busy, setBusy] = React.useState(null)
        const [notice, setNotice] = React.useState(restoredDraft ? { kind: 'info', text: t('viewDraftVerifying') } : null)
        const [conflict, setConflict] = React.useState(false)
        const [pendingDiscard, setPendingDiscard] = React.useState(null)
        const [viewMode, setViewMode] = React.useState(restoredDraft ? 'source' : 'entries')
        const [addOpen, setAddOpen] = React.useState(false)
        const [addText, setAddText] = React.useState('')
        const [editTarget, setEditTarget] = React.useState(null)
        const [editText, setEditText] = React.useState('')
        const [deleteTarget, setDeleteTarget] = React.useState(null)
        const requestRef = React.useRef(0)
        const refreshedRef = React.useRef(false)
        const aliveRef = React.useRef(true)
        const skipInitialLoadRef = React.useRef(Boolean(restoredDraft))
        const draftRef = React.useRef(draft)
        draftRef.current = draft
        const returnFocusRef = React.useRef(false)
        const focusAfterLoadRef = React.useRef(false)
        const bannerRef = React.useRef(null)
        const editButtonRef = React.useRef(null)
        const textareaRef = React.useRef(null)
        const addInputRef = React.useRef(null)
        const editInputRef = React.useRef(null)
        const addEntryButtonRef = React.useRef(null)
        const deleteCancelRef = React.useRef(null)
        const deleteButtonRefs = React.useRef({})
        const focusDeleteIdRef = React.useRef(null)
        const tabRefs = React.useRef({})
        const idPrefix = React.useId()
        const draftId = `${idPrefix}-draft`
        const tx = (key, values) => formatMessage(t(key), values)

        React.useEffect(() => {
          aliveRef.current = true
          return () => { aliveRef.current = false }
        }, [])

        React.useEffect(() => {
          if (verifyState !== 'verifying' || file === null) return undefined
          let cancelled = false
          const baseline = file
          void readMemoryFileRpc(baseline.file).then(result => {
            if (cancelled || !aliveRef.current) return
            const outcome = reconcileRestoredDraft(baseline, result)
            if (outcome.status === 'verify-failed') {
              setVerifyState('failed')
              setNotice({
                kind: 'error',
                text: `${t('viewDraftVerifyFailed')} ${outcome.errorMessage}`.trim(),
              })
              return
            }
            if (outcome.status === 'dir-changed') {
              setVerifyState('dir-changed')
              setConflict(false)
              setNotice({ kind: 'error', text: t('viewDraftDirChanged') })
              return
            }
            if (outcome.status === 'conflict') {
              setVerifyState('idle')
              setConflict(true)
              setNotice({ kind: 'error', text: t('viewConflictNotice') })
              return
            }
            setVerifyState('idle')
            setFile(outcome.loaded)
            setConflict(false)
            if (rememberedDraft) rememberedDraft = { loaded: outcome.loaded, text: draftRef.current }
            setNotice({ kind: 'info', text: t('viewDraftRestored') })
          })
          return () => { cancelled = true }
        }, [verifyState, verifyToken])

        React.useEffect(() => {
          if (skipInitialLoadRef.current) {
            skipInitialLoadRef.current = false
            return undefined
          }
          let cancelled = false
          const seq = ++requestRef.current
          const showRefreshed = refreshedRef.current
          refreshedRef.current = false
          setPhase('loading')
          setMode('preview')
          setVerifyState('idle')
          setConflict(false)
          setNotice(null)
          setDraft('')
          setFile(null)
          setAddOpen(false)
          setAddText('')
          setEditTarget(null)
          setEditText('')
          setDeleteTarget(null)
          void readMemoryFileRpc(activeFile).then(result => {
            if (cancelled || !aliveRef.current || seq !== requestRef.current) return
            if (!result || result.ok !== true) {
              const message = result && result.error && typeof result.error.message === 'string' ? result.error.message : ''
              setPhase('error')
              setNotice({ kind: 'error', text: `${tx('viewLoadFailed')} ${message}`.trim() })
              return
            }
            const loaded = result.value
            setFile(loaded)
            setDraft(loaded.text)
            setPhase('ready')
            if (focusAfterLoadRef.current) {
              focusAfterLoadRef.current = false
              returnFocusRef.current = true
            }
            if (showRefreshed) setNotice({ kind: 'info', text: t('viewRefreshedNotice') })
          })
          return () => { cancelled = true }
        }, [activeFile, reloadToken])

        const selectFile = name => {
          if (busy !== null || mode === 'edit' || addOpen || editTarget !== null || name === activeFile) return
          refreshedRef.current = false
          setPendingDiscard(null)
          setAddOpen(false)
          setAddText('')
          setEditTarget(null)
          setEditText('')
          setDeleteTarget(null)
          setActiveFile(name)
        }
        const retryLoad = () => {
          refreshedRef.current = false
          focusAfterLoadRef.current = true
          setReloadToken(value => value + 1)
        }
        const retryVerify = () => {
          if (busy !== null) return
          setNotice({ kind: 'info', text: t('viewDraftVerifying') })
          setVerifyState('verifying')
          setVerifyToken(value => value + 1)
        }
        const performReload = () => {
          rememberedDraft = null
          refreshedRef.current = true
          focusAfterLoadRef.current = true
          setVerifyState('idle')
          setPendingDiscard(null)
          setNotice(null)
          setReloadToken(value => value + 1)
        }
        const performCancel = () => {
          if (verifyState === 'dir-changed' || verifyState === 'failed') {
            performReload()
            return
          }
          rememberedDraft = null
          returnFocusRef.current = true
          setVerifyState('idle')
          setDraft(file !== null ? file.text : '')
          setMode('preview')
          setNotice(null)
          setConflict(false)
          setPendingDiscard(null)
        }
        const performShowEntries = () => {
          rememberedDraft = null
          setVerifyState('idle')
          setDraft(file !== null ? file.text : '')
          setMode('preview')
          setNotice(null)
          setConflict(false)
          setPendingDiscard(null)
          setEditTarget(null)
          setEditText('')
          setDeleteTarget(null)
          setViewMode('entries')
        }
        const requestShowEntries = () => {
          if (busy !== null || addOpen || editTarget !== null || phase !== 'ready' || viewMode === 'entries') return
          if (editing && dirty) {
            setPendingDiscard('entries')
            return
          }
          performShowEntries()
        }
        const requestShowSource = () => {
          if (busy !== null || addOpen || editTarget !== null || phase !== 'ready' || viewMode === 'source') return
          setDraft(file !== null ? file.text : '')
          setMode('preview')
          setNotice(null)
          setConflict(false)
          setEditTarget(null)
          setEditText('')
          setDeleteTarget(null)
          setPendingDiscard(null)
          setViewMode('source')
        }
        const startEdit = () => {
          if (phase !== 'ready' || busy !== null || file === null) return
          setDraft(file.text)
          setMode('edit')
          setNotice(null)
          setConflict(false)
          setPendingDiscard(null)
        }
        const requestCancel = () => {
          if (busy !== null || file === null) return
          if (dirty) {
            setPendingDiscard('cancel')
            return
          }
          performCancel()
        }
        const requestReload = () => {
          if (busy !== null) return
          if (editing && dirty) {
            setPendingDiscard('reload')
            return
          }
          performReload()
        }
        const keepEditing = () => {
          setPendingDiscard(null)
          if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(() => {
              const node = textareaRef.current
              if (node && typeof node.focus === 'function') node.focus()
            })
          }
        }
        const confirmDiscard = () => {
          if (busy !== null) return
          if (pendingDiscard === 'reload') performReload()
          else if (pendingDiscard === 'entries') performShowEntries()
          else performCancel()
        }
        const changeDraft = event => {
          const nextText = event.target.value
          setDraft(nextText)
          if (pendingDiscard !== null) setPendingDiscard(null)
          if (file !== null) {
            rememberedDraft = normalizeLineEndings(nextText) === normalizeLineEndings(file.text) ? null : { loaded: file, text: nextText }
          }
        }
        const save = async () => {
          if (!canSaveSourceDraft({ busy, dirty, verifyState, conflict }) || mode !== 'edit' || phase !== 'ready' || file === null) return
          const savingFile = file
          const savingDraft = draft
          setBusy('save')
          setNotice(null)
          setConflict(false)
          setPendingDiscard(null)
          const result = await writeMemoryFileRpc(savingFile.file, savingDraft, savingFile.revision)
          if (!aliveRef.current) return
          setBusy(null)
          if (result && result.ok === true) {
            const saved = result.value
            rememberedDraft = null
            returnFocusRef.current = true
            setFile({
              ...savingFile,
              exists: saved.exists,
              text: savingDraft,
              used: saved.used,
              limit: saved.limit,
              invalid: [],
              revision: saved.revision,
            })
            setMode('preview')
            setNotice({ kind: 'success', text: t('viewSavedNotice') })
            return
          }
          const error = result && result.error ? result.error : {}
          const message = typeof error.message === 'string' ? error.message : ''
          const isConflict = error.code === `${FILES_RPC_PREFIX}CONFLICT`
          if (isConflict) setConflict(true)
          setNotice({
            kind: 'error',
            text: isConflict
              ? `${tx('viewSaveFailed')} ${t('viewConflictNotice')}`.trim()
              : `${tx('viewSaveFailed')} ${message}`.trim(),
            invalid: !isConflict && error.details && Array.isArray(error.details.invalid) ? error.details.invalid : undefined,
          })
        }

        const applyMutationState = (state) => {
          rememberedDraft = null
          setVerifyState('idle')
          setFile(state)
          setDraft(state.text)
          setMode('preview')
          setConflict(false)
          setPendingDiscard(null)
          setEditTarget(null)
          setEditText('')
          setDeleteTarget(null)
        }
        const focusAddEntryButton = () => {
          if (typeof requestAnimationFrame !== 'function') return
          requestAnimationFrame(() => {
            const node = addEntryButtonRef.current
            if (node && typeof node.focus === 'function') node.focus()
          })
        }
        const submitAdd = async () => {
          if (busy !== null || !addOpen || file === null) return
          const validation = validateSingleLineEntry(addText, file.used, file.limit)
          if (!validation.canSubmit) return
          setBusy('add')
          setNotice(null)
          setConflict(false)
          const result = await addMemoryEntryRpc(activeFile, validation.trimmed)
          if (!aliveRef.current) return
          setBusy(null)
          if (result && result.ok === true) {
            applyMutationState(result.value.state)
            setAddOpen(false)
            setAddText('')
            setNotice({ kind: 'success', text: tx('viewAddedNotice', { id: result.value.entryId }) })
            focusAddEntryButton()
            return
          }
          const error = result && result.error ? result.error : {}
          const message = typeof error.message === 'string' ? error.message : ''
          setNotice({ kind: 'error', text: `${tx('viewAddFailed')} ${message}`.trim() })
        }
        const submitEditEntry = async () => {
          if (busy !== null || editTarget === null || editTarget.conflict === true || file === null) return
          const validation = validateSingleLineEntry(editText, file.used, file.limit, editTarget.body)
          if (!validation.canSubmit) return
          const target = editTarget
          setBusy('replace')
          setNotice(null)
          setConflict(false)
          const result = await replaceMemoryEntryRpc(activeFile, target.id, validation.trimmed, target.body)
          if (!aliveRef.current) return
          setBusy(null)
          if (result && result.ok === true) {
            applyMutationState(result.value.state)
            setNotice({ kind: 'success', text: tx('viewReplacedNotice', { id: result.value.entryId }) })
            focusAddEntryButton()
            return
          }
          const error = result && result.error ? result.error : {}
          const message = typeof error.message === 'string' ? error.message : ''
          if (isStaleEntryError(error.code)) {
            setEditTarget(prev => prev && prev.id === target.id ? { ...prev, conflict: true } : prev)
          }
          setNotice({ kind: 'error', text: `${tx('viewReplaceFailed')} ${message}`.trim() })
        }
        const removeEntry = async id => {
          if (busy !== null) return
          setBusy('delete')
          setNotice(null)
          setConflict(false)
          const result = await removeMemoryEntryRpc(activeFile, id)
          if (!aliveRef.current) return
          setBusy(null)
          if (result && result.ok === true) {
            applyMutationState(result.value.state)
            setAddOpen(false)
            setAddText('')
            setNotice({ kind: 'success', text: tx('viewRemovedNotice', { id: result.value.entryId }) })
            focusAddEntryButton()
            return
          }
          const error = result && result.error ? result.error : {}
          const message = typeof error.message === 'string' ? error.message : ''
          setNotice({ kind: 'error', text: `${tx('viewDeleteFailed')} ${message}`.trim() })
        }
        const openAdd = () => {
          if (busy !== null || addOpen || editTarget !== null || file === null || file.invalid.length > 0) return
          setAddOpen(true)
          setAddText('')
          setNotice(null)
          setConflict(false)
          setDeleteTarget(null)
        }
        const startEditEntry = entry => {
          if (busy !== null || addOpen || editTarget !== null || file === null || file.invalid.length > 0) return
          setEditTarget({ id: entry.id, body: entry.body, conflict: false })
          setEditText(entry.body)
          setNotice(null)
          setConflict(false)
          setDeleteTarget(null)
        }
        const cancelEditEntry = () => {
          setEditTarget(null)
          setEditText('')
          setNotice(null)
        }
        const reloadStaleEdit = () => {
          if (busy !== null) return
          setEditTarget(null)
          setEditText('')
          setNotice(null)
          setConflict(false)
          setPendingDiscard(null)
          refreshedRef.current = true
          setReloadToken(value => value + 1)
        }
        const cancelDelete = id => {
          focusDeleteIdRef.current = id
          setDeleteTarget(null)
          setNotice(null)
        }

        const editing = mode === 'edit'
        const dirty = editing && file !== null && normalizeLineEndings(draft) !== normalizeLineEndings(file.text)
        const tabsLocked = editing || busy !== null || addOpen || editTarget !== null
        const modeLocked = busy !== null || addOpen || editTarget !== null || phase !== 'ready' || verifyState !== 'idle'
        const stats = file === null
          ? null
          : editing
            ? analyzeDraftText(draft, file.limit)
            : { used: file.used, limit: file.limit, over: Math.max(0, file.used - file.limit), invalidCount: file.invalid.length }
        const addStats = file === null
          ? { trimmed: '', hasNewline: false, hasPrefix: false, count: 0, after: 0, over: 0, remaining: 0, canSubmit: false }
          : validateSingleLineEntry(addText, file.used, file.limit)
        const canSubmitAdd = busy === null && addOpen && addStats.canSubmit
        const editStats = file === null || editTarget === null
          ? { trimmed: '', hasNewline: false, hasPrefix: false, count: 0, after: 0, over: 0, remaining: 0, unchanged: true, canSubmit: false }
          : validateSingleLineEntry(editText, file.used, file.limit, editTarget.body)
        const canSubmitEdit = busy === null && editTarget !== null && editTarget.conflict !== true && editStats.canSubmit
        const tabId = name => `${idPrefix}-tab-${name}`
        const panelId = `${idPrefix}-panel`

        React.useEffect(() => {
          if (!dirty) return undefined
          if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return undefined
          const warn = event => {
            event.preventDefault()
            event.returnValue = ''
          }
          window.addEventListener('beforeunload', warn)
          return () => window.removeEventListener('beforeunload', warn)
        }, [dirty])

        React.useEffect(() => {
          const needsAttention = pendingDiscard !== null || Boolean(notice && notice.kind === 'error')
          if (phase !== 'ready' || !needsAttention) return
          const node = bannerRef.current
          if (!node) return
          if (typeof node.scrollIntoView === 'function') node.scrollIntoView({ block: 'nearest' })
          if (typeof node.focus === 'function') node.focus({ preventScroll: true })
        }, [notice, phase, pendingDiscard])

        React.useEffect(() => {
          if (mode !== 'edit' || phase !== 'ready' || pendingDiscard !== null) return
          if (typeof requestAnimationFrame !== 'function') return
          const frame = requestAnimationFrame(() => {
            const node = textareaRef.current
            if (node && typeof node.focus === 'function') node.focus()
          })
          return () => { cancelAnimationFrame(frame) }
        }, [mode, phase, pendingDiscard])

        React.useEffect(() => {
          if (!addOpen || phase !== 'ready' || busy !== null) return
          if (typeof requestAnimationFrame !== 'function') return
          const frame = requestAnimationFrame(() => {
            const node = addInputRef.current
            if (!node) return
            if (typeof node.scrollIntoView === 'function') node.scrollIntoView({ block: 'nearest' })
            if (typeof node.focus === 'function') node.focus()
          })
          return () => { cancelAnimationFrame(frame) }
        }, [addOpen, phase])

        React.useEffect(() => {
          if (editTarget === null || phase !== 'ready' || busy !== null) return
          if (typeof requestAnimationFrame !== 'function') return
          const frame = requestAnimationFrame(() => {
            const node = editInputRef.current
            if (!node) return
            if (typeof node.scrollIntoView === 'function') node.scrollIntoView({ block: 'nearest' })
            if (typeof node.focus === 'function') node.focus()
          })
          return () => { cancelAnimationFrame(frame) }
        }, [editTarget, phase])

        React.useEffect(() => {
          if (deleteTarget === null || typeof requestAnimationFrame !== 'function') return
          const frame = requestAnimationFrame(() => {
            const node = deleteCancelRef.current
            if (node && typeof node.focus === 'function') node.focus()
          })
          return () => { cancelAnimationFrame(frame) }
        }, [deleteTarget])

        React.useEffect(() => {
          if (deleteTarget !== null) return
          const id = focusDeleteIdRef.current
          if (id === null) return
          focusDeleteIdRef.current = null
          if (typeof requestAnimationFrame !== 'function') return
          const frame = requestAnimationFrame(() => {
            const node = deleteButtonRefs.current[id]
            if (node && typeof node.focus === 'function') node.focus()
          })
          return () => { cancelAnimationFrame(frame) }
        }, [deleteTarget])

        React.useEffect(() => {
          if (mode !== 'preview' || phase !== 'ready' || !returnFocusRef.current) return
          returnFocusRef.current = false
          const node = editButtonRef.current
          if (node && typeof node.focus === 'function') node.focus()
        }, [mode, phase, activeFile, reloadToken])

        const moveFileTab = (event, currentName) => {
          if (tabsLocked) return
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
          event.preventDefault()
          const index = MEMORY_FILES.indexOf(currentName)
          let nextIndex = index
          if (event.key === 'Home') nextIndex = 0
          else if (event.key === 'End') nextIndex = MEMORY_FILES.length - 1
          else {
            const delta = event.key === 'ArrowRight' ? 1 : -1
            nextIndex = (index + delta + MEMORY_FILES.length) % MEMORY_FILES.length
          }
          const next = MEMORY_FILES[nextIndex]
          if (next === currentName) return
          selectFile(next)
          if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(() => {
              const node = tabRefs.current[next]
              if (node && typeof node.focus === 'function') node.focus()
            })
          }
        }

        const tabs = h('div', { className: 'dsmv-tabs', role: 'tablist', 'aria-label': tx('viewTabsLabel') },
          MEMORY_FILES.map(name => h('button', {
            key: name,
            id: tabId(name),
            ref: node => { tabRefs.current[name] = node },
            type: 'button',
            role: 'tab',
            className: 'dsmv-file',
            'aria-selected': activeFile === name,
            'aria-controls': panelId,
            tabIndex: activeFile === name ? 0 : -1,
            disabled: tabsLocked,
            onClick: () => selectFile(name),
            onKeyDown: event => moveFileTab(event, name),
          }, name)),
        )
        const modeSwitch = h('div', { className: 'dsmv-mode', role: 'group', 'aria-label': tx('viewModeLabel') },
          h('button', {
            type: 'button',
            className: 'dsmv-file',
            'aria-pressed': viewMode === 'entries' ? 'true' : 'false',
            disabled: modeLocked,
            onClick: requestShowEntries,
          }, t('viewModeEntries')),
          h('button', {
            type: 'button',
            className: 'dsmv-file',
            'aria-pressed': viewMode === 'source' ? 'true' : 'false',
            disabled: modeLocked,
            onClick: requestShowSource,
          }, t('viewModeSource')),
        )
        const meta = h('div', { className: 'dsmv-meta' },
          stats ? h('span', {
            className: 'dsmv-usage',
            'data-over': stats.over > 0 ? 'true' : 'false',
          }, tx('viewUsage', { used: stats.used, limit: stats.limit })) : null,
          stats && stats.over > 0 ? h('span', { className: 'dsmv-badge dsmv-badge-error' },
            tx('viewOverBy', { over: stats.over })) : null,
          stats && stats.invalidCount > 0 ? h('span', { className: 'dsmv-badge dsmv-badge-error' },
            tx('viewInvalidCount', { count: stats.invalidCount })) : null,
        )

        let banner = null
        if (pendingDiscard !== null) {
          const message = pendingDiscard === 'reload'
            ? t('viewDiscardReloadConfirm')
            : pendingDiscard === 'entries'
              ? t('viewDiscardEntriesConfirm')
              : t('viewDiscardCancelConfirm')
          banner = h('div', { ref: bannerRef, tabIndex: -1, className: 'dsmv-banner', 'data-kind': 'info', role: 'alert' },
            h('div', { className: 'dsmv-banner-text' },
              h('p', { className: 'dsmv-banner-message' }, message),
            ),
            h('div', { className: 'dsmv-actions' },
              h('button', {
                type: 'button',
                className: 'dsmv-btn dsmv-btn-secondary',
                disabled: busy !== null,
                onClick: keepEditing,
              }, t('viewKeepEditing')),
              h('button', {
                type: 'button',
                className: 'dsmv-btn dsmv-btn-primary',
                disabled: busy !== null,
                onClick: confirmDiscard,
              }, pendingDiscard === 'reload' ? t('viewDiscardReloadAction') : t('viewDiscardCancelAction')),
            ),
          )
        } else if (notice && phase !== 'error' && phase !== 'loading') {
          const invalid = Array.isArray(notice.invalid) && notice.invalid.length > 0
            ? h('ul', { className: 'dsmv-invalid-list' }, notice.invalid.map((item, index) => h('li', { key: index },
              tx('viewInvalidLine', { line: item.line, reason: item.reason })))) : null
          banner = h('div', {
            ref: bannerRef,
            tabIndex: -1,
            className: 'dsmv-banner',
            'data-kind': notice.kind || 'info',
            role: notice.kind === 'error' ? 'alert' : undefined,
          },
            h('div', { className: 'dsmv-banner-text' },
              h('p', { className: 'dsmv-banner-message' }, notice.text),
              invalid,
            ),
            verifyState === 'failed' ? h('div', { className: 'dsmv-actions' },
              h('button', {
                type: 'button',
                className: 'dsmv-btn dsmv-btn-secondary',
                disabled: busy !== null,
                onClick: retryVerify,
              }, t('viewRetryVerify')),
              h('button', {
                type: 'button',
                className: 'dsmv-btn dsmv-btn-primary',
                disabled: busy !== null,
                onClick: performReload,
              }, t('viewDiscardReloadAction')),
            ) : verifyState === 'dir-changed' ? h('div', { className: 'dsmv-actions' },
              h('button', {
                type: 'button',
                className: 'dsmv-btn dsmv-btn-primary',
                disabled: busy !== null,
                onClick: performReload,
              }, t('viewDiscardReloadAction')),
            ) : conflict && editing ? h('button', {
              type: 'button',
              className: 'dsmv-btn dsmv-btn-secondary',
              disabled: busy !== null,
              onClick: requestReload,
            }, t('viewReloadAction')) : editTarget && editTarget.conflict === true ? h('button', {
              type: 'button',
              className: 'dsmv-btn dsmv-btn-secondary',
              disabled: busy !== null,
              onClick: reloadStaleEdit,
            }, t('viewDiscardReloadAction')) : null,
          )
        }

        let content = null
        if (phase === 'loading') {
          content = h('div', { className: 'dsmv-state', role: 'status' },
            h('p', { className: 'dsmv-state-text' }, t('viewLoading')))
        } else if (phase === 'error' || file === null) {
          content = h('div', { className: 'dsmv-state', 'data-kind': 'error' },
            h('p', { className: 'dsmv-state-text', role: 'alert' }, notice ? notice.text : tx('viewLoadFailed')),
            h('button', {
              type: 'button',
              className: 'dsmv-btn dsmv-btn-secondary',
              onClick: retryLoad,
            }, t('viewRetry')),
          )
        } else if (viewMode === 'entries') {
          const invalid = file.invalid.length > 0
            ? h('div', { className: 'dsmv-banner', 'data-kind': 'error', role: 'status' },
              h('div', { className: 'dsmv-banner-text' },
                h('p', { className: 'dsmv-banner-message' }, t('viewInvalidWarningList')),
                h('ul', { className: 'dsmv-invalid-list' }, file.invalid.map((item, index) => h('li', { key: index },
                  tx('viewInvalidLine', { line: item.line, reason: item.reason })))),
              ),
            ) : null
          const entries = parseMemoryEntries(file.text)
          const renderEntryForm = ({
            inputId,
            inputRef,
            label,
            hint,
            value,
            placeholder,
            statsInfo,
            canSubmit,
            submitLabel,
            onChange,
            onSubmit,
            onCancel,
            className,
          }) => h('form', {
            className,
            onSubmit: event => {
              event.preventDefault()
              void onSubmit()
            },
          },
            h('label', { className: 'dsmv-editor-label', htmlFor: inputId }, label),
            h('p', { className: 'dsmv-hint' }, hint),
            h('textarea', {
              id: inputId,
              ref: inputRef,
              rows: 2,
              className: 'dsmv-add-input',
              value,
              placeholder,
              autoFocus: true,
              autoComplete: 'off',
              spellCheck: false,
              disabled: busy !== null,
              onChange: event => onChange(event.target.value),
              onKeyDown: event => {
                if (event.key !== 'Enter' || event.shiftKey) return
                if (event.nativeEvent && event.nativeEvent.isComposing) return
                event.preventDefault()
                if (canSubmit) void onSubmit()
              },
            }),
            statsInfo.hasNewline
              ? h('p', { className: 'dsmv-inline-error', role: 'status' }, t('viewSingleLineError'))
              : statsInfo.hasPrefix
                ? h('p', { className: 'dsmv-inline-error', role: 'status' }, t('viewEntryPrefixError'))
                : null,
            h('div', { className: 'dsmv-add-meta', 'data-over': statsInfo.over > 0 ? 'true' : 'false' },
              h('span', null, tx(editTarget ? 'viewEditEntryUsage' : 'viewAddUsage', {
                count: statsInfo.count,
                after: statsInfo.after,
                limit: file.limit,
                remaining: statsInfo.remaining,
              })),
              statsInfo.over > 0 ? h('span', { className: 'dsmv-badge dsmv-badge-error' }, tx('viewOverBy', { over: statsInfo.over })) : null,
            ),
            h('div', { className: 'dsmv-add-actions' },
              h('button', {
                type: 'button',
                className: 'dsmv-btn dsmv-btn-secondary',
                disabled: busy !== null,
                onClick: onCancel,
              }, t('viewAddCancel')),
              h('button', {
                type: 'submit',
                className: 'dsmv-btn dsmv-btn-primary',
                disabled: !canSubmit,
              }, submitLabel),
            ),
          )
          const addCard = addOpen ? renderEntryForm({
            className: 'dsmv-add-card',
            inputId: `${idPrefix}-add`,
            inputRef: addInputRef,
            label: tx('viewAddLabel', { file: activeFile }),
            hint: t('viewAddHint'),
            value: addText,
            placeholder: t('viewAddPlaceholder'),
            statsInfo: addStats,
            canSubmit: canSubmitAdd,
            submitLabel: busy === 'add' ? t('viewAdding') : t('viewAddSubmit'),
            onChange: setAddText,
            onSubmit: submitAdd,
            onCancel: () => {
              setAddOpen(false)
              setAddText('')
              setNotice(null)
            },
          }) : null
          const list = entries.length > 0
            ? h('ul', { className: 'dsmv-list', 'aria-label': activeFile },
              entries.map(entry => h('li', { className: 'dsmv-entry', key: entry.id },
                editTarget && editTarget.id === entry.id
                  ? h('div', { className: 'dsmv-entry-main' },
                    renderEntryForm({
                      className: 'dsmv-entry-main',
                      inputId: `${idPrefix}-edit-${entry.id}`,
                      inputRef: editInputRef,
                      label: tx('viewEditEntryLabel', { id: entry.id }),
                      hint: t('viewEditEntryHint'),
                      value: editText,
                      placeholder: '',
                      statsInfo: editStats,
                      canSubmit: canSubmitEdit,
                      submitLabel: busy === 'replace' ? t('saving') : t('save'),
                      onChange: setEditText,
                      onSubmit: submitEditEntry,
                      onCancel: cancelEditEntry,
                    }),
                  )
                  : h(React.Fragment, null,
                    h('div', { className: 'dsmv-entry-main' },
                      h('p', { className: 'dsmv-entry-body' }, entry.body),
                      h('div', { className: 'dsmv-entry-meta' },
                        h('span', { className: 'dsmv-entry-id' }, `[${entry.id}]`),
                        h('span', { className: 'dsmv-entry-date' }, entry.date),
                      ),
                    ),
                    h('div', { className: 'dsmv-entry-actions' },
                      deleteTarget === entry.id
                        ? h(React.Fragment, null,
                          h('span', {
                            id: `${idPrefix}-delete-${entry.id}`,
                            className: 'dsmv-entry-confirm',
                            role: 'status',
                          }, t('viewDeleteConfirm')),
                          h('button', {
                            type: 'button',
                            className: 'dsmv-btn dsmv-btn-danger dsmv-btn-small',
                            'aria-describedby': `${idPrefix}-delete-${entry.id}`,
                            disabled: busy !== null,
                            onClick: () => { void removeEntry(entry.id) },
                          }, busy === 'delete' ? t('viewDeleting') : t('viewDelete')),
                          h('button', {
                            ref: deleteCancelRef,
                            type: 'button',
                            className: 'dsmv-btn dsmv-btn-secondary dsmv-btn-small',
                            disabled: busy !== null,
                            onClick: () => cancelDelete(entry.id),
                          }, t('viewAddCancel')),
                        )
                        : h(React.Fragment, null,
                          h('button', {
                            type: 'button',
                            className: 'dsmv-entry-delete',
                            disabled: busy !== null || addOpen || editTarget !== null || file.invalid.length > 0,
                            'aria-label': tx('viewEditEntryAria', { id: entry.id }),
                            onClick: () => startEditEntry(entry),
                          }, t('viewEditEntry')),
                          h('button', {
                            ref: node => { deleteButtonRefs.current[entry.id] = node },
                            type: 'button',
                            className: 'dsmv-entry-delete',
                            disabled: busy !== null || addOpen || editTarget !== null || file.invalid.length > 0,
                            'aria-label': tx('viewDeleteAria', { id: entry.id }),
                            onClick: () => {
                              setDeleteTarget(entry.id)
                              setNotice(null)
                            },
                          }, t('viewDelete')),
                        ),
                    ),
                  ),
              )))
            : addOpen ? null : h('div', { className: 'dsmv-empty' },
              t(file.invalid.length > 0 ? 'viewInvalidEmpty' : (file.exists ? 'viewEntriesEmptyExisting' : 'viewEntriesEmptyMissing')))
          content = h(React.Fragment, null,
            invalid,
            addCard,
            list,
            h('div', { className: 'dsmv-footer' },
              h('p', { className: 'dsmv-footer-status', role: 'status', 'aria-live': 'polite' },
                notice && notice.kind === 'error' ? t('viewActionFailedNearButton') : ''),
              h('div', { className: 'dsmv-actions' },
                h('button', {
                  type: 'button',
                  className: 'dsmv-btn dsmv-btn-secondary',
                  disabled: busy !== null || addOpen || editTarget !== null,
                  onClick: requestReload,
                }, t('viewRefresh')),
                h('button', {
                  ref: addEntryButtonRef,
                  type: 'button',
                  className: 'dsmv-btn dsmv-btn-primary',
                  disabled: busy !== null || addOpen || editTarget !== null || file.invalid.length > 0,
                  onClick: openAdd,
                }, t('viewAddEntry')),
              ),
            ),
          )
        } else if (editing) {
          content = h(React.Fragment, null,
            h('label', { className: 'dsmv-editor-label', htmlFor: draftId }, tx('viewEditorLabel', { file: activeFile })),
            h('p', { className: 'dsmv-hint' }, t('viewEditHint')),
            h('textarea', {
              id: draftId,
              ref: textareaRef,
              className: 'dsmv-editor',
              value: draft,
              autoFocus: true,
              spellCheck: false,
              autoCapitalize: 'off',
              autoCorrect: 'off',
              disabled: busy !== null,
              onChange: changeDraft,
            }),
            h('div', { className: 'dsmv-footer' },
              h('p', { className: 'dsmv-footer-status', role: 'status', 'aria-live': 'polite' },
                conflict
                  ? t('viewConflictNearButton')
                  : notice && notice.kind === 'error'
                    ? t('viewSaveFailedNearButton')
                    : dirty ? t('viewDirty') : ''),
              h('div', { className: 'dsmv-actions' },
                h('button', {
                  type: 'button',
                  className: 'dsmv-btn dsmv-btn-secondary',
                  disabled: busy !== null,
                  onClick: requestCancel,
                }, t('viewCancelEdit')),
                h('button', {
                  type: 'button',
                  className: 'dsmv-btn dsmv-btn-primary',
                  disabled: !canSaveSourceDraft({ busy, dirty, verifyState, conflict }),
                  onClick: () => { void save() },
                }, busy === 'save' ? t('saving') : t('save')),
              ),
            ),
          )
        } else {
          const invalid = file.invalid.length > 0
            ? h('div', { className: 'dsmv-banner', 'data-kind': 'error', role: 'status' },
              h('div', { className: 'dsmv-banner-text' },
                h('p', { className: 'dsmv-banner-message' }, t('viewInvalidWarning')),
                h('ul', { className: 'dsmv-invalid-list' }, file.invalid.map((item, index) => h('li', { key: index },
                  tx('viewInvalidLine', { line: item.line, reason: item.reason })))),
              ),
            ) : null
          const empty = file.text.trim() === ''
          content = h(React.Fragment, null,
            invalid,
            empty
              ? h('div', { className: 'dsmv-empty' }, t(file.exists ? 'viewEmptyExisting' : 'viewEmptyMissing'))
              : h('pre', { className: 'dsmv-preview', tabIndex: 0, 'aria-label': activeFile }, file.text),
            h('div', { className: 'dsmv-footer' },
              h('div', { className: 'dsmv-actions' },
                h('button', {
                  type: 'button',
                  className: 'dsmv-btn dsmv-btn-secondary',
                  disabled: busy !== null,
                  onClick: requestReload,
                }, t('viewRefresh')),
                h('button', {
                  ref: editButtonRef,
                  type: 'button',
                  className: 'dsmv-btn dsmv-btn-primary',
                  disabled: busy !== null,
                  onClick: startEdit,
                }, t('viewEdit')),
              ),
            ),
          )
        }

        return h('section', {
          className: 'dsmv-root',
          'aria-busy': phase === 'loading' || busy !== null || verifyState === 'verifying' ? 'true' : 'false',
          'aria-label': t('viewTitle'),
        },
          h('style', null, VIEW_CSS),
          h('header', { className: 'dsmv-head' },
            h('div', { className: 'dsmv-title-row' },
              h('h2', { className: 'dsmv-title' }, t('viewTitle')),
              h('span', { className: 'dsmv-badge' }, t('viewGlobal')),
            ),
            h('p', { className: 'dsmv-intro' }, t('viewIntro')),
            file ? h('p', { className: 'dsmv-directory' }, tx('viewDirectory', { directory: file.directory })) : null,
          ),
          h('div', { className: 'dsmv-panel' },
            h('div', { className: 'dsmv-toolbar' }, tabs, modeSwitch, meta),
            banner,
            h('div', { className: 'dsmv-content', id: panelId, role: 'tabpanel', 'aria-labelledby': tabId(activeFile) }, content),
          ),
          h('div', { className: 'dsmv-sr', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' },
            notice && notice.kind !== 'error' ? notice.text : ''),
        )
      }

      ctx.slots.inject('plugins.row.config', () => ctx.slots.register({
        name: 'plugins.row.config',
        key: ROW_KEY,
        locale: NS,
      }, MemoryConfigPage))
      ctx.slots.inject('conversation.view', () => ctx.slots.register({
        name: 'conversation.view',
        id: 'simple-memory',
        order: 30,
        label: () => t('viewLabel'),
        locale: NS,
      }, MemoryFilesView))
    }

    apply.__test = helpers
    return { inject: ['slots', 'locale'], apply }
  },
})
