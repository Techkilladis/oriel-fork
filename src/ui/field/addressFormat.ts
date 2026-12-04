import type { TabView } from '../../shared/state'

export const ADDRESS_PLACEHOLDER = 'Search or enter address'

export interface RevealAddressDisplay {
  empty: boolean
  address: string
  shown: string
  ariaLabel: string
}

/** Strips embedded username and password credentials from a URL for display. */
export function shownAddress(url: string): string {
  try {
    const u = new URL(url)
    if (!u.username && !u.password) return url
    u.username = ''
    u.password = ''
    return u.href
  } catch {
    return url
  }
}

/**
 * Truncates `text` to fit within `room` px using middle-ellipsis truncation,
 * keeping equal start and end segments around `'…'`.
 */
export function truncateMiddle(text: string, room: number, measure: (s: string) => number): string {
  if (!text || room <= 0 || measure(text) <= room) return text
  const cut = (n: number) => text.slice(0, Math.ceil(n / 2)) + '…' + text.slice(text.length - Math.floor(n / 2))
  let lo = 0
  let hi = text.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (measure(cut(mid)) <= room) lo = mid
    else hi = mid - 1
  }
  return cut(lo)
}

/**
 * Derives the always-shown inline address bar display state for the Top-Edge
 * Reveal Bar from the active tab, independent of `address.shown`.
 */
export function revealAddressDisplay(
  tab: Pick<TabView, 'empty' | 'url'> | null | undefined,
  room: number,
  measure: (s: string) => number,
): RevealAddressDisplay {
  if (!tab || tab.empty || !tab.url) {
    return {
      empty: true,
      address: '',
      shown: ADDRESS_PLACEHOLDER,
      ariaLabel: ADDRESS_PLACEHOLDER,
    }
  }
  const address = shownAddress(tab.url)
  return {
    empty: false,
    address,
    shown: truncateMiddle(address, room, measure),
    ariaLabel: address,
  }
}
