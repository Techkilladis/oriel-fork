// The window's state as the interface holds it: one Solid store, fed by the
// main process's patches. Each top-level key is reconciled on its own, keyed
// by id, so a tab that didn't change keeps its DOM.

import { batch } from 'solid-js'
import { createStore, reconcile } from 'solid-js/store'
import type { WindowPatch, WindowState } from '../../shared/state'

const empty: WindowState = {
  rev: -1, windowID: '', chrome: 'windows', look: 'light', focused: true, maximized: false, fullScreen: false,
  controlsWidth: 138, space: '', spaces: [], tabs: [], pins: [], pinFolders: [], groups: [], splits: [],
  activeID: null,
  sidebar: { layout: 'side', width: 232, folded: false, side: 'left', icons: false },
  field: { open: false, target: 'new', text: '', suggestions: [], selected: 0, refused: 0 },
  extensions: [], downloads: [], prefs: {},
}

export const [state, setState] = createStore<WindowState>(empty)

const PALETTES = new Set(['linen', 'mist', 'cedar', 'vellum'])

function syncRootTheme(look: string, rawPalette: unknown): void {
  const root = document.documentElement
  const palette = typeof rawPalette === 'string' && PALETTES.has(rawPalette) ? rawPalette : 'linen'
  const changed = root.dataset.look !== look || root.dataset.palette !== palette
  if (changed && root.dataset.look) {
    root.classList.add('theme-switching')
    root.dataset.look = look
    root.dataset.palette = palette
    void root.offsetHeight
    requestAnimationFrame(() => root.classList.remove('theme-switching'))
  } else {
    root.dataset.look = look
    root.dataset.palette = palette
  }
}

export function apply(patch: WindowPatch): void {
  if (patch.rev <= state.rev && patch.rev !== 0) return
  // One update for the whole patch: the tabs, the tab in front and the space
  // change together, so what moves sees them as one change (a closed tab's
  // row leaving while the grey goes to its neighbour), never half of it.
  batch(() => {
    for (const [key, value] of Object.entries(patch.set)) {
      setState(key as keyof WindowState, reconcile(value as never, { key: 'id', merge: false }) as never)
    }
    setState('rev', patch.rev)
  })
  syncRootTheme(state.look, state.prefs?.['canopy.palette'])
  document.documentElement.dataset.chrome = state.chrome
  document.documentElement.dataset.maximized = String(state.maximized || state.fullScreen)
}

export const cmd = (c: Parameters<typeof window.search.cmd>[0]) => window.search.cmd(c)

export function connect(): void {
  window.search.onState(apply)
  void window.search.hello().then(p => p && apply(p))
}

export const activeTab = () => state.tabs.find(t => t.id === state.activeID) ?? null
