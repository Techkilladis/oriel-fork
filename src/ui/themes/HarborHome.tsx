import { createEffect, createMemo, createSignal, For, on, onCleanup, onMount, Show } from 'solid-js'
import { cmd, state } from '../lib/store'
import { Field } from '../field/Field'
import { themePrefs } from './model'
import { HarborTimer } from './HarborTimer'
import {
  detectTimeOfDay,
  SCENES,
  TIME_THEMES,
  WEATHER_OPTIONS,
  type TimeTheme,
} from './newTabStore'
import { newTabStore, useNewTabRev } from './newTabInstance'
import './harbor.css'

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
  const rev = useNewTabRev()
  const [now, setNow] = createSignal(new Date())

  const view = () => { rev(); return newTabStore.getView() }
  const timePref = () => { rev(); return newTabStore.getTimePref() }
  const weather = () => { rev(); return newTabStore.getWeather() }
  const location = () => { rev(); return newTabStore.getLocation() }
  const use24h = () => { rev(); return newTabStore.getUse24h() }
  const particles = () => { rev(); return newTabStore.getParticles() }
  const ambientOn = () => { rev(); return newTabStore.isAmbientOn() }
  const timerStatus = () => { rev(); return newTabStore.timerStatus() }

  const defaultWall = () => themePrefs(state.prefs).theme === 'off'
  let overview!: HTMLDivElement
  let menu!: HTMLDivElement

  onMount(() => {
    const interval = setInterval(() => setNow(new Date()), 15_000)
    onCleanup(() => clearInterval(interval))
  })

  // Ctrl+L and Ctrl+K go through the existing native field, even from Focus.
  createEffect(on(() => state.field.focus, () => {
    if (view() !== 'focus') return
    newTabStore.setView('overview')
    queueMicrotask(() => overview.querySelector('input')?.focus())
  }, { defer: true }))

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
    newTabStore.toggleAmbient()
  }

  return (
    <div
      class="canopy-stage vellum-stage"
      data-time-theme={activeTime()}
      data-polarity={activeTime() === 'evening' || activeTime() === 'night' ? 'cyanotype' : 'vellum'}
      data-custom-wall={!defaultWall() ? 'true' : 'false'}
      data-grid={particles() ? 'on' : 'off'}
    >
      <Show when={!defaultWall()}>
        <div class="vellum-wall-scrim" aria-hidden="true" />
      </Show>

      <header class="harbor-top vellum-rail">
        <div class="vellum-rail-group">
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
          <span class="vellum-sheet-tag">PANE · {scene().sheet}</span>
        </div>

        <div class="vellum-rail-group">
          <button
            type="button"
            class="canopy-weather-pill vellum-chip"
            popovertarget="canopy-atmosphere"
            aria-label="Atmosphere and weather"
          >
            <HarborIcon name={weatherIconName()} />
            <span>{weatherReadout()}</span>
          </button>

          <button
            type="button"
            class="canopy-ambient-btn vellum-chip"
            aria-pressed={ambientOn()}
            onClick={toggleAmbient}
          >
            <HarborIcon name="audio" />
            <span>{ambientOn() ? weatherMeta().ambientLabel : 'Audio off'}</span>
          </button>

          <button
            class="harbor-icon harbor-expand"
            type="button"
            title={state.fullScreen ? 'Exit full screen' : 'Enter full screen'}
            aria-label={state.fullScreen ? 'Exit full screen' : 'Enter full screen'}
            onClick={() => void cmd({ do: 'window.fullScreen', on: !state.fullScreen })}
          >
            <HarborIcon name={state.fullScreen ? 'collapse' : 'expand'} />
          </button>
        </div>
      </header>

      <main class="vellum-workspace">
        <div ref={overview} class="harbor-center harbor-overview" hidden={view() !== 'overview'}>
          <header class="harbor-greeting vellum-header">
            <div class="vellum-greeting-col">
              <h1>{scene().greeting}</h1>
              <p class="canopy-date">{dateFormat.format(now())}</p>
            </div>
            <time class="canopy-clock" dateTime={now().toISOString()}>{formattedTime()}</time>
          </header>
          <div class="vellum-field-frame">
            <Field place="page" home />
          </div>
        </div>

        <HarborTimer
          visible={view() === 'focus'}
          resetIcon={<HarborIcon name="reset" />}
        />
      </main>

      <footer class="harbor-footer vellum-deck">
        <div class="canopy-footer-left">
          <button
            type="button"
            class="vellum-timer-status"
            onClick={() => newTabStore.setView('focus')}
            title="Open Focus timer"
          >
            <span class="vellum-timer-digits">{timerStatus().digits}</span>
            <span class="vellum-timer-state">{timerStatus().running ? 'Focusing' : 'Focus ready'}</span>
          </button>
        </div>

        <nav class="harbor-dock" aria-label="New tab tools">
          <button type="button" aria-pressed={view() === 'overview'} onClick={() => newTabStore.setView('overview')}>
            <HarborIcon name="overview" />Overview
          </button>
          <button type="button" aria-pressed={view() === 'focus'} onClick={() => newTabStore.setView('focus')}>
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

        <div class="vellum-footer-right">
          <div class="harbor-scene">
            <strong>{scene().title}</strong>
            <span>{scene().location}</span>
          </div>
          <button
            class="harbor-icon harbor-appearance"
            type="button"
            popovertarget="canopy-atmosphere"
            aria-label="Atmosphere and weather"
            title="Atmosphere and weather"
          >
            <HarborIcon name="image" />
          </button>

          <div ref={menu} class="harbor-looks canopy-atmosphere-popover" id="canopy-atmosphere" popover="auto" role="dialog" aria-label="Atmosphere controls">
            <div class="canopy-popover-head">
              <strong>Atmosphere</strong>
              <span>Sheet polarity and ambient weather</span>
            </div>

            <div class="canopy-popover-group">
              <span class="canopy-popover-label">Time of day</span>
              <div class="canopy-popover-grid">
                <For each={TIME_THEMES}>{t => (
                  <button
                    type="button"
                    aria-pressed={timePref() === t.id}
                    onClick={() => newTabStore.setTimePref(t.id)}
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
                    onClick={() => newTabStore.setWeather(w.id)}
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
                onInput={e => newTabStore.setLocation(e.currentTarget.value)}
              />
            </div>

            <div class="canopy-popover-toggles">
              <button
                type="button"
                aria-pressed={use24h()}
                onClick={() => newTabStore.setUse24h(!use24h())}
              >
                <span>24-hour clock</span>
                <span>{use24h() ? 'On' : 'Off'}</span>
              </button>
              <button
                type="button"
                aria-pressed={particles()}
                onClick={() => newTabStore.setParticles(!particles())}
              >
                <span>Grid texture</span>
                <span>{particles() ? 'On' : 'Off'}</span>
              </button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}
