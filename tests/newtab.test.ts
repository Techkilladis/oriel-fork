import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  CANOPY_PREF_KEYS,
  createNewTabStore,
  FOCUS_DURATIONS,
  NEW_TAB_DOCK_TABS,
  VELLUM_SCENE,
} from '../src/ui/themes/newTabStore.ts'
import * as newTabStoreModule from '../src/ui/themes/newTabStore.ts'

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

describe('Vellum NewTabStore', () => {
  it('uses Vellum-only static scene and removes time-of-day and weather state', () => {
    const { store, audioCalls } = makeStore()

    assert.equal(VELLUM_SCENE.sheet, 'VELLUM')
    assert.deepEqual(NEW_TAB_DOCK_TABS, ['overview', 'focus'])
    assert.equal('timePref' in CANOPY_PREF_KEYS, false)
    assert.equal('weather' in CANOPY_PREF_KEYS, false)
    assert.equal('location' in CANOPY_PREF_KEYS, false)
    assert.equal('detectTimeOfDay' in newTabStoreModule, false)
    assert.equal('TIME_THEMES' in newTabStoreModule, false)
    assert.equal('WEATHER_OPTIONS' in newTabStoreModule, false)
    assert.equal('getTimePref' in store, false)
    assert.equal('getWeather' in store, false)
    assert.equal('getLocation' in store, false)

    assert.equal(store.getUse24h(), true)
    assert.equal(store.getParticles(), true)

    store.toggleAmbient()
    assert.equal(store.isAmbientOn(), true)
    assert.deepEqual(audioCalls, ['start:rain'])

    store.toggleAmbient()
    assert.equal(store.isAmbientOn(), false)
    assert.deepEqual(audioCalls, ['start:rain', 'stop'])

    store.setUse24h(false)
    store.setParticles(false)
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

  it('switches New Tab Dock views between overview and focus only', () => {
    const { store } = makeStore()
    assert.equal(store.getView(), 'overview')
    store.setView('focus')
    assert.equal(store.getView(), 'focus')
    store.setView('overview')
    assert.equal(store.getView(), 'overview')
  })
})

describe('Vellum New Tab UI and Settings Door contract', () => {
  it('removes cyanotype, weather widget, atmosphere popover, and dock bookmarks from HarborHome and CSS', () => {
    const home = readFileSync(new URL('../src/ui/themes/HarborHome.tsx', import.meta.url), 'utf8')
    const css = readFileSync(new URL('../src/ui/themes/harbor.css', import.meta.url), 'utf8')
    const blank = readFileSync(new URL('../src/ui/themes/Blank.tsx', import.meta.url), 'utf8')

    assert.equal(/cyanotype/i.test(home), false)
    assert.equal(/cyanotype/i.test(css), false)
    assert.equal(/canopy-atmosphere/i.test(home), false)
    assert.equal(/canopy-weather-pill/i.test(home), false)
    assert.equal(/canopy-atmosphere-popover/i.test(css), false)
    assert.equal(/bookmark\.popover/i.test(home), false)
    assert.match(home, /data-polarity="vellum"/)
    assert.match(home, /Overview/)
    assert.match(home, /Focus/)
    assert.match(blank, /cmd\(\{\s*do:\s*'app\.settings'\s*\}\)/)
  })

  it('uses Deep Navy Ink (#14213D) accent tokens across shared tokens, New Tab CSS, and DESIGN.md', () => {
    const tokens = readFileSync(new URL('../src/shared/tokens.css', import.meta.url), 'utf8')
    const harborCss = readFileSync(new URL('../src/ui/themes/harbor.css', import.meta.url), 'utf8')
    const designMd = readFileSync(new URL('../DESIGN.md', import.meta.url), 'utf8')

    assert.match(tokens, /--accent:\s*#14213D;/i)
    assert.match(tokens, /--accent-text:\s*#14213D;/i)
    assert.match(tokens, /--accent-ink:\s*#FFFFFF;/i)
    assert.equal(/#2563eb|#1d4ed8/i.test(tokens), false)

    assert.match(harborCss, /--vellum-accent:\s*#14213d;/i)
    assert.match(harborCss, /--vellum-accent-text:\s*#14213d;/i)
    assert.match(harborCss, /--vellum-accent-ink:\s*#ffffff;/i)
    assert.equal(/#2563eb|#1d4ed8/i.test(harborCss), false)

    assert.match(designMd, /vellum-accent:\s*"#14213d"/i)
    assert.match(designMd, /vellum-accent\s+#14213d/i)
    assert.equal(/#2563eb/i.test(designMd), false)
  })
})
