// The page's address, always in sight (Settings › Appearance › Window ›
// Always show the address bar; studio/03 §1.6, studio/01 §4.3, §5.5;
// AddressLine.swift). A row as tall as a tab: at the top of the column, or
// before the tabs across the top (Small 220, Medium 340). The full address,
// cut in the middle, 12, grey; with nothing in the tab, what to type. A click
// brings ⌘L's field in the row itself, and its places hang under the row at
// its width (LineOffers, in the overlay). A click anywhere else puts it
// away, as Escape does. A site card's button would sit at its end; Oriel has
// no site card yet.

import { createEffect, createMemo, createSignal, on, onCleanup, onMount, Show } from 'solid-js'
import { state, cmd, activeTab } from '../lib/store'
import { Field, FieldList, listShown } from './Field'
import { ADDRESS_PLACEHOLDER, revealAddressDisplay, shownAddress, truncateMiddle } from './addressFormat'

const TIP = 'Type an address or a search   Ctrl+L'

let ruler: CanvasRenderingContext2D | null = null
/** The width of `s` in the line's type: 12, the interface's face. */
export function measureAddressWidth(s: string): number {
  ruler ??= document.createElement('canvas').getContext('2d')
  if (!ruler) return s.length * 6.5
  const face = getComputedStyle(document.documentElement).getPropertyValue('--font-ui').trim() || 'sans-serif'
  ruler.font = `12px ${face}`
  return ruler.measureText(s).width
}

/** `text` as one line of `room` px, the middle given up for an ellipsis, the
 * start and the end kept in equal parts (lineLimit(1), truncationMode(.middle)). */
export function middle(text: string, room: number): string {
  return truncateMiddle(text, room, measureAddressWidth)
}

// The face may come after the first measure: measured again once it is in.
const [faces, setFaces] = createSignal(0)
export const addressFaces = faces
if (typeof document !== 'undefined' && document.fonts) {
  void document.fonts.ready.then(() => setFaces(n => n + 1))
  document.fonts.addEventListener?.('loadingdone', () => setFaces(n => n + 1))
}

/** `width`: across the top, the row's own; in the column it fills its room.
 * `height`: a tab's, 28 or 36 roomy.
 * `placement`: `'line'` for the persistent bar, `'reveal'` for the Top-Edge Reveal Bar. */
export function AddressLine(p: { width?: number; height?: number; placement?: 'line' | 'reveal' }) {
  let el!: HTMLDivElement
  const [room, setRoom] = createSignal(0)
  const isReveal = () => p.placement === 'reveal'
  const tab = activeTab
  const address = () => { const t = tab(); return t && !t.empty && t.url ? shownAddress(t.url) : '' }
  const shown = createMemo(() => {
    void faces()
    if (isReveal()) return revealAddressDisplay(tab(), room(), measureAddressWidth)
    return {
      shown: address() ? truncateMiddle(address(), room(), measureAddressWidth) : ADDRESS_PLACEHOLDER,
      ariaLabel: address() || ADDRESS_PLACEHOLDER,
      empty: !address(),
    }
  })
  // The field is the line's when the main process says so, over a tab with a page.
  const editing = () => state.field.open && (isReveal() ? !!state.field.reveal : !!state.field.inline && !tab()?.empty)

  const report = () => {
    if (isReveal()) return
    const r = el.getBoundingClientRect()
    void cmd({ do: 'field.lineAnchor', rect: { x: r.x, y: r.y, width: r.width, height: r.height } })
  }

  onMount(() => {
    // The text has the row's width less its 10 at each end.
    const watch = new ResizeObserver(() => { setRoom(Math.max(0, el.clientWidth - 20)); if (editing()) report() })
    watch.observe(el)
    onCleanup(() => watch.disconnect())
  })
  // The room for the places to hang in, said as the field comes up.
  createEffect(on(editing, e => { if (e) queueMicrotask(report) }))
  // A press anywhere but the line puts the field away, as Escape does; the
  // press goes on to what it was for. Its places are another page's: a press
  // there is not heard here, and takes the keys, which the main process allows for.
  createEffect(() => {
    if (!editing()) return
    const down = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null
      if (!target) return
      if (el.contains(target) || (isReveal() && target.closest('[data-field-menu]'))) return
      void cmd({ do: 'field.close' })
    }
    document.addEventListener('pointerdown', down, true)
    onCleanup(() => document.removeEventListener('pointerdown', down, true))
  })

  return (
    <div ref={el}
      class={isReveal() ? 'address-line reveal-address' : 'address-line'}
      classList={{ editing: editing(), empty: shown().empty }}
      style={{ height: p.height ? `${p.height}px` : undefined, width: p.width ? `${p.width}px` : undefined }}
      data-window-ui={isReveal() ? 'reveal-address' : undefined}
      title={isReveal() || editing() ? undefined : TIP}
      onClick={() => { if (!editing()) void cmd({ do: isReveal() ? 'field.reveal' : 'field.line' }) }}
      onFocusOut={() => { if (editing()) void cmd({ do: isReveal() ? 'field.revealBlur' : 'field.lineBlur' }) }}>
      <Show when={editing()} fallback={
        <span class="address-text" aria-label={shown().ariaLabel}>{shown().shown}</span>
      }>
        <Field place={isReveal() ? 'reveal' : 'line'} />
      </Show>
    </div>
  )
}

/** The line's places, under its row at its width: the overlay's layer
 * (field.lineAnchor tells the main process where the row is, placeLine sizes
 * the overlay to the list). Clear room of 8 round the list for its shadow. */
export function LineOffers() {
  return (
    <div class="field-taboffers-room">
      <Show when={listShown()}><FieldList class="field-taboffers" /></Show>
    </div>
  )
}
