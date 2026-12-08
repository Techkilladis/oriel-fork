import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  CANOPY_PREF_KEYS,
  createNewTabStore,
  FOCUS_DURATIONS,
  getGreeting,
  NATURAL_PALETTES,
  NEW_TAB_DOCK_TABS,
  SOUND_OPTIONS,
} from '../src/ui/themes/newTabStore.ts'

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

function srgb(c: number): number {
  const n = c / 255
  return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4)
}

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  return 0.2126 * srgb((n >> 16) & 255) + 0.7152 * srgb((n >> 8) & 255) + 0.0722 * srgb(n & 255)
}

function contrastRatio(a: string, b: string): number {
  const l1 = luminance(a)
  const l2 = luminance(b)
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}

describe('Natural Sanctuary NewTabStore', () => {
  it('manages natural color palettes, ambient soundscapes, clock format, and paper grid preferences', () => {
    const { store, audioCalls } = makeStore()

    assert.deepEqual(NEW_TAB_DOCK_TABS, ['overview', 'focus'])
    assert.deepEqual(NATURAL_PALETTES.map(p => p.id), ['linen', 'mist', 'cedar', 'vellum'])
    assert.deepEqual(SOUND_OPTIONS.map(s => s.id), ['rain', 'clear', 'fog', 'starlight'])
    assert.equal(CANOPY_PREF_KEYS.palette, 'canopy.palette')
    assert.equal(CANOPY_PREF_KEYS.sound, 'canopy.sound')

    assert.equal(store.getPalette(), 'linen')
    assert.equal(store.getSound(), 'rain')
    assert.equal(store.getUse24h(), true)
    assert.equal(store.getParticles(), true)

    store.setPalette('cedar')
    assert.equal(store.getPalette(), 'cedar')

    store.setSound('fog')
    assert.equal(store.getSound(), 'fog')

    store.toggleAmbient()
    assert.equal(store.isAmbientOn(), true)
    assert.deepEqual(audioCalls, ['start:fog'])

    // Switching sound while active updates live audio engine
    store.setSound('starlight')
    assert.deepEqual(audioCalls, ['start:fog', 'weather:starlight'])

    store.toggleAmbient()
    assert.equal(store.isAmbientOn(), false)
    assert.deepEqual(audioCalls, ['start:fog', 'weather:starlight', 'stop'])

    store.setUse24h(false)
    store.setParticles(false)
    assert.equal(store.getUse24h(), false)
    assert.equal(store.getParticles(), false)
  })

  it('produces calm time-of-day greetings without emoji', () => {
    assert.equal(getGreeting(7), 'Good morning.')
    assert.equal(getGreeting(14), 'Good afternoon.')
    assert.equal(getGreeting(21), 'Good evening.')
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

describe('Natural Sanctuary UI, WCAG Contrast, and Design System Contract', () => {
  it('maintains >= 4.5:1 text contrast and >= 3:1 UI accent contrast across all 4 Natural Themes in light and dark modes', () => {
    const tokens = readFileSync(new URL('../src/shared/tokens.css', import.meta.url), 'utf8')
    const blocks = [
      { name: 'linen-light', re: /:root\s*\{([\s\S]*?)\n\}/ },
      { name: 'linen-dark', re: /:root\[data-look="dark"\]\s*\{([\s\S]*?)\n\}/ },
      { name: 'mist-light', re: /:root\[data-palette="mist"\]\s*\{([\s\S]*?)\n\}/ },
      { name: 'mist-dark', re: /:root\[data-palette="mist"\]\[data-look="dark"\]\s*\{([\s\S]*?)\n\}/ },
      { name: 'cedar-light', re: /:root\[data-palette="cedar"\]\s*\{([\s\S]*?)\n\}/ },
      { name: 'cedar-dark', re: /:root\[data-palette="cedar"\]\[data-look="dark"\]\s*\{([\s\S]*?)\n\}/ },
      { name: 'vellum-light', re: /:root\[data-palette="vellum"\]\s*\{([\s\S]*?)\n\}/ },
      { name: 'vellum-dark', re: /:root\[data-palette="vellum"\]\[data-look="dark"\]\s*\{([\s\S]*?)\n\}/ },
    ]

    const pick = (body: string, varName: string) => {
      const m = body.match(new RegExp(`${varName}:\\s*(#[0-9a-fA-F]{6})`, 'i'))
      assert.ok(m, `Expected ${varName} hex in token block`)
      return m[1]
    }

    for (const b of blocks) {
      const match = tokens.match(b.re)
      assert.ok(match, `Missing token block for ${b.name}`)
      const body = match[1]
      const ground = pick(body, '--ground')
      const frame = pick(body, '--frame')
      const card = pick(body, '--ground-elevated')
      const ink = pick(body, '--ink')
      const muted = pick(body, '--muted')
      const accent = pick(body, '--accent')
      const accentText = pick(body, '--accent-text')
      const accentInk = pick(body, '--accent-ink')

      assert.ok(contrastRatio(ink, ground) >= 4.5, `${b.name} ink/ground contrast below 4.5:1`)
      assert.ok(contrastRatio(ink, frame) >= 4.5, `${b.name} ink/frame contrast below 4.5:1`)
      assert.ok(contrastRatio(ink, card) >= 4.5, `${b.name} ink/card contrast below 4.5:1`)
      assert.ok(contrastRatio(muted, ground) >= 4.5, `${b.name} muted/ground contrast below 4.5:1`)
      assert.ok(contrastRatio(muted, card) >= 4.5, `${b.name} muted/card contrast below 4.5:1`)
      assert.ok(contrastRatio(accentText, ground) >= 4.5, `${b.name} accent-text/ground contrast below 4.5:1`)
      assert.ok(contrastRatio(accentInk, accent) >= 4.5, `${b.name} accent-ink/accent contrast below 4.5:1`)
      assert.ok(contrastRatio(accent, ground) >= 3.0, `${b.name} accent/ground UI contrast below 3:1`)
    }
  })

  it('enforces in-flow HomeGrid, accessible Focus Timer, Natural Theme switcher, and zero Apple blue', () => {
    const home = readFileSync(new URL('../src/ui/themes/HarborHome.tsx', import.meta.url), 'utf8')
    const timer = readFileSync(new URL('../src/ui/themes/HarborTimer.tsx', import.meta.url), 'utf8')
    const harborCss = readFileSync(new URL('../src/ui/themes/harbor.css', import.meta.url), 'utf8')
    const tokensCss = readFileSync(new URL('../src/shared/tokens.css', import.meta.url), 'utf8')
    const blank = readFileSync(new URL('../src/ui/themes/Blank.tsx', import.meta.url), 'utf8')
    const designMd = readFileSync(new URL('../DESIGN.md', import.meta.url), 'utf8')

    assert.match(home, /<HomeGrid\s+flow\s*\/>/)
    assert.match(home, /Natural theme/)
    assert.match(home, /Overview/)
    assert.match(home, /Focus/)
    assert.match(home, /cmd\(\{\s*do:\s*'app\.settings'\s*\}\)/)
    assert.match(blank, /cmd\(\{\s*do:\s*'app\.settings'\s*\}\)/)

    assert.match(timer, /for="harbor-focus-intention"/)
    assert.match(timer, /scaleX\(/)
    assert.match(timer, /role="status"/)

    assert.match(harborCss, /prefers-reduced-motion:\s*reduce/)
    assert.match(harborCss, /prefers-reduced-transparency:\s*reduce/)
    assert.match(tokensCss, /forced-colors:\s*active/)
    assert.equal(/#007aff/i.test(tokensCss), false)
    assert.equal(/#007aff/i.test(harborCss), false)
    assert.match(designMd, /Linen & Stone/)
    assert.match(designMd, /#3F5E46/i)
  })
})
