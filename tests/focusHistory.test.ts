import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  computeStreak,
  computeWeeklySummary,
  createNewTabStore,
  FOCUS_DURATIONS,
  formatWeeklySummary,
  pruneSessions,
  type FocusSessionEntry,
} from '../src/ui/themes/newTabStore.ts'

const DAY_MS = 24 * 60 * 60 * 1000
const MIN_MS = 60 * 1000

function makeSession(overrides: Partial<FocusSessionEntry> = {}): FocusSessionEntry {
  return {
    id: 's-1',
    startedAt: new Date(2026, 11, 9, 10, 0, 0).getTime(),
    endedAt: new Date(2026, 11, 9, 10, 25, 0).getTime(),
    duration: 25 * MIN_MS,
    mode: 'focus',
    intention: 'Write spec',
    completed: true,
    bypasses: [],
    ...overrides,
  }
}

describe('F4 — Session History & Streaks', () => {
  it('prunes sessions older than 90 days while retaining sessions within 90 days', () => {
    const now = new Date(2026, 11, 9, 12, 0, 0).getTime()
    const recent = makeSession({ id: 'recent', startedAt: now - 10 * DAY_MS })
    const boundary = makeSession({ id: 'boundary', startedAt: now - 89 * DAY_MS })
    const expired = makeSession({ id: 'expired', startedAt: now - 91 * DAY_MS })

    const pruned = pruneSessions([recent, boundary, expired], now)
    assert.deepEqual(
      pruned.map(s => s.id),
      ['recent', 'boundary'],
    )
  })

  it('computes weekly summary for the last 7 days excluding breaks and interrupted sessions', () => {
    const now = new Date(2026, 11, 9, 18, 0, 0).getTime()
    const sessions: FocusSessionEntry[] = [
      // Today: two completed focus sessions (25m + 45m = 70m)
      makeSession({ id: '1', startedAt: now - 2 * 60 * MIN_MS, duration: 25 * MIN_MS }),
      makeSession({ id: '2', startedAt: now - 1 * 60 * MIN_MS, duration: 45 * MIN_MS }),
      // Yesterday: 1 completed focus (25m) + 1 completed break (5m, excluded) + 1 interrupted (10m, excluded)
      makeSession({ id: '3', startedAt: now - 1 * DAY_MS, duration: 25 * MIN_MS }),
      makeSession({ id: '4', startedAt: now - 1 * DAY_MS + MIN_MS, duration: 5 * MIN_MS, mode: 'break' }),
      makeSession({ id: '5', startedAt: now - 1 * DAY_MS + 2 * MIN_MS, duration: 10 * MIN_MS, completed: false }),
      // 3 days ago: 1 completed focus (105m)
      makeSession({ id: '6', startedAt: now - 3 * DAY_MS, duration: 105 * MIN_MS }),
      // 8 days ago: outside 7-day window
      makeSession({ id: '7', startedAt: now - 8 * DAY_MS, duration: 25 * MIN_MS }),
    ]

    const summary = computeWeeklySummary(sessions, now)
    assert.equal(summary.days, 3)
    assert.equal(summary.totalMinutes, 200)
    assert.equal(formatWeeklySummary(summary), 'This week: 3/7 days · 3h 20m total')
    assert.equal(formatWeeklySummary({ days: 0, totalMinutes: 0 }), 'This week: 0/7 days · 0m total')
    assert.equal(formatWeeklySummary({ days: 1, totalMinutes: 25 }), 'This week: 1/7 days · 25m total')
  })

  it('computes consecutive-day streak of completed focus sessions', () => {
    const now = new Date(2026, 11, 9, 15, 0, 0).getTime()
    const dayAt = (daysAgo: number, hour = 10) =>
      new Date(2026, 11, 9 - daysAgo, hour, 0, 0).getTime()

    // Active today + yesterday + 2 days ago (gap at 3 days ago)
    const sessions = [
      makeSession({ id: 'a', startedAt: dayAt(0) }),
      makeSession({ id: 'b', startedAt: dayAt(1) }),
      makeSession({ id: 'c', startedAt: dayAt(2) }),
      makeSession({ id: 'd', startedAt: dayAt(4) }),
    ]
    assert.equal(computeStreak(sessions, now), 3)

    // Still preserves streak from yesterday if today has no completed session yet
    const throughYesterday = [
      makeSession({ id: 'b', startedAt: dayAt(1) }),
      makeSession({ id: 'c', startedAt: dayAt(2) }),
      makeSession({ id: 'break-today', startedAt: dayAt(0), mode: 'break' }),
      makeSession({ id: 'int-today', startedAt: dayAt(0), completed: false }),
    ]
    assert.equal(computeStreak(throughYesterday, now), 2)

    // Broken if neither today nor yesterday has a completed focus session
    assert.equal(computeStreak([makeSession({ id: 'old', startedAt: dayAt(2) })], now), 0)
  })

  it('records completed and interrupted sessions with bypasses in newTabStore and updates summary/streak in real time', () => {
    let nowMs = new Date(2026, 11, 9, 9, 0, 0).getTime()
    const saved: FocusSessionEntry[] = []
    const prefsMap = new Map<string, unknown>()
    const store = createNewTabStore({
      prefs: {
        get: <T>(key: string) => prefsMap.get(key) as T | undefined,
        set: (key, value) => { prefsMap.set(key, value) },
      },
      now: () => nowMs,
      onSessionSave: s => saved.push(s),
    })

    // 1. Completed focus session with bypass
    store.setIntention('Ship F4')
    store.resetTimer('focus25')
    assert.equal(saved.length, 0) // switching mode before starting must not record a session

    store.toggleTimer()
    nowMs += 60_000
    store.recordBypass('websiteBlocker')
    nowMs += FOCUS_DURATIONS.focus25 - 60_000
    assert.equal(store.tickTimer(), true)

    assert.equal(saved.length, 1)
    assert.equal(saved[0].mode, 'focus')
    assert.equal(saved[0].completed, true)
    assert.equal(saved[0].duration, FOCUS_DURATIONS.focus25)
    assert.equal(saved[0].intention, 'Ship F4')
    assert.equal(saved[0].bypasses.length, 1)
    assert.equal(saved[0].bypasses[0].type, 'websiteBlocker')
    assert.equal(store.getStreak(), 1)
    assert.deepEqual(store.getWeeklySummary(), { days: 1, totalMinutes: 25 })

    // 2. Completed break session
    store.resetTimer('break')
    store.toggleTimer()
    nowMs += FOCUS_DURATIONS.break
    store.tickTimer()
    assert.equal(saved.length, 2)
    assert.equal(saved[1].mode, 'break')
    assert.equal(saved[1].completed, true)
    assert.deepEqual(store.getWeeklySummary(), { days: 1, totalMinutes: 25 })

    // 3. Interrupted focus session on reset after 5m
    store.resetTimer('focus15')
    store.toggleTimer()
    nowMs += 5 * MIN_MS
    store.toggleTimer() // pause
    store.resetTimer('focus15') // interrupt
    assert.equal(saved.length, 3)
    assert.equal(saved[2].mode, 'focus')
    assert.equal(saved[2].completed, false)
    assert.equal(saved[2].duration, 5 * MIN_MS)

    // Resetting again when idle does not record a duplicate
    store.resetTimer('focus15')
    assert.equal(saved.length, 3)
    assert.equal(store.getSessionData().length, 3)
    assert.equal(store.getSessionData()[0].id, saved[2].id)
  })

  it('wires summary bar, streak badge, and expandable 7-session log in HarborTimer.tsx and harbor.css', () => {
    const tsx = readFileSync(new URL('../src/ui/themes/HarborTimer.tsx', import.meta.url), 'utf8')
    const css = readFileSync(new URL('../src/ui/themes/harbor.css', import.meta.url), 'utf8')

    assert.match(tsx, /refreshFocusSessions/)
    assert.match(tsx, /formatWeeklySummary/)
    assert.match(tsx, /getStreak/)
    assert.match(tsx, /aria-expanded=/)
    assert.match(tsx, /slice\(0,\s*7\)/)
    assert.match(tsx, /formatSessionDate/)
    assert.match(tsx, /formatSessionDuration/)
    assert.match(tsx, /Completed/)
    assert.match(tsx, /Interrupted/)

    assert.match(css, /\.fx-history-summary\b/)
    assert.match(css, /\.fx-history-streak\b/)
    assert.match(css, /\.fx-history-log\b/)
    assert.match(css, /font-variant-numeric:\s*tabular-nums/)
    assert.match(css, /var\(--font-mono\)/)
  })

  it('formats recent focus sessions as Markdown for copying', async () => {
    const { formatSessionLogMarkdown } = await import('../src/ui/themes/newTabStore.ts')
    const now = new Date(2026, 11, 14, 15, 0, 0).getTime()
    const md = formatSessionLogMarkdown(
      [
        { id: '1', mode: 'focus', duration: 25 * 60_000, intention: 'Ship Obsidian polish', startedAt: now - 30 * 60_000, completed: true },
        { id: '2', mode: 'break', duration: 5 * 60_000, intention: '', startedAt: now - 5 * 60_000, completed: false },
      ],
      { days: 3, totalMinutes: 75 },
      2,
      now,
    )
    assert.match(md, /^## Focus log \(This week: 3\/7 days · 1h 15m total · 2d streak\)/)
    assert.match(md, /- Today · .* · Ship Obsidian polish \(25m, completed\)/)
    assert.match(md, /- Today · .* · Break \(5m, interrupted\)/)
  })
})
