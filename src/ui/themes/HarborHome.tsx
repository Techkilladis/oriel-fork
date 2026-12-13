// The New Tab (Obsidian, direction C; design/obsidian/00-new-tab-overview.html):
// a main column with the search field and the Home bookmarks, a side column
// with Today (clock, date, one intention, Start focus) and Recently closed.
// Focus mode (design/obsidian/01-focus.html) is HarborTimer. An optional
// wallpaper sits under a solid scrim; by default there is none.

import { createMemo, createSignal, For, on, onCleanup, onMount, Show, createEffect } from 'solid-js'
import { cmd, state } from '../lib/store'
import { Field } from '../field/Field'
import { HomeGrid } from '../tabs/HomeGrid'
import { HarborTimer } from './HarborTimer'
import { FOCUS_DURATIONS } from './newTabStore'
import { newTabStore, useNewTabRev } from './newTabInstance'
import { WALLPAPERS } from './sceneAssets'
import './harbor.css'

const dateFormat = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' })

const paths = {
  reset: 'M4 10a8 8 0 1 1 1 7M4 5v5h5',
  play: 'M7 5.5v13l11-6.5-11-6.5Z',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3 12h18M12 3a13.5 13.5 0 0 1 0 18M12 3a13.5 13.5 0 0 0 0 18',
  back: 'M15 18l-6-6 6-6',
}

export function HarborIcon(p: { name: keyof typeof paths; size?: number }) {
  return (
    <svg aria-hidden="true" width={p.size ?? 16} height={p.size ?? 16} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
      <path d={paths[p.name]} />
    </svg>
  )
}

export type Wallpaper = 'none' | 'night' | 'grain' | 'image'
export const wallpaper = (): Wallpaper => {
  const w = state.prefs?.['newtab.wallpaper']
  return w === 'night' || w === 'grain' || w === 'image' ? w : 'none'
}
export const wallpaperDim = (): number => {
  const d = Number(state.prefs?.['newtab.wallpaperDim'])
  return Number.isFinite(d) ? Math.min(0.95, Math.max(0, d)) : 0.78
}

/** "6m", "2h", "3d": how long ago, in the mono column. */
export function ago(at: number | undefined, now = Date.now()): string {
  if (!at) return ''
  const mins = Math.max(0, Math.round((now - at) / 60_000))
  if (mins < 1) return 'now'
  if (mins < 60) return `${mins}m`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `${hours}h`
  return `${Math.round(hours / 24)}d`
}

function TodayCard() {
  const rev = useNewTabRev()
  const [now, setNow] = createSignal(new Date())
  onMount(() => {
    const t = setInterval(() => { if (!document.hidden) setNow(new Date()) }, 10_000)
    onCleanup(() => clearInterval(t))
  })
  const use24h = () => { rev(); return newTabStore.getUse24h() }
  const intention = () => { rev(); return newTabStore.getIntention() }
  const timer = () => { rev(); return newTabStore.getTimer() }
  const minutes = () => Math.round((timer().mode === 'break' ? FOCUS_DURATIONS.focus25 : FOCUS_DURATIONS[timer().mode]) / 60_000)
  const time = createMemo(() => {
    const d = now()
    if (use24h()) return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/i, '')
  })
  const meridiem = () => (use24h() ? '' : now().getHours() < 12 ? 'AM' : 'PM')
  const start = () => {
    newTabStore.setView('focus')
    if (timer().mode === 'break') newTabStore.resetTimer('focus25')
    if (!newTabStore.timerStatus().running) newTabStore.toggleTimer()
  }
  return (
    <section class="nt-card nt-today" aria-label="Today">
      <div class="nt-card-head">
        <span class="nt-label">Today</span>
        <button type="button" class="nt-mono-toggle" aria-pressed={use24h()} title="Switch between 24-hour and 12-hour clock"
          onClick={() => newTabStore.setUse24h(!use24h())}>{use24h() ? '24H' : '12H'}</button>
      </div>
      <time class="nt-clock" dateTime={now().toISOString()}>{time()}<Show when={meridiem()}><span class="nt-meridiem">{meridiem()}</span></Show></time>
      <div class="nt-date">{dateFormat.format(now())}</div>
      <div class="nt-rule" />
      <input class="nt-intention" type="text" value={intention()} placeholder="One objective for this block" aria-label="One objective for this focus block"
        onInput={e => newTabStore.setIntention(e.currentTarget.value)}
        onKeyDown={e => { if (e.key === 'Enter') start() }} />
      <button type="button" class="nt-start" onClick={start}>
        <HarborIcon name="play" size={14} />
        <span>{newTabStore.timerStatus().running ? 'Open focus session' : `Start ${minutes()}m focus`}</span>
      </button>
    </section>
  )
}

function RecentCard() {
  const [now, setNow] = createSignal(Date.now())
  onMount(() => {
    const t = setInterval(() => { if (!document.hidden) setNow(Date.now()) }, 30_000)
    onCleanup(() => clearInterval(t))
  })
  const recent = () => (state.reopen?.recent ?? []).slice(0, 3)
  return (
    <section class="nt-card nt-recent" aria-label="Recently closed">
      <div class="nt-label nt-recent-label">Recently closed</div>
      <Show when={recent().length} fallback={<p class="nt-recent-empty">Tabs you close show up here.</p>}>
        <For each={recent()}>{r => (
          <button type="button" class="nt-recent-row" title={r.url} onClick={() => void cmd({ do: 'tab.reopenGhost', id: r.id })}>
            <span class="nt-recent-icon">
              <Show when={r.favicon} fallback={<HarborIcon name="globe" size={14} />}><img src={r.favicon} alt="" width="14" height="14" /></Show>
            </span>
            <span class="nt-recent-title">{r.title}</span>
            <span class="nt-recent-time">{ago(r.at, now())}</span>
          </button>
        )}</For>
      </Show>
    </section>
  )
}

export function HarborHome() {
  const rev = useNewTabRev()
  const view = () => { rev(); return newTabStore.getView() }
  let overview: HTMLDivElement | undefined

  // Ctrl+L and Ctrl+K go through the native field, even from Focus.
  createEffect(on(() => state.field.focus, () => {
    if (view() !== 'focus') return
    newTabStore.setView('overview')
    queueMicrotask(() => overview?.querySelector<HTMLInputElement>('.field input')?.focus())
  }, { defer: true }))

  const editHome = (e: MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
    void cmd({ do: 'bookmark.popover', anchor: { x: r.x, y: r.y, width: r.width, height: r.height } })
  }

  return (
    <div class="nt" classList={{ 'nt-focus': view() === 'focus', 'nt-walled': wallpaper() !== 'none', 'nt-image': wallpaper() === 'image' }}>
      <Show when={wallpaper() === 'night'}>
        <div class="nt-wall" style={{ 'background-image': `url("${WALLPAPERS.night}")` }} aria-hidden="true" />
      </Show>
      <Show when={wallpaper() === 'grain'}><div class="nt-wall nt-grain" aria-hidden="true" /></Show>
      <Show when={wallpaper() !== 'none'}>
        <div class="nt-scrim" style={{ opacity: String(wallpaperDim()) }} aria-hidden="true" />
      </Show>

      <Show when={view() === 'overview'} fallback={
        <div class="nt-view">
          <HarborTimer visible={view() === 'focus'} resetIcon={<HarborIcon name="reset" />} />
        </div>
      }>
        <div class="nt-view" ref={overview}>
          <div class="nt-layout">
            <div class="nt-main">
              <div class="nt-field"><Field place="page" home /></div>
              <section class="nt-bookmarks" aria-label="Bookmarks">
                <div class="nt-section-head">
                  <span class="nt-label">Bookmarks</span>
                  <button type="button" class="nt-link" onClick={editHome}>Edit</button>
                </div>
                <HomeGrid flow />
              </section>
            </div>
            <aside class="nt-side">
              <TodayCard />
              <RecentCard />
            </aside>
          </div>
        </div>
      </Show>
    </div>
  )
}
