import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { defaults } from '../src/shared/prefs.ts'
import {
  CANOPY_PREF_KEYS,
  createNewTabStore,
  FOCUS_DURATIONS,
  NATURAL_PALETTES,
  NEW_TAB_DOCK_TABS,
  SCENE_VARIANTS,
  SCRIM_OPTIONS,
} from '../src/ui/themes/newTabStore.ts'

function makeStore() {
  const prefsMap = new Map<string, unknown>()
  let nowMs = 1_700_000_000_000
  let changes = 0

  const store = createNewTabStore({
    prefs: {
      get: <T>(key: string) => prefsMap.get(key) as T | undefined,
      set: (key, value) => { prefsMap.set(key, value) },
    },
    now: () => nowMs,
    onChange: () => { changes++ },
  })

  return {
    store,
    prefsMap,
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

describe('Sunlit Study NewTabStore', () => {
  it('persists SceneVariant, ScrimCalm, 12H/24H clock, Focus anchor visibility, and synced Focus intention', () => {
    const { store, prefsMap, getChanges } = makeStore()

    assert.deepEqual(NEW_TAB_DOCK_TABS, ['overview', 'focus'])
    assert.deepEqual(NATURAL_PALETTES.map(p => p.id), ['linen', 'mist', 'cedar', 'vellum'])
    assert.deepEqual(SCENE_VARIANTS.map(s => s.id), ['daylight', 'evening', 'night', 'rain'])
    assert.deepEqual(SCRIM_OPTIONS.map(s => s.id), ['soft', 'balanced', 'crisp'])

    assert.equal(CANOPY_PREF_KEYS.palette, 'canopy.palette')
    assert.equal(CANOPY_PREF_KEYS.scene, 'canopy.scene')
    assert.equal(CANOPY_PREF_KEYS.scrim, 'canopy.scrim')
    assert.equal(CANOPY_PREF_KEYS.use24h, 'canopy.use24h')
    assert.equal(CANOPY_PREF_KEYS.focusIntention, 'canopy.focusIntention')
    assert.equal(CANOPY_PREF_KEYS.focusAnchor, 'canopy.focusAnchor')
    assert.equal('sound' in CANOPY_PREF_KEYS, false)
    assert.equal('particles' in CANOPY_PREF_KEYS, false)

    assert.equal(defaults['canopy.scene'], 'daylight')
    assert.equal(defaults['canopy.scrim'], 'balanced')
    assert.equal(defaults['canopy.use24h'], true)
    assert.equal(defaults['canopy.focusIntention'], '')
    assert.equal(defaults['canopy.focusAnchor'], true)
    assert.equal('canopy.sound' in defaults, false)
    assert.equal('canopy.particles' in defaults, false)
    assert.equal(existsSync(new URL('../src/ui/themes/canopyAudio.ts', import.meta.url)), false)

    assert.equal(store.getPalette(), 'linen')
    assert.equal(store.getScene(), 'daylight')
    assert.equal(store.getScrim(), 'balanced')
    assert.equal(store.getUse24h(), true)
    assert.equal(store.getShowFocusAnchor(), true)
    assert.equal(store.getIntention(), '')
    assert.equal(store.getTimer().intention, '')

    store.setScene('evening')
    assert.equal(store.getScene(), 'evening')
    assert.equal(prefsMap.get('canopy.scene'), 'evening')

    store.setScrim('crisp')
    assert.equal(store.getScrim(), 'crisp')
    assert.equal(prefsMap.get('canopy.scrim'), 'crisp')

    store.setUse24h(false)
    assert.equal(store.getUse24h(), false)
    assert.equal(prefsMap.get('canopy.use24h'), false)

    store.setShowFocusAnchor(false)
    assert.equal(store.getShowFocusAnchor(), false)
    assert.equal(prefsMap.get('canopy.focusAnchor'), false)

    store.setIntention('Finalize Sunlit Study layout')
    assert.equal(store.getIntention(), 'Finalize Sunlit Study layout')
    assert.equal(store.getTimer().intention, 'Finalize Sunlit Study layout')
    assert.equal(prefsMap.get('canopy.focusIntention'), 'Finalize Sunlit Study layout')
    assert.ok(getChanges() >= 5)

    // Invalid persisted values fall back cleanly
    prefsMap.set('canopy.scene', 'unknown')
    prefsMap.set('canopy.scrim', 'unknown')
    assert.equal(store.getScene(), 'daylight')
    assert.equal(store.getScrim(), 'balanced')
  })

  it('tracks focus timer countdown, pause, completion, and reset', () => {
    const { store, advance } = makeStore()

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

describe('Obsidian New Tab, WCAG Contrast, and Design System Contract', () => {
  it('maintains >= 4.5:1 text contrast and >= 3:1 UI accent contrast in Light, Obsidian and Graphite', () => {
    const tokens = readFileSync(new URL('../src/shared/tokens.css', import.meta.url), 'utf8')
    const read = (re: RegExp, name: string) => {
      const m = tokens.match(re)
      assert.ok(m, `Missing token block for ${name}`)
      const vars: Record<string, string> = {}
      for (const v of m[1].matchAll(/(--[a-z-]+):\s*(#[0-9a-fA-F]{6})\b/g)) vars[v[1]] = v[2]
      return vars
    }
    const light = read(/:root\s*\{([\s\S]*?)\n\}/, 'light')
    const obsidian = { ...light, ...read(/:root\[data-look="dark"\]\s*\{([\s\S]*?)\n\}/, 'obsidian') }
    const graphite = { ...obsidian, ...read(/:root\[data-palette="graphite"\]\[data-look="dark"\]\s*\{([\s\S]*?)\n\}/, 'graphite') }

    for (const [name, v] of Object.entries({ light, obsidian, graphite })) {
      for (const surface of ['--ground', '--frame', '--card-solid', '--raised']) {
        for (const ink of ['--ink', '--muted', '--dim', '--accent-text']) {
          assert.ok(contrastRatio(v[ink], v[surface]) >= 4.5, `${name} ${ink}/${surface} contrast below 4.5:1`)
        }
        assert.ok(contrastRatio(v['--accent'], v[surface]) >= 3.0, `${name} accent/${surface} UI contrast below 3:1`)
      }
      assert.ok(contrastRatio(v['--accent-ink'], v['--accent']) >= 4.5, `${name} accent-ink/accent contrast below 4.5:1`)
      assert.ok(contrastRatio(v['--focus-ink'], v['--focus']) >= 4.5, `${name} focus-ink/focus contrast below 4.5:1`)
    }
  })

  it('lays out the New Tab as search + bookmarks beside Today and Recently closed, with no scene, dock or hint clutter', () => {
    const home = readFileSync(new URL('../src/ui/themes/HarborHome.tsx', import.meta.url), 'utf8')
    const timer = readFileSync(new URL('../src/ui/themes/HarborTimer.tsx', import.meta.url), 'utf8')
    const harborCss = readFileSync(new URL('../src/ui/themes/harbor.css', import.meta.url), 'utf8')
    const tabsCss = readFileSync(new URL('../src/ui/tabs/tabs.css', import.meta.url), 'utf8')
    const privateNote = readFileSync(new URL('../src/ui/tabs/PrivateNote.tsx', import.meta.url), 'utf8')
    const field = readFileSync(new URL('../src/ui/field/Field.tsx', import.meta.url), 'utf8')
    const designMd = readFileSync(new URL('../DESIGN.md', import.meta.url), 'utf8')

    // the C layout
    assert.match(home, /<Field place="page" home \/>/)
    assert.match(home, /<HomeGrid flow \/>/)
    assert.match(home, /class="nt-label">Bookmarks</)
    assert.match(home, /function TodayCard/)
    assert.match(home, /function RecentCard/)
    assert.match(home, /do: 'tab\.reopenGhost'/)
    assert.match(home, /One objective for this block/)
    assert.match(home, /Start \$\{minutes\(\)\}m focus/)
    assert.match(field, /'Search or enter address'/)
    assert.match(harborCss, /grid-template-columns:\s*minmax\(0, 1fr\) 280px/)
    assert.match(harborCss, /\.nt \.home-grid\.home-grid-flow\s*\{[^}]*repeat\(3, minmax\(0, 1fr\)\)/)
    assert.match(harborCss, /\.nt-clock\s*\{[^}]*font-variant-numeric:\s*tabular-nums/)
    assert.match(harborCss, /@media \(max-width: 980px\)/)

    // the optional wallpaper sits under a solid scrim; none by default
    assert.equal(defaults['newtab.wallpaper'], 'none')
    assert.equal(defaults['newtab.wallpaperDim'], 0.78)
    assert.match(home, /class="nt-scrim"/)

    // gone: scene chips, dock, hint strip, greeting, sparkles
    assert.equal(/harbor-dock|harbor-scene-backdrop|Sunlit Study ·|harbor-hints|Quick jump|getGreeting|sparkle|harbor-theme-popover/i.test(home), false)
    assert.equal(/sparkle/i.test(timer), false)

    // Focus: timer card, Shield, Sound, Distraction pad; tabular digits; synced intention
    assert.match(timer, /class="fx-digits" role="timer"/)
    assert.match(timer, /newTabStore\.setIntention/)
    assert.match(timer, /scaleX\(/)
    assert.match(timer, /role="status"/)
    assert.match(timer, /aria-label="Shield"/)
    assert.match(timer, /aria-label="Sound"/)
    assert.match(timer, /aria-label="Distraction pad"/)
    assert.match(harborCss, /\.fx-digits\s*\{[^}]*font-variant-numeric:\s*tabular-nums/)
    assert.match(harborCss, /prefers-reduced-motion:\s*reduce/)

    // private tabs: always Obsidian, a quiet note
    assert.match(privateNote, /A tab that keeps nothing/)
    assert.match(tabsCss, /private-page/)
    assert.match(tabsCss, /--ground: #080608/)

    assert.match(designMd, /Obsidian/)
    assert.match(designMd, /#2F6DF6/i)
  })
})
