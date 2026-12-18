// The page card's own bar (Obsidian, DESIGN.md): back, forward and reload at
// its start, the page's title in its middle, the Focus pill at its end; in a
// window Pane draws, the window's buttons and the doors beside them sit in it
// too (Chrome.tsx keeps room for them). The page goes under it (Chrome.tsx
// measures the slot below).

import { createEffect, createSignal, For, onCleanup, Show } from 'solid-js'
import { Dynamic } from 'solid-js/web'
import { state, cmd, activeTab } from '../lib/store'
import { outlet } from '../lib/registry'
import { G } from '../sidebar/glyphs'
import { pref } from '../sidebar/derive'
import { historyHold } from './historyHold'
import { newTabStore, useNewTabRev } from '../themes/newTabInstance'

/** The title the bar shows for a tab. */
/** Pane's own pages by name, whatever their documents call themselves. */
const INTERNAL: Record<string, string> = {
  settings: 'Settings', history: 'History', downloads: 'Downloads', passwords: 'Passwords',
  archive: 'Archived Tabs', 'release-notes': "What's New", extensions: 'Extensions',
}

export function barTitle(tab: { empty?: boolean; shy?: boolean; title?: string; url?: string; name?: string | null; internal?: string } | null | undefined): string {
  if (!tab) return ''
  if (tab.empty) return tab.shy ? 'Private Tab' : 'New Tab'
  if (tab.name) return tab.name
  const own = tab.internal ? INTERNAL[tab.internal.split(/[./]/)[0]] : undefined
  return own ?? (tab.title || tab.url || '')
}

/** A running session's time left, read from its deadline every second. */
function useFocusClock() {
  const rev = useNewTabRev()
  const [now, setNow] = createSignal(Date.now())
  createEffect(() => {
    void rev()
    if (newTabStore.getTimer().deadline === null) return
    setNow(Date.now())
    const t = setInterval(() => { if (!document.hidden) setNow(Date.now()) }, 1000)
    onCleanup(() => clearInterval(t))
  })
  return () => {
    void rev()
    const timer = newTabStore.getTimer()
    if (timer.deadline === null) return null
    const secs = Math.max(0, Math.ceil((timer.deadline - now()) / 1000))
    return { label: timer.mode === 'break' ? 'Break' : 'Focusing', digits: `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}` }
  }
}

export function FocusPill() {
  const clock = useFocusClock()
  const open = () => {
    newTabStore.setView('focus')
    if (!activeTab()?.empty) void cmd({ do: 'tab.new' })
  }
  return (
    <button class="focus-pill" classList={{ running: !!clock() }} title="Focus   Open the focus timer" aria-label={clock() ? `${clock()!.label}, ${clock()!.digits} left` : 'Focus'} onClick={open}>
      <span class="focus-dot" aria-hidden="true" />
      <Show when={clock()} fallback={<span>Focus</span>}>{c => <span>{c().label} · <span class="focus-digits">{c().digits}</span></span>}</Show>
    </button>
  )
}

export function CardBar(p: { reserve: number; end?: boolean }) {
  const tab = activeTab
  const back = () => !!tab() && !tab()!.empty && tab()!.canGoBack
  const forward = () => !!tab() && !tab()!.empty && tab()!.canGoForward
  const web = () => !!tab() && !tab()!.empty && !tab()!.internal
  return (
    <div class="card-bar drag" style={{ 'padding-right': `${Math.max(12, p.reserve)}px` }}>
      <div class="card-bar-start">
        <Show when={!pref('helm.back.hidden', false)}>
          <button class="door" disabled={!back()} title="Back   Ctrl+Backspace" aria-label="Back" {...historyHold('back', () => void cmd({ do: 'tab.back' }), () => tab()?.id)}><G.chevronLeft pt={12} weight="medium" /></button>
        </Show>
        <Show when={!pref('helm.forward.hidden', false)}>
          <button class="door" disabled={!forward()} title="Forward   Ctrl+Shift+Backspace" aria-label="Forward" {...historyHold('forward', () => void cmd({ do: 'tab.forward' }), () => tab()?.id)}><G.chevronRight pt={12} weight="medium" /></button>
        </Show>
        <Show when={!pref('helm.reload.hidden', false)}>
          <button class="door" disabled={!web()} title={tab()?.loading ? 'Stop   Esc' : 'Reload   Ctrl+R'} aria-label={tab()?.loading ? 'Stop' : 'Reload'}
            onClick={() => void cmd({ do: tab()?.loading ? 'tab.stop' : 'tab.reload' })}>
            {tab()?.loading ? <G.xmark pt={11} weight="medium" /> : <G.reload pt={12} weight="medium" />}
          </button>
        </Show>
        <For each={outlet('sidebar.helm')}>{c => <Dynamic component={c} />}</For>
      </div>
      <div class="card-bar-title" title={barTitle(tab())}>{barTitle(tab())}</div>
      <div class="card-bar-end">
        <FocusPill />
        <Show when={p.end}>
          <div class="card-bar-doors"><For each={outlet('chrome.end')}>{C => <C />}</For></div>
        </Show>
      </div>
    </div>
  )
}

/** Whether the bar holds the window's buttons: a window Pane draws, on
 * Windows, not in full screen, the card reaching the window's right edge. */
export const barHoldsButtons = () => state.chrome === 'windows' && state.frame?.kind === 'drawn' && state.frame?.state !== 'fullScreen'
