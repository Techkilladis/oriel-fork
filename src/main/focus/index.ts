// Focus Tab backend: preference defaults, session persistence, URL blocking.
// Owned by the focus module; registers its handlers via router.handle().

import { net } from '../net'
import { handle, type Context } from '../router'
import { model } from '../model/model'
import { addDefaults } from '../../shared/prefs'
import { readJSON, writeJSON } from '../model/persist'
import { allControllers } from '../views/window'
import { createMediaTracker } from './mediaTracker'

// ── Preference defaults ────────────────────────────────────────────────────

addDefaults({
  'canopy.focusBlocklist': [] as string[],
  'canopy.focusWhitelist': [] as { type: 'domain' | 'tab'; pattern: string }[],
  'canopy.focusSounds': { soundId: '', volume: 0.5 },
  'canopy.focusPinnedNotes': [] as { text: string; timestamp: number }[],
  'canopy.focusSessionCount': 0,
  'canopy.focusOverlayStyle': 'dim', // 'dim' | 'placeholder'
  'canopy.focusHardBlockDefault': true,
  'canopy.focusBreakSuggestion': false,
})

// ── Session persistence (disk-first) ───────────────────────────────────────

const SESSION_FILE = 'focusSessions.json'

export interface FocusSession {
  id: string
  startedAt: number
  endedAt: number | null
  duration: number // ms
  mode: 'focus' | 'break'
  intention: string
  completed: boolean
  bypasses: { type: 'hardBlock' | 'websiteBlocker'; at: number }[]
}

export function loadSessions(): FocusSession[] {
  return readJSON<FocusSession[]>(SESSION_FILE, [])
}

export function saveSessions(sessions: FocusSession[]): void {
  writeJSON(SESSION_FILE, () => sessions)
}

/** Prune sessions older than 90 days. */
export function pruneSessions(sessions: FocusSession[]): FocusSession[] {
  const cutoff = Date.now() - 90 * 24 * 60 * 60 * 1000
  return sessions.filter(s => s.startedAt > cutoff)
}

// ── Helpers ────────────────────────────────────────────────────────────────

/** Extract the domain (without subdomains) from a hostname. */
function getDomain(hostname: string | null): string | null {
  if (!hostname) return null
  const parts = hostname.split('.')
  if (parts.length <= 2) return hostname
  return parts.slice(-2).join('.')
}

function getHost(url: string): string | null {
  try { return new URL(url).hostname } catch { return null }
}

// ── Website blocker (F3) ───────────────────────────────────────────────────

/** Resolve a domain pattern to a matcher function. */
function patternMatcher(pattern: string): (url: string) => boolean {
  const clean = pattern.trim().toLowerCase()
  if (clean.startsWith('*.')) {
    const base = clean.slice(2)
    return (url: string) => {
      const host = getHost(url)?.toLowerCase()
      if (!host) return false
      return host === base || host.endsWith('.' + base)
    }
  }
  return (url: string) => {
    const host = getHost(url)?.toLowerCase()
    return host === clean
  }
}

const blocklistSet: { patterns: string[]; matchers: ((url: string) => boolean)[] } = { patterns: [], matchers: [] }
let focusActive = false

export function reloadBlocklist(): void {
  const raw = model.pref<string[]>('canopy.focusBlocklist') ?? []
  blocklistSet.patterns = raw
  blocklistSet.matchers = raw.map(patternMatcher)
}

/** Check if a URL is blocked during an active focus session. */
export function isBlockedUrl(url: string): boolean {
  if (!focusActive) return false
  for (const m of blocklistSet.matchers) {
    try { if (m(url)) return true } catch { /* ignore bad patterns */ }
  }
  return false
}

/** Activate or deactivate the webRequest interceptor for the given session. */
export function setFocusActive(active: boolean): void {
  focusActive = active
  // The interceptor is always registered; it checks focusActive at request time.
}

// ── Whitelist (F2) ─────────────────────────────────────────────────────────

const whitelistSet: { patterns: { type: 'domain' | 'tab'; pattern: string }[] } = { patterns: [] }

export function reloadWhitelist(): void {
  whitelistSet.patterns = model.pref<{ type: 'domain' | 'tab'; pattern: string }[]>('canopy.focusWhitelist') ?? []
}

/** Check if a tab or domain is whitelisted. */
export function isWhitelisted(url: string, tabId?: string): boolean {
  for (const entry of whitelistSet.patterns) {
    if (entry.type === 'tab' && entry.pattern === String(tabId)) return true
    if (entry.type === 'domain') {
      const domain = getDomain(entry.pattern) ?? entry.pattern
      const host = getHost(url)
      if (host && (host === domain || host.endsWith('.' + domain))) return true
    }
  }
  return false
}

// ── Router handlers ────────────────────────────────────────────────────────

handle('focus.setActive', (args: { active: boolean }, _ctx: Context): void => {
  setFocusActive(args.active)
})

handle('focus.checkUrl', (args: { url: string }, _ctx: Context): { blocked: boolean } => {
  return { blocked: isBlockedUrl(args.url) }
})

handle('focus.getSessions', (_args: {}, _ctx: Context): FocusSession[] => {
  return pruneSessions(loadSessions())
})

handle('focus.saveSession', (args: { session: FocusSession }, _ctx: Context): void => {
  const sessions = pruneSessions(loadSessions())
  const idx = sessions.findIndex(s => s.id === args.session.id)
  if (idx >= 0) sessions[idx] = args.session
  else sessions.push(args.session)
  saveSessions(sessions)
})

handle('focus.getSessionCount', (_args: {}, _ctx: Context): number => {
  return (model.pref('canopy.focusSessionCount') as number) ?? 0
})

handle('focus.setSessionCount', (args: { count: number }, _ctx: Context): void => {
  model.setPref('canopy.focusSessionCount', args.count)
})

// Sync cached blocklist/whitelist on startup and when prefs change.
reloadBlocklist()
reloadWhitelist()
model.on('window-changed', (_id: string, slices: string[]) => {
  if (slices.includes('prefs')) {
    reloadBlocklist()
    reloadWhitelist()
  }
})

// ── Net interceptor (F3) ───────────────────────────────────────────────────

net.onBeforeRequest('focus-blocker', 350, d => {
  if (!focusActive) return
  if (isBlockedUrl(d.url)) {
    // Cancel the request; the interface will show the friction screen.
    return { cancel: true }
  }
})

// ── Media playback tracking (F1 auto-mute) ─────────────────────────────────

const mediaTracker = createMediaTracker(playing => {
  for (const c of allControllers()) {
    if (!c.ui.webContents.isDestroyed()) {
      c.ui.webContents.send('focus:video-playing', playing)
    }
  }
})

export function setTabMediaPlaying(wcId: number, playing: boolean): void {
  mediaTracker.setTabPlaying(wcId, playing)
}
