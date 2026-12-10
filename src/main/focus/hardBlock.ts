// Pure Hard Block Mode logic (F2) — Electron-free so it can be unit-tested directly.

export type OverlayStyle = 'dim' | 'placeholder'

export interface WhitelistEntry {
  type: 'domain' | 'tab'
  pattern: string
}

export interface TabBlockTarget {
  url: string
  tabId?: string
  title?: string
  favicon?: string
}

export type HardBlockOverlayState =
  | { blocked: false }
  | {
      blocked: true
      style: OverlayStyle
      countdownSeconds: 30
      message: "You're in a focus session."
      title: string
      favicon: string
    }

export const HARD_BLOCK_COUNTDOWN_SECONDS = 30
export const HARD_BLOCK_MESSAGE = "You're in a focus session."

function getHost(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase()
  } catch {
    return null
  }
}

export function createHardBlockManager() {
  let exactDomains = new Set<string>()
  let wildcardDomains = new Set<string>()
  let persistedTabIds = new Set<string>()
  const sessionWhitelistedTabs = new Set<string>()
  let focusActive = false
  let hardBlockEnabled = true
  let overlayStyle: OverlayStyle = 'dim'
  let bypassUsed = false

  function reloadWhitelist(entries: readonly WhitelistEntry[]): void {
    const nextExact = new Set<string>()
    const nextWildcard = new Set<string>()
    const nextTabs = new Set<string>()
    for (const entry of entries) {
      const clean = entry.pattern.trim().toLowerCase()
      if (!clean) continue
      if (entry.type === 'tab') {
        nextTabs.add(entry.pattern.trim())
        continue
      }
      if (clean.startsWith('*.')) {
        const base = clean.slice(2)
        if (base) nextWildcard.add(base)
      } else {
        nextExact.add(clean)
      }
    }
    exactDomains = nextExact
    wildcardDomains = nextWildcard
    persistedTabIds = nextTabs
  }

  function setOverlayStyle(style: OverlayStyle): void {
    overlayStyle = style === 'placeholder' ? 'placeholder' : 'dim'
  }

  function getOverlayStyle(): OverlayStyle {
    return overlayStyle
  }

  function setHardBlockEnabled(enabled: boolean): void {
    hardBlockEnabled = enabled
  }

  function isHardBlockEnabled(): boolean {
    return hardBlockEnabled
  }

  function setActive(active: boolean, resetBypass = false): void {
    focusActive = active
    if (resetBypass) {
      bypassUsed = false
      sessionWhitelistedTabs.clear()
    }
  }

  function isActive(): boolean {
    return focusActive
  }

  function isBypassed(): boolean {
    return bypassUsed
  }

  function bypassHardBlock(): boolean {
    if (!focusActive || !hardBlockEnabled || bypassUsed) return false
    bypassUsed = true
    return true
  }

  function whitelistTab(tabId: string, whitelisted?: boolean): boolean {
    const id = String(tabId)
    const next = whitelisted ?? !sessionWhitelistedTabs.has(id)
    if (next) sessionWhitelistedTabs.add(id)
    else sessionWhitelistedTabs.delete(id)
    return next
  }

  function getWhitelistedTabs(): string[] {
    return Array.from(sessionWhitelistedTabs)
  }

  function isWhitelisted(url: string, tabId?: string): boolean {
    if (tabId !== undefined) {
      const id = String(tabId)
      if (sessionWhitelistedTabs.has(id) || persistedTabIds.has(id)) return true
    }
    const host = getHost(url)
    if (!host) return false
    if (exactDomains.has(host)) return true
    if (wildcardDomains.has(host)) return true
    let dot = host.indexOf('.')
    while (dot !== -1) {
      const suffix = host.slice(dot + 1)
      if (wildcardDomains.has(suffix)) return true
      dot = host.indexOf('.', dot + 1)
    }
    return false
  }

  function shouldBlockTab(tab: TabBlockTarget): boolean {
    if (!focusActive || !hardBlockEnabled || bypassUsed) return false
    if (!tab.url || tab.url.startsWith('oriel://')) return false
    if (isWhitelisted(tab.url, tab.tabId)) return false
    return true
  }

  function getTabOverlayState(tab: TabBlockTarget): HardBlockOverlayState {
    if (!shouldBlockTab(tab)) return { blocked: false }
    return {
      blocked: true,
      style: overlayStyle,
      countdownSeconds: HARD_BLOCK_COUNTDOWN_SECONDS,
      message: HARD_BLOCK_MESSAGE,
      title: tab.title ?? '',
      favicon: tab.favicon ?? '',
    }
  }

  return {
    reloadWhitelist,
    setOverlayStyle,
    getOverlayStyle,
    setHardBlockEnabled,
    isHardBlockEnabled,
    setActive,
    isActive,
    isBypassed,
    bypassHardBlock,
    whitelistTab,
    getWhitelistedTabs,
    isWhitelisted,
    shouldBlockTab,
    getTabOverlayState,
  }
}
