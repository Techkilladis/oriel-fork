import type { CanopyWeather } from './canopyAudio'

export type NewTabView = 'overview' | 'focus'
export const NEW_TAB_DOCK_TABS = ['overview', 'focus'] as const
export type FocusMode = 'focus15' | 'focus25' | 'focus45' | 'break'

export const FOCUS_DURATIONS: Record<FocusMode, number> = {
  focus15: 15 * 60_000,
  focus25: 25 * 60_000,
  focus45: 45 * 60_000,
  break: 5 * 60_000,
}

export const CANOPY_PREF_KEYS = {
  use24h: 'canopy.use24h',
  particles: 'canopy.particles',
} as const

export interface CanopyScene {
  greeting: string
  title: string
  location: string
  sheet: string
}

export const VELLUM_SCENE: CanopyScene = {
  greeting: 'Good day.',
  title: 'Sunrise cliffs',
  location: 'Mendocino Coast',
  sheet: 'VELLUM',
}

export interface AudioPort {
  start(weather: CanopyWeather): void
  updateWeather(weather: CanopyWeather): void
  stop(): void
  playChime(): void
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
  audio: AudioPort
  now?: () => number
  onChange?: () => void
}

export function createNewTabStore(deps: NewTabStoreDeps) {
  const now = deps.now ?? Date.now
  let view: NewTabView = 'overview'
  let ambientOn = false
  let notice = ''
  let timer: TimerState = {
    mode: 'focus25',
    remaining: FOCUS_DURATIONS.focus25,
    deadline: null,
    intention: 'Review quarterly design notes',
  }

  const emit = () => deps.onChange?.()

  function getUse24h(): boolean {
    const raw = deps.prefs.get<boolean | string>(CANOPY_PREF_KEYS.use24h)
    if (typeof raw === 'boolean') return raw
    if (typeof raw === 'string') return raw !== 'false'
    return true
  }

  function setUse24h(value: boolean): void {
    deps.prefs.set(CANOPY_PREF_KEYS.use24h, value)
    emit()
  }

  function getParticles(): boolean {
    const raw = deps.prefs.get<boolean | string>(CANOPY_PREF_KEYS.particles)
    if (typeof raw === 'boolean') return raw
    if (typeof raw === 'string') return raw !== 'false'
    return true
  }

  function setParticles(value: boolean): void {
    deps.prefs.set(CANOPY_PREF_KEYS.particles, value)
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

  function isAmbientOn(): boolean {
    return ambientOn
  }

  function toggleAmbient(): boolean {
    ambientOn = !ambientOn
    if (ambientOn) deps.audio.start('rain')
    else deps.audio.stop()
    emit()
    return ambientOn
  }

  function getTimer(): TimerState {
    return timer
  }

  function getNotice(): string {
    return notice
  }

  function timerStatus(): { running: boolean; digits: string } {
    const secs = Math.ceil(timer.remaining / 1000)
    const digits = [Math.floor(secs / 60), secs % 60].map(n => String(n).padStart(2, '0')).join(':')
    return { running: timer.deadline !== null, digits }
  }

  function resetTimer(mode: FocusMode): void {
    timer = { ...timer, mode, remaining: FOCUS_DURATIONS[mode], deadline: null }
    emit()
  }

  function setIntention(intention: string): void {
    timer = { ...timer, intention }
    emit()
  }

  function setTimerNotice(msg: string): void {
    notice = msg
    emit()
  }

  function toggleTimer(): void {
    if (timer.deadline !== null) {
      const remaining = Math.max(0, Math.min(FOCUS_DURATIONS[timer.mode], timer.deadline - now()))
      timer = { ...timer, remaining, deadline: null }
      notice = remaining ? 'Timer paused.' : timer.mode === 'break' ? 'Break complete.' : 'Focus session complete.'
      emit()
    } else if (timer.remaining === 0) {
      timer = { ...timer, remaining: FOCUS_DURATIONS[timer.mode], deadline: null }
      notice = 'Timer reset.'
      emit()
    } else {
      const remaining = timer.remaining || FOCUS_DURATIONS[timer.mode]
      timer = { ...timer, remaining, deadline: now() + remaining }
      notice = 'Timer started.'
      emit()
    }
  }

  function tickTimer(): boolean {
    if (timer.deadline === null) return false
    const prevSeconds = Math.ceil(timer.remaining / 1000)
    const remaining = Math.max(0, Math.min(FOCUS_DURATIONS[timer.mode], timer.deadline - now()))
    if (remaining === 0) {
      timer = { ...timer, remaining, deadline: null }
      notice = timer.mode === 'break' ? 'Break complete.' : 'Focus session complete.'
      deps.audio.playChime()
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

  return {
    getUse24h,
    setUse24h,
    getParticles,
    setParticles,
    getView,
    setView,
    isAmbientOn,
    toggleAmbient,
    getTimer,
    getNotice,
    timerStatus,
    resetTimer,
    setIntention,
    setTimerNotice,
    toggleTimer,
    tickTimer,
  }
}
