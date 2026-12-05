import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createNewTabStore, detectTimeOfDay, FOCUS_DURATIONS } from '../src/ui/themes/newTabStore.ts'

function makeStore() {
  const prefsMap = new Map<string, unknown>()
  const audioCalls: string[] = []
  let nowMs = 1_700_000_000_000
  let changes = 0

  const store = createNewTabStore({
    prefs: {
      get: <T>(key: string) => prefsMap.get(key) as T | undefined,
      set: (key, value) => { prefsMap.set(key, value) },
    },
    audio: {
      start: (w) => { audioCalls.push(`start:${w}`) },
      updateWeather: (w) => { audioCalls.push(`weather:${w}`) },
      stop: () => { audioCalls.push('stop') },
      playChime: () => { audioCalls.push('chime') },
    },
    now: () => nowMs,
    onChange: () => { changes++ },
  })

  return {
    store,
    prefsMap,
    audioCalls,
    getChanges: () => changes,
    advance: (ms: number) => { nowMs += ms },
  }
}

describe('Canopy NewTabStore', () => {
  it('stores Canopy preferences in prefs rather than localStorage and updates active ambient weather', () => {
    const { store, prefsMap, audioCalls } = makeStore()

    assert.equal(store.getTimePref(), 'auto')
    assert.equal(store.getWeather(), 'rain')
    assert.equal(store.getLocation(), 'Seattle')
    assert.equal(store.getUse24h(), true)
    assert.equal(store.getParticles(), true)

    store.toggleAmbient()
    assert.equal(store.isAmbientOn(), true)
    assert.deepEqual(audioCalls, ['start:rain'])

    store.setWeather('fog')
    assert.equal(prefsMap.get('canopy.weather'), 'fog')
    assert.deepEqual(audioCalls, ['start:rain', 'weather:fog'])

    store.setTimePref('evening')
    store.setLocation('Portland')
    store.setUse24h(false)
    store.setParticles(false)
    assert.equal(store.getTimePref(), 'evening')
    assert.equal(store.getLocation(), 'Portland')
    assert.equal(store.getUse24h(), false)
    assert.equal(store.getParticles(), false)
  })

  it('tracks focus timer countdown, pause, completion chime, and reset', () => {
    const { store, audioCalls, advance } = makeStore()

    assert.deepEqual(store.timerStatus(), { running: false, digits: '25:00' })
    store.toggleTimer()
    assert.equal(store.timerStatus().running, true)

    advance(60_000)
    assert.equal(store.tickTimer(), true)
    assert.deepEqual(store.timerStatus(), { running: true, digits: '24:00' })

    // Pause
    store.toggleTimer()
    assert.equal(store.timerStatus().running, false)
    assert.equal(store.getNotice(), 'Timer paused.')

    // Resume and finish
    store.toggleTimer()
    advance(FOCUS_DURATIONS.focus25)
    assert.equal(store.tickTimer(), true)
    assert.deepEqual(store.timerStatus(), { running: false, digits: '00:00' })
    assert.equal(store.getNotice(), 'Focus session complete.')
    assert.deepEqual(audioCalls, ['chime'])

    store.resetTimer('break')
    assert.deepEqual(store.timerStatus(), { running: false, digits: '05:00' })
  })

  it('detects time of day buckets accurately', () => {
    assert.equal(detectTimeOfDay(new Date(2026, 0, 1, 8, 0)), 'morning')
    assert.equal(detectTimeOfDay(new Date(2026, 0, 1, 14, 0)), 'afternoon')
    assert.equal(detectTimeOfDay(new Date(2026, 0, 1, 19, 0)), 'evening')
    assert.equal(detectTimeOfDay(new Date(2026, 0, 1, 23, 0)), 'night')
  })
})
