import type { DownloadProgress } from '../../shared/modules/settings'

export type { DownloadProgress }

export type Stage =
  | { kind: 'none' }
  | { kind: 'fetching'; version: string; notes?: string; progress?: DownloadProgress }
  | { kind: 'ready'; version: string; notes?: string }
  | { kind: 'waiting'; version: string; notes?: string }

export interface Found {
  version: string
  notes?: string
}

export interface Source {
  check(): Promise<Found | null>
  download(onProgress?: (progress: DownloadProgress) => void, signal?: AbortSignal): Promise<void>
  install(): void
}

export type UpdatePopup = {
  version: string
  notes?: string
  ready: boolean
  fetching: boolean
} & Partial<DownloadProgress>

export interface ReleaseNotes {
  version: string
  name: string
  date: string
  body: string
}

export interface ReleaseNotesRange {
  after?: string
  to?: string
}

export interface WhatsNewRange {
  previousVersion: string
  currentVersion: string
}

function parseVersion(version: string): { core: number[]; pre: string } | null {
  const cleaned = version.trim().replace(/^v/i, '').split('+')[0] ?? ''
  if (!cleaned) return null
  const dash = cleaned.indexOf('-')
  const coreStr = dash === -1 ? cleaned : cleaned.slice(0, dash)
  const pre = dash === -1 ? '' : cleaned.slice(dash + 1)
  const parts = coreStr.split('.')
  if (!parts.length || parts.some((p) => !/^\d+$/.test(p))) return null
  return { core: parts.map(Number), pre }
}

export function compareVersions(a: string, b: string): number {
  const pa = parseVersion(a)
  const pb = parseVersion(b)
  if (!pa || !pb) return 0
  const len = Math.max(pa.core.length, pb.core.length)
  for (let i = 0; i < len; i++) {
    const diff = (pa.core[i] ?? 0) - (pb.core[i] ?? 0)
    if (diff !== 0) return diff
  }
  if (!pa.pre && !pb.pre) return 0
  if (!pa.pre) return 1
  if (!pb.pre) return -1
  return pa.pre.localeCompare(pb.pre)
}

export function filterReleaseNotes(list: ReleaseNotes[], range?: ReleaseNotesRange): ReleaseNotes[] {
  const after = range?.after?.trim()
  const to = range?.to?.trim()
  if (!after && !to) return list
  return list.filter((entry) => {
    if (!parseVersion(entry.version)) return false
    if (after && (!parseVersion(after) || compareVersions(entry.version, after) <= 0)) return false
    if (to && (!parseVersion(to) || compareVersions(entry.version, to) > 0)) return false
    return true
  })
}

export const DEFAULT_RELEASE_NOTES_URL =
  'https://github.com/Techkilladis/oriel-fork/releases.atom'

export interface NotesCache {
  at: number
  list: ReleaseNotes[]
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
}

function isPlaceholderNotes(text: string): boolean {
  return /^building(?:\.{3}|…)?$/i.test(text.trim())
}

function htmlToReleaseLines(html: string): string {
  const text = decodeHtmlEntities(html)
    .replace(/<h[1-6][^>]*>/gi, '\n# ')
    .replace(/<\/h[1-6]>/gi, '\n')
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<\/li>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<p[^>]*>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return isPlaceholderNotes(text) ? '' : text
}

/** Parses GitHub's releases.atom XML feed into ReleaseNotes entries. */
export function parseAtomReleases(xml: string): ReleaseNotes[] {
  const entries: ReleaseNotes[] = []
  const entryRe = /<entry\b[^>]*>([\s\S]*?)<\/entry>/gi
  let match: RegExpExecArray | null
  while ((match = entryRe.exec(xml)) !== null) {
    const block = match[1]
    const linkMatch = /<link\b[^>]*href=["']([^"']+)["']/i.exec(block)
    const tagMatch = linkMatch?.[1].match(/\/releases\/tag\/([^/?#]+)/)
    const idMatch = /<id>([^<]+)<\/id>/i.exec(block)
    const rawTag = tagMatch?.[1] ?? idMatch?.[1].split('/').pop() ?? ''
    const version = decodeURIComponent(rawTag).replace(/^v/, '')
    if (!version) continue
    const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(block)
    const updatedMatch = /<updated>([^<]+)<\/updated>/i.exec(block)
    const contentMatch = /<content[^>]*>([\s\S]*?)<\/content>/i.exec(block)
    const rawContent = contentMatch?.[1] ?? ''
    entries.push({
      version,
      name: titleMatch ? decodeHtmlEntities(titleMatch[1].trim()) : '',
      date: updatedMatch?.[1].trim() ?? '',
      body: htmlToReleaseLines(rawContent),
    })
  }
  return entries
}

/** electron-builder's portable launcher sets these for the app it unpacks. */
export function isPortableBuild(env: NodeJS.ProcessEnv = process.env): boolean {
  return !!(env.PORTABLE_EXECUTABLE_DIR || env.PORTABLE_EXECUTABLE_FILE)
}

/** Installed from the Microsoft Store (an MSIX package): the Store updates
 * it, and a package's files can't be replaced from inside anyway. */
export function isStoreBuild(
  windowsStore: boolean | undefined,
  probe: boolean,
  orielStoreEnv?: string,
): boolean {
  return !!windowsStore || (probe && orielStoreEnv === '1')
}

/** Installed builds use GitHub; a test world uses a feed it names, or the
 * fake; the portable build and the Store's none. */
export function selectUpdateSource<T>(opts: {
  portable: boolean
  store: boolean
  feed?: string
  probe: boolean
  isPackaged: boolean
  createElectronUpdater: (feed?: string) => T
  fakeSource: T
}): T | null {
  if (opts.portable || opts.store) return null
  if (opts.feed) return opts.createElectronUpdater(opts.feed)
  if (opts.probe) return opts.fakeSource
  if (opts.isPackaged) return opts.createElectronUpdater()
  return null
}

/** "0.10.0" is newer than "0.9.2"; anything newer than nothing. */
export function newer(a: string, b: string): boolean {
  if (!b) return true
  const x = a.split(/[.+-]/).map(n => parseInt(n, 10) || 0)
  const y = b.split(/[.+-]/).map(n => parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0)
  }
  return false
}

/** Release notes as a line: GitHub gives HTML or Markdown. */
export function plainNotes(notes: unknown): string | undefined {
  const text = Array.isArray(notes)
    ? notes.map(n => (n as { note?: string }).note ?? '').join('\n')
    : typeof notes === 'string'
      ? notes
      : ''
  const flat = text.replace(/<[^>]+>/g, ' ').replace(/[#*_`>]/g, '').replace(/\s+/g, ' ').trim()
  if (!flat || isPlaceholderNotes(flat)) return undefined
  return flat.length > 140 ? flat.slice(0, 139).trimEnd() + '…' : flat
}

export interface UpdateDownloadsCoordinator {
  start(version: string): void
  progress(progress: DownloadProgress): void
  complete(): void
  fail(error?: string): void
}

export interface UpdaterDeps {
  source: Source | null
  portable: boolean
  store: boolean
  probe: boolean
  notesFeed?: string
  getPref<T>(key: string): T | undefined
  setKey(key: string, value: unknown): void
  tellPages(channel: string, data: unknown, scope: string): void
  markAllSettings(): void
  onShowPopup(popup: UpdatePopup): void
  onHidePopup(): void
  said(message: string): void
  fetchUrl(url: string, init?: RequestInit): Promise<Response>
  readNotesCache?: () => NotesCache | null
  writeNotesCache?: (cache: NotesCache) => void
  downloads?: UpdateDownloadsCoordinator
  now?: () => number
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (id: unknown) => void
}

function popupFrom(s: Stage): UpdatePopup | null {
  if (s.kind === 'none') return null
  const base: UpdatePopup = {
    version: s.version,
    notes: s.notes,
    ready: s.kind === 'ready',
    fetching: s.kind === 'fetching',
  }
  if (s.kind === 'fetching' && s.progress) {
    base.percent = s.progress.percent
    base.transferred = s.progress.transferred
    base.total = s.progress.total
    base.bytesPerSecond = s.progress.bytesPerSecond
  }
  return base
}

/** Creates the updater state machine with injected platform/UI dependencies. */
export function createUpdater(deps: UpdaterDeps) {
  const now = deps.now ?? Date.now
  const setTimer = deps.setTimer ?? ((fn: () => void, ms: number) => {
    const t = setTimeout(fn, ms)
    t.unref?.()
    return t
  })
  const clearTimer = deps.clearTimer ?? ((id: unknown) => clearTimeout(id as ReturnType<typeof setTimeout>))
  const { source, portable, store } = deps

  const update = {
    stage: { kind: 'none' } as Stage,
    checking: false,
    /** ms of the last check, from update.checked. */
    get checked(): number | null {
      const v = deps.getPref<number | string>('update.checked')
      return v ? Number(new Date(v)) || Number(v) : null
    },
  }

  let popup: UpdatePopup | null = null
  let dismissedVersion: string | null = null
  const shown: string[] = []
  let notesCache: NotesCache | null = null
  let cacheLoaded = false
  const fakeNotes: ReleaseNotes[] = []
  let downloadCancelled = false
  let downloadAttempt = 0
  let activeAbort: AbortController | null = null
  let scheduleTimer: unknown = null
  let scheduleActive = false
  let scheduleIntervalMs = 60 * 60 * 1000

  function scheduleNext(delayMs: number, atLaunch = false): void {
    if (scheduleTimer !== null) {
      clearTimer(scheduleTimer)
      scheduleTimer = null
    }
    if (!scheduleActive || !source) return
    scheduleTimer = setTimer(() => {
      scheduleTimer = null
      void check(false, atLaunch)
    }, delayMs)
  }

  function startSchedule(opts: { launchDelayMs?: number; intervalMs?: number } = {}): void {
    stopSchedule()
    if (!source) return
    scheduleActive = true
    scheduleIntervalMs = opts.intervalMs ?? 60 * 60 * 1000
    scheduleNext(opts.launchDelayMs ?? 8000, true)
  }

  function stopSchedule(): void {
    scheduleActive = false
    if (scheduleTimer !== null) {
      clearTimer(scheduleTimer)
      scheduleTimer = null
    }
  }

  function updateFacts() {
    const s = update.stage
    return {
      stage: s,
      checking: update.checking,
      checked: update.checked,
      active: !!source,
      portable,
      store,
      // A pending update, once its popup is out of the way: Settings shows it
      // as its first section (the user's own wish, 24 Nov 2026).
      pending: !popup ? popupFrom(s) : null,
    }
  }

  function changed(): void {
    deps.tellPages('update', updateFacts(), 'settings')
    if (popup) {
      popup = popupFrom(update.stage) ?? popup
      deps.markAllSettings()
    }
  }

  function showPopup(): void {
    const p = popupFrom(update.stage)
    if (!p || (dismissedVersion && !newer(p.version, dismissedVersion))) return
    popup = p
    shown.push(p.version)
    deps.onShowPopup(p)
    changed()
  }

  /** The popup's X (or Escape / Later): hide for this session only (re-prompts on next launch if not restarted). */
  function dismissPopup(): void {
    if (!popup) return
    dismissedVersion = popup.version
    popup = null
    deps.onHidePopup()
    deps.markAllSettings()
    changed()
  }

  function cancelDownload(): void {
    if (update.stage.kind !== 'fetching') return
    downloadCancelled = true
    activeAbort?.abort()
    activeAbort = null
    update.stage = { kind: 'waiting', version: update.stage.version, notes: update.stage.notes }
    changed()
  }

  async function fetchIt(found: Found, promptWhenReady = true): Promise<void> {
    if (!source) return
    const attempt = ++downloadAttempt
    downloadCancelled = false
    const ac = new AbortController()
    activeAbort = ac
    update.stage = { kind: 'fetching', version: found.version, notes: found.notes }
    deps.downloads?.start(found.version)
    changed()
    try {
      await source.download((progress) => {
        if (downloadCancelled || attempt !== downloadAttempt || update.stage.kind !== 'fetching') return
        update.stage = {
          kind: 'fetching',
          version: found.version,
          notes: found.notes,
          progress,
        }
        deps.downloads?.progress(progress)
        changed()
      }, ac.signal)
      if (downloadCancelled || attempt !== downloadAttempt) return
      update.stage = { kind: 'ready', version: found.version, notes: found.notes }
      deps.downloads?.complete()
      changed()
      if (promptWhenReady) {
        showPopup()
      }
      return
    } catch (error) {
      if (downloadCancelled || attempt !== downloadAttempt) return
      console.warn('[update] download', error)
      update.stage = { kind: 'waiting', version: found.version, notes: found.notes }
      deps.downloads?.fail()
    } finally {
      if (activeAbort === ac) activeAbort = null
    }
    changed()
  }

  /** Download now and restart: fetched, then applied and restarted unless dismissed while downloading. */
  async function updateNow(): Promise<void> {
    if (update.stage.kind === 'waiting') {
      const targetVersion = update.stage.version
      if (dismissedVersion === targetVersion) {
        dismissedVersion = null
      }
      await fetchIt(update.stage, false)
      // If the user clicked "Later" (dismissed) while downloading, wait for them to restart from Settings.
      if ((update.stage as Stage).kind === 'ready' && dismissedVersion === targetVersion) {
        changed()
        return
      }
    }
    if ((update.stage as Stage).kind === 'ready') {
      if (popup) {
        popup = null
        deps.onHidePopup()
        deps.markAllSettings()
      }
      source?.install()
    }
    changed()
  }

  /** Checks the feed; `byHand` says "This is the latest one" when nothing's new;
   * when automatic updates (`update.install`) are enabled, downloads quietly in the
   * background and prompts to restart once ready. */
  async function check(byHand = false, _atLaunch = false): Promise<string | null> {
    if (!source || update.checking) return null
    if (update.stage.kind === 'fetching' || update.stage.kind === 'ready') {
      if (scheduleActive) scheduleNext(scheduleIntervalMs)
      return null
    }
    update.checking = true
    changed()
    let found: Found | null = null
    try {
      found = await source.check()
    } catch (error) {
      console.warn('[update] check', error)
    }
    update.checking = false
    deps.setKey('update.checked', now())
    if (scheduleActive) scheduleNext(scheduleIntervalMs)
    if (!found) {
      update.stage = { kind: 'none' }
      changed()
      if (byHand) {
        deps.said('This is the latest one')
        return 'This is the latest one'
      }
      return null
    }
    update.stage = { kind: 'waiting', version: found.version, notes: found.notes }
    changed()
    if (deps.getPref<boolean>('update.install') !== false) {
      await fetchIt(found, true)
    }
    return null
  }

  /** Install (with Install updates on its own off): fetched, then ready. */
  async function install(): Promise<void> {
    if (update.stage.kind === 'waiting') await fetchIt(update.stage)
  }

  /** Relaunch now: the new version in place and opened. */
  function relaunch(): void {
    if (update.stage.kind === 'ready') source?.install()
  }

  async function fetchReleaseNotes(range?: ReleaseNotesRange): Promise<{ list: ReleaseNotes[]; error: string | null }> {
    if (deps.probe && !deps.notesFeed) return { list: filterReleaseNotes(fakeNotes, range), error: null }
    if (!cacheLoaded) {
      cacheLoaded = true
      const cached = deps.readNotesCache?.() ?? null
      notesCache = cached
        ? {
            at: cached.at,
            list: cached.list.map(x => ({ ...x, body: isPlaceholderNotes(x.body) ? '' : x.body })),
          }
        : null
    }
    if (notesCache && now() - notesCache.at < 10 * 60 * 1000) {
      return { list: filterReleaseNotes(notesCache.list, range), error: null }
    }
    const url = deps.notesFeed ?? DEFAULT_RELEASE_NOTES_URL
    let status: number | null = null
    try {
      const r = await deps.fetchUrl(url, {
        headers: { Accept: 'application/atom+xml, application/vnd.github+json', 'User-Agent': 'Oriel' },
      })
      if (!r.ok) {
        status = r.status
        throw new Error(String(r.status))
      }
      const text = await r.text()
      let list: ReleaseNotes[]
      if (text.trimStart().startsWith('[')) {
        const raw = JSON.parse(text) as {
          tag_name: string
          name: string | null
          published_at: string
          body: string | null
          draft: boolean
          prerelease: boolean
        }[]
        list = raw
          .filter(x => !x.draft && !x.prerelease)
          .map(x => {
            const body = x.body ?? ''
            return {
              version: x.tag_name.replace(/^v/, ''),
              name: x.name ?? '',
              date: x.published_at,
              body: isPlaceholderNotes(body) ? '' : body,
            }
          })
      } else {
        list = parseAtomReleases(text)
      }
      notesCache = { at: now(), list }
      deps.writeNotesCache?.(notesCache)
      return { list: filterReleaseNotes(list, range), error: null }
    } catch {
      if (notesCache?.list.length) return { list: filterReleaseNotes(notesCache.list, range), error: null }
      if (status === 403 || status === 429) {
        return { list: [], error: 'GitHub rate limit reached. Try again in a few minutes.' }
      }
      if (status === 404) {
        return { list: [], error: 'No release notes published yet.' }
      }
      return { list: [], error: "Couldn't reach GitHub. Try again in a moment." }
    }
  }

  /** Checks whether post-update What's New is due and records currentVersion as seen. */
  function consumeWhatsNew(
    currentVersion: string,
    opts: { force?: boolean } = {},
  ): WhatsNewRange | null {
    if (deps.probe && !opts.force) return null
    const seen = (deps.getPref<string>('whatsnew.seen') ?? '').trim()
    if (seen === currentVersion) return null
    deps.setKey('whatsnew.seen', currentVersion)
    if (!seen) return null
    return { previousVersion: seen, currentVersion }
  }

  return {
    update,
    updateFacts,
    dismissPopup,
    updateNow,
    check,
    install,
    relaunch,
    cancelDownload,
    startSchedule,
    stopSchedule,
    fetchReleaseNotes,
    consumeWhatsNew,
    getPopup: () => popup,
    getPopupView: () => popupFrom(update.stage),
    shown,
  }
}
