import type { CanopyWeather } from './canopyAudio'

export type TimeTheme = 'morning' | 'afternoon' | 'evening' | 'night'
export type TimePref = 'auto' | TimeTheme
export type NewTabView = 'overview' | 'focus'
export type FocusMode = 'focus15' | 'focus25' | 'focus45' | 'break'

export const FOCUS_DURATIONS: Record<FocusMode, number> = {
  focus15: 15 * 60_000,
  focus25: 25 * 60_000,
  focus45: 45 * 60_000,
  break: 5 * 60_000,
}

export const CANOPY_PREF_KEYS = {
  timePref: 'canopy.timePref',
  weather: 'canopy.weather',
  location: 'canopy.location',
  use24h: 'canopy.use24h',
  particles: 'canopy.particles',
} as const

export interface CanopyScene {
  greeting: string
  title: string
  location: string
  sheet: string
}

export const SCENES: Record<TimeTheme, CanopyScene> = {
  morning: {
    greeting: 'Good morning.',
    title: 'Sunrise cliffs',
    location: 'Mendocino Coast',
    sheet: 'VELLUM · AM',
  },
  afternoon: {
    greeting: 'Good afternoon.',
    title: 'Harbor rain',
    location: 'Pacific Northwest',
    sheet: 'VELLUM · PM',
  },
  evening: {
    greeting: 'Good evening.',
    title: 'Coastal twilight',
    location: 'Cliffs of Moher',
    sheet: 'CYANOTYPE · DUSK',
  },
  night: {
    greeting: 'Quiet night.',
    title: 'Starlit alpine lake',
    location: 'Cascade Ridge',
    sheet: 'CYANOTYPE · NIGHT',
  },
}

export const TIME_THEMES: { id: TimePref; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'morning', label: 'Morning' },
  { id: 'afternoon', label: 'Afternoon' },
  { id: 'evening', label: 'Evening' },
  { id: 'night', label: 'Night' },
]

export const WEATHER_OPTIONS: { id: CanopyWeather; label: string; temp: string; shortLabel: string; ambientLabel: string }[] = [
  { id: 'clear', label: 'Clear', temp: '62°F', shortLabel: 'Clear', ambientLabel: 'Warm Breeze' },
  { id: 'rain', label: 'Rain', temp: '54°F', shortLabel: 'Rain', ambientLabel: 'Soft Rain' },
  { id: 'fog', label: 'Fog', temp: '51°F', shortLabel: 'Coastal Fog', ambientLabel: 'Coastal Mist' },
  { id: 'starlight', label: 'Stars', temp: '48°F', shortLabel: 'Starlight', ambientLabel: 'Night Air' },
]

export function detectTimeOfDay(date: Date): TimeTheme {
  const h = date.getHours()
  if (h >= 5 && h < 12) return 'morning'
  if (h >= 12 && h < 17) return 'afternoon'
  if (h >= 17 && h < 21) return 'evening'
  return 'night'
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

  function getTimePref(): TimePref {
    const raw = deps.prefs.get<string>(CANOPY_PREF_KEYS.timePref)
    return TIME_THEMES.find(t => t.id === raw)?.id ?? 'auto'
  }

  function setTimePref(pref: TimePref): void {
    deps.prefs.set(CANOPY_PREF_KEYS.timePref, pref)
    emit()
  }

  function getWeather(): CanopyWeather {
    const raw = deps.prefs.get<string>(CANOPY_PREF_KEYS.weather)
    return WEATHER_OPTIONS.find(w => w.id === raw)?.id ?? 'rain'
  }

  function setWeather(weather: CanopyWeather): void {
    deps.prefs.set(CANOPY_PREF_KEYS.weather, weather)
    if (ambientOn) deps.audio.updateWeather(weather)
    emit()
  }

  function getLocation(): string {
    const raw = deps.prefs.get<string>(CANOPY_PREF_KEYS.location)
    return typeof raw === 'string' ? raw : 'Seattle'
  }

  function setLocation(location: string): void {
    deps.prefs.set(CANOPY_PREF_KEYS.location, location)
    emit()
  }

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
    if (ambientOn) deps.audio.start(getWeather())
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
    getTimePref,
    setTimePref,
    getWeather,
    setWeather,
    getLocation,
    setLocation,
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
