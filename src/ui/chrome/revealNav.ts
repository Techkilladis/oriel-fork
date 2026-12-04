import type { TabView } from '../../shared/state'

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
