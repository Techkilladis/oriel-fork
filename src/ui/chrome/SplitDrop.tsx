// A tab carried from the column over the page (studio/01 §8.17; SplitView.swift
// SplitDropHint, SplitDropPreview; TabDrag.swift). As Chrome and Brave do,
// let go over the page it opens in a window of its own (in full screen when
// its window is); with Shift held, it goes beside the page instead, on the
// half the pointer is in, the page as it would be shown with the carried one
// marked with its title. The column measures (pageDropHint) and carries on;
// the overlay, over the page, draws.

import { For, Show } from 'solid-js'
import type { OverlayLayer, TabView } from '../../shared/state'
import type { SplitDropHint } from '../../shared/modules/window'
import { state } from '../lib/store'
import { label } from '../sidebar/derive'

/** TabSplit.most: a split holds 4 pages at most (main/window/split.ts). */
const MOST = 4
/** TabDrag.band, .bandShare, .slack */
const BAND = 120
const SHARE = 0.24
const SLACK = 20

/** Whether `carried` can stand beside the ordinary tab `target`: not itself,
 * not a pin, not an empty page, both private or neither, and not in the
 * target's split already or past its 4 pages (Shift-drag onto a tab, drag.ts). */
export function canSplitWith(carried: TabView, target: TabView): boolean {
  if (carried.id === target.id || carried.pinID || carried.empty || target.pinID || target.empty || !!carried.shy !== !!target.shy) return false
  const split = state.splits.find(s => s.tabs.includes(target.id))
  return !(split && (split.tabs.includes(carried.id) || split.tabs.length >= MOST))
}

/** The bands and the side the point is in, over the page's card; null when
 * the point isn't over the card or the carried tab can't stand beside the
 * page in front ("a page can't be split with itself"). `was`: the side shown
 * before, kept 20 more before it gives (hysteresis). */
export function splitHintAt(x: number, y: number, carried: TabView, was: 'left' | 'right' | null, page?: string | null, halves = false, at?: Box | null): SplitDropHint | null {
  const card = at ?? document.querySelector<HTMLElement>('.card')?.getBoundingClientRect()
  const active = page ?? state.activeID
  const target = state.tabs.find(t => t.id === active)
  if (!card || !target || target.id === carried.id) return null
  if (carried.pinID || carried.empty || target.empty || !!carried.shy !== !!target.shy) return null
  const split = state.splits.find(s => s.tabs.includes(target.id))
  if (split && (split.tabs.includes(carried.id) || split.tabs.length >= MOST)) return null
  const r = card
  if (x < r.left || x > r.right || y < r.top || y > r.bottom) return null
  const band = Math.min(r.width / 2, Math.max(BAND, r.width * SHARE))
  let side: 'left' | 'right' | null = halves ? (x < r.left + r.width / 2 ? 'left' : 'right') : x < r.left + band ? 'left' : x > r.right - band ? 'right' : null
  if (!side && was === 'left' && x < r.left + band + SLACK) side = 'left'
  if (!side && was === 'right' && x > r.right - band - SLACK) side = 'right'
  const pages = (split?.tabs ?? [target.id]).map(id => state.tabs.find(t => t.id === id)).filter((t): t is TabView => !!t)
  const title = (t: TabView) => label(t) || 'New Tab'
  const panes = pages.map(t => ({ title: title(t), carried: false }))
  const mine = { title: title(carried), carried: true }
  return {
    rect: { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) },
    band: Math.round(band),
    side,
    panes: side === 'left' ? [mine, ...panes] : side === 'right' ? [...panes, mine] : panes,
    page: target.id,
  }
}

/** Whether `carried` can leave for a window of its own: an ordinary tab with a
 * page, not the only one of its space (main/model/detach.ts). */
export function canDetach(carried: TabView): boolean {
  return !carried.pinID && !carried.empty && state.tabs.filter(t => !t.pinID).length > 1
}

/** Over the page's card without Shift: a window of its own. */
export function windowHintAt(x: number, y: number, carried: TabView, page?: string | null, at?: Box | null): SplitDropHint | null {
  const r = at ?? document.querySelector<HTMLElement>('.card')?.getBoundingClientRect()
  if (!r || !canDetach(carried)) return null
  if (x < r.left || x > r.right || y < r.top || y > r.bottom) return null
  return {
    rect: { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) },
    band: 0,
    side: null,
    panes: [{ title: label(carried) || 'New Tab', carried: true }],
    page: page ?? state.activeID ?? carried.id,
    window: true,
  }
}

/** A tab carried over the page: with Shift, beside it (its halves); without, a window of its own.
 * `at`: the page's place when it isn't this document's card (the column out
 * over a folded window's page, in the overlay: then x, y and it are the window's). */
export function pageDropHint(x: number, y: number, carried: TabView, shift: boolean, was: 'left' | 'right' | null, page?: string | null, at?: Box | null): SplitDropHint | null {
  return shift ? splitHintAt(x, y, carried, was, page, true, at) : windowHintAt(x, y, carried, page, at)
}

/** A page's place, as getBoundingClientRect gives one. */
export interface Box { left: number; top: number; right: number; bottom: number; width: number; height: number }

/** The page of a folded window, in the window: all of it but where the column
 * (or the strip across the top) comes out over it. */
export function foldedPage(win: { width: number; height: number }): Box {
  const box = (left: number, top: number, width: number, height: number): Box => ({ left, top, width, height, right: left + width, bottom: top + height })
  if (state.sidebar.layout === 'top') { const s = state.prefs?.['tabs.compact'] ? 36 : 52; return box(0, s, win.width, win.height - s) }
  const col = state.sidebar.icons ? 52 : state.sidebar.width
  return state.sidebar.side === 'right' ? box(0, 0, win.width - col, win.height) : box(col, 0, win.width - col, win.height)
}

/** The overlay's panel. */
export function SplitDrop(p: { layer: OverlayLayer }) {
  return <DropView hint={p.layer.kind === 'panel' ? (p.layer.data as SplitDropHint | undefined) : undefined} />
}

/** The bands, the split as it would be, or the new window, over the whole of the view it is in. */
export function DropView(p: { hint: SplitDropHint | undefined }) {
  const hint = () => p.hint
  return (
    <Show when={hint()}>{h => (
      <div class="split-drop" data-window-ui="split-drop">
        <Show when={!h().window} fallback={
          <div class="split-preview window-drop">
            <div class="split-half carried">
              <WindowIcon />
              <span>{h().panes[0]?.title}</span>
              <small>Release to open in a new window · Shift to split</small>
            </div>
          </div>
        }>
        <Show when={h().side} fallback={<>
          <div class="split-band left" style={{ width: `${h().band - 12}px` }}><BandIcon /></div>
          <div class="split-band right" style={{ width: `${h().band - 12}px` }}><BandIcon /></div>
        </>}>
          <div class="split-preview">
            <For each={h().panes}>{pane => (
              <div class="split-half" classList={{ carried: pane.carried }}><span>{pane.title}</span></div>
            )}</For>
          </div>
        </Show>
        </Show>
      </div>
    )}</Show>
  )
}

/** macwindow.badge.plus, 18 pt. */
function WindowIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round">
      <rect x="1.5" y="2.5" width="13" height="11" rx="2" /><path d="M1.5 5.5h13M8 8v3.5M6.25 9.75h3.5" />
    </svg>
  )
}

/** rectangle.split.2x1, 15 pt. */
function BandIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3">
      <rect x="1.5" y="3" width="13" height="10" rx="2" /><path d="M8 3v10" />
    </svg>
  )
}
