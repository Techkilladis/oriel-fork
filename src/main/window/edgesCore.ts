import type { OverlayLayer, Rect } from '../../shared/state'

export const EDGE = 6
export const HIDDEN_EDGE = 28
export const BEYOND = 48
export const GRACE = 65
export const SHADOW = 40
export const DWELL = 50
export const COLUMN_DWELL = 50
/** The strip with the window's buttons in full screen (CAPTION height). */
export const STRIP = 40
export const STRIP_EDGE = 2
export const STRIP_STAY = STRIP + 12
export const REVEAL = 'window.reveal'
export const REVEAL_ROW_HEIGHT = 34
export const REVEAL_LIST_CHROME = 40

export interface RevealWindow {
  isFullRevealMode(): boolean
  isFilling(): boolean
  isRevealed(): boolean
  isOverlayFree(): boolean
  isOurs(): boolean
  visualBounds(): Rect
  contentBounds(): Rect
  sendOverlay(layer: OverlayLayer): void
  setOverlayRegion(rect: Rect | null, focus?: boolean): void
}

interface RevealWatch {
  left: number | null
  pinned: boolean
  extraHeight: number
}

export function revealExtraHeight(rows: number, windowHeight: number): number {
  if (rows <= 0) return 0
  return Math.min(rows * REVEAL_ROW_HEIGHT + REVEAL_LIST_CHROME, Math.max(0, windowHeight - 60))
}

export function revealRegion(visual: Rect, content: Rect, extraHeight = 0): Rect {
  return {
    x: visual.x - content.x,
    y: visual.y - content.y,
    width: visual.width,
    height: STRIP + 12 + Math.max(0, Math.round(extraHeight)),
  }
}

export function createRevealCore() {
  const watches = new WeakMap<RevealWindow, RevealWatch>()

  const watchOf = (win: RevealWindow): RevealWatch => {
    let w = watches.get(win)
    if (!w) {
      w = { left: null, pinned: false, extraHeight: 0 }
      watches.set(win, w)
    }
    return w
  }

  function resetWatch(w: RevealWatch): void {
    w.left = null
    w.pinned = false
    w.extraHeight = 0
  }

  function tickReveal(win: RevealWindow, now: number, p: { x: number; y: number }): void {
    const w = watchOf(win)
    if (win.isFilling()) {
      if (win.isRevealed()) win.sendOverlay({ kind: 'none' })
      resetWatch(w)
      return
    }
    if (!win.isFullRevealMode()) {
      if (win.isRevealed()) win.sendOverlay({ kind: 'none' })
      resetWatch(w)
      return
    }
    const v = win.visualBounds()
    const atTop = p.x >= v.x && p.x < v.x + v.width && p.y >= v.y && p.y < v.y + STRIP_EDGE
    const onStrip = p.x >= v.x && p.x < v.x + v.width && p.y >= v.y - BEYOND && p.y < v.y + STRIP_STAY
    if (win.isRevealed()) {
      if (w.pinned) {
        w.left = null
        return
      }
      if (onStrip) w.left = null
      else if (w.left == null) w.left = now
      else if (now - w.left > GRACE * 3) {
        resetWatch(w)
        win.sendOverlay({ kind: 'none' })
      }
      return
    }
    resetWatch(w)
    if (atTop && win.isOverlayFree() && win.isOurs()) {
      const content = win.contentBounds()
      win.sendOverlay({ kind: 'panel', name: REVEAL })
      win.setOverlayRegion(revealRegion(v, content, 0), false)
    }
  }

  function pinReveal(win: RevealWindow, focus = true): void {
    const w = watchOf(win)
    if (win.isFilling() || !win.isFullRevealMode()) return
    w.pinned = true
    w.left = null
    if (!win.isRevealed()) win.sendOverlay({ kind: 'panel', name: REVEAL })
    win.setOverlayRegion(revealRegion(win.visualBounds(), win.contentBounds(), w.extraHeight), focus)
  }

  function setRevealExtraHeight(win: RevealWindow, extraHeight: number, focus = false): void {
    const w = watchOf(win)
    const h = Math.max(0, Math.round(extraHeight))
    if (w.extraHeight === h) return
    w.extraHeight = h
    if (win.isRevealed()) {
      win.setOverlayRegion(revealRegion(win.visualBounds(), win.contentBounds(), h), focus)
    }
  }

  function unpinReveal(win: RevealWindow, close = true): void {
    const w = watchOf(win)
    resetWatch(w)
    if (!win.isRevealed()) return
    if (close) win.sendOverlay({ kind: 'none' })
    else win.setOverlayRegion(revealRegion(win.visualBounds(), win.contentBounds(), 0), false)
  }

  function isRevealPinned(win: RevealWindow): boolean {
    return watchOf(win).pinned && win.isRevealed()
  }

  function hasRevealGrace(win: RevealWindow): boolean {
    return watchOf(win).left != null
  }

  return {
    tickReveal,
    pinReveal,
    setRevealExtraHeight,
    unpinReveal,
    isRevealPinned,
    hasRevealGrace,
  }
}
