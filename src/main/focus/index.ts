// Focus Tab backend: preference defaults, session persistence, URL blocking.
// Owned by the focus module; registers its handlers via router.handle().

import { ipcMain } from 'electron'
import { net } from '../net'
import { handle, type Context } from '../router'
import { model } from '../model/model'
import { addDefaults } from '../../shared/prefs'
import { readJSON, writeJSON } from '../model/persist'
import { allControllers, pageAttached } from '../views/window'
import { runtimes, type TabRuntime } from '../views/tabs'
import { createFocusBlocker } from './blocker'
import { createHardBlockManager, type OverlayStyle, type WhitelistEntry } from './hardBlock'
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
export function pruneSessions(sessions: FocusSession[], now = Date.now()): FocusSession[] {
  const cutoff = now - 90 * 24 * 60 * 60 * 1000
  return sessions.filter(s => s.startedAt > cutoff)
}

// ── Website blocker (F3) ───────────────────────────────────────────────────

const blocker = createFocusBlocker()

export function reloadBlocklist(): void {
  const raw = model.pref<string[]>('canopy.focusBlocklist') ?? []
  blocker.reloadBlocklist(raw)
}

/** Check if a URL is blocked during an active focus session. */
export function isBlockedUrl(url: string): boolean {
  return blocker.isBlockedUrl(url)
}

/** Activate or deactivate the webRequest interceptor and hard block overlays. */
export function setFocusActive(active: boolean, resetBypass = false, hardBlockEnabled?: boolean): void {
  blocker.setActive(active, resetBypass)
  if (hardBlockEnabled !== undefined) hardBlock.setHardBlockEnabled(hardBlockEnabled)
  hardBlock.setActive(active, resetBypass)
  syncAllTabOverlays()
}

/** Grant a one-time bypass for the current focus session. */
export function bypassBlocker(): boolean {
  return blocker.bypassBlocker()
}

// ── Hard Block Mode (F2) ───────────────────────────────────────────────────

const hardBlock = createHardBlockManager()

export function reloadWhitelist(): void {
  const raw = model.pref<WhitelistEntry[]>('canopy.focusWhitelist') ?? []
  hardBlock.reloadWhitelist(raw)
  const style = model.pref<OverlayStyle>('canopy.focusOverlayStyle') ?? 'dim'
  hardBlock.setOverlayStyle(style)
}

/** Check if a tab or domain is whitelisted. */
export function isWhitelisted(url: string, tabId?: string): boolean {
  return hardBlock.isWhitelisted(url, tabId)
}

export function syncTabOverlay(rt: TabRuntime): void {
  const wc = rt.contents
  if (!wc || wc.isDestroyed()) return
  const url = wc.getURL() || rt.record?.url || ''
  const state = hardBlock.getTabOverlayState({
    url,
    tabId: rt.id,
    title: rt.record?.title || wc.getTitle(),
    favicon: rt.record?.favicon ?? '',
  })
  wc.send('focus:hard-block', state)
}

export function syncAllTabOverlays(): void {
  for (const rt of runtimes.values()) syncTabOverlay(rt)
}

const watchedHardBlock = new WeakSet<Electron.WebContents>()
pageAttached.push((tabId, wc) => {
  if (watchedHardBlock.has(wc)) return
  watchedHardBlock.add(wc)
  const sync = () => {
    const rt = runtimes.get(tabId)
    if (rt) syncTabOverlay(rt)
  }
  wc.on('dom-ready', sync)
  wc.on('did-finish-load', sync)
  wc.on('did-navigate-in-page', sync)
  sync()
})

ipcMain.on('focus:hard-block-bypass', () => {
  if (hardBlock.bypassHardBlock()) syncAllTabOverlays()
})

// ── Router handlers ────────────────────────────────────────────────────────

handle('focus.setActive', (args: { active: boolean; resetBypass?: boolean; hardBlock?: boolean }, _ctx: Context): void => {
  setFocusActive(args.active, args.resetBypass, args.hardBlock)
})

handle('focus.setHardBlock', (args: { enabled: boolean }, _ctx: Context): void => {
  hardBlock.setHardBlockEnabled(args.enabled)
  syncAllTabOverlays()
})

handle('focus.whitelistTab', (args: { tabId: string; whitelisted?: boolean }, _ctx: Context): { whitelisted: boolean; tabs: string[] } => {
  const whitelisted = hardBlock.whitelistTab(args.tabId, args.whitelisted)
  syncAllTabOverlays()
  return { whitelisted, tabs: hardBlock.getWhitelistedTabs() }
})

handle('focus.bypassHardBlock', (_args: {}, _ctx: Context): { bypassed: boolean } => {
  const bypassed = hardBlock.bypassHardBlock()
  if (bypassed) syncAllTabOverlays()
  return { bypassed }
})

handle('focus.bypassBlocker', (_args: {}, _ctx: Context): { bypassed: boolean } => {
  return { bypassed: bypassBlocker() }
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
hardBlock.setHardBlockEnabled(model.pref<boolean>('canopy.focusHardBlockDefault') ?? true)
model.on('window-changed', (_id: string, slices: string[]) => {
  if (slices.includes('prefs')) {
    reloadBlocklist()
    reloadWhitelist()
    syncAllTabOverlays()
  }
})

// ── Net interceptor (F3) ───────────────────────────────────────────────────

net.onBeforeRequest('focus-blocker', 350, d => blocker.handleBeforeRequest(d))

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
