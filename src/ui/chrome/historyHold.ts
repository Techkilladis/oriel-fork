// A long press on Back or Forward, or a right click on it, as in Chrome and
// Brave: the pages that way in the tab's history, nearest first, in a drawn
// menu under the button; picking one goes straight there instead of seven
// clicks on Back. A short click stays Back (or Forward).

import { cmd } from '../lib/store'
import { openMenu } from '../menus/open'
import { historyEntries, type HistoryEntry } from './revealNav'

/** How long a press is held before the list comes (Chrome's is about half a second). */
export const HOLD_MS = 450

async function show(dir: 'back' | 'forward', el: HTMLElement, id?: string): Promise<void> {
  const list = await cmd({ do: 'tab.history', dir, id }) as HistoryEntry[] | undefined
  const entries = historyEntries(list ?? [], id)
  if (!entries.length || !el.isConnected) return
  const r = el.getBoundingClientRect()
  openMenu(entries, { x: Math.round(r.left), y: Math.round(r.bottom + 4) }, `history:${dir}`)
}

/** The button's handlers: spread them on it, and let `click` do the short press. */
export function historyHold(dir: 'back' | 'forward', click: () => void, id?: () => string | undefined) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let held = false
  const stop = () => { clearTimeout(timer); timer = undefined }
  return {
    onPointerDown: (e: PointerEvent) => {
      if (e.button !== 0) return
      held = false
      stop()
      const el = e.currentTarget as HTMLElement
      timer = setTimeout(() => { timer = undefined; held = true; void show(dir, el, id?.()) }, HOLD_MS)
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    onContextMenu: (e: MouseEvent) => {
      e.preventDefault()
      e.stopPropagation()
      stop()
      void show(dir, e.currentTarget as HTMLElement, id?.())
    },
    // The click that ends a long press isn't Back.
    onClick: () => { if (held) { held = false; return } click() },
  }
}
