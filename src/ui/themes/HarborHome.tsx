import { createEffect, createMemo, createSignal, on, onCleanup, onMount, Show } from 'solid-js'
import { cmd, state } from '../lib/store'
import { Field } from '../field/Field'
import { themePrefs } from './model'
import { HarborTimer } from './HarborTimer'
import { VELLUM_SCENE } from './newTabStore'
import { newTabStore, useNewTabRev } from './newTabInstance'
import './harbor.css'

const dateFormat = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' })

const paths = {
  overview: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19m0-14-1.5 1.5m-11 11L5 19 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  focus: 'M9 2h6m-3 8v4l2 1m4-8 2-2 M19.5 13.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z',
  panel: 'M8.5 4v16M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
  expand: 'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5-5',
  collapse: 'M4 9h5V4m11 5h-5V4M4 15h5v5m11-5h-5v5',
  reset: 'M4 10a8 8 0 1 1 1 7M4 5v5h5',
  audio: 'M3 12h2m4-6v12m4-16v20m4-14v8m4-4h-2',
}

export function HarborIcon(p: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d={paths[p.name]} /></svg>
}

export function HarborHome() {
  const rev = useNewTabRev()
  const [now, setNow] = createSignal(new Date())

  const view = () => { rev(); return newTabStore.getView() }
  const use24h = () => { rev(); return newTabStore.getUse24h() }
  const particles = () => { rev(); return newTabStore.getParticles() }
  const ambientOn = () => { rev(); return newTabStore.isAmbientOn() }
  const timerStatus = () => { rev(); return newTabStore.timerStatus() }

  const defaultWall = () => themePrefs(state.prefs).theme === 'off'
  let overview!: HTMLDivElement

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

  const formattedTime = createMemo(() => {
    const d = now()
    if (use24h()) {
      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    }
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  })

  const toggleAmbient = () => {
    newTabStore.toggleAmbient()
  }

  return (
    <div
      class="canopy-stage vellum-stage"
      data-polarity="vellum"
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
          <span class="vellum-sheet-tag">PANE · {VELLUM_SCENE.sheet}</span>
        </div>

        <div class="vellum-rail-group">
          <button
            type="button"
            class="canopy-ambient-btn vellum-chip"
            aria-pressed={ambientOn()}
            onClick={toggleAmbient}
          >
            <HarborIcon name="audio" />
            <span>{ambientOn() ? 'Soft Rain' : 'Audio off'}</span>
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
              <h1>{VELLUM_SCENE.greeting}</h1>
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
        </nav>

        <div class="vellum-footer-right">
          <div class="harbor-scene">
            <strong>{VELLUM_SCENE.title}</strong>
            <span>{VELLUM_SCENE.location}</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
