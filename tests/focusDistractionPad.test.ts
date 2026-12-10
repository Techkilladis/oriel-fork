import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  CANOPY_PREF_KEYS,
  createNewTabStore,
  DISTRACTION_PAD_MAX_LENGTH,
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
    now: () => nowMs,
  }
}

describe('F6 — Distraction Pad', () => {
  it('enforces 280-character limit and keeps distraction pad text ephemeral in memory', () => {
    const { store, prefsMap } = makeStore()

    assert.equal(DISTRACTION_PAD_MAX_LENGTH, 280)
    assert.equal(store.getDistractionPadText(), '')

    const overLimit = 'a'.repeat(320)
    store.setDistractionPadText(overLimit)

    assert.equal(store.getDistractionPadText().length, 280)
    assert.equal(store.getDistractionPadText(), 'a'.repeat(280))
    assert.equal(prefsMap.size, 0)

    store.clearDistractionPad()
    assert.equal(store.getDistractionPadText(), '')
  })

  it('clears pad text on reset and captures non-empty text as pending prompt on focus completion', () => {
    const { store, advance } = makeStore()

    // Start focus15, write note, then reset -> cleared with no pending prompt
    store.resetTimer('focus15')
    store.toggleTimer()
    store.setDistractionPadText('need to email Bob')
    store.resetTimer('focus15')
    assert.equal(store.getDistractionPadText(), '')
    assert.equal(store.getPendingDistractionNote(), null)

    // Start focus15, write note, complete session -> pad cleared, pending prompt populated
    store.toggleTimer()
    store.setDistractionPadText('remember to buy milk')
    advance(FOCUS_DURATIONS.focus15)
    assert.equal(store.tickTimer(), true)
    assert.equal(store.getTimer().remaining, 0)
    assert.equal(store.getDistractionPadText(), '')
    assert.equal(store.getPendingDistractionNote(), 'remember to buy milk')

    // Starting another session clears any unacted pending prompt
    store.toggleTimer()
    assert.equal(store.getPendingDistractionNote(), null)
    assert.equal(store.getDistractionPadText(), '')
  })

  it('pins, discards, pins all, removes, and persists pinned notes in canopy.focusPinnedNotes', () => {
    const { store, prefsMap, advance, now } = makeStore()

    // 1. Complete session with note -> Pin
    store.resetTimer('focus25')
    store.toggleTimer()
    store.setDistractionPadText('  email Bob about Q3  ')
    advance(FOCUS_DURATIONS.focus25)
    store.tickTimer()
    const firstPinTime = now()
    store.pinDistractionNote()

    assert.equal(store.getPendingDistractionNote(), null)
    assert.deepEqual(store.getPinnedNotes(), [{ text: 'email Bob about Q3', timestamp: firstPinTime }])
    assert.deepEqual(prefsMap.get(CANOPY_PREF_KEYS.focusPinnedNotes), [
      { text: 'email Bob about Q3', timestamp: firstPinTime },
    ])

    // 2. Complete session with note -> Discard
    store.resetTimer('focus15')
    store.toggleTimer()
    store.setDistractionPadText('transient thought')
    advance(FOCUS_DURATIONS.focus15)
    store.tickTimer()
    store.discardDistractionNote()

    assert.equal(store.getPendingDistractionNote(), null)
    assert.equal(store.getPinnedNotes().length, 1)

    // 3. Complete session with multi-line note -> Pin all
    store.resetTimer('focus15')
    store.toggleTimer()
    store.setDistractionPadText('buy milk\ncall dentist')
    advance(FOCUS_DURATIONS.focus15)
    store.tickTimer()
    const secondPinTime = now()
    store.pinAllDistractionNotes()

    assert.equal(store.getPendingDistractionNote(), null)
    assert.deepEqual(store.getPinnedNotes(), [
      { text: 'email Bob about Q3', timestamp: firstPinTime },
      { text: 'buy milk\ncall dentist', timestamp: secondPinTime },
    ])

    // 4. Persists across store re-initialization
    const reloaded = createNewTabStore({
      prefs: {
        get: <T>(key: string) => prefsMap.get(key) as T | undefined,
        set: (key, value) => { prefsMap.set(key, value) },
      },
    })
    assert.deepEqual(reloaded.getPinnedNotes(), [
      { text: 'email Bob about Q3', timestamp: firstPinTime },
      { text: 'buy milk\ncall dentist', timestamp: secondPinTime },
    ])

    // 5. Remove pinned note
    reloaded.removePinnedNote(0)
    assert.deepEqual(reloaded.getPinnedNotes(), [
      { text: 'buy milk\ncall dentist', timestamp: secondPinTime },
    ])
    assert.deepEqual(prefsMap.get(CANOPY_PREF_KEYS.focusPinnedNotes), [
      { text: 'buy milk\ncall dentist', timestamp: secondPinTime },
    ])
  })

  it('wires textarea, 280-char limit, session-end prompt, and pinned notes in HarborTimer.tsx', () => {
    const tsx = readFileSync(new URL('../src/ui/themes/HarborTimer.tsx', import.meta.url), 'utf8')
    assert.match(tsx, /<textarea[\s\S]*maxLength=\{DISTRACTION_PAD_MAX_LENGTH\}/)
    assert.match(tsx, /Keep this note\?/)
    assert.match(tsx, /pinDistractionNote/)
    assert.match(tsx, /pinAllDistractionNotes/)
    assert.match(tsx, /discardDistractionNote/)
    assert.match(tsx, /removePinnedNote/)
    assert.match(tsx, /title=\{formatPinnedTimestamp\(note\.timestamp\)\}/)
  })

  it('reads saved Focus prefs that arrive after the store is made', () => {
    // The window's store exists before hello() fills state.prefs.
    const { store, prefsMap } = makeStore()
    prefsMap.set(CANOPY_PREF_KEYS.focusPinnedNotes, [{ text: 'earlier note', timestamp: 1 }])
    prefsMap.set(CANOPY_PREF_KEYS.focusSessionCount, 3)
    prefsMap.set(CANOPY_PREF_KEYS.focusBlocklist, ['*.reddit.com'])

    assert.deepEqual(store.getBlocklist(), ['*.reddit.com'])
    assert.equal(store.getSessionCount(), 3)

    store.setDistractionPadText('new note')
    store.pinAllDistractionNotes()
    const notes = prefsMap.get(CANOPY_PREF_KEYS.focusPinnedNotes) as { text: string }[]
    assert.deepEqual(notes.map(n => n.text), ['earlier note', 'new note'])
  })
})
