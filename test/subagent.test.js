import test from 'node:test'
import assert from 'node:assert/strict'
import { isSubagentSession, shouldInjectSnapshot } from '../lib/subagent.js'

test('isSubagentSession recognizes delegated subagent header fields', () => {
  assert.equal(
    isSubagentSession({ header: { origin: 'subagent', parentSession: 'main', delegationDepth: 1 } }),
    true,
  )
  assert.equal(isSubagentSession({ header: { origin: 'subagent' } }), true)
  assert.equal(isSubagentSession({ header: { delegationDepth: 2 } }), true)
})

test('main, seeded, rewind and side sessions are not subagents', () => {
  assert.equal(isSubagentSession(undefined), false)
  assert.equal(isSubagentSession({}), false)
  assert.equal(isSubagentSession({ header: {} }), false)
  assert.equal(isSubagentSession({ header: { delegationDepth: 0, isSeeded: true } }), false)
  assert.equal(isSubagentSession({ header: { origin: 'rewind', parentSession: 'main', delegationDepth: 0 } }), false)
  assert.equal(isSubagentSession({ header: { origin: 'side', parentSession: 'main' } }), false)
})

test('shouldInjectSnapshot removes the snapshot from subagents only when disabled', () => {
  const subagent = { header: { origin: 'subagent', delegationDepth: 1 } }
  const main = { header: { delegationDepth: 0, isSeeded: true } }
  assert.equal(shouldInjectSnapshot(subagent, true), true)
  assert.equal(shouldInjectSnapshot(subagent, false), false)
  assert.equal(shouldInjectSnapshot(main, true), true)
  assert.equal(shouldInjectSnapshot(main, false), true)
  assert.equal(shouldInjectSnapshot(undefined, false), true)
})
