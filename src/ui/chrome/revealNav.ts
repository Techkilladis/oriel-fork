import type { TabView } from '../../shared/state'
import type { Entry } from '../menus/bridge'

export interface RevealNavButtonState {
  disabled: boolean
  title: string
  command: { do: 'tab.back' } | { do: 'tab.forward' }
}

export interface RevealNavState {
  back: RevealNavButtonState
  forward: RevealNavButtonState
}

/**
 * Derives Back and Forward button state for the Top-Edge Reveal Bar from the
 * active tab, matching sidebar helm disabled semantics and tooltips.
 */
export function revealNavState(
  tab: Pick<TabView, 'empty' | 'canGoBack' | 'canGoForward'> | null | undefined,
): RevealNavState {
  const canBack = !!tab && !tab.empty && tab.canGoBack
  const canForward = !!tab && !tab.empty && tab.canGoForward
  return {
    back: {
      disabled: !canBack,
      title: 'Back   Ctrl+Backspace',
      command: { do: 'tab.back' },
    },
    forward: {
      disabled: !canForward,
      title: 'Forward   Ctrl+Shift+Backspace',
      command: { do: 'tab.forward' },
    },
  }
}

/** One page of a tab's history (tab.history), nearest first. */
export interface HistoryEntry { index: number; title: string; url: string }

/** The long press's menu for a tab's history that way (chrome/historyHold.ts):
 * each page by its title (its address without one), then the whole history;
 * with no page that way, nothing to show. */
export function historyEntries(list: HistoryEntry[], id?: string): Entry[] {
  if (!list.length) return []
  return [
    ...list.map(e => ({ label: e.title || e.url, act: { cmd: { do: 'tab.goToIndex', index: e.index, id } } }) as Entry),
    { separator: true },
    { label: 'Show Full History', accel: 'Ctrl+H', act: { cmd: { do: 'history.show' } } },
  ]
}
