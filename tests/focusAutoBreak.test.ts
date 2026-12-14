import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  CANOPY_PREF_KEYS,
  createNewTabStore,
  FOCUS_DURATIONS,
} from '../src/ui/themes/newTabStore.ts'

function makeStore(initialPrefs: Record<string, unknown> = {}) {
  const prefsMap = new Map<string, unknown>(Object.entries(initialPrefs))
  let nowMs = 1_700_000_000_000

  const store = createNewTabStore({
    prefs: {
      get: <T>(key: string) => prefsMap.get(key) as T | undefined,
      set: (key, value) => { prefsMap.set(key, value) },
    },
    now: () => nowMs,
  })

  return {
    store,
    prefsMap,
    advance: (ms: number) => { nowMs += ms },
  }
}

function completeFocusSession(
  ctx: ReturnType<typeof makeStore>,
  mode: 'focus15' | 'focus25' | 'focus45' = 'focus15',
) {
  ctx.store.resetTimer(mode)
  ctx.store.toggleTimer()
  ctx.advance(FOCUS_DURATIONS[mode])
  ctx.store.tickTimer()
}

describe('F5 — Auto-Break Scheduling', () => {
  it('increments sessionCount on focus completion only and persists via canopy.focusSessionCount', () => {
    const ctx = makeStore()
    assert.equal(ctx.store.getSessionCount(), 0)

    // Resetting mid-session does not increment sessionCount
    ctx.store.resetTimer('focus15')
    ctx.store.toggleTimer()
    ctx.advance(60_000)
    ctx.store.resetTimer('focus15')
    assert.equal(ctx.store.getSessionCount(), 0)

    // Completing a focus session increments and persists sessionCount
    completeFocusSession(ctx, 'focus15')
    assert.equal(ctx.store.getSessionCount(), 1)
    assert.equal(ctx.prefsMap.get(CANOPY_PREF_KEYS.focusSessionCount), 1)

    // Completing a break session does NOT increment sessionCount
    ctx.store.resetTimer('break')
    ctx.store.toggleTimer()
    ctx.advance(FOCUS_DURATIONS.break)
    ctx.store.tickTimer()
    assert.equal(ctx.store.getSessionCount(), 1)

    // Reloading store restores persisted sessionCount
    const reloaded = createNewTabStore({
      prefs: {
        get: <T>(key: string) => ctx.prefsMap.get(key) as T | undefined,
        set: (key, value) => { ctx.prefsMap.set(key, value) },
      },
    })
    assert.equal(reloaded.getSessionCount(), 1)
  })

  it('suggests 5m break after 2 sessions and 15m break after 4 sessions, waiting for completion', () => {
    const ctx = makeStore()

    // Session 1 completes -> no break suggestion
    completeFocusSession(ctx, 'focus15')
    assert.equal(ctx.store.getSessionCount(), 1)
    assert.equal(ctx.store.getSuggestedBreak(), null)

    // Session 2 starts and is mid-way -> no suggestion yet (does not interrupt running session)
    ctx.store.resetTimer('focus15')
    ctx.store.toggleTimer()
    ctx.advance(5 * 60_000)
    ctx.store.tickTimer()
    assert.equal(ctx.store.getSuggestedBreak(), null)

    // Session 2 completes -> suggests 5-minute break + updates notice
    ctx.advance(10 * 60_000)
    ctx.store.tickTimer()
    assert.equal(ctx.store.getSessionCount(), 2)
    assert.equal(ctx.store.getSuggestedBreak(), 5)
    assert.match(ctx.store.getNotice(), /5-minute break/i)

    // Session 3 completes -> no break threshold (sessionCount === 3)
    completeFocusSession(ctx, 'focus15')
    assert.equal(ctx.store.getSessionCount(), 3)
    assert.equal(ctx.store.getSuggestedBreak(), null)

    // Session 4 completes -> suggests 15-minute break
    completeFocusSession(ctx, 'focus15')
    assert.equal(ctx.store.getSessionCount(), 4)
    assert.equal(ctx.store.getSuggestedBreak(), 15)
    assert.match(ctx.store.getNotice(), /15-minute break/i)
  })

  it('accepts 5m/15m break suggestions and keeps dismissed suggestions hidden until next threshold', () => {
    const ctx = makeStore()

    // Reach 2 sessions -> dismiss 5m break suggestion
    completeFocusSession(ctx, 'focus15')
    completeFocusSession(ctx, 'focus15')
    assert.equal(ctx.store.getSuggestedBreak(), 5)

    ctx.store.dismissBreakSuggestion()
    assert.equal(ctx.store.getSuggestedBreak(), null)

    // Complete session 3 -> dismissed suggestion does not reappear
    completeFocusSession(ctx, 'focus15')
    assert.equal(ctx.store.getSuggestedBreak(), null)

    // Complete session 4 -> next threshold reached, 15m break suggested
    completeFocusSession(ctx, 'focus15')
    assert.equal(ctx.store.getSuggestedBreak(), 15)

    // Accept 15m break -> switches to break mode, 15:00, running, clears suggestion
    ctx.store.acceptBreakSuggestion()
    assert.equal(ctx.store.getSuggestedBreak(), null)
    assert.equal(ctx.store.getTimer().mode, 'break')
    assert.equal(ctx.store.getTimer().remaining, 15 * 60_000)
    assert.equal(ctx.store.getTimerDuration(), 15 * 60_000)
    assert.deepEqual(ctx.store.timerStatus(), { running: true, digits: '15:00' })

    // Ticking 1 minute into 15m break does not clamp to 5m
    ctx.advance(60_000)
    assert.equal(ctx.store.tickTimer(), true)
    assert.equal(ctx.store.getTimer().remaining, 14 * 60_000)
    assert.equal(ctx.store.timerStatus().digits, '14:00')

    // Complete break, then reach session 6 -> 5m break suggested & accepted
    ctx.advance(14 * 60_000)
    ctx.store.tickTimer()
    completeFocusSession(ctx, 'focus15')
    completeFocusSession(ctx, 'focus15')
    assert.equal(ctx.store.getSessionCount(), 6)
    assert.equal(ctx.store.getSuggestedBreak(), 5)

    ctx.store.acceptBreakSuggestion()
    assert.equal(ctx.store.getTimer().mode, 'break')
    assert.equal(ctx.store.getTimer().remaining, 5 * 60_000)
    assert.equal(ctx.store.getTimerDuration(), 5 * 60_000)
    assert.deepEqual(ctx.store.timerStatus(), { running: true, digits: '05:00' })
  })

  it('wires dismissible break suggestion chip in HarborTimer.tsx and accessible Focus pill navigation in the card bar', () => {
    const timerTsx = readFileSync(new URL('../src/ui/themes/HarborTimer.tsx', import.meta.url), 'utf8')
    assert.match(timerTsx, /getSuggestedBreak/)
    assert.match(timerTsx, /acceptBreakSuggestion/)
    assert.match(timerTsx, /dismissBreakSuggestion/)
    assert.match(timerTsx, /getTimerDuration/)
    assert.match(timerTsx, /class="fx-break" role="region" aria-label="Break suggestion"/)

    const barTsx = readFileSync(new URL('../src/ui/chrome/CardBar.tsx', import.meta.url), 'utf8')
    assert.match(barTsx, /newTabStore\.setView\('focus'\)/)
    assert.match(barTsx, /class="focus-pill"[\s\S]*aria-label=/)
  })

  it('supports Space to toggle and R to reset the Focus timer outside interactive controls', () => {
    const timerTsx = readFileSync(new URL('../src/ui/themes/HarborTimer.tsx', import.meta.url), 'utf8')
    assert.match(timerTsx, /e\.code === 'Space'[\s\S]*newTabStore\.toggleTimer\(\)/)
    assert.match(timerTsx, /e\.key === 'r' \|\| e\.key === 'R'[\s\S]*newTabStore\.resetTimer/)
    assert.match(timerTsx, /\['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'\]\.includes\(target\.tagName\)/)
  })
})
