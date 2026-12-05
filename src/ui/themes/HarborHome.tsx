import { createEffect, createMemo, createSignal, For, on, onCleanup, onMount, Show } from 'solid-js'
import { cmd, state } from '../lib/store'
import { Field } from '../field/Field'
import { themePrefs } from './model'
import { HarborTimer } from './HarborTimer'
import { canopyAudio, type CanopyWeather } from './canopyAudio'
import morningBg from './assets/bg_morning.jpg'
import afternoonBg from './assets/bg_afternoon.jpg'
import eveningBg from './assets/bg_evening.jpg'
import nightBg from './assets/bg_night.jpg'
import './harbor.css'

type TimeTheme = 'morning' | 'afternoon' | 'evening' | 'night'
type TimePref = 'auto' | TimeTheme

const TIME_THEMES: { id: TimePref; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'morning', label: 'Morning' },
  { id: 'afternoon', label: 'Afternoon' },
  { id: 'evening', label: 'Evening' },
  { id: 'night', label: 'Night' },
]

const WEATHER_OPTIONS: { id: CanopyWeather; label: string; temp: string; shortLabel: string; ambientLabel: string }[] = [
  { id: 'clear', label: 'Clear', temp: '62°F', shortLabel: 'Clear', ambientLabel: 'Warm Breeze' },
  { id: 'rain', label: 'Rain', temp: '54°F', shortLabel: 'Rain', ambientLabel: 'Soft Rain' },
  { id: 'fog', label: 'Fog', temp: '51°F', shortLabel: 'Coastal Fog', ambientLabel: 'Coastal Mist' },
  { id: 'starlight', label: 'Stars', temp: '48°F', shortLabel: 'Starlight', ambientLabel: 'Night Air' },
]

const SCENES: Record<TimeTheme, { img: string; greeting: string; title: string; location: string; quote: string }> = {
  morning: {
    img: morningBg,
    greeting: 'Good morning.',
    title: 'Sunrise cliffs',
    location: 'Mendocino Coast',
    quote: '“Begin with calm intention.”',
  },
  afternoon: {
    img: afternoonBg,
    greeting: 'Good afternoon.',
    title: 'Harbor rain',
    location: 'Pacific Northwest',
    quote: '“Stillness is where clarity begins.”',
  },
  evening: {
    img: eveningBg,
    greeting: 'Good evening.',
    title: 'Coastal twilight',
    location: 'Cliffs of Moher',
    quote: '“Breathe out the noise of the day.”',
  },
  night: {
    img: nightBg,
    greeting: 'Quiet night.',
    title: 'Starlit alpine lake',
    location: 'Cascade Ridge',
    quote: '“Rest is part of the craft.”',
  },
}

const RAIN_DROPS = [
  { left: '6%', dur: '1.1s', delay: '-0.2s' },
  { left: '13%', dur: '1.4s', delay: '-0.9s' },
  { left: '21%', dur: '1.05s', delay: '-0.4s' },
  { left: '29%', dur: '1.35s', delay: '-1.1s' },
  { left: '36%', dur: '1.2s', delay: '-0.6s' },
  { left: '44%', dur: '1.45s', delay: '-0.3s' },
  { left: '52%', dur: '1.15s', delay: '-0.8s' },
  { left: '60%', dur: '1.3s', delay: '-0.1s' },
  { left: '68%', dur: '1.08s', delay: '-0.7s' },
  { left: '75%', dur: '1.42s', delay: '-0.5s' },
  { left: '83%', dur: '1.22s', delay: '-1.0s' },
  { left: '91%', dur: '1.12s', delay: '-0.35s' },
]

const STARS = [
  { left: '12%', top: '14%', dur: '3.6s', delay: '-0.5s' },
  { left: '24%', top: '22%', dur: '4.4s', delay: '-1.8s' },
  { left: '33%', top: '10%', dur: '3.2s', delay: '-0.9s' },
  { left: '45%', top: '18%', dur: '4.8s', delay: '-2.1s' },
  { left: '58%', top: '12%', dur: '3.9s', delay: '-0.3s' },
  { left: '69%', top: '24%', dur: '4.2s', delay: '-1.4s' },
  { left: '79%', top: '15%', dur: '3.5s', delay: '-2.4s' },
  { left: '88%', top: '20%', dur: '4.6s', delay: '-0.7s' },
]

const STORAGE_KEYS = {
  timePref: 'canopy.timePref',
  weather: 'canopy.weather',
  location: 'canopy.location',
  use24h: 'canopy.use24h',
  particles: 'canopy.particles',
} as const

function readStorage(key: string, fallback: string): string {
  try { return localStorage.getItem(key) ?? fallback } catch { return fallback }
}

function writeStorage(key: string, value: string): void {
  try { localStorage.setItem(key, value) } catch { /* ignore */ }
}

function detectTimeOfDay(date: Date): TimeTheme {
  const h = date.getHours()
  if (h >= 5 && h < 12) return 'morning'
  if (h >= 12 && h < 17) return 'afternoon'
  if (h >= 17 && h < 21) return 'evening'
  return 'night'
}

const dateFormat = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' })

const paths = {
  overview: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19m0-14-1.5 1.5m-11 11L5 19 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  focus: 'M9 2h6m-3 8v4l2 1m4-8 2-2 M19.5 13.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z',
  image: 'M4 18l5-5 3 3 4-5 4 5M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm6 5a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  panel: 'M8.5 4v16M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
  expand: 'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5-5',
  collapse: 'M4 9h5V4m11 5h-5V4M4 15h5v5m11-5h-5v5',
  reset: 'M4 10a8 8 0 1 1 1 7M4 5v5h5',
  bookmark: 'M6 4a1.5 1.5 0 0 1 1.5-1.5h9A1.5 1.5 0 0 1 18 4v16.5l-6-4-6 4V4Z',
  audio: 'M3 12h2m4-6v12m4-16v20m4-14v8m4-4h-2',
  weatherClear: 'M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6l1.4 1.4m10 10 1.4 1.4m0-12.8L17 7M7 17l-1.4 1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  weatherRain: 'M4 14.5A4.5 4.5 0 0 1 8.5 10h.5A5.5 5.5 0 0 1 19.5 12a3.5 3.5 0 0 1-1 6.8H8.5A4.5 4.5 0 0 1 4 14.5Zm4 4.5-1 3m5-3-1 3m5-3-1 3',
  weatherFog: 'M4 10h16M3 14h18M5 18h14',
  weatherStars: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z',
}

export function HarborIcon(p: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d={paths[p.name]} /></svg>
}

export function HarborHome() {
  const [view, setView] = createSignal<'overview' | 'focus'>('overview')
  const [now, setNow] = createSignal(new Date())
  const [timePref, setTimePref] = createSignal<TimePref>(
    (TIME_THEMES.find(t => t.id === readStorage(STORAGE_KEYS.timePref, 'auto'))?.id ?? 'auto')
  )
  const [weather, setWeather] = createSignal<CanopyWeather>(
    (WEATHER_OPTIONS.find(w => w.id === readStorage(STORAGE_KEYS.weather, 'rain'))?.id ?? 'rain')
  )
  const [location, setLocation] = createSignal(readStorage(STORAGE_KEYS.location, 'Seattle'))
  const [use24h, setUse24h] = createSignal(readStorage(STORAGE_KEYS.use24h, 'true') !== 'false')
  const [particles, setParticles] = createSignal(readStorage(STORAGE_KEYS.particles, 'true') !== 'false')
  const [ambientOn, setAmbientOn] = createSignal(false)
  const [timerStatus, setTimerStatus] = createSignal({ running: false, digits: '25:00' })

  const defaultWall = () => themePrefs(state.prefs).theme === 'off'
  let overview!: HTMLDivElement
  let menu!: HTMLDivElement

  onMount(() => {
    const interval = setInterval(() => setNow(new Date()), 15_000)
    onCleanup(() => {
      clearInterval(interval)
      canopyAudio.dispose()
    })
  })

  // Ctrl+L and Ctrl+K go through the existing native field, even from Focus.
  createEffect(on(() => state.field.focus, () => {
    if (view() !== 'focus') return
    setView('overview')
    queueMicrotask(() => overview.querySelector('input')?.focus())
  }, { defer: true }))

  createEffect(() => {
    if (ambientOn()) canopyAudio.updateWeather(weather())
  })

  const activeTime = createMemo<TimeTheme>(() => {
    const pref = timePref()
    return pref === 'auto' ? detectTimeOfDay(now()) : pref
  })

  const scene = createMemo(() => SCENES[activeTime()])
  const weatherMeta = createMemo(() => WEATHER_OPTIONS.find(w => w.id === weather()) ?? WEATHER_OPTIONS[1])

  const weatherIconName = (): keyof typeof paths => {
    switch (weather()) {
      case 'clear': return 'weatherClear'
      case 'rain': return 'weatherRain'
      case 'fog': return 'weatherFog'
      case 'starlight': return 'weatherStars'
    }
  }

  const formattedTime = createMemo(() => {
    const d = now()
    if (use24h()) {
      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    }
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  })

  const weatherReadout = () => {
    const loc = location().trim().slice(0, 28) || 'Seattle'
    const meta = weatherMeta()
    return `${loc} · ${meta.temp} · ${meta.shortLabel}`
  }

  const toggleAmbient = () => {
    const next = !ambientOn()
    setAmbientOn(next)
    if (next) canopyAudio.start(weather())
    else canopyAudio.stop()
  }

  return (
    <div class="canopy-stage" data-time-theme={activeTime()}>
      <Show when={defaultWall()}>
        <div
          class="harbor-wall canopy-wall"
          style={{ 'background-image': `url(${scene().img})` }}
          aria-hidden="true"
        />
      </Show>
      <div class="harbor-shade" aria-hidden="true" />

      {/* Lightweight GPU-composited weather layers */}
      <Show when={defaultWall() && particles()}>
        <div class="canopy-weather-layer" aria-hidden="true">
          <Show when={weather() === 'clear'}>
            <div class="canopy-sunbeam" />
          </Show>
          <Show when={weather() === 'fog' || weather() === 'rain'}>
            <div class="canopy-fog-bank canopy-fog-1" />
            <div class="canopy-fog-bank canopy-fog-2" />
            <div class="canopy-fog-bank canopy-fog-3" />
          </Show>
          <Show when={weather() === 'rain'}>
            <For each={RAIN_DROPS}>{drop => (
              <span class="canopy-rain-drop" style={{ left: drop.left, '--dur': drop.dur, '--delay': drop.delay }} />
            )}</For>
          </Show>
          <Show when={weather() === 'starlight'}>
            <For each={STARS}>{star => (
              <span class="canopy-star" style={{ left: star.left, top: star.top, '--dur': star.dur, '--delay': star.delay }} />
            )}</For>
          </Show>
        </div>
      </Show>

      <div class="harbor-top">
        <Show when={!state.prefs?.['sidebar.hides']}>
          <button
            class="harbor-icon"
            classList={{ 'harbor-flip': state.sidebar.layout === 'side' && state.sidebar.side === 'right' }}
            type="button"
            aria-label={state.sidebar.folded ? 'Show sidebar' : 'Hide sidebar'}
            title={state.sidebar.folded ? 'Show sidebar' : 'Hide sidebar'}
            onClick={() => void cmd({ do: 'sidebar.toggle' })}
          >
            <HarborIcon name="panel" />
          </button>
        </Show>

        <Show when={defaultWall()}>
          <button
            type="button"
            class="canopy-weather-pill"
            popovertarget="canopy-atmosphere"
            aria-label="Atmosphere and weather controls"
          >
            <HarborIcon name={weatherIconName()} />
            <span>{weatherReadout()}</span>
          </button>
        </Show>

        <div class="canopy-top-right">
          <p class="canopy-quote">{scene().quote}</p>
          <button
            class="harbor-icon harbor-expand"
            type="button"
            title={state.fullScreen ? 'Exit full screen' : 'Full screen'}
            aria-label={state.fullScreen ? 'Exit full screen' : 'Enter full screen'}
            onClick={() => void cmd({ do: 'window.fullScreen', on: !state.fullScreen })}
          >
            <HarborIcon name={state.fullScreen ? 'collapse' : 'expand'} />
          </button>
        </div>
      </div>

      <div ref={overview} class="harbor-center harbor-overview" hidden={view() !== 'overview'}>
        <header class="harbor-greeting">
          <p class="canopy-date">{dateFormat.format(now())}</p>
          <time class="canopy-clock" dateTime={now().toISOString()}>{formattedTime()}</time>
          <h1>{scene().greeting}</h1>
        </header>
        <Field place="page" home />
      </div>

      <HarborTimer
        visible={view() === 'focus'}
        resetIcon={<HarborIcon name="reset" />}
        onStatusChange={setTimerStatus}
      />

      <footer class="harbor-footer">
        <div class="canopy-footer-left">
          <Show when={defaultWall()}>
            <div class="harbor-scene">
              <strong>{scene().title}</strong>
              <span>{scene().location}</span>
            </div>
          </Show>
          <button
            type="button"
            class="canopy-ambient-btn"
            aria-pressed={ambientOn()}
            onClick={toggleAmbient}
          >
            <HarborIcon name="audio" />
            <span>{ambientOn() ? `${weatherMeta().ambientLabel} On` : 'Ambient Off'}</span>
          </button>
        </div>

        <nav class="harbor-dock" aria-label="New tab tools">
          <button type="button" aria-pressed={view() === 'overview'} onClick={() => setView('overview')}>
            <HarborIcon name="overview" />Overview
          </button>
          <button type="button" aria-pressed={view() === 'focus'} onClick={() => setView('focus')}>
            <HarborIcon name="focus" />
            <span>Focus</span>
            <Show when={timerStatus().running}>
              <span class="canopy-dock-timer">{timerStatus().digits}</span>
            </Show>
          </button>
          <button
            type="button"
            aria-pressed={!!state.data?.popover}
            aria-haspopup="dialog"
            onClick={e => {
              const r = e.currentTarget.getBoundingClientRect()
              void cmd({ do: 'bookmark.popover', anchor: { x: r.x, y: r.y, width: r.width, height: r.height }, above: true })
            }}
          >
            <HarborIcon name="bookmark" />Bookmarks
          </button>
        </nav>

        <Show when={defaultWall()}>
          <button
            class="harbor-icon harbor-appearance"
            type="button"
            popovertarget="canopy-atmosphere"
            aria-label="Atmosphere and weather"
            title="Atmosphere & weather"
          >
            <HarborIcon name="image" />
          </button>

          <div ref={menu} class="harbor-looks canopy-atmosphere-popover" id="canopy-atmosphere" popover="auto" role="dialog" aria-label="Atmosphere controls">
            <div class="canopy-popover-head">
              <strong>Atmosphere</strong>
              <span>Time-of-day &amp; weather layers</span>
            </div>

            <div class="canopy-popover-group">
              <span class="canopy-popover-label">Time of day</span>
              <div class="canopy-popover-grid">
                <For each={TIME_THEMES}>{t => (
                  <button
                    type="button"
                    aria-pressed={timePref() === t.id}
                    onClick={() => { setTimePref(t.id); writeStorage(STORAGE_KEYS.timePref, t.id) }}
                  >{t.label}</button>
                )}</For>
              </div>
            </div>

            <div class="canopy-popover-group">
              <span class="canopy-popover-label">Weather condition</span>
              <div class="canopy-popover-grid canopy-grid-4">
                <For each={WEATHER_OPTIONS}>{w => (
                  <button
                    type="button"
                    aria-pressed={weather() === w.id}
                    onClick={() => { setWeather(w.id); writeStorage(STORAGE_KEYS.weather, w.id) }}
                  >{w.label}</button>
                )}</For>
              </div>
            </div>

            <div class="canopy-popover-group">
              <label class="canopy-popover-label" for="canopy-loc-input">Location</label>
              <input
                id="canopy-loc-input"
                class="canopy-popover-input"
                type="text"
                maxLength={28}
                value={location()}
                placeholder="Seattle"
                onInput={e => { setLocation(e.currentTarget.value); writeStorage(STORAGE_KEYS.location, e.currentTarget.value) }}
              />
            </div>

            <div class="canopy-popover-toggles">
              <button
                type="button"
                aria-pressed={use24h()}
                onClick={() => { const v = !use24h(); setUse24h(v); writeStorage(STORAGE_KEYS.use24h, String(v)) }}
              >
                <span>24-hour clock</span>
                <span>{use24h() ? 'On' : 'Off'}</span>
              </button>
              <button
                type="button"
                aria-pressed={particles()}
                onClick={() => { const v = !particles(); setParticles(v); writeStorage(STORAGE_KEYS.particles, String(v)) }}
              >
                <span>Weather effects</span>
                <span>{particles() ? 'On' : 'Off'}</span>
              </button>
            </div>
          </div>
        </Show>
      </footer>
    </div>
  )
}
