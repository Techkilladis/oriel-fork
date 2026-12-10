// Focus Tab backend: preference defaults, session persistence, URL blocking.
// Owned by the focus module; registers its handlers via router.handle().

import { ipcMain, webContents } from 'electron'
import { net } from '../net'
import { handle, type Context } from '../router'
import { model } from '../model/model'
import { addDefaults } from '../../shared/prefs'
import { readJSON, writeJSON } from '../model/persist'
import { IPC } from '../../shared/ipc'
import { allControllers, pageAttached } from '../views/window'
import { allowPage } from '../settings/internal'
import { runtimes, type TabRuntime } from '../views/tabs'
import { createFocusBlocker } from './blocker'
import { createHardBlockManager, type OverlayStyle, type WhitelistEntry } from './hardBlock'
import { onTabMediaChange } from './mediaTracker'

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

// Read once, then kept here: writeJSON waits 400ms, so the file can be
// behind what was just saved.
let sessionCache: FocusSession[] | null = null

export function loadSessions(): FocusSession[] {
  sessionCache ??= readJSON<FocusSession[]>(SESSION_FILE, [], raw =>
    Array.isArray(raw) ? raw.filter((s): s is FocusSession => !!s && typeof s.id === 'string' && typeof s.startedAt === 'number') : null)
  return sessionCache
}

export function saveSessions(sessions: FocusSession[]): void {
  sessionCache = sessions
  writeJSON(SESSION_FILE, () => sessions)
}

/** Prune sessions older than 90 days. */
export function pruneSessions(sessions: FocusSession[], now = Date.now()): FocusSession[] {
  const cutoff = now - 90 * 24 * 60 * 60 * 1000
  return sessions.filter(s => s.startedAt > cutoff)
}

// ── Website blocker (F3) ───────────────────────────────────────────────────

/** A bypass, for the session history the window's Focus timer keeps. */
function tellBypass(type: 'hardBlock' | 'websiteBlocker'): void {
  for (const c of allControllers()) {
    if (!c.ui.webContents.isDestroyed()) c.ui.webContents.send(IPC.focusBypass, type)
  }
}

const liveContents = (id: number | undefined) => {
  const wc = id === undefined ? undefined : webContents.fromId(id)
  return wc && !wc.isDestroyed() ? wc : null
}

const blocker = createFocusBlocker({
  show: (id, pageUrl) => setImmediate(() => { void liveContents(id)?.loadURL(pageUrl).catch(() => {}) }),
  stay: id => setImmediate(() => {
    const wc = liveContents(id)
    if (!wc) return
    if (wc.navigationHistory.canGoBack()) { wc.navigationHistory.goBack(); return }
    // Nothing to go back to: the tab was opened for the blocked site.
    const rt = [...runtimes.values()].find(r => r.contents === wc)
    const win = rt ? model.windowOf(rt.id) : undefined
    if (rt && win) model.close(win, rt.id)
  }),
  onBypass: () => tellBypass('websiteBlocker'),
})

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
  if (hardBlock.bypassHardBlock()) { tellBypass('hardBlock'); syncAllTabOverlays() }
})

// ── Router handlers ────────────────────────────────────────────────────────

// The interface whose timer turned Focus on: if it goes (its window closed,
// or reloaded and its timer with it), nothing is left to turn Focus off.
let owner: Electron.WebContents | null = null
const ownerGone = (wc: Electron.WebContents) => () => {
  if (owner !== wc) return
  owner = null
  setFocusActive(false)
}
const watchedOwners = new WeakSet<Electron.WebContents>()

handle('focus.setActive', (args: { active: boolean; resetBypass?: boolean; hardBlock?: boolean }, ctx: Context): void => {
  setFocusActive(args.active, args.resetBypass, args.hardBlock)
  const wc = ctx.sender && !ctx.sender.isDestroyed() ? ctx.sender : null
  owner = args.active ? wc : null
  if (wc && !watchedOwners.has(wc)) {
    watchedOwners.add(wc)
    wc.on('destroyed', ownerGone(wc))
    wc.on('did-start-navigation', d => { if (d.isMainFrame && !d.isSameDocument) ownerGone(wc)() })
  }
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

/** Open web tabs for Settings › Focus, with this session's exemptions. */
handle('focus.tabs', (_args: {}, _ctx: Context): { tabs: { id: string; title: string; url: string }[]; exempt: string[] } => {
  const tabs = [...model.tabs.values()]
    .filter(t => !t.bench && /^https?:/i.test(t.url))
    .map(t => ({ id: t.id, title: t.title, url: t.url }))
  return { tabs, exempt: hardBlock.getWhitelistedTabs() }
})

// Settings › Focus (oriel://settings) only reaches these through window.oriel.
allowPage('settings', { commands: ['focus.tabs', 'focus.whitelistTab'] })

handle('focus.bypassHardBlock',(_args: {}, _ctx: Context): { bypassed: boolean } => {
  const bypassed = hardBlock.bypassHardBlock()
  if (bypassed) { tellBypass('hardBlock'); syncAllTabOverlays() }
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

onTabMediaChange(playing => {
  for (const c of allControllers()) {
    if (!c.ui.webContents.isDestroyed()) {
      c.ui.webContents.send('focus:video-playing', playing)
    }
  }
})
