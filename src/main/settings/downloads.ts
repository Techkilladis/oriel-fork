// Downloads (studio/06 §3.1-3.2; Browser.swift:9806-10033, Fetching.swift,
// Recall.swift, Loot.swift): where a file goes ("name 2.ext", never "(1)"),
// asking where if Settings says so, the list (downloads.json, 50 at most,
// the Mac's format), pause, resume, retry, cancel, open, show in the folder,
// the button's progress, and the taskbar's (setProgressBar), which stands in
// for the Mac's progress on the file in the Dock. Each download's speed and
// time left are measured here (Chromium's own rate, smoothed), so the list,
// the card and the button's tooltip say how fast it comes and when it ends;
// a download starting shows the card by the button for a few seconds
// (downloads.peek), so it never goes unnoticed.

import { app, clipboard, dialog, nativeImage, shell, type DownloadItem, type Session, type WebContents } from 'electron'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, promises as fsp, unlinkSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { DownloadEntry, DownloadProgress } from '../../shared/modules/settings'
import type { DownloadView, ID } from '../../shared/state'
import { model, textScale } from '../model/model'
import { readJSON, writeJSON, toAppleDate, fromAppleDate } from '../model/persist'
import { handle } from '../router'
import { need } from '../context'
import { probe } from '../paths'
import { testEnv } from '../testhooks'
import { onPageSession, runtimes } from '../views/tabs'
import { allControllers, registerSlice, type WindowController } from '../views/window'
import { openInternal, scheme, tellPages } from './internal'
import { downloadsFolder, probeAnswers, said } from './prefs'
import { markAllSettings, settingsPart, showPanel, hidePanel, markSettings } from './slice'
import { createDownloadsCore, PEEK_AUTO_HIDE_MS } from './downloadsCore'

/** downloads.json, as Loot.swift writes it: date in seconds since 2001;
 * `size` (bytes) is Oriel's, for the list. */
interface Keep { name: string; from: string; path: string; date: number; address?: string; size?: number }

interface ItemRuntime {
  item: DownloadItem | null
  session: Session | null
  /** The name a retry is numbered afresh from. */
  retryName: string
  /** When bytes last came in, for Stalled. */
  moved?: number
  /** The last sample the speed was measured from. */
  sampledAt?: number
  sampledBytes?: number
}

const items = new Map<ID, ItemRuntime>()
let kept: Keep[] = []
let loaded = false
const open = new Set<ID>()
/** Paths being written now, so two files of one name don't take the same one. */
const taken = new Set<string>()

function keptList(): Keep[] {
  if (!loaded) { loaded = true; kept = readJSON<Keep[]>('downloads.json', []).filter(k => k && typeof k.path === 'string') }
  return kept
}
function saveKept(): void { writeJSON('downloads.json', () => kept) }

const say = (text: string) => { said.push(text) }

const core = createDownloadsCore({
  getPref: <T>(key: string) => model.pref<T>(key),
  getDownloadsFolder: downloadsFolder,
  getFolderName: (folder) => path.basename(folder),
  getWindowIds: () => {
    const ids = allControllers().map(w => w.record.id)
    const idSet = new Set(ids)
    for (const k of cards.keys()) if (!idSet.has(k)) cards.delete(k)
    return ids
  },
  getActiveWindowId: () => windowFor(null)?.record.id ?? null,
  markAllSettings,
  markDownloadsSlice: () => { for (const c of allControllers()) c.mark('downloads') },
  tellDownloadsPages: (data) => { tellPages('downloads', data, 'downloads') },
  setTaskbarProgress: (value, mode) => {
    for (const c of allControllers()) {
      try { c.base.setProgressBar(value, { mode }) } catch {}
    }
  },
  said: say,
  flashFrame: flash,
  onHidePeek: (winId) => {
    if (!open.has(winId)) return
    open.delete(winId)
    const c = allControllers().find(w => w.record.id === winId)
    if (c) { hidePanel(c, 'settings.downloads'); markSettings(c) }
  },
  onShowPeek: (winId) => { peekIn(winId) },
  getKeptEntries: () => keptList().map((k): DownloadEntry => {
    const seen = k.path ? lookAt(k.path) : { there: false }
    return {
      id: `kept:${k.path}`, name: k.name, from: k.from, path: k.path, url: k.address, received: 0, total: 0, state: 'completed',
      canResume: false, canRetry: false, date: fromAppleDate(k.date), there: seen.there, size: seen.there ? seen.size : k.size,
    }
  }),
  clearKeptEntries: () => { kept = []; saveKept() },
  removeKeptEntry: (id) => {
    if (!id.startsWith('kept:')) return
    const keep = keptList().find(k => `kept:${k.path}` === id)
    if (keep) { kept = keptList().filter(k => k !== keep); saveKept() }
  },
  onCancelLive: (id) => {
    const rt = items.get(id)
    if (rt && unfinished(rt.item)) rt.item!.cancel()
    items.delete(id)
  },
})

export const progressSaid = core.progressSaid

/** Speed (bytes a second) and time left (seconds) of one download, from
 * Chromium's own rate where it gives one, else the bytes since the last
 * sample; smoothed, so the numbers don't jump with every packet. Nothing
 * while it isn't coming in (paused, failed, stalled). */
function measure(entry: DownloadEntry, rt: ItemRuntime, now = Date.now()): void {
  if (entry.state !== 'downloading' || !rt.item || entry.stalled) { entry.speed = entry.state === 'downloading' && rt.item ? 0 : undefined; entry.left = undefined; rt.sampledAt = undefined; return }
  if (rt.sampledAt === undefined) { rt.sampledAt = now; rt.sampledBytes = entry.received; return }
  const dt = (now - rt.sampledAt) / 1000
  if (dt < 0.4) return
  let rate = 0
  try { rate = rt.item.getCurrentBytesPerSecond() } catch {}
  if (!(rate > 0)) rate = Math.max(0, (entry.received - (rt.sampledBytes ?? entry.received)) / dt)
  rt.sampledAt = now
  rt.sampledBytes = entry.received
  entry.speed = entry.speed ? Math.round(entry.speed * 0.65 + rate * 0.35) : Math.round(rate)
  entry.left = entry.total > 0 && entry.speed > 0 ? Math.max(0, Math.round((entry.total - entry.received) / entry.speed)) : undefined
}

/** Only the last part of a name a page gives: never a path out of the folder. */
export function fileName(name: string): string {
  const last = name.split(/[\\/]/).pop() ?? ''
  return ['', '.', '..'].includes(last) ? 'download' : last
}

/** "report.pdf", then "report 2.pdf", "report 3.pdf" (Browser.free). */
export function freeName(name: string, folder: string): string {
  const ext = path.extname(name)
  const stem = ext ? name.slice(0, -ext.length) : name
  let candidate = path.join(folder, name)
  for (let n = 2; existsSync(candidate) || taken.has(candidate); n++) candidate = path.join(folder, `${stem} ${n}${ext}`)
  return candidate
}

function canWrite(folder: string): boolean {
  try {
    mkdirSync(folder, { recursive: true })
    const probeFile = path.join(folder, `.oriel-${process.pid}-${Date.now()}`)
    writeFileSync(probeFile, '')
    unlinkSync(probeFile)
    return true
  } catch { return false }
}

/** The address kept with a download: http(s) only, without a user or password (Keep.address). */
function address(url: string): string | undefined {
  try {
    const u = new URL(url)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return undefined
    u.username = ''; u.password = ''
    return u.href
  } catch { return undefined }
}
const hostOf = (url: string) => { try { return new URL(url).hostname } catch { return '' } }

function tabOf(wc: WebContents | null | undefined): ID | null {
  if (!wc) return null
  for (const [id, rt] of runtimes) if (rt.contents === wc) return id
  return null
}

function windowFor(tab: ID | null): WindowController | null {
  const win = tab ? model.windowOf(tab) : null
  return (win && allControllers().find(c => c.record.id === win.id)) || allControllers().find(c => c.base.isFocused()) || allControllers()[0] || null
}

// arriving

/** A file already chosen for an address about to arrive: the page menu's
 * Save Image As… asks first (contextmenu module, studio/06 §5.3). */
export const placeFor = new Map<string, string>()

async function arrive(s: Session, item: DownloadItem, wc: WebContents | null): Promise<void> {
  const tab = tabOf(wc)
  const tabRecord = tab ? model.tabs.get(tab) : undefined
  if (tabRecord) tabRecord.downloads = (tabRecord.downloads ?? 0) + 1
  const shy = !s.isPersistent() || !!tabRecord?.shy
  const url = item.getURLChain()[0] ?? item.getURL()
  const retried = takeRetry(item)
  const name = fileName(retried ?? item.getFilename())
  const folder = downloadsFolder()
  const placed = placeFor.get(url)
  placeFor.delete(url)
  const asks = !placed && (!!model.pref<boolean>('downloads.ask') || !canWrite(folder))
  let file: string | null
  if (placed) file = placed
  else if (asks) {
    if (probe) file = probeAnswers.saveAs ?? null
    else {
      // The save sheet, opened at the downloads folder (Browser.askWhere).
      item.setSaveDialogOptions({ defaultPath: path.join(folder, name), properties: ['createDirectory', 'showOverwriteConfirmation'] })
      file = ''
    }
  } else file = freeName(name, folder)
  if (file === null) { item.cancel(); return }
  if (file) { item.setSavePath(file); taken.add(file) }
  const id = randomUUID()
  const entry: DownloadEntry = {
    id, name: file ? path.basename(file) : name, url: shy ? undefined : address(url), from: hostOf(url), path: file || undefined,
    received: 0, total: item.getTotalBytes(), state: 'downloading', canResume: false, canRetry: /^https?:/i.test(url) && item.getURLChain().length > 0,
    date: Date.now(),
  }
  const rt: ItemRuntime = { item, session: s, retryName: retried ?? name, moved: Date.now() }
  items.set(id, rt)
  core.addLive(id, entry, {
    shy,
    winId: windowFor(tab)?.record.id ?? null,
    sayText: `Downloading ${entry.name}`,
  })
  watchStalls()
  item.on('updated', (_e, state) => {
    const before = entry.received
    entry.received = item.getReceivedBytes()
    if (entry.received > before) { rt.moved = Date.now(); entry.stalled = false }
    entry.total = item.getTotalBytes()
    if (!entry.path && item.getSavePath()) { entry.path = item.getSavePath(); entry.name = path.basename(entry.path) }
    // Cut off (the network, the server) is a failure that may resume, never
    // a pause: Paused is only ever what you asked for.
    const was = entry.state
    entry.state = state === 'interrupted' ? 'failed' : item.isPaused() ? 'paused' : 'downloading'
    if (entry.state === 'failed' && was !== 'failed') core.failLive(id, { sayText: 'Download failed' })
    entry.canResume = item.canResume()
    entry.error = state === 'interrupted' ? (entry.canResume ? 'The connection was lost.' : 'The download failed.') : undefined
    measure(entry, rt)
    if (entry.state === 'downloading') watchStalls()
    core.notifyChanged()
  })
  item.once('done', (_e, state) => {
    if (tab) {
      const t = model.tabs.get(tab)
      if (t) t.downloads = Math.max(0, (t.downloads ?? 1) - 1)
    }
    if (entry.path) taken.delete(entry.path)
    entry.received = item.getReceivedBytes()
    if (!entry.path && item.getSavePath()) { entry.path = item.getSavePath(); entry.name = path.basename(entry.path) }
    rt.item = null
    core.markItemDetached(id)
    entry.speed = undefined
    entry.left = undefined
    if (state === 'completed') {
      if (entry.path) looked.delete(entry.path)
      if (entry.path && process.platform === 'win32') markDownloaded(entry.path, url)
      if (!shy) {
        const list = keptList().filter(k => k.path !== entry.path)
        list.unshift({ name: entry.name, from: entry.from, path: entry.path ?? '', date: toAppleDate(Date.now()), ...(entry.url ? { address: entry.url } : {}), ...(entry.received > 0 ? { size: entry.received } : {}) })
        kept = list.slice(0, 50)
        saveKept()
      }
      core.completeLive(id, { flash: true, sayText: `Saved ${entry.name}` })
    } else if (state === 'cancelled') {
      items.delete(id)
      core.cancelLive(id)
    } else {
      entry.state = 'failed'
      entry.canResume = false
      entry.error = 'The download failed.'
      // A private download that failed leaves nothing behind (06 §3.1).
      if (shy) { items.delete(id); if (entry.path) try { unlinkSync(entry.path) } catch {} }
      core.failLive(id, { remove: shy, sayText: 'Download failed' })
    }
  })
}

/** Windows' mark of the web, as a browser's download wears it (06 §3.1):
 * Defender and SmartScreen check the file when it is first opened. */
function markDownloaded(file: string, url: string): void {
  try {
    if (existsSync(`${file}:Zone.Identifier`)) return
    const from = address(url)
    writeFileSync(`${file}:Zone.Identifier`, `[ZoneTransfer]\r\nZoneId=3\r\n${from ? `HostUrl=${from}\r\n` : ''}`)
  } catch {}
}

/** Retried downloads: the name each is numbered afresh from, by address. */
const retrying = new Map<string, string>()
/** The name a retried download asked for, whichever of its addresses (or
 * their written form) the retry was made with. */
function takeRetry(item: DownloadItem): string | undefined {
  for (const u of [...item.getURLChain(), item.getURL()]) {
    for (const k of [u, address(u)]) {
      if (k && retrying.has(k)) { const name = retrying.get(k); retrying.delete(k); return name }
    }
  }
  return undefined
}
/** Still Chromium's: cancelling it ends it and takes its part-file away. */
const unfinished = (item: DownloadItem | null) => !!item && item.getState() !== 'completed' && item.getState() !== 'cancelled'

onPageSession(s => s.on('will-download', (_e, item, wc) => { void arrive(s, item, wc) }))

// Stalled (Search 1.0.21): a download with nothing coming in for this long says so, and says
// Downloading again the moment bytes come. Looked at every 2 seconds while one is going.
const STALL = Number(testEnv('ORIEL_STALL_MS')) || 10_000
let stallTimer: NodeJS.Timeout | null = null
function watchStalls(): void {
  if (stallTimer) return
  stallTimer = setInterval(() => {
    let touched = false, going = false
    for (const [id, rt] of items) {
      if (!rt.item) continue
      const l = core.getLive(id)
      if (!l) continue
      const entry = l.entry
      if (entry.state === 'downloading' || entry.stalled) going = true
      const stalled = entry.state === 'downloading' && Date.now() - (rt.moved ?? Date.now()) >= STALL
      if (stalled !== !!entry.stalled) { entry.stalled = stalled; touched = true }
      // Nothing came in for a while: the speed falls, and the time left goes.
      if (entry.state === 'downloading' && entry.speed && Date.now() - (rt.moved ?? Date.now()) >= 2500) {
        entry.speed = Math.round(entry.speed * 0.4)
        if (entry.speed < 512) { entry.speed = 0; entry.left = undefined }
        else if (entry.total > 0) entry.left = Math.round((entry.total - entry.received) / entry.speed)
        touched = true
      }
    }
    if (touched) core.notifyChanged()
    // Nothing coming in: no more looks until the next download.
    if (!going && stallTimer) { clearInterval(stallTimer); stallTimer = null }
  }, 1000)
  stallTimer.unref?.()
}

/** A file in: the taskbar button flashes, as the Mac's Downloads stack bounces. */
function flash(): void {
  if (probe || process.platform !== 'win32') return
  for (const c of allControllers()) if (!c.base.isFocused()) c.base.flashFrame(true)
}

/** Is a kept file still there, and how big: asked of the disk in the
 * background, at most every few seconds a file (the list is made again many
 * times a second while a download comes in, and a slow or network drive must
 * never hold the window). What is known meanwhile is said; news re-tell the list. */
const looked = new Map<string, { at: number; there: boolean; size?: number; asking?: boolean }>()
function lookAt(file: string): { there: boolean; size?: number } {
  const was = looked.get(file)
  if (was && (was.asking || Date.now() - was.at < 3000)) return was
  const now = { at: Date.now(), there: was?.there ?? true, size: was?.size, asking: true }
  looked.set(file, now)
  if (looked.size > 200) looked.delete(looked.keys().next().value!)
  fsp.stat(file).then(st => ({ there: st.isFile(), size: st.size }), () => ({ there: false, size: undefined })).then(r => {
    const news = r.there !== now.there || r.size !== now.size
    Object.assign(now, r, { at: Date.now(), asking: false })
    if (news) core.notifyChanged()
  })
  return now
}

/** The skeleton's DownloadView, for any module drawing a list of its own. */
// Made from what's kept, without asking the disk whether each file is still
// there (the view has no place for it): it is made on every change.
registerSlice('downloads', (): DownloadView[] => [
  ...[...core.liveValues()].filter(l => !l.shy).map(({ entry: e }): DownloadView => ({ id: e.id, name: e.name, url: e.url ?? '', received: e.received, total: e.total, state: e.state === 'failed' ? 'interrupted' : 'progressing', path: e.path })),
  ...core.getSyntheticCompleted().map((e): DownloadView => ({ id: e.id, name: e.name, url: '', received: e.received, total: e.total, state: 'completed' })),
  ...keptList().map((k): DownloadView => ({ id: `kept:${k.path}`, name: k.name, url: k.address ?? '', received: 0, total: 0, state: 'completed', path: k.path })),
])

settingsPart(c => core.settingsPart(c.record.id, open.has(c.record.id)))

// Always show the downloads button, ticked or unticked: the button at once.
model.on('window-changed', (_id: string, slices: string[]) => { if (slices.includes('prefs')) markAllSettings() })

// commands

function find(id: ID): { live?: ReturnType<typeof core.getLive>; keep?: Keep } {
  const l = core.getLive(id)
  if (l) return { live: l }
  const keep = id.startsWith('kept:') ? keptList().find(k => `kept:${k.path}` === id) : undefined
  return { keep }
}

/** Opening a file or a folder: never in a test world, where it would open
 * on the screen of whoever works beside it. */
function openPath(p: string, how: 'open' | 'reveal'): void {
  if (probe) { probeAnswers.opened.push(`${how}:${p}`); return }
  if (how === 'reveal') shell.showItemInFolder(p)
  else void shell.openPath(p)
}

handle('download.list', () => core.listed())
handle('download.pause', ({ id }) => {
  const l = core.getLive(id)
  const rt = items.get(id)
  if (l && rt?.item && !rt.item.isPaused()) {
    rt.item.pause()
    l.entry.state = 'paused'
    l.entry.canResume = rt.item.canResume()
    core.notifyChanged()
  }
})
handle('download.resume', ({ id }) => {
  const l = core.getLive(id)
  const rt = items.get(id)
  if (!l || !rt?.item || !rt.item.canResume()) return
  l.entry.state = 'resuming'
  l.entry.error = undefined
  // Counted from now: a download paused a while isn't Stalled the moment it resumes.
  rt.moved = Date.now()
  l.entry.stalled = false
  rt.item.resume()
  watchStalls()
  core.notifyChanged()
})
handle('download.retry', ({ id }) => {
  // From the beginning, numbered afresh from the name asked for (Browser.swift:9838).
  const l = core.getLive(id)
  const rt = items.get(id)
  if (!l || l.synthetic || (!l.entry.url && !rt?.item)) return
  // From the address the download started at: the last one of a redirect is often
  // a link that only lasts a while (a store's, a cloud drive's).
  const url = rt?.item?.getURLChain()[0] ?? rt?.item?.getURL() ?? l.entry.url!
  core.cancelLive(id)
  items.delete(id)
  // What was left of the broken one goes, and its name with it.
  if (rt && unfinished(rt.item)) rt.item!.cancel()
  if (l.entry.path) { taken.delete(l.entry.path); try { if (l.entry.state !== 'completed') unlinkSync(l.entry.path) } catch {} }
  if (rt) retrying.set(url, rt.retryName)
  rt?.session?.downloadURL(url)
})
handle('download.cancel', ({ id }) => core.cancelDownload(id))
handle('download.remove', ({ id }) => core.removeDownload(id))
handle('download.clear', () => core.clearCompleted())

handle('download.open', ({ id }) => {
  if (core.isSynthetic(id)) return
  const { live: l, keep } = find(id)
  const p = keep?.path ?? (l?.entry.state === 'completed' ? l.entry.path : undefined)
  if (p && existsSync(p)) openPath(p, 'open')
})
handle('download.reveal', ({ id }) => {
  if (core.isSynthetic(id)) return
  const { live: l, keep } = find(id)
  const p = keep?.path ?? l?.entry.path
  if (p) openPath(p, 'reveal')
})
// Copy Address, from a row's button or its right-click, coming in or kept ("Address copied", Browser.swift:2728).
handle('download.copy', ({ id }) => {
  if (core.isSynthetic(id)) return { said: null }
  const { live: l, keep } = find(id)
  const a = keep?.address ?? l?.entry.url
  if (!a) return { said: null }
  clipboard.writeText(a)
  say('Address copied')
  return { said: 'Address copied' }
})
handle('download.folder', () => openPath(downloadsFolder(), 'open'))

/** Dragged out of the list as its file, with the file's icon under the
 * pointer: onto a page to upload it, or into File Explorer or another app
 * (Search 1.0.20, DownloadDragOut). Only a finished download whose file is
 * still there; the drag starts from the page the row is in. */
const dragged: string[] = []
handle('download.drag', async ({ id, from }, ctx) => {
  if (core.isSynthetic(id)) return { dragged: false }
  const { keep } = find(id)
  const file = keep?.path
  if (!file || !existsSync(file)) return { dragged: false }
  const c = need(ctx)
  const tab = c.record.active[c.record.space]
  const wc = from === 'card' ? c.overlay.webContents : (tab && model.tabs.get(tab)?.internal === 'downloads' ? runtimes.get(tab)?.contents : null)
  if (!wc || wc.isDestroyed()) return { dragged: false }
  // A test world never starts a drag the system would hold the pointer for.
  if (probe) { dragged.push(file); return { dragged: true } }
  let icon = await app.getFileIcon(file, { size: 'normal' }).catch(() => null)
  if (!icon || icon.isEmpty()) icon = nativeImage.createFromDataURL(BLANK_ICON)
  wc.startDrag({ file, icon })
  return { dragged: true }
})
/** A plain square, should Windows have no icon for the file. */
const BLANK_ICON = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAGklEQVR42mP8z8DwnxGIwYBRdAWjBgwPAwAiNQ8BHNUIrwAAAABJRU5ErkJggg=='

/** History › Clear History takes the addresses the list kept (Shared.forgetDownloadAddresses). */
export function forgetDownloadAddresses(): void {
  let touched = false
  for (const k of keptList()) if (k.address) { delete k.address; touched = true }
  for (const l of core.liveValues()) if (l.entry.url) { l.entry.url = undefined }
  if (touched) saveKept()
  core.notifyChanged()
}

/** The card by the button, in its place by the window's foot. A peek's
 * card puts itself away after a while (DownloadsFloat), unless the pointer
 * is on it. */
function showCard(c: WindowController, peek: boolean): void {
  if (!peek) core.holdPeek(c.record.id)
  open.add(c.record.id)
  watchCards()
  const b = c.base.getContentBounds()
  const m = c.frame.margin()
  // Bigger with Oriel's text size (Settings › Appearance).
  const width = Math.round(372 * textScale()), height = Math.round(440 * textScale())
  const x = Math.max(m.left + 8, b.width - m.right - width - 12)
  const top = false
  const y = Math.max(m.top + 8, b.height - m.bottom - height - 12)
  // Its bottom edge stays put as the card fits what it holds (downloads.fit).
  cards.set(c.record.id, { x, width, top, edge: y + height, most: height })
  showPanel(c, 'settings.downloads', { x, y, width, height }, peek ? { peek: true, ms: PEEK_AUTO_HIDE_MS } : undefined)
  markSettings(c)
}

/** Nothing else floating over the page (a menu, the field, the folded
 * column, another panel) and no page filling the screen. */
const free = (c: WindowController) => c.overlayLayer.kind === 'none' && !c.isFilling()

/** A file starting shows the card in its window, whichever way Downloads
 * opens (06 §3.2), so a download never starts unnoticed. It never covers
 * anything else floating there: it waits for that to go, for as long as
 * the peek lasts, rather than not showing at all. Shown, its time starts
 * then (DownloadsFloat). */
const peekWaits = new Set<ID>()
let peekTimer: NodeJS.Timeout | null = null
function peekIn(winId: ID): void {
  const c = allControllers().find(w => w.record.id === winId)
  if (!c) return
  // Up already: the card times itself, and starts over for this file too.
  if (open.has(winId)) { core.holdPeek(winId); return }
  if (free(c)) { core.holdPeek(winId); showCard(c, true); return }
  peekWaits.add(winId)
  if (peekTimer) return
  peekTimer = setInterval(() => {
    for (const id of peekWaits) {
      const w = allControllers().find(x => x.record.id === id)
      // The peek's time ran out, or the card opened some other way.
      if (!w || !core.isPeekOpen(id) || open.has(id)) { peekWaits.delete(id); continue }
      if (free(w)) { peekWaits.delete(id); core.holdPeek(id); showCard(w, true) }
    }
    if (!peekWaits.size && peekTimer) { clearInterval(peekTimer); peekTimer = null }
  }, 250)
  peekTimer.unref?.()
}

/** Downloads, wherever Settings › Downloads › Open Downloads says; the
 * button toggles what it opened, Ctrl+J only ever shows (Browser.showDownloads). */
handle('downloads.show', async ({ toggle, peek }, ctx) => {
  const c = need(ctx)
  if (peek) { peekIn(c.record.id); return { open: open.has(c.record.id) } }
  const where = model.pref<string>('downloads.open')
  if (where !== 'popover' && where !== 'panel') {
    // The side panel isn't there yet: "In the side panel" floats the card.
    return { tab: await openInternal(c, `${scheme}://downloads`) }
  }
  const on = toggle ? !open.has(c.record.id) : true
  if (on) showCard(c, false)
  else {
    open.delete(c.record.id)
    hidePanel(c, 'settings.downloads')
    markSettings(c)
  }
  return { open: on }
})

/** Where each window's card is: its edge by the button, and the most room it has. */
const cards = new Map<ID, { x: number; width: number; top: boolean; edge: number; most: number }>()

/** The card as tall as what it holds, between a little and the room it was given. */
handle('downloads.fit', ({ height }, ctx) => {
  const c = need(ctx)
  const at = cards.get(c.record.id)
  const l = c.overlayLayer
  if (!at || !open.has(c.record.id) || !(l.kind === 'panel' && l.name === 'settings.downloads')) return
  const h = Math.round(Math.min(at.most, Math.max(Math.round(120 * textScale()), Number(height) || 0)))
  c.setOverlayRegion({ x: at.x, y: at.top ? at.edge : at.edge - h, width: at.width, height: h }, false)
})

/** The card put away (a peek's time up, or its close button). */
handle('downloads.hide', (_args, ctx) => {
  const c = need(ctx)
  core.closePeek(c.record.id)
  if (!open.has(c.record.id)) return
  open.delete(c.record.id)
  hidePanel(c, 'settings.downloads')
  markSettings(c)
})

/** Downloads in a tab, from the card (whichever way Settings opens them). */
handle('downloads.page', async (_args, ctx) => {
  const c = need(ctx)
  if (open.has(c.record.id)) { open.delete(c.record.id); hidePanel(c, 'settings.downloads'); markSettings(c) }
  return { tab: await openInternal(c, `${scheme}://downloads`) }
})

// The card goes when anything else takes the overlay's place: looked at
// while a card is open, and not otherwise.
let cardTimer: NodeJS.Timeout | null = null
function watchCards(): void {
  if (cardTimer) return
  cardTimer = setInterval(() => {
    for (const c of allControllers()) {
      if (!open.has(c.record.id)) continue
      const l = c.overlayLayer
      if (!(l.kind === 'panel' && l.name === 'settings.downloads')) { open.delete(c.record.id); markSettings(c) }
    }
    if (!open.size && cardTimer) { clearInterval(cardTimer); cardTimer = null }
  }, 500)
  cardTimer.unref?.()
}

/** Coordination interface for the synthetic differential update download entry. */
export const startUpdateDownload = (version: string): ID => core.startUpdateDownload(version)
export const progressUpdateDownload = (p: DownloadProgress): void => core.progressUpdateDownload(p)
export const completeUpdateDownload = (): void => core.completeUpdateDownload()
export const failUpdateDownload = (error?: string): void => core.failUpdateDownload(error)
export const onUpdateDownloadCancel = (cb: (() => void) | null): void => core.onUpdateDownloadCancel(cb)

/** For the bench: the save dialog's answer in a test world. */
export function downloadsState() { return { ...core.listed(), progress: progressSaid.slice(-1)[0] ?? null, live: core.liveCount(), dragged: dragged.slice(-10) } }
void dialog
