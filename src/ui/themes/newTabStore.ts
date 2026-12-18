export type NewTabView = 'overview' | 'focus'
export const NEW_TAB_DOCK_TABS = ['overview', 'focus'] as const
export type FocusMode = 'focus15' | 'focus25' | 'focus45' | 'break'
export type NaturalPaletteId = 'linen' | 'mist' | 'cedar' | 'vellum'
export type LookPreference = 'system' | 'light' | 'dark'
export type SceneVariant = 'daylight' | 'evening' | 'night' | 'rain'
export type ScrimCalm = 'soft' | 'balanced' | 'crisp'

export interface NaturalPaletteMeta {
  id: NaturalPaletteId
  name: string
  shortName: string
  description: string
  light: { ground: string; frame: string; accent: string }
  dark: { ground: string; frame: string; accent: string }
}

export const NATURAL_PALETTES: readonly NaturalPaletteMeta[] = [
  {
    id: 'linen',
    name: 'Linen & Stone',
    shortName: 'Linen',
    description: 'Warm alabaster, weathered limestone & botanical moss',
    light: { ground: '#F6F3EC', frame: '#ECE7DD', accent: '#3F5E46' },
    dark: { ground: '#151917', frame: '#1B201E', accent: '#84A98C' },
  },
  {
    id: 'mist',
    name: 'Botanical Mist',
    shortName: 'Botanical',
    description: 'Morning mist, soft lichen & deep pine',
    light: { ground: '#F1F5F1', frame: '#E4ECE5', accent: '#285943' },
    dark: { ground: '#101915', frame: '#16221C', accent: '#76B592' },
  },
  {
    id: 'cedar',
    name: 'Cedar & Clay',
    shortName: 'Cedar',
    description: 'Warm sandstone, travertine & terracotta clay',
    light: { ground: '#F6F0E8', frame: '#EDE3D7', accent: '#9C4527' },
    dark: { ground: '#191411', frame: '#221B17', accent: '#D6835E' },
  },
  {
    id: 'vellum',
    name: 'Vellum & Ink',
    shortName: 'Vellum',
    description: 'Drafting vellum, warm sand & cyanotype slate',
    light: { ground: '#F4F1EA', frame: '#EAE5DA', accent: '#14213D' },
    dark: { ground: '#0E1A2B', frame: '#142338', accent: '#7FB3F0' },
  },
] as const

export interface SceneVariantMeta {
  id: SceneVariant
  name: string
  subtitle: string
  look: 'light' | 'dark'
}

export const SCENE_VARIANTS: readonly SceneVariantMeta[] = [
  { id: 'daylight', name: 'Daylight', subtitle: 'Morning study', look: 'light' },
  { id: 'evening', name: 'Evening', subtitle: 'Golden sunset', look: 'light' },
  { id: 'night', name: 'Night', subtitle: 'Lamp & indigo', look: 'dark' },
  { id: 'rain', name: 'Rain', subtitle: 'Rainy window', look: 'light' },
] as const

export const SCRIM_OPTIONS: readonly { id: ScrimCalm; label: string }[] = [
  { id: 'soft', label: 'Soft' },
  { id: 'balanced', label: 'Balanced' },
  { id: 'crisp', label: 'Crisp' },
] as const

export const FOCUS_DURATIONS: Record<FocusMode, number> = {
  focus15: 15 * 60_000,
  focus25: 25 * 60_000,
  focus45: 45 * 60_000,
  break: 5 * 60_000,
}

export const DISTRACTION_PAD_MAX_LENGTH = 280

export const CANOPY_PREF_KEYS = {
  use24h: 'canopy.use24h',
  palette: 'canopy.palette',
  scene: 'canopy.scene',
  scrim: 'canopy.scrim',
  focusIntention: 'canopy.focusIntention',
  focusAnchor: 'canopy.focusAnchor',
  focusBlocklist: 'canopy.focusBlocklist',
  focusWhitelist: 'canopy.focusWhitelist',
  focusSounds: 'canopy.focusSounds',
  focusPinnedNotes: 'canopy.focusPinnedNotes',
  focusSessionCount: 'canopy.focusSessionCount',
  focusOverlayStyle: 'canopy.focusOverlayStyle',
  focusHardBlockDefault: 'canopy.focusHardBlockDefault',
} as const

export interface FocusBypassEvent {
  type: 'hardBlock' | 'websiteBlocker'
  at: number
}

export interface FocusSessionEntry {
  id: string
  startedAt: number
  endedAt: number | null
  duration: number
  mode: 'focus' | 'break'
  intention: string
  completed: boolean
  bypasses: FocusBypassEvent[]
}

export interface WeeklySummary {
  days: number
  totalMinutes: number
}

const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000

function localDayKey(ts: number): string {
  const d = new Date(ts)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function localDayStart(now: number, daysAgo = 0): number {
  const d = new Date(now)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - daysAgo, 0, 0, 0, 0).getTime()
}

/** Prune sessions older than 90 days. */
export function pruneSessions<T extends { startedAt: number }>(sessions: T[], now = Date.now()): T[] {
  const cutoff = now - NINETY_DAYS_MS
  return sessions.filter(s => s.startedAt > cutoff)
}

/** Compute completed focus days (out of 7) and total focus minutes over the last 7 local calendar days. */
export function computeWeeklySummary(sessions: readonly FocusSessionEntry[], now = Date.now()): WeeklySummary {
  const windowStart = localDayStart(now, 6)
  const windowEnd = localDayStart(now, -1)
  const activeDays = new Set<string>()
  let totalMs = 0

  for (const s of sessions) {
    if (s.mode !== 'focus' || !s.completed) continue
    if (s.startedAt < windowStart || s.startedAt >= windowEnd) continue
    activeDays.add(localDayKey(s.startedAt))
    totalMs += Math.max(0, s.duration)
  }

  return {
    days: activeDays.size,
    totalMinutes: Math.round(totalMs / 60_000),
  }
}

/** Format weekly summary for the Focus tab summary bar. */
export function formatWeeklySummary(summary: WeeklySummary): string {
  const hours = Math.floor(summary.totalMinutes / 60)
  const mins = summary.totalMinutes % 60
  const total = hours > 0 ? `${hours}h ${mins}m total` : `${mins}m total`
  return `This week: ${summary.days}/7 days \u00b7 ${total}`
}

/** Format recent focus sessions as Markdown for pasting into daily notes or standups. */
export function formatSessionLogMarkdown(
  sessions: readonly FocusSessionEntry[],
  summary: WeeklySummary,
  streak: number,
  now = Date.now(),
): string {
  const lines = [`## Focus log (${formatWeeklySummary(summary)} \u00b7 ${streak}d streak)`]
  for (const s of sessions) {
    const label = s.intention.trim() || (s.mode === 'break' ? 'Break' : 'Focus session')
    const status = s.completed ? 'completed' : 'interrupted'
    lines.push(`- ${formatSessionDate(s.startedAt, now)} \u00b7 ${label} (${formatSessionDuration(s.duration)}, ${status})`)
  }
  return lines.join('\n')
}

/** Compute consecutive local calendar days with at least one completed focus session. */
export function computeStreak(sessions: readonly FocusSessionEntry[], now = Date.now()): number {
  const completedDays = new Set<string>()
  for (const s of sessions) {
    if (s.mode === 'focus' && s.completed) {
      completedDays.add(localDayKey(s.startedAt))
    }
  }
  if (completedDays.size === 0) return 0

  let offset = completedDays.has(localDayKey(now)) ? 0 : 1
  if (!completedDays.has(localDayKey(localDayStart(now, offset)))) return 0

  let streak = 0
  while (completedDays.has(localDayKey(localDayStart(now, offset)))) {
    streak += 1
    offset += 1
  }
  return streak
}

/** Format a session duration in ms into a compact label (e.g. "25m", "<1m", "1h 5m"). */
export function formatSessionDuration(durationMs: number): string {
  const totalMinutes = Math.round(Math.max(0, durationMs) / 60_000)
  if (totalMinutes < 1) return durationMs > 0 ? '<1m' : '0m'
  const hours = Math.floor(totalMinutes / 60)
  const mins = totalMinutes % 60
  if (hours > 0) return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`
  return `${mins}m`
}

/** Format a session timestamp for the expandable log row. */
export function formatSessionDate(ts: number, now = Date.now()): string {
  const d = new Date(ts)
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  if (localDayKey(ts) === localDayKey(now)) return `Today \u00b7 ${time}`
  if (localDayKey(ts) === localDayKey(localDayStart(now, 1))) return `Yesterday \u00b7 ${time}`
  const date = d.toLocaleDateString([], { month: 'short', day: 'numeric' })
  return `${date} \u00b7 ${time}`
}

export interface SoundPreference {
  soundId: string
  volume: number
}

export interface WhitelistEntry {
  type: 'domain' | 'tab'
  pattern: string
}

export function isNaturalPalette(v: unknown): v is NaturalPaletteId {
  return v === 'linen' || v === 'mist' || v === 'cedar' || v === 'vellum'
}

export function isSceneVariant(v: unknown): v is SceneVariant {
  return v === 'daylight' || v === 'evening' || v === 'night' || v === 'rain'
}

export function isScrimCalm(v: unknown): v is ScrimCalm {
  return v === 'soft' || v === 'balanced' || v === 'crisp'
}

export interface PrefsPort {
  get<T>(key: string): T | undefined
  set(key: string, value: unknown): void
}

export interface TimerState {
  mode: FocusMode
  remaining: number
  deadline: number | null
  intention: string
}

export interface NewTabStoreDeps {
  prefs: PrefsPort
  now?: () => number
  onChange?: () => void
  onFocusActiveChange?: (active: boolean, resetBypass?: boolean) => void
  onHardBlockChange?: (enabled: boolean) => void
  onSessionSave?: (session: FocusSessionEntry) => void
}

function readBoolPref(prefs: PrefsPort, key: string, fallback: boolean): boolean {
  const raw = prefs.get<boolean | string>(key)
  if (typeof raw === 'boolean') return raw
  if (typeof raw === 'string') return raw !== 'false'
  return fallback
}

export function createNewTabStore(deps: NewTabStoreDeps) {
  const now = deps.now ?? Date.now
  let view: NewTabView = 'overview'
  let notice = ''
  let intentionCache: string | null = null
  let timer: TimerState = {
    mode: 'focus25',
    remaining: FOCUS_DURATIONS.focus25,
    deadline: null,
    intention: '',
  }
  // Focus tab state (F3, F1, F2, F4, F5, F6)
  let distractionPadText: string = ''
  let pendingDistractionNote: string | null = null
  let suggestedBreak: 5 | 15 | null = null
  let breakDuration: number = FOCUS_DURATIONS.break
  let sessionData: FocusSessionEntry[] = []
  let hasActiveSession = false
  let hardBlockSession: boolean | null = null
  let currentSessionId: string | null = null
  let currentSessionStartedAt: number | null = null
  let currentSessionBypasses: FocusBypassEvent[] = []
  let sessionSeq = 0

  const emit = () => deps.onChange?.()

  function getUse24h(): boolean {
    return readBoolPref(deps.prefs, CANOPY_PREF_KEYS.use24h, true)
  }

  function setUse24h(value: boolean): void {
    deps.prefs.set(CANOPY_PREF_KEYS.use24h, value)
    emit()
  }

  function getShowFocusAnchor(): boolean {
    return readBoolPref(deps.prefs, CANOPY_PREF_KEYS.focusAnchor, true)
  }

  function setShowFocusAnchor(value: boolean): void {
    deps.prefs.set(CANOPY_PREF_KEYS.focusAnchor, value)
    emit()
  }

  function getPalette(): NaturalPaletteId {
    const raw = deps.prefs.get<unknown>(CANOPY_PREF_KEYS.palette)
    return isNaturalPalette(raw) ? raw : 'linen'
  }

  function setPalette(palette: NaturalPaletteId): void {
    deps.prefs.set(CANOPY_PREF_KEYS.palette, palette)
    emit()
  }

  function getScene(): SceneVariant {
    const raw = deps.prefs.get<unknown>(CANOPY_PREF_KEYS.scene)
    return isSceneVariant(raw) ? raw : 'daylight'
  }

  function setScene(scene: SceneVariant): void {
    deps.prefs.set(CANOPY_PREF_KEYS.scene, scene)
    emit()
  }

  function getScrim(): ScrimCalm {
    const raw = deps.prefs.get<unknown>(CANOPY_PREF_KEYS.scrim)
    return isScrimCalm(raw) ? raw : 'balanced'
  }

  function setScrim(scrim: ScrimCalm): void {
    deps.prefs.set(CANOPY_PREF_KEYS.scrim, scrim)
    emit()
  }

  function getView(): NewTabView {
    return view
  }

  function setView(next: NewTabView): void {
    if (view === next) return
    view = next
    emit()
  }

  function getIntention(): string {
    if (intentionCache !== null) return intentionCache
    const persisted = deps.prefs.get<unknown>(CANOPY_PREF_KEYS.focusIntention)
    return typeof persisted === 'string' ? persisted : timer.intention
  }

  function setIntention(intention: string): void {
    intentionCache = intention
    timer = { ...timer, intention }
    deps.prefs.set(CANOPY_PREF_KEYS.focusIntention, intention)
    emit()
  }

  function getTimer(): TimerState {
    return { ...timer, intention: getIntention() }
  }

  function getNotice(): string {
    return notice
  }

  function timerStatus(): { running: boolean; digits: string } {
    const secs = Math.ceil(timer.remaining / 1000)
    const digits = [Math.floor(secs / 60), secs % 60].map(n => String(n).padStart(2, '0')).join(':')
    return { running: timer.deadline !== null, digits }
  }

  function completeSessionPad(): void {
    pendingDistractionNote =
      timer.mode !== 'break' && distractionPadText.trim().length > 0 ? distractionPadText : null
    distractionPadText = ''
  }

  function getTimerDuration(): number {
    return timer.mode === 'break' ? breakDuration : FOCUS_DURATIONS[timer.mode]
  }

  function getSuggestedBreak(): 5 | 15 | null {
    return suggestedBreak
  }

  function acceptBreakSuggestion(): void {
    if (suggestedBreak === null) return
    const minutes = suggestedBreak
    const duration = minutes * 60_000
    breakDuration = duration
    hasActiveSession = false
    suggestedBreak = null
    distractionPadText = ''
    pendingDistractionNote = null
    timer = { ...timer, mode: 'break', remaining: duration, deadline: now() + duration }
    notice = `${minutes}-minute break started.`
    emit()
  }

  function dismissBreakSuggestion(): void {
    if (suggestedBreak === null) return
    suggestedBreak = null
    emit()
  }

  function finishSession(completed: boolean, duration: number): void {
    const endedAt = now()
    const startedAt = currentSessionStartedAt ?? Math.max(0, endedAt - duration)
    const id = currentSessionId ?? `${startedAt}-${++sessionSeq}`
    const entry: FocusSessionEntry = {
      id,
      startedAt,
      endedAt,
      duration,
      mode: timer.mode === 'break' ? 'break' : 'focus',
      intention: getIntention(),
      completed,
      bypasses: [...currentSessionBypasses],
    }
    hasActiveSession = false
    hardBlockSession = null
    currentSessionId = null
    currentSessionStartedAt = null
    currentSessionBypasses = []
    sessionData = pruneSessions([entry, ...sessionData], endedAt)
    deps.onSessionSave?.(entry)
  }

  function completeSession(): string {
    finishSession(true, getTimerDuration())
    completeSessionPad()
    if (timer.mode !== 'break') {
      const sessionCount = getSessionCount() + 1
      deps.prefs.set(CANOPY_PREF_KEYS.focusSessionCount, sessionCount)
      suggestedBreak = sessionCount % 4 === 0 ? 15 : sessionCount % 2 === 0 ? 5 : null
      deps.onFocusActiveChange?.(false)
      return suggestedBreak
        ? `Focus session complete. Take a ${suggestedBreak}-minute break?`
        : 'Focus session complete.'
    }
    return 'Break complete.'
  }

  function resetTimer(mode: FocusMode): void {
    const wasRunning = timer.deadline !== null
    if (hasActiveSession) {
      const remaining = wasRunning
        ? Math.max(0, Math.min(getTimerDuration(), timer.deadline! - now()))
        : timer.remaining
      const elapsed = Math.max(0, getTimerDuration() - remaining)
      finishSession(false, elapsed)
    } else {
      hardBlockSession = null
    }
    if (mode === 'break') breakDuration = FOCUS_DURATIONS.break
    timer = { ...timer, mode, remaining: mode === 'break' ? breakDuration : FOCUS_DURATIONS[mode], deadline: null }
    distractionPadText = ''
    pendingDistractionNote = null
    suggestedBreak = null
    if (wasRunning) deps.onFocusActiveChange?.(false)
    emit()
  }

  function setTimerNotice(msg: string): void {
    notice = msg
    emit()
  }

  function toggleTimer(): void {
    if (timer.deadline !== null) {
      const remaining = Math.max(0, Math.min(getTimerDuration(), timer.deadline - now()))
      timer = { ...timer, remaining, deadline: null }
      if (remaining === 0) {
        notice = completeSession()
      } else {
        if (timer.mode !== 'break') deps.onFocusActiveChange?.(false)
        notice = 'Timer paused.'
      }
      emit()
    } else if (timer.remaining === 0) {
      hasActiveSession = false
      hardBlockSession = null
      currentSessionId = null
      currentSessionStartedAt = null
      currentSessionBypasses = []
      timer = { ...timer, remaining: getTimerDuration(), deadline: null }
      distractionPadText = ''
      pendingDistractionNote = null
      suggestedBreak = null
      notice = 'Timer reset.'
      emit()
    } else {
      const remaining = timer.remaining || getTimerDuration()
      const resetBypass = !hasActiveSession
      if (!hasActiveSession) {
        const startedAt = now()
        currentSessionStartedAt = startedAt
        currentSessionId = `${startedAt}-${++sessionSeq}`
        currentSessionBypasses = []
      }
      hasActiveSession = true
      timer = { ...timer, remaining, deadline: now() + remaining }
      suggestedBreak = null
      notice = 'Timer started.'
      if (timer.mode !== 'break') deps.onFocusActiveChange?.(true, resetBypass)
      emit()
    }
  }

  function tickTimer(): boolean {
    if (timer.deadline === null) return false
    const prevSeconds = Math.ceil(timer.remaining / 1000)
    const remaining = Math.max(0, Math.min(getTimerDuration(), timer.deadline - now()))
    if (remaining === 0) {
      timer = { ...timer, remaining, deadline: null }
      notice = completeSession()
      emit()
      return true
    }
    if (Math.ceil(remaining / 1000) !== prevSeconds) {
      timer = { ...timer, remaining }
      emit()
      return true
    }
    return false
  }

  // ── Focus tab methods (F3, F1, F2, F4, F5, F6) ──────────────────────────

  function getBlocklist(): string[] {
    return deps.prefs.get<string[]>(CANOPY_PREF_KEYS.focusBlocklist) ?? []
  }

  function setBlocklist(items: string[]): void {
    deps.prefs.set(CANOPY_PREF_KEYS.focusBlocklist, items)
    emit()
  }

  function getWhitelist(): WhitelistEntry[] {
    return deps.prefs.get<WhitelistEntry[]>(CANOPY_PREF_KEYS.focusWhitelist) ?? []
  }

  function setWhitelist(entries: WhitelistEntry[]): void {
    deps.prefs.set(CANOPY_PREF_KEYS.focusWhitelist, entries)
    emit()
  }

  function getSounds(): SoundPreference {
    return deps.prefs.get<SoundPreference>(CANOPY_PREF_KEYS.focusSounds) ?? { soundId: '', volume: 0.5 }
  }

  function setSounds(pref: SoundPreference): void {
    deps.prefs.set(CANOPY_PREF_KEYS.focusSounds, pref)
    emit()
  }

  function getPinnedNotes(): { text: string; timestamp: number }[] {
    return deps.prefs.get<{ text: string; timestamp: number }[]>(CANOPY_PREF_KEYS.focusPinnedNotes) ?? []
  }

  function setPinnedNotes(notes: { text: string; timestamp: number }[]): void {
    deps.prefs.set(CANOPY_PREF_KEYS.focusPinnedNotes, notes)
    emit()
  }

  function getSessionCount(): number {
    return deps.prefs.get<number>(CANOPY_PREF_KEYS.focusSessionCount) ?? 0
  }

  function setSessionCount(count: number): void {
    deps.prefs.set(CANOPY_PREF_KEYS.focusSessionCount, count)
    emit()
  }

  function getDistractionPadText(): string {
    return distractionPadText
  }

  function setDistractionPadText(text: string): void {
    distractionPadText = text.slice(0, DISTRACTION_PAD_MAX_LENGTH)
    emit()
  }

  function clearDistractionPad(): void {
    distractionPadText = ''
    emit()
  }

  function getPendingDistractionNote(): string | null {
    return pendingDistractionNote
  }

  function appendPinnedNote(raw: string): void {
    const text = raw.trim()
    if (!text) return
    setPinnedNotes([...getPinnedNotes(), { text, timestamp: now() }])
  }

  function pinDistractionNote(): void {
    if (pendingDistractionNote !== null) {
      appendPinnedNote(pendingDistractionNote)
      pendingDistractionNote = null
      emit()
    }
  }

  function pinAllDistractionNotes(): void {
    const source = pendingDistractionNote ?? distractionPadText
    if (source.trim().length > 0) {
      appendPinnedNote(source)
    }
    pendingDistractionNote = null
    distractionPadText = ''
    emit()
  }

  function discardDistractionNote(): void {
    pendingDistractionNote = null
    emit()
  }

  function removePinnedNote(index: number): void {
    const pinnedNotes = getPinnedNotes()
    if (index < 0 || index >= pinnedNotes.length) return
    setPinnedNotes(pinnedNotes.filter((_, i) => i !== index))
  }

  function getSessionData(): FocusSessionEntry[] {
    return sessionData
  }

  function setSessionData(data: FocusSessionEntry[]): void {
    sessionData = pruneSessions([...data], now()).sort((a, b) => b.startedAt - a.startedAt)
    emit()
  }

  function addSessionEntry(entry: FocusSessionEntry): void {
    sessionData = pruneSessions([entry, ...sessionData], now())
    emit()
  }

  function recordBypass(type: 'hardBlock' | 'websiteBlocker'): void {
    if (!hasActiveSession) return
    currentSessionBypasses.push({ type, at: now() })
  }

  function getWeeklySummary(): WeeklySummary {
    return computeWeeklySummary(sessionData, now())
  }

  function getStreak(): number {
    return computeStreak(sessionData, now())
  }

  function getOverlayStyle(): 'dim' | 'placeholder' {
    return deps.prefs.get(CANOPY_PREF_KEYS.focusOverlayStyle) ?? 'dim'
  }

  function setOverlayStyle(style: 'dim' | 'placeholder'): void {
    deps.prefs.set(CANOPY_PREF_KEYS.focusOverlayStyle, style)
    emit()
  }

  function getHardBlockDefault(): boolean {
    return deps.prefs.get(CANOPY_PREF_KEYS.focusHardBlockDefault) ?? true
  }

  function setHardBlockDefault(enabled: boolean): void {
    deps.prefs.set(CANOPY_PREF_KEYS.focusHardBlockDefault, enabled)
    emit()
  }

  function getHardBlockEnabled(): boolean {
    return hardBlockSession ?? getHardBlockDefault()
  }

  function setHardBlockEnabled(enabled: boolean): void {
    hardBlockSession = enabled
    deps.onHardBlockChange?.(enabled)
    emit()
  }

  return {
    getUse24h,
    setUse24h,
    getShowFocusAnchor,
    setShowFocusAnchor,
    getPalette,
    setPalette,
    getScene,
    setScene,
    getScrim,
    setScrim,
    getView,
    setView,
    getIntention,
    setIntention,
    getTimer,
    getTimerDuration,
    getSuggestedBreak,
    acceptBreakSuggestion,
    dismissBreakSuggestion,
    getNotice,
    timerStatus,
    resetTimer,
    setTimerNotice,
    toggleTimer,
    tickTimer,
    getBlocklist,
    setBlocklist,
    getWhitelist,
    setWhitelist,
    getSounds,
    setSounds,
    getPinnedNotes,
    setPinnedNotes,
    getSessionCount,
    setSessionCount,
    getDistractionPadText,
    setDistractionPadText,
    clearDistractionPad,
    getPendingDistractionNote,
    pinDistractionNote,
    pinAllDistractionNotes,
    discardDistractionNote,
    removePinnedNote,
    getSessionData,
    setSessionData,
    addSessionEntry,
    recordBypass,
    getWeeklySummary,
    getStreak,
    getOverlayStyle,
    setOverlayStyle,
    getHardBlockDefault,
    setHardBlockDefault,
    getHardBlockEnabled,
    setHardBlockEnabled,
  }
}
