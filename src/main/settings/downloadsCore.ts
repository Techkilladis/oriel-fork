import type { DownloadEntry, DownloadProgress } from '../../shared/modules/settings'
import type { ID } from '../../shared/state'

export type UpdateDownloadProgress = DownloadProgress

export interface DownloadsCoreDeps {
  getPref<T>(key: string): T | undefined
  getDownloadsFolder(): string
  getWindowIds(): ID[]
  getActiveWindowId(): ID | null
  markAllSettings(): void
  markDownloadsSlice(): void
  tellDownloadsPages(data: { current: DownloadEntry[]; completed: DownloadEntry[]; folder: string; folderName: string }): void
  setTaskbarProgress(value: number, mode: 'none' | 'normal' | 'indeterminate' | 'paused'): void
  said(message: string): void
  now?: () => number
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (id: unknown) => void
  onHidePeek?: (winId: ID) => void
  /** A file starting: the window shows the card itself, now or as soon as nothing else floats there. */
  onShowPeek?: (winId: ID) => void
  onUpdateDownloadCancelled?: () => void
  flashFrame?: () => void
  getKeptEntries?: () => DownloadEntry[]
  clearKeptEntries?: () => void
  removeKeptEntry?: (id: ID) => void
  onCancelLive?: (id: ID) => void
  getFolderName?: (folder: string) => string
}

export interface LiveRecord {
  entry: DownloadEntry
  shy: boolean
  synthetic: boolean
  hasItem: boolean
}

export const UPDATE_DOWNLOAD_ID = 'update-download'
/** How long the card stays up by itself after a file starts: long enough to
 * see the download began, and to cancel it. */
export const PEEK_AUTO_HIDE_MS = 10_000
const LINGER = 5000

export function createSyntheticUpdateEntry(version: string, date: number): DownloadEntry {
  return {
    id: UPDATE_DOWNLOAD_ID,
    name: 'Downloading update',
    from: `Pane ${version}`,
    received: 0,
    total: 0,
    state: 'downloading',
    canResume: false,
    canRetry: false,
    speed: 0,
    date,
    synthetic: true,
  }
}

export function applySyntheticUpdateProgress(entry: DownloadEntry, p: DownloadProgress): void {
  if (entry.state !== 'downloading') return
  const received = Math.max(0, Math.round(p.transferred))
  const total = Math.max(0, Math.round(p.total))
  const speed = Math.max(0, Math.round(p.bytesPerSecond))
  entry.received = received
  entry.total = total
  entry.speed = speed
  entry.left = total > 0 && speed > 0 ? Math.max(0, Math.round((total - received) / speed)) : undefined
}

export function completeSyntheticUpdateEntry(entry: DownloadEntry, date: number): DownloadEntry {
  const size = entry.total > 0 ? entry.total : entry.received > 0 ? entry.received : undefined
  return {
    ...entry,
    state: 'completed',
    speed: undefined,
    left: undefined,
    size,
    date,
    synthetic: true,
  }
}

export function failSyntheticUpdateEntry(entry: DownloadEntry, error = 'The download failed.'): void {
  entry.state = 'failed'
  entry.canResume = false
  entry.canRetry = false
  entry.speed = undefined
  entry.left = undefined
  entry.error = error
}

const isGoingState = (state: DownloadEntry['state']) =>
  state === 'downloading' || state === 'resuming' || state === 'pausing'

export function computeProgress(entries: readonly DownloadEntry[]): number | null {
  const going = entries.filter(e => e.state !== 'failed' && e.state !== 'completed')
  if (!going.length) return -1
  if (going.some(e => !e.total)) return null
  const total = going.reduce((n, e) => n + e.total, 0)
  return total ? going.reduce((n, e) => n + e.received, 0) / total : null
}

export function computeSummary(entries: readonly DownloadEntry[]): { active: number; speed: number; left: number | null } {
  const going = entries.filter(e => isGoingState(e.state))
  const speed = going.reduce((n, e) => n + (e.speed ?? 0), 0)
  const known = going.length > 0 && going.every(e => e.total > 0)
  const rest = going.reduce((n, e) => n + Math.max(0, e.total - e.received), 0)
  return { active: going.length, speed, left: known && speed > 0 ? Math.round(rest / speed) : null }
}

export function computeTaskbar(entries: readonly DownloadEntry[]): {
  value: number
  mode: 'none' | 'normal' | 'indeterminate' | 'paused'
} {
  const going = entries.filter(e => e.state !== 'failed' && e.state !== 'completed')
  const p = computeProgress(entries)
  const mode = !going.length
    ? 'none'
    : p === null
      ? 'indeterminate'
      : going.every(e => e.state === 'paused')
        ? 'paused'
        : 'normal'
  const value = !going.length ? -1 : p === null ? 2 : p
  return { value, mode }
}

export function createDownloadsCore(deps: DownloadsCoreDeps) {
  const now = deps.now ?? Date.now
  const setTimer = deps.setTimer ?? ((fn: () => void, ms: number) => {
    const t = setTimeout(fn, ms)
    t.unref?.()
    return t
  })
  const clearTimer = deps.clearTimer ?? ((id: unknown) => clearTimeout(id as ReturnType<typeof setTimeout>))
  const live = new Map<ID, LiveRecord>()
  const syntheticCompleted: DownloadEntry[] = []
  const peeks = new Map<ID, number>()
  const peekOpen = new Set<ID>()
  const peekTimers = new Map<ID, unknown>()
  let updateCancelHandler: (() => void) | null = null
  let started = 0
  let doneUntil = 0
  let doneTimer: NodeJS.Timeout | null = null
  let tellTimer: NodeJS.Timeout | null = null
  const progressSaid: { value: number; mode: string }[] = []

  const fireUpdateCancel = () => {
    if (updateCancelHandler) updateCancelHandler()
    else deps.onUpdateDownloadCancelled?.()
  }

  function running(): boolean {
    return [...live.values()].some(l => (l.hasItem || l.synthetic) && isGoingState(l.entry.state))
  }

  function progress(): number | null {
    return computeProgress([...live.values()].filter(l => l.hasItem || l.synthetic).map(l => l.entry))
  }

  function summary(): { active: number; speed: number; left: number | null } {
    return computeSummary([...live.values()].filter(l => (l.hasItem || l.synthetic) && !l.shy).map(l => l.entry))
  }

  function taskbar(): void {
    const { value, mode } = computeTaskbar([...live.values()].filter(l => l.hasItem || l.synthetic).map(l => l.entry))
    const last = progressSaid[progressSaid.length - 1]
    if (last && last.value === value && last.mode === mode) return
    progressSaid.splice(0, progressSaid.length, { value, mode })
    deps.setTaskbarProgress(value, mode)
  }

  function flushNotifications(): void {
    if (tellTimer) { clearTimeout(tellTimer); tellTimer = null }
    deps.tellDownloadsPages(listed())
    taskbar()
  }

  function changed(): void {
    deps.markAllSettings()
    deps.markDownloadsSlice()
    if (tellTimer) return
    tellTimer = setTimeout(() => {
      tellTimer = null
      deps.tellDownloadsPages(listed())
      taskbar()
    }, 50)
    tellTimer.unref?.()
  }

  function holdPeek(winId: ID): void {
    const existing = peekTimers.get(winId)
    if (existing !== undefined) {
      clearTimer(existing)
      peekTimers.delete(winId)
    }
  }

  function closePeek(winId: ID): void {
    holdPeek(winId)
    peekOpen.delete(winId)
  }

  function triggerPeek(winId: ID | null): void {
    if (deps.getPref<boolean>('downloads.peek') === false) return
    if (winId) {
      peeks.set(winId, (peeks.get(winId) ?? 0) + 1)
      peekOpen.add(winId)
      holdPeek(winId)
      const timerId = setTimer(() => {
        peekTimers.delete(winId)
        if (peekOpen.delete(winId)) deps.onHidePeek?.(winId)
      }, PEEK_AUTO_HIDE_MS)
      peekTimers.set(winId, timerId)
      deps.onShowPeek?.(winId)
    }
    const ids = new Set(deps.getWindowIds())
    for (const k of peeks.keys()) if (!ids.has(k)) { peeks.delete(k); closePeek(k) }
  }

  function startUpdateDownload(version: string): ID {
    const entry = createSyntheticUpdateEntry(version, now())
    live.set(UPDATE_DOWNLOAD_ID, { entry, shy: false, synthetic: true, hasItem: false })
    started++
    doneUntil = 0
    if (doneTimer) { clearTimeout(doneTimer); doneTimer = null }
    triggerPeek(deps.getActiveWindowId())
    deps.said('Downloading update')
    changed()
    return UPDATE_DOWNLOAD_ID
  }

  function addLive(id: ID, entry: DownloadEntry, opts: { shy: boolean; winId: ID | null; sayText?: string }): LiveRecord {
    const rec: LiveRecord = { entry, shy: opts.shy, synthetic: false, hasItem: true }
    live.set(id, rec)
    started++
    doneUntil = 0
    if (doneTimer) { clearTimeout(doneTimer); doneTimer = null }
    triggerPeek(opts.winId)
    if (opts.sayText) deps.said(opts.sayText)
    changed()
    return rec
  }

  function getLive(id: ID): LiveRecord | undefined {
    return live.get(id)
  }

  function liveValues(): IterableIterator<LiveRecord> {
    return live.values()
  }

  function liveCount(): number {
    return live.size
  }

  function markItemDetached(id: ID): void {
    const l = live.get(id)
    if (l) l.hasItem = false
  }

  function completeLive(id: ID, opts?: { flash?: boolean; sayText?: string }): void {
    live.delete(id)
    settle(true)
    if (opts?.sayText) deps.said(opts.sayText)
    if (opts?.flash) deps.flashFrame?.()
    changed()
  }

  function failLive(id: ID, opts?: { remove?: boolean; sayText?: string }): void {
    if (opts?.remove) live.delete(id)
    settle(false)
    if (opts?.sayText) deps.said(opts.sayText)
    changed()
  }

  function cancelLive(id: ID): void {
    live.delete(id)
    settle(false)
    changed()
  }

  function settle(succeeded: boolean): void {
    if (running()) return
    if (doneTimer) { clearTimeout(doneTimer); doneTimer = null }
    if (!succeeded) { doneUntil = 0; return }
    doneUntil = now() + LINGER
    doneTimer = setTimeout(() => { doneTimer = null; changed() }, LINGER + 20)
    doneTimer.unref?.()
  }

  function progressUpdateDownload(p: DownloadProgress): void {
    const l = live.get(UPDATE_DOWNLOAD_ID)
    if (!l || l.entry.state !== 'downloading') return
    applySyntheticUpdateProgress(l.entry, p)
    changed()
  }

  function completeUpdateDownload(): void {
    const l = live.get(UPDATE_DOWNLOAD_ID)
    if (!l) return
    live.delete(UPDATE_DOWNLOAD_ID)
    settle(true)
    const completedEntry = completeSyntheticUpdateEntry(l.entry, now())
    const existingIdx = syntheticCompleted.findIndex(e => e.id === UPDATE_DOWNLOAD_ID)
    if (existingIdx >= 0) syntheticCompleted.splice(existingIdx, 1)
    syntheticCompleted.unshift(completedEntry)
    deps.said('Update downloaded')
    deps.flashFrame?.()
    changed()
  }

  function failUpdateDownload(error = 'The download failed.'): void {
    const l = live.get(UPDATE_DOWNLOAD_ID)
    if (!l) return
    failSyntheticUpdateEntry(l.entry, error)
    settle(false)
    deps.said('Update download failed')
    changed()
  }

  function isSynthetic(id: ID): boolean {
    return id === UPDATE_DOWNLOAD_ID || !!live.get(id)?.synthetic || syntheticCompleted.some(e => e.id === id)
  }

  function openDownload(id: ID): boolean {
    if (isSynthetic(id)) return false
    return false
  }

  function revealDownload(id: ID): boolean {
    if (isSynthetic(id)) return false
    return false
  }

  async function dragDownload(id: ID): Promise<{ dragged: boolean }> {
    if (isSynthetic(id)) return { dragged: false }
    return { dragged: false }
  }

  function copyDownloadAddress(id: ID): { said: string | null } {
    if (isSynthetic(id)) return { said: null }
    return { said: null }
  }

  function cancelDownload(id: ID): void {
    const l = live.get(id)
    if (!l) return
    if (!l.synthetic) deps.onCancelLive?.(id)
    live.delete(id)
    settle(false)
    if (l.synthetic) fireUpdateCancel()
    changed()
  }

  function removeDownload(id: ID): void {
    const l = live.get(id)
    if (l) {
      if (!l.synthetic) deps.onCancelLive?.(id)
      live.delete(id)
      settle(false)
      if (l.synthetic && isGoingState(l.entry.state)) fireUpdateCancel()
      changed()
      return
    }
    const idx = syntheticCompleted.findIndex(e => e.id === id)
    if (idx >= 0) {
      syntheticCompleted.splice(idx, 1)
      changed()
      return
    }
    deps.removeKeptEntry?.(id)
    changed()
  }

  function clearCompleted(): void {
    syntheticCompleted.length = 0
    deps.clearKeptEntries?.()
    changed()
  }

  function listed(): { current: DownloadEntry[]; completed: DownloadEntry[]; folder: string; folderName: string } {
    const current = [...live.values()].filter(l => !l.shy).map(l => ({ ...l.entry }))
    const completed = [
      ...syntheticCompleted.map(e => ({ ...e })),
      ...(deps.getKeptEntries?.() ?? []),
    ]
    const folder = deps.getDownloadsFolder()
    const folderName = deps.getFolderName?.(folder) ?? (folder.split(/[\\/]/).filter(Boolean).pop() ?? 'Downloads')
    return { current, completed, folder, folderName }
  }

  function getSyntheticCompleted(): readonly DownloadEntry[] {
    return syntheticCompleted
  }

  function onUpdateDownloadCancel(cb: (() => void) | null): void {
    updateCancelHandler = cb
  }

  function settingsPart(windowId: ID, isOpen = false) {
    const done = !running() && now() < doneUntil
    return {
      downloadsOpen: isOpen,
      downloadsButton: live.size > 0 || done || !!deps.getPref<boolean>('downloads.button') || isOpen,
      downloadsProgress: progress(),
      downloadsDone: done,
      downloadsStarted: started,
      downloadsPeek: peeks.get(windowId) ?? 0,
      downloadsNow: summary(),
    }
  }

  return {
    addLive,
    getLive,
    liveValues,
    liveCount,
    markItemDetached,
    completeLive,
    failLive,
    cancelLive,
    notifyChanged: changed,
    startUpdateDownload,
    progressUpdateDownload,
    completeUpdateDownload,
    failUpdateDownload,
    onUpdateDownloadCancel,
    isSynthetic,
    openDownload,
    revealDownload,
    dragDownload,
    copyDownloadAddress,
    cancelDownload,
    removeDownload,
    clearCompleted,
    listed,
    getSyntheticCompleted,
    settingsPart,
    flushNotifications,
    isPeekOpen: (winId: ID) => peekOpen.has(winId),
    holdPeek,
    closePeek,
    progressSaid,
  }
}
