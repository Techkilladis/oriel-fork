import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  LOW_RAM_SWITCHES,
  PRIVACY_SWITCHES,
  RENDERER_PROCESS_LIMIT,
  disabledFeatures,
} from '../src/main/privacyFlags.ts'
import {
  TIGHT_AFTER,
  NORMAL_SLEEP_AFTER,
  MAX_AWAKE_BACKGROUND_TABS,
  isMemoryTight,
  computeSleepAfter,
  exemptionReason,
  selectTabsToSleep,
  executeSleepPass,
  type SleepCandidate,
} from '../src/main/tabs/sleepPolicy.ts'

describe('sleep timeout and memory pressure policy', () => {
  it('defaults normal sleep timeout to 7 minutes (420s) and supports sooner/later/forced', () => {
    assert.equal(NORMAL_SLEEP_AFTER, 420)
    assert.equal(computeSleepAfter({ pace: 'normal', memoryTight: false, savingPower: false }), 420)
    assert.equal(computeSleepAfter({ pace: undefined, memoryTight: false, savingPower: false }), 420)
    assert.equal(computeSleepAfter({ pace: 'sooner', memoryTight: false, savingPower: false }), 300)
    assert.equal(computeSleepAfter({ pace: 'later', memoryTight: false, savingPower: false }), 7200)
    assert.equal(computeSleepAfter({ forcedSeconds: 90, pace: 'later', memoryTight: true, savingPower: true }), 90)
  })

  it('caps sleep timeout at 120s when memory is tight (<15% free or <1.5GB free)', () => {
    assert.equal(TIGHT_AFTER, 120)
    assert.equal(computeSleepAfter({ pace: 'normal', memoryTight: true, savingPower: false }), 120)
    assert.equal(computeSleepAfter({ pace: 'later', memoryTight: true, savingPower: false }), 120)

    const total16GB = 16 * 1024 * 1024
    assert.equal(isMemoryTight({ free: total16GB * 0.14, total: total16GB }), true)
    assert.equal(isMemoryTight({ free: total16GB * 0.5, total: total16GB }), false)

    const total32GB = 32 * 1024 * 1024
    assert.equal(isMemoryTight({ free: 1.4 * 1024 * 1024, total: total32GB }), true)
    assert.equal(isMemoryTight({ free: 8 * 1024 * 1024, total: total32GB }), false)
    assert.equal(isMemoryTight({ free: 8 * 1024 * 1024, total: total32GB }, true), true)
    assert.equal(isMemoryTight(null, false), false)
  })
})

function makeTab(id: string, overrides: Partial<SleepCandidate> = {}): SleepCandidate {
  return {
    id,
    touched: 1_000_000,
    awake: true,
    asleep: false,
    onScreen: false,
    pinnedInActiveSpace: false,
    bench: false,
    empty: false,
    loading: false,
    keptAwake: false,
    audible: false,
    capturing: false,
    downloads: 0,
    openerOfFront: false,
    ...overrides,
  }
}

describe('sleep exemptions', () => {
  it('preserves all required exemptions', () => {
    assert.equal(exemptionReason(makeTab('t1')), null)
    assert.equal(exemptionReason(makeTab('t2', { onScreen: true })), 'on screen')
    assert.equal(exemptionReason(makeTab('t3', { pinnedInActiveSpace: true })), 'pinned')
    assert.equal(exemptionReason(makeTab('t4', { loading: true })), 'still loading')
    assert.equal(exemptionReason(makeTab('t5', { keptAwake: true })), 'kept awake for this site')
    assert.equal(exemptionReason(makeTab('t6', { audible: true })), 'playing sound')
    assert.equal(exemptionReason(makeTab('t7', { capturing: true })), 'on a call')
    assert.equal(exemptionReason(makeTab('t8', { downloads: 1 })), 'downloading')
    assert.equal(exemptionReason(makeTab('t9', { openerOfFront: true })), 'the page on screen came from it')
    assert.equal(exemptionReason(makeTab('t10', { asleep: true })), 'already asleep')
    assert.equal(exemptionReason(makeTab('t11', { awake: false })), 'no page')
  })
})

describe('hard LRU cap on awake background tabs', () => {
  it('sleeps least-recently-used non-exempt background tabs when exceeding MAX_AWAKE_BACKGROUND_TABS', async () => {
    assert.equal(MAX_AWAKE_BACKGROUND_TABS, 5)
    const now = 2_000_000
    // 7 non-exempt tabs, none idle-due (within 420s), plus 2 exempt tabs
    const tabs: SleepCandidate[] = [
      makeTab('oldest-1', { touched: now - 50_000 }),
      makeTab('oldest-2', { touched: now - 40_000 }),
      makeTab('keep-3', { touched: now - 30_000 }),
      makeTab('keep-4', { touched: now - 20_000 }),
      makeTab('keep-5', { touched: now - 10_000 }),
      makeTab('keep-6', { touched: now - 5_000 }),
      makeTab('newest-7', { touched: now - 1_000 }),
      makeTab('exempt-onscreen', { touched: now - 90_000, onScreen: true }),
      makeTab('exempt-pinned', { touched: now - 80_000, pinnedInActiveSpace: true }),
    ]

    const { idleDue, lruOverflow } = selectTabsToSleep(tabs, { now, withinSeconds: 420 })
    assert.deepEqual(idleDue.map(t => t.id), [])
    assert.deepEqual(lruOverflow.map(t => t.id), ['oldest-1', 'oldest-2'])

    const slept = await executeSleepPass(tabs, { now, withinSeconds: 420 }, async () => true)
    assert.deepEqual(slept, ['oldest-1', 'oldest-2'])
  })

  it('skips tabs holding typed input (holdsTyping) and sleeps next oldest tabs until at most 5 remain awake', async () => {
    const now = 2_000_000
    const tabs: SleepCandidate[] = [
      makeTab('typing-oldest', { touched: now - 60_000 }),
      makeTab('second-oldest', { touched: now - 50_000 }),
      makeTab('third-oldest', { touched: now - 40_000 }),
      makeTab('keep-4', { touched: now - 30_000 }),
      makeTab('keep-5', { touched: now - 20_000 }),
      makeTab('keep-6', { touched: now - 10_000 }),
      makeTab('newest-7', { touched: now - 1_000 }),
    ]

    const slept = await executeSleepPass(
      tabs,
      { now, withinSeconds: 420 },
      async id => id !== 'typing-oldest',
    )
    // typing-oldest stays awake (holdsTyping), so 2 other oldest tabs are slept so at most 5 remain awake
    assert.deepEqual(slept, ['second-oldest', 'third-oldest'])
    assert.equal(tabs.length - slept.length, 5)
  })
})

describe('low-RAM Chromium flags', () => {
  it('caps renderer processes and disables prefetch/prerender and spare renderer while keeping privacy flags', () => {
    assert.equal(RENDERER_PROCESS_LIMIT, 4)
    assert.ok(LOW_RAM_SWITCHES.some(([sw, val]) => sw === 'renderer-process-limit' && val === '4'))
    assert.ok(PRIVACY_SWITCHES.includes('disable-background-networking'))

    const features = disabledFeatures(false, 'win32')
    for (const f of ['Prerender2', 'NoStatePrefetch', 'SpareRendererForSitePerProcess', 'BackForwardCache']) {
      assert.ok(features.includes(f), `missing low-RAM disabled feature: ${f}`)
    }
  })
})

