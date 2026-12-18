import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

function loadClient() {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  let entry
  const window = { __ModuleLoader__: { load(value) { entry = value } } }
  vm.runInNewContext(source, { window })
  assert.ok(entry, 'client bundle should register itself')
  const plugin = entry.factory(name => {
    if (name === 'react') {
      return {
        createElement() {},
        useState() {},
        useEffect() {},
        useRef() {},
        useId() { return 'id' },
      }
    }
    throw new Error(`unexpected require: ${name}`)
  })
  return { entry, plugin }
}

// Values returned from a vm realm have that realm's Object/Array prototypes.
const plain = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value))

test('client bundle registers the row config page and the memory conversation view', () => {
  const { entry, plugin } = loadClient()
  assert.equal(entry.id, 'dsh-simple-memory')
  assert.deepEqual(plain(plugin.inject), ['slots', 'locale'])
  assert.equal(typeof plugin.apply, 'function')

  const calls = { effects: [], inject: [], register: [], serviceInject: [], serviceEffects: [] }
  const rpc = { call: async () => ({ ok: true, value: {} }) }
  const fakeCtx = {
    effect(fn, label) {
      const dispose = fn()
      calls.effects.push({ label, dispose })
      return dispose
    },
    locale: {
      register(ns, dictionaries) {
        calls.localeRegister = { ns, dictionaries }
        return () => {}
      },
      bind(ns) {
        calls.boundNs = ns
        return key => key
      },
    },
    inject(names, callback) {
      calls.serviceInject.push(names)
      callback({
        connection: { rpc },
        effect(fn) {
          const dispose = fn()
          calls.serviceEffects.push(dispose)
          return dispose
        },
      })
    },
    slots: {
      inject(slot, factory) {
        calls.inject.push(slot)
        return factory()
      },
      register(options, component) {
        calls.register.push({ options, component })
        return () => {}
      },
    },
  }
  plugin.apply(fakeCtx)
  assert.equal(calls.localeRegister.ns, 'dsh-simple-memory')
  assert.deepEqual(Object.keys(calls.localeRegister.dictionaries).sort(), ['en', 'zh'])
  assert.equal(calls.boundNs, 'dsh-simple-memory')
  assert.deepEqual(calls.inject, ['plugins.row.config', 'conversation.view'])
  assert.deepEqual(plain(calls.register[0].options), {
    name: 'plugins.row.config',
    key: 'dsh-simple-memory#dsh-simple-memory',
    locale: 'dsh-simple-memory',
  })
  assert.equal(typeof calls.register[0].component, 'function')
  const viewOptions = calls.register[1].options
  assert.equal(viewOptions.name, 'conversation.view')
  assert.equal(viewOptions.id, 'simple-memory')
  assert.equal(viewOptions.order, 30)
  assert.equal(viewOptions.locale, 'dsh-simple-memory')
  assert.equal(typeof viewOptions.label, 'function')
  assert.equal(viewOptions.label(), 'viewLabel')
  assert.equal(typeof calls.register[1].component, 'function')
  assert.deepEqual(plain(calls.serviceInject), [['connection']])
  assert.equal(typeof calls.serviceEffects[0], 'function')
  assert.equal(calls.effects.length, 1)
})

test('client config model applies defaults, validates fields and builds set operations', () => {
  const helpers = loadClient().plugin.apply.__test
  assert.deepEqual(plain(helpers.normalizeSaved(undefined)), {
    dir: '~/.dsh/memories',
    userLimit: 1375,
    memoryLimit: 2200,
    allowSubagentWrites: false,
    injectSubagents: true,
  })
  const saved = helpers.normalizeSaved({
    dir: '/tmp/memory',
    userLimit: 100,
    memoryLimit: 200,
    allowSubagentWrites: true,
    injectSubagents: false,
  })
  const draft = helpers.draftFromSaved(saved)
  assert.deepEqual(plain(draft), {
    dir: '/tmp/memory',
    userLimit: '100',
    memoryLimit: '200',
    allowSubagentWrites: true,
    injectSubagents: false,
  })
  assert.deepEqual(plain(helpers.validateDraft(draft)), {})
  assert.equal(helpers.validateDraft({ ...draft, dir: '  ' }).dir, 'dirRequired')
  assert.equal(helpers.validateDraft({ ...draft, userLimit: '0' }).userLimit, 'limitInteger')
  assert.equal(helpers.validateDraft({ ...draft, memoryLimit: '1.5' }).memoryLimit, 'limitInteger')
  assert.equal(helpers.validateDraft({ ...draft, userLimit: 'abc' }).userLimit, 'limitInteger')
  assert.deepEqual(plain(helpers.valuesFromDraft({ ...draft, dir: '  /tmp/memory  ' })), plain(saved))
  assert.deepEqual(plain(helpers.buildSaveOps(draft, saved)), [])
  assert.deepEqual(plain(helpers.buildSaveOps({ ...draft, dir: '  /tmp/memory  ' }, saved)), [])
  assert.deepEqual(
    plain(helpers.buildSaveOps({ ...draft, dir: '/var/memory', userLimit: '101', injectSubagents: true }, saved)),
    [
      { op: 'set', path: ['dir'], value: '/var/memory' },
      { op: 'set', path: ['userLimit'], value: 101 },
      { op: 'set', path: ['injectSubagents'], value: true },
    ],
  )
  assert.deepEqual(
    plain(helpers.buildSaveOps({ ...draft, dir: '/var/memory', userLimit: '101' }, saved, ['dir'])),
    [{ op: 'set', path: ['dir'], value: '/var/memory' }],
  )
})

test('client config model builds unset operations only for overridden fields', () => {
  const helpers = loadClient().plugin.apply.__test
  assert.deepEqual(plain(helpers.buildResetOps(undefined)), [])
  assert.deepEqual(plain(helpers.buildResetOps(null)), [])
  assert.deepEqual(plain(helpers.buildResetOps({ unrelated: 1 })), [])
  assert.deepEqual(plain(helpers.buildResetOps({ dir: '/x', injectSubagents: false, unrelated: 1 })), [
    { op: 'unset', path: ['dir'] },
    { op: 'unset', path: ['injectSubagents'] },
  ])
})

test('client dictionaries have the same keys and styles use host theme tokens', () => {
  const helpers = loadClient().plugin.apply.__test
  const { en, zh } = helpers.dictionaries
  assert.deepEqual(Object.keys(en).sort(), Object.keys(zh).sort())
  for (const dictionary of [en, zh]) {
    for (const value of Object.values(dictionary)) {
      assert.equal(typeof value, 'string')
      assert.ok(value.length > 0)
      assert.doesNotMatch(value, /[\u200B\uFEFF]/)
    }
  }
  assert.match(helpers.css, /var\(--dsw-alias-/)
  assert.doesNotMatch(helpers.css, /#[0-9a-fA-F]{3,8}\b/)
})

test('client memory view literals fill placeholders without losing unknown fields', () => {
  const helpers = loadClient().plugin.apply.__test
  assert.equal(helpers.formatMessage('Body {used} / {limit}', { used: 5, limit: 20 }), 'Body 5 / 20')
  assert.equal(helpers.formatMessage('Line {line}: {reason}', { line: 2, reason: 'ok', extra: true }), 'Line 2: ok')
  assert.equal(helpers.formatMessage('keep {unknown}', { line: 1 }), 'keep {unknown}')
  assert.equal(helpers.formatMessage(undefined, {}), 'undefined')
  assert.deepEqual(plain(helpers.filesRpc), {
    channel: '/dsh-simple-memory',
    read: 'read',
    write: 'write',
    add: 'add',
    replace: 'replace',
    remove: 'remove',
  })
})

test('draft analyzer tracks body usage, over-limit amount and invalid/duplicate lines live', () => {
  const helpers = loadClient().plugin.apply.__test
  const text = '\uFEFF- [a1b2] (2026-12-17) 你好😀\r\n坏行\r\n- [a1b2] (2026-12-17) 重复\r\n\r\n- [c3d4] (2026-12-17) ok\r\n- [d5e6] (2026-12-17)  \r\n'
  const stats = helpers.analyzeDraftText(text, 4)
  assert.deepEqual(plain(stats), { used: 5, limit: 4, over: 1, invalidCount: 3 })
  assert.deepEqual(plain(helpers.analyzeDraftText('', 10)), { used: 0, limit: 10, over: 0, invalidCount: 0 })
  // Body whitespace is trimmed and CRLF/BOM do not affect the count.
  assert.deepEqual(plain(helpers.analyzeDraftText('- [a1b2] (2026-12-17)  abc  \r\n', 3)), { used: 3, limit: 3, over: 0, invalidCount: 0 })
})

test('memory entry parser returns only valid unique entries in file order', () => {
  const helpers = loadClient().plugin.apply.__test
  const text = '\uFEFF- [c3d4] (2026-12-16) 第二条\r\n- [a1b2] (2026-12-17) 第一条\r\n坏行\r\n- [c3d4] (2026-12-17) 重复\r\n\r\n- [z9x8] (2026-12-17) 带空白 \r\n'
  assert.deepEqual(plain(helpers.parseMemoryEntries(text)), [
    { id: 'c3d4', date: '2026-12-16', body: '第二条' },
    { id: 'a1b2', date: '2026-12-17', body: '第一条' },
    { id: 'z9x8', date: '2026-12-17', body: '带空白' },
  ])
  assert.deepEqual(plain(helpers.parseMemoryEntries('')), [])
  assert.deepEqual(plain(helpers.parseMemoryEntries('not a memory')), [])
})

test('config page pendingCommit reconciliation distinguishes own commit, in-flight external change, and no-op acceptance', () => {
  const helpers = loadClient().plugin.apply.__test
  const baseSaved = helpers.normalizeSaved(undefined)
  const nextSaved = { ...baseSaved, userLimit: 1500 }
  const nextSig = JSON.stringify(nextSaved)
  const prevDraft = { ...helpers.draftFromSaved(baseSaved), userLimit: '1500', dir: '/custom' }
  const prevEdited = { userLimit: true, dir: true }

  // 1. Saved matches expected signature -> clears edited and pendingCommit.
  const own = helpers.reconcileConfigSavedChange({
    saved: nextSaved,
    savedSig: nextSig,
    prevEdited,
    prevDraft,
    pendingExpectedSig: nextSig,
  })
  assert.equal(own.kind, 'own')
  assert.equal(own.clearPending, true)
  assert.deepEqual(plain(own.edited), {})
  assert.equal(own.noticeKey, null)

  // 2. External update does not match expected signature -> preserves edited draft fields and warns.
  const extSaved = { ...baseSaved, memoryLimit: 3000 }
  const ext = helpers.reconcileConfigSavedChange({
    saved: extSaved,
    savedSig: JSON.stringify(extSaved),
    prevEdited: { dir: true },
    prevDraft: { ...helpers.draftFromSaved(baseSaved), dir: '/custom' },
    pendingExpectedSig: JSON.stringify({ ...baseSaved, dir: '/mine' }),
  })
  assert.equal(ext.kind, 'external-dirty')
  assert.equal(ext.clearPending, false)
  assert.equal(ext.draft.dir, '/custom')
  assert.equal(ext.draft.memoryLimit, '3000')
  assert.equal(ext.noticeKey, 'externalChange')

  // 3 & 4. Accepted with unchanged signature or rejected mutate both clear pendingCommit.
  assert.equal(helpers.shouldClearPendingOnMutateResult(true, nextSig, nextSig), true)
  assert.equal(helpers.shouldClearPendingOnMutateResult(true, JSON.stringify(baseSaved), nextSig), false)
  assert.equal(helpers.shouldClearPendingOnMutateResult(false, JSON.stringify(baseSaved), nextSig), true)
})

test('restored draft reconciliation blocks save on verify failure or directory change and updates limit when safe', () => {
  const helpers = loadClient().plugin.apply.__test
  const baseLoaded = {
    file: 'USER.md',
    directory: '/mem/a',
    exists: true,
    text: '- [a1b2] (2026-12-17) 旧内容\n',
    used: 3,
    limit: 1375,
    invalid: [],
    revision: 'rev-1',
  }

  const failed = helpers.reconcileRestoredDraft(baseLoaded, { ok: false, error: { message: 'offline' } })
  assert.equal(failed.status, 'verify-failed')
  assert.equal(failed.canSave, false)

  const dirChanged = helpers.reconcileRestoredDraft(baseLoaded, {
    ok: true,
    value: { ...baseLoaded, directory: '/mem/b', revision: 'rev-1' },
  })
  assert.equal(dirChanged.status, 'dir-changed')
  assert.equal(dirChanged.canSave, false)

  const conflict = helpers.reconcileRestoredDraft(baseLoaded, {
    ok: true,
    value: { ...baseLoaded, revision: 'rev-2' },
  })
  assert.equal(conflict.status, 'conflict')
  assert.equal(conflict.conflict, true)
  assert.equal(conflict.canSave, false)
  assert.equal(conflict.loaded, baseLoaded)
  assert.equal(conflict.loaded.revision, 'rev-1')

  const ready = helpers.reconcileRestoredDraft(baseLoaded, {
    ok: true,
    value: { ...baseLoaded, limit: 2000 },
  })
  assert.equal(ready.status, 'ready')
  assert.equal(ready.canSave, true)
  assert.equal(ready.loaded.limit, 2000)
})

test('source draft save stays blocked on conflict and only opens for a safe idle draft', () => {
  const helpers = loadClient().plugin.apply.__test
  const canSave = helpers.canSaveSourceDraft
  assert.equal(canSave({ busy: null, dirty: true, verifyState: 'idle', conflict: false }), true)
  assert.equal(canSave({ busy: 'save', dirty: true, verifyState: 'idle', conflict: false }), false)
  assert.equal(canSave({ busy: null, dirty: false, verifyState: 'idle', conflict: false }), false)
  assert.equal(canSave({ busy: null, dirty: true, verifyState: 'verifying', conflict: false }), false)
  assert.equal(canSave({ busy: null, dirty: true, verifyState: 'failed', conflict: false }), false)
  assert.equal(canSave({ busy: null, dirty: true, verifyState: 'idle', conflict: true }), false)
})

test('entry conflicts and missing entries mark inline edits as stale', () => {
  const helpers = loadClient().plugin.apply.__test
  assert.equal(helpers.isStaleEntryError('dsh-simple-memory/CONFLICT'), true)
  assert.equal(helpers.isStaleEntryError('dsh-simple-memory/ENTRY_NOT_FOUND'), true)
  assert.equal(helpers.isStaleEntryError('dsh-simple-memory/MEMORY_LIMIT'), false)
  assert.equal(helpers.isStaleEntryError(undefined), false)
})

test('single-line entry validation rejects line breaks without altering input and handles edit deltas', () => {
  const helpers = loadClient().plugin.apply.__test
  const newline = helpers.validateSingleLineEntry('第一行\n第二行', 10, 50)
  assert.equal(newline.hasNewline, true)
  assert.equal(newline.canSubmit, false)

  const sep = helpers.validateSingleLineEntry('第一行\u2028', 10, 50)
  assert.equal(sep.hasNewline, true)
  assert.equal(sep.canSubmit, false)

  const prefixed = helpers.validateSingleLineEntry('- [a1b2] (2026-12-18) 正文', 0, 50)
  assert.equal(prefixed.hasPrefix, true)
  assert.equal(prefixed.canSubmit, false)

  const unchanged = helpers.validateSingleLineEntry('  旧正文  ', 10, 50, '旧正文')
  assert.equal(unchanged.unchanged, true)
  assert.equal(unchanged.canSubmit, false)

  const edited = helpers.validateSingleLineEntry('新正文长度', 10, 12, '旧正文')
  assert.equal(edited.after, 12)
  assert.equal(edited.over, 0)
  assert.equal(edited.remaining, 0)
  assert.equal(edited.canSubmit, true)

  assert.equal(helpers.normalizeLineEndings('a\r\nb\r\n'), 'a\nb\n')
})
