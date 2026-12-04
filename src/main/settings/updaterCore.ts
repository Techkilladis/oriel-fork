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

export const DEFAULT_RELEASE_NOTES_URL =
  'https://api.github.com/repos/Techkilladis/oriel-fork/releases?per_page=30'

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
  return flat ? (flat.length > 140 ? flat.slice(0, 139).trimEnd() + '…' : flat) : undefined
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
  downloads?: UpdateDownloadsCoordinator
  now?: () => number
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
  const shown: string[] = []
  let notesCache: { at: number; list: ReleaseNotes[] } | null = null
  const fakeNotes: ReleaseNotes[] = []
  let downloadCancelled = false
  let downloadAttempt = 0
  let activeAbort: AbortController | null = null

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
    if (!p || !newer(p.version, deps.getPref<string>('updates.dismissed') ?? '')) return
    popup = p
    shown.push(p.version)
    deps.onShowPopup(p)
    changed()
  }

  /** The popup's X (or Escape): not again for this version. */
  function dismissPopup(): void {
    if (!popup) return
    deps.setKey('updates.dismissed', popup.version)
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

  async function fetchIt(found: Found, autoInstall = true): Promise<void> {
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
      if (autoInstall && deps.getPref<string>('updates.dismissed') !== found.version) {
        source.install()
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
      if (deps.getPref<string>('updates.dismissed') === targetVersion) {
        deps.setKey('updates.dismissed', '')
      }
      await fetchIt(update.stage, false)
      // If the user clicked "Later" (dismissed) while downloading, wait for them to restart from Settings.
      if ((update.stage as Stage).kind === 'ready' && deps.getPref<string>('updates.dismissed') === targetVersion) {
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
   * automatic checks (`atLaunch` or background) float the popup to ask Download now or Later. */
  async function check(byHand = false, atLaunch = false): Promise<string | null> {
    if (!source || update.checking) return null
    if (update.stage.kind === 'fetching' || update.stage.kind === 'ready') return null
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
    if (atLaunch || !byHand) {
      showPopup()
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

  async function fetchReleaseNotes(): Promise<{ list: ReleaseNotes[]; error: string | null }> {
    if (deps.probe && !deps.notesFeed) return { list: fakeNotes, error: null }
    if (notesCache && now() - notesCache.at < 10 * 60 * 1000) return { list: notesCache.list, error: null }
    const url = deps.notesFeed ?? DEFAULT_RELEASE_NOTES_URL
    try {
      const r = await deps.fetchUrl(url, {
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Oriel' },
      })
      if (!r.ok) throw new Error(String(r.status))
      const raw = (await r.json()) as {
        tag_name: string
        name: string | null
        published_at: string
        body: string | null
        draft: boolean
        prerelease: boolean
      }[]
      const list = raw
        .filter(x => !x.draft && !x.prerelease)
        .map(x => ({
          version: x.tag_name.replace(/^v/, ''),
          name: x.name ?? '',
          date: x.published_at,
          body: x.body ?? '',
        }))
      notesCache = { at: now(), list }
      return { list, error: null }
    } catch {
      return { list: [], error: "Couldn't reach GitHub. Try again in a moment." }
    }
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
    fetchReleaseNotes,
    getPopup: () => popup,
    getPopupView: () => popupFrom(update.stage),
    shown,
  }
}
