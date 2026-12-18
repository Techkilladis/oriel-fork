// The pointer out of the way over a full screen video. A page in its own full
// screen (window/pagefull.ts) playing a video gets the pointer hidden after
// IDLE of no real movement, and back at the first real move, whatever the page
// does itself: YouTube hides it on its own, but a page script or an extension
// that keeps sending it mouse moves, or a touchpad's jitter of a pixel or two,
// left it on the video for the whole film. The pointer is read from the
// system, never from the page's events; hidden, the page gets a user sheet
// that no page style outweighs. Owned by the window module.

import { screen, type WebContents } from 'electron'
import { allControllers, overlayFree, type WindowController } from '../views/window'

/** Still this long, the pointer goes (YouTube's own wait is about 3 s). */
export const IDLE_MS = 3000
/** Less than this (DIP) from where it rested is jitter, not a move. */
export const JITTER = 3
const LOOK_MS = 200
/** Hidden, the first move brings it back at once. */
const LOOK_HIDDEN_MS = 40
const NONE = '*, *::before, *::after { cursor: none !important; }'

interface Watch { wc: WebContents; at: { x: number; y: number }; since: number; key: string | null; asking: boolean }
const watching = new Map<WindowController, Watch>()
let timer: NodeJS.Timeout | null = null

/** Whether the pointer moved past jitter from where it rested. */
export function movedFrom(rest: { x: number; y: number }, p: { x: number; y: number }, jitter = JITTER): boolean {
  return Math.abs(p.x - rest.x) > jitter || Math.abs(p.y - rest.y) > jitter
}

function show(w: Watch): void {
  const key = w.key
  w.key = null
  if (key && !w.wc.isDestroyed()) void w.wc.removeInsertedCSS(key).catch(() => {})
}

/** A video playing in the page's full screen (the element itself, or within it). */
const PLAYING = `(() => { const f = document.fullscreenElement; if (!f) return false;
  const v = f instanceof HTMLVideoElement ? [f] : [...f.querySelectorAll('video')];
  return v.some(x => !x.paused && !x.ended && x.readyState > 2) })()`

async function hide(c: WindowController, w: Watch): Promise<void> {
  w.asking = true
  try {
    const playing = await w.wc.executeJavaScript(PLAYING, false).catch(() => false)
    if (!playing || w.key || w.wc.isDestroyed() || watching.get(c) !== w) return
    w.key = await w.wc.insertCSS(NONE, { cssOrigin: 'user' })
  } finally { w.asking = false }
}

function inside(c: WindowController, p: { x: number; y: number }): boolean {
  const b = c.base.getContentBounds()
  return p.x >= b.x && p.y >= b.y && p.x < b.x + b.width && p.y < b.y + b.height
}

function tick(): void {
  timer = null
  const p = screen.getCursorScreenPoint()
  const now = Date.now()
  for (const c of allControllers()) {
    const wc = c.base.isDestroyed() ? null : c.fillingContents()
    let w = watching.get(c)
    if (w && w.wc !== wc) { show(w); watching.delete(c); w = undefined }
    if (!wc) continue
    if (!w) { w = { wc, at: p, since: now, key: null, asking: false }; watching.set(c, w) }
    if (movedFrom(w.at, p)) { w.at = p; w.since = now; show(w); continue }
    // Something of Pane's over the page (the strip of buttons, the column out, a menu) keeps the pointer.
    if (!overlayFree(c.overlayLayer)) { w.since = now; show(w); continue }
    if (!w.key && !w.asking && now - w.since >= IDLE_MS && c.base.isFocused() && inside(c, p)) void hide(c, w)
  }
  for (const [c, w] of watching) if (c.base.isDestroyed() || !allControllers().includes(c)) { show(w); watching.delete(c) }
  const hidden = [...watching.values()].some(w => w.key)
  if (allControllers().some(c => !c.base.isDestroyed() && c.isFilling())) timer = setTimeout(tick, hidden ? LOOK_HIDDEN_MS : LOOK_MS)
}

/** A page went into its own full screen: watch the pointer while it stays there. */
export function watchIdleCursor(): void {
  if (!timer) timer = setTimeout(tick, LOOK_MS)
}
