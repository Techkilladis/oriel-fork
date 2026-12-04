import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  createRevealCore,
  GRACE,
  REVEAL,
  revealExtraHeight,
  STRIP,
  type RevealWindow,
} from '../src/main/window/edgesCore.ts'
import type { OverlayLayer, Rect } from '../src/shared/state.ts'

function makeWindow(overrides: Partial<{
  fullRevealMode: boolean
  filling: boolean
  overlayFree: boolean
  ours: boolean
  visual: Rect
  content: Rect
}> = {}) {
  let layer: OverlayLayer = { kind: 'none' }
  let region: Rect | null = null
  let lastFocus: boolean | undefined
  const overlayCalls: OverlayLayer[] = []
  const regionCalls: { rect: Rect | null; focus: boolean }[] = []

  const state = {
    fullRevealMode: overrides.fullRevealMode ?? true,
    filling: overrides.filling ?? false,
    overlayFree: overrides.overlayFree ?? true,
    ours: overrides.ours ?? true,
    visual: overrides.visual ?? { x: 0, y: 0, width: 1280, height: 800 },
    content: overrides.content ?? { x: 0, y: 0, width: 1280, height: 800 },
  }

  const win: RevealWindow = {
    isFullRevealMode: () => state.fullRevealMode,
    isFilling: () => state.filling,
    isRevealed: () => layer.kind === 'panel' && layer.name === REVEAL,
    isOverlayFree: () => state.overlayFree && layer.kind === 'none',
    isOurs: () => state.ours,
    visualBounds: () => state.visual,
    contentBounds: () => state.content,
    sendOverlay: (next) => {
      layer = next
      overlayCalls.push(next)
      if (next.kind === 'none') {
        region = null
        regionCalls.push({ rect: null, focus: false })
      }
    },
    setOverlayRegion: (rect, focus = false) => {
      region = rect
      lastFocus = focus
      regionCalls.push({ rect, focus })
    },
  }

  return {
    win,
    state,
    getLayer: () => layer,
    getRegion: () => region,
    getLastFocus: () => lastFocus,
    overlayCalls,
    regionCalls,
  }
}

describe('Reveal Bar Lifecycle & Pinning Seam', () => {
  it('raises window.reveal with strip bounds on top-edge hover without stealing focus', () => {
    const core = createRevealCore()
    const { win, getLayer, getRegion, getLastFocus } = makeWindow()

    // Pointer in middle of page does not raise reveal bar
    core.tickReveal(win, 1000, { x: 640, y: 400 })
    assert.deepEqual(getLayer(), { kind: 'none' })
    assert.equal(getRegion(), null)

    // Pointer at top edge (y < 2) raises window.reveal without focus
    core.tickReveal(win, 1016, { x: 640, y: 1 })
    assert.deepEqual(getLayer(), { kind: 'panel', name: REVEAL })
    assert.deepEqual(getRegion(), { x: 0, y: 0, width: 1280, height: STRIP + 12 })
    assert.equal(getLastFocus(), false)
  })

  it('closes window.reveal after the grace period when pointer leaves and bar is not pinned', () => {
    const core = createRevealCore()
    const { win, getLayer } = makeWindow()

    core.tickReveal(win, 1000, { x: 640, y: 0 })
    assert.equal(win.isRevealed(), true)

    // Pointer moves away from strip
    core.tickReveal(win, 1020, { x: 640, y: 300 })
    assert.equal(win.isRevealed(), true)

    // Still open within GRACE * 3
    core.tickReveal(win, 1020 + GRACE * 3, { x: 640, y: 300 })
    assert.equal(win.isRevealed(), true)

    // Closes once GRACE * 3 has elapsed
    core.tickReveal(win, 1020 + GRACE * 3 + 1, { x: 640, y: 300 })
    assert.deepEqual(getLayer(), { kind: 'none' })
    assert.equal(win.isRevealed(), false)
  })

  it('keeps window.reveal open indefinitely while pinned even when pointer moves away from top edge', () => {
    const core = createRevealCore()
    const { win, getLastFocus } = makeWindow()

    core.tickReveal(win, 1000, { x: 640, y: 0 })
    core.pinReveal(win, true)
    assert.equal(core.isRevealPinned(win), true)
    assert.equal(getLastFocus(), true)

    // Move pointer into suggestion list area and far away for 60 seconds
    core.tickReveal(win, 1100, { x: 640, y: 180 })
    core.tickReveal(win, 61_100, { x: 640, y: 700 })
    assert.equal(win.isRevealed(), true)
    assert.equal(core.isRevealPinned(win), true)
  })

  it('expands overlay region for suggestions while editing and closes/restores when unpinned', () => {
    const core = createRevealCore()
    const { win, getRegion, getLayer } = makeWindow()

    core.tickReveal(win, 1000, { x: 640, y: 0 })
    core.pinReveal(win, true)
    assert.deepEqual(getRegion(), { x: 0, y: 0, width: 1280, height: STRIP + 12 })

    // Suggestions appear: overlay region expands downward
    core.setRevealExtraHeight(win, 180)
    assert.deepEqual(getRegion(), { x: 0, y: 0, width: 1280, height: STRIP + 12 + 180 })

    // Suggestions clear: overlay region shrinks back to strip
    core.setRevealExtraHeight(win, 0)
    assert.deepEqual(getRegion(), { x: 0, y: 0, width: 1280, height: STRIP + 12 })

    // Submitting, Escape, or outside click unpins and closes window.reveal
    core.unpinReveal(win, true)
    assert.equal(core.isRevealPinned(win), false)
    assert.deepEqual(getLayer(), { kind: 'none' })
    assert.equal(getRegion(), null)
  })

  it('suppresses window.reveal during fullscreen video (isFilling)', () => {
    const core = createRevealCore()
    const { win, state, getLayer } = makeWindow({ filling: true })

    // Top-edge hover does not raise reveal bar while fullscreen video is active
    core.tickReveal(win, 1000, { x: 640, y: 0 })
    assert.deepEqual(getLayer(), { kind: 'none' })

    // If reveal bar was open & pinned when fullscreen video started, it closes & unpins
    state.filling = false
    core.tickReveal(win, 2000, { x: 640, y: 0 })
    core.pinReveal(win, true)
    assert.equal(win.isRevealed(), true)
    assert.equal(core.isRevealPinned(win), true)

    state.filling = true
    core.tickReveal(win, 2016, { x: 640, y: 0 })
    assert.deepEqual(getLayer(), { kind: 'none' })
    assert.equal(core.isRevealPinned(win), false)
  })

  it('computes dynamic extra height for suggestion rows and clamps to window height', () => {
    assert.equal(revealExtraHeight(0, 800), 0)
    assert.equal(revealExtraHeight(-2, 800), 0)
    assert.equal(revealExtraHeight(4, 800), 4 * 34 + 40)
    // Short window clamps below windowHeight - 60
    assert.equal(revealExtraHeight(10, 240), 180)
  })

  it('restores base strip height on unpinReveal(win, false) and resets extraHeight for next reveal', () => {
    const core = createRevealCore()
    const { win, getRegion, getLayer } = makeWindow()

    core.tickReveal(win, 1000, { x: 640, y: 0 })
    core.pinReveal(win, true)
    core.setRevealExtraHeight(win, revealExtraHeight(3, 800))
    assert.deepEqual(getRegion(), { x: 0, y: 0, width: 1280, height: STRIP + 12 + 3 * 34 + 40 })

    // Unpinning without closing restores base strip height and resumes auto-hide
    core.unpinReveal(win, false)
    assert.equal(core.isRevealPinned(win), false)
    assert.equal(win.isRevealed(), true)
    assert.deepEqual(getRegion(), { x: 0, y: 0, width: 1280, height: STRIP + 12 })

    // Pointer leaves strip: closes after GRACE * 3
    core.tickReveal(win, 1100, { x: 640, y: 300 })
    core.tickReveal(win, 1100 + GRACE * 3 + 1, { x: 640, y: 300 })
    assert.deepEqual(getLayer(), { kind: 'none' })
    assert.equal(getRegion(), null)

    // Subsequent top-edge hover opens at base strip height (no stale extraHeight)
    core.tickReveal(win, 2000, { x: 640, y: 0 })
    assert.deepEqual(getLayer(), { kind: 'panel', name: REVEAL })
    assert.deepEqual(getRegion(), { x: 0, y: 0, width: 1280, height: STRIP + 12 })
  })
})
