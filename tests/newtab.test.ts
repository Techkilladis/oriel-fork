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

  it('enforces Sunlit Study UI contracts, monochrome HomeGrid, quiet Night private tabs, and zero banned clutter', () => {
    const home = readFileSync(new URL('../src/ui/themes/HarborHome.tsx', import.meta.url), 'utf8')
    const timer = readFileSync(new URL('../src/ui/themes/HarborTimer.tsx', import.meta.url), 'utf8')
    const harborCss = readFileSync(new URL('../src/ui/themes/harbor.css', import.meta.url), 'utf8')
    const homeGrid = readFileSync(new URL('../src/ui/tabs/HomeGrid.tsx', import.meta.url), 'utf8')
    const privateNote = readFileSync(new URL('../src/ui/tabs/PrivateNote.tsx', import.meta.url), 'utf8')
    const tabsCss = readFileSync(new URL('../src/ui/tabs/tabs.css', import.meta.url), 'utf8')
    const tokensCss = readFileSync(new URL('../src/shared/tokens.css', import.meta.url), 'utf8')
    const blank = readFileSync(new URL('../src/ui/themes/Blank.tsx', import.meta.url), 'utf8')
    const designMd = readFileSync(new URL('../DESIGN.md', import.meta.url), 'utf8')

    const sceneAssets = readFileSync(new URL('../src/ui/themes/sceneAssets.ts', import.meta.url), 'utf8')
    // Bundled Sunlit Study scene photos
    for (const file of ['sunlit-study.jpg', 'sunlit-evening.jpg', 'sunlit-night.jpg', 'sunlit-rain.jpg']) {
      assert.equal(existsSync(new URL(`../src/ui/themes/assets/${file}`, import.meta.url)), true, `Missing bundled scene ${file}`)
      assert.ok(sceneAssets.includes(file), `sceneAssets.ts should reference ${file}`)
    }
    assert.ok(home.includes('SCENE_IMAGES'), 'HarborHome.tsx should use SCENE_IMAGES')

    // Dual-layer backdrop, radial scrim, period-free headline, anchor bar, dock, and HomeGrid
    assert.match(home, /harbor-scene-backdrop/)
    assert.match(home, /harbor-scene-scrim/)
    assert.match(home, /Sunlit Study ·/)
    assert.match(home, /harbor-anchor-pill/)
    assert.match(home, /harbor-anchor-input/)
    assert.match(home, /harbor-anchor-begin/)
    assert.match(home, /<HomeGrid\s+flow\s*\/>/)
    assert.match(home, /harbor-dock-indicator/)
    assert.match(home, /Overview/)
    assert.match(home, /Focus/)
    assert.match(home, /stroke-width="1\.5"/)
    assert.match(home, /cmd\(\{\s*do:\s*'app\.settings'\s*\}\)/)

    // Removed clutter from HarborHome & HarborTimer
    assert.equal(/Ambient sound|canopy-ambient-btn|toggleAmbient|SOUND_OPTIONS|Paper grid|data-grid|getParticles|harbor-hints|Quick jump|getGreeting|sparkle/i.test(home), false)
    assert.equal(/Ambient sound|harbor-focus-sound|toggleAmbient|SOUND_OPTIONS|sparkle/i.test(timer), false)

    // Focus timer synced intention & accessibility
    assert.match(timer, /for="harbor-focus-intention"/)
    assert.match(timer, /newTabStore\.setIntention/)
    assert.match(timer, /scaleX\(/)
    assert.match(timer, /role="status"/)

    // Monochrome 1.5px-stroke SVG HomeGrid tiles in 32px neutral --frame boxes
    assert.match(homeGrid, /stroke-width="1\.5"/)
    assert.equal(/<img\s/.test(homeGrid), false)
    assert.match(tabsCss, /width:\s*32px;\s*\r?\n\s*height:\s*32px;/)
    assert.match(tabsCss, /min-height:\s*64px;/)
    assert.match(tabsCss, /background:\s*var\(--card\);/)
    assert.match(tabsCss, /background:\s*var\(--frame\);/)
    assert.match(tabsCss, /@media\s*\(max-width:\s*680px\)/)
    assert.match(tabsCss, /@media\s*\(max-width:\s*360px\)/)

    // Quiet Night (Dusk) Linen & Stone Private/Shy blank tabs with zero murals or stickers
    assert.match(blank, /cmd\(\{\s*do:\s*'app\.settings'\s*\}\)/)
    assert.equal(/HomeBackground|walls|stickers/i.test(blank), false)
    assert.match(privateNote, /A tab that keeps nothing/)
    assert.match(tabsCss, /private-page/)
    assert.match(tabsCss, /#151917/)
    assert.match(tabsCss, /#222926/)
    assert.match(tabsCss, /#84A98C/)

    // Harbor CSS motion, scrim, tabular-nums, unified focus-within, responsive grid, a11y
    assert.match(harborCss, /400ms\s+var\(--ease-out\)/)
    assert.match(harborCss, /radial-gradient\(/)
    assert.match(harborCss, /data-scrim="soft"/)
    assert.match(harborCss, /data-scrim="crisp"/)
    assert.match(harborCss, /tabular-nums/)
    assert.match(harborCss, /:focus-within/)
    assert.match(harborCss, /outline:\s*none/)
    assert.match(harborCss, /@container\s*\(max-width:\s*680px\)/)
    assert.match(harborCss, /@container\s*\(max-width:\s*360px\)/)
    assert.match(harborCss, /prefers-reduced-motion:\s*reduce/)
    assert.match(harborCss, /prefers-reduced-transparency:\s*reduce/)
    assert.equal(/data-grid|harbor-hints|canopy-ambient-btn/i.test(harborCss), false)

    assert.match(tokensCss, /forced-colors:\s*active/)
    assert.equal(/#007aff/i.test(tokensCss), false)
    assert.equal(/#007aff/i.test(harborCss), false)
    assert.match(designMd, /Linen & Stone/)
    assert.match(designMd, /#3F5E46/i)
  })
})
