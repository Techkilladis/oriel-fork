import { createEffect, createMemo, createSignal, For, on, onCleanup, onMount, Show } from 'solid-js'
import { cmd, state } from '../lib/store'
import { Field } from '../field/Field'
import { HomeGrid } from '../tabs/HomeGrid'
import { themePrefs } from './model'
import { HarborTimer } from './HarborTimer'
import {
  getGreeting,
  NATURAL_PALETTES,
  SOUND_OPTIONS,
  type LookPreference,
} from './newTabStore'
import { newTabStore, useNewTabRev } from './newTabInstance'
import './harbor.css'

const dateFormat = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' })

const paths = {
  overview: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm4.2 5.8-2.4 6-6 2.4 2.4-6 6-2.4Z',
  focus: 'M10 2h4m-2 10 3-3m5 4a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
  panel: 'M8.5 4v16M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
  expand: 'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
  collapse: 'M4 9h5V4m11 5h-5V4M4 15h5v5m11-5h-5v5',
  reset: 'M4 10a8 8 0 1 1 1 7M4 5v5h5',
  audio: 'M11 5 6 9H3v6h3l5 4V5Zm4.5 3.5a5 5 0 0 1 0 7m2.8-9.8a9 9 0 0 1 0 12.6',
  sun: 'M12 3v2m0 14v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M3 12h2m14 0h2M4.9 19.1l1.4-1.4m11.4-11.4 1.4-1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  moon: 'M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z',
  sliders: 'M4 7h6m4 0h6M10 5v4M4 17h10m4 0h2M14 15v4M4 12h2m4 0h10M6 10v4',
  settings: 'M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Zm7.4-2.1-.1-2.2 1.8-1.4-1.8-3.1-2.1.7a7.2 7.2 0 0 0-1.9-1.1L14.8 3h-3.6l-.5 2.1a7.2 7.2 0 0 0-1.9 1.1l-2.1-.7-1.8 3.1 1.8 1.4a7 7 0 0 0 0 2.2l-1.8 1.4 1.8 3.1 2.1-.7c.6.5 1.2.8 1.9 1.1l.5 2.1h3.6l.5-2.1c.7-.3 1.3-.6 1.9-1.1l2.1.7 1.8-3.1-1.9-1.5Z',
  check: 'M5 12.5 9.5 17 19 7',
}

export function HarborIcon(p: { name: keyof typeof paths }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
      <path d={paths[p.name]} />
    </svg>
  )
}

const LOOK_OPTIONS: { id: LookPreference; label: string }[] = [
  { id: 'system', label: 'Auto' },
  { id: 'light', label: 'Daylight' },
  { id: 'dark', label: 'Dusk' },
]

export function HarborHome() {
  const rev = useNewTabRev()
  const [now, setNow] = createSignal(new Date())
  const [themeMenuOpen, setThemeMenuOpen] = createSignal(false)

  const view = () => { rev(); return newTabStore.getView() }
  const use24h = () => { rev(); return newTabStore.getUse24h() }
  const particles = () => { rev(); return newTabStore.getParticles() }
  const paletteId = () => { rev(); return newTabStore.getPalette() }
  const soundId = () => { rev(); return newTabStore.getSound() }
  const ambientOn = () => { rev(); return newTabStore.isAmbientOn() }
  const timerStatus = () => { rev(); return newTabStore.timerStatus() }

  const activePalette = createMemo(
    () => NATURAL_PALETTES.find(p => p.id === paletteId()) ?? NATURAL_PALETTES[0],
  )
  const activeSoundLabel = createMemo(
    () => SOUND_OPTIONS.find(s => s.id === soundId())?.label ?? 'Soft Rain',
  )
  const lookPref = (): LookPreference => {
    const raw = state.prefs?.look
    return raw === 'light' || raw === 'dark' ? raw : 'system'
  }
  const isDark = () => state.look === 'dark'
  const defaultWall = () => themePrefs(state.prefs).theme === 'off'

  let overview!: HTMLDivElement
  let themeBtnRef!: HTMLButtonElement
  let popoverRef: HTMLDivElement | undefined

  const closeThemeMenu = (restoreFocus = false) => {
    if (!themeMenuOpen()) return
    setThemeMenuOpen(false)
    if (restoreFocus) queueMicrotask(() => themeBtnRef?.focus())
  }

  onMount(() => {
    const interval = setInterval(() => setNow(new Date()), 15_000)
    const onPointerDown = (e: PointerEvent) => {
      if (!themeMenuOpen()) return
      const target = e.target as Node | null
      if (target && (popoverRef?.contains(target) || themeBtnRef?.contains(target))) return
      closeThemeMenu(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && themeMenuOpen()) {
        e.stopPropagation()
        closeThemeMenu(true)
      }
    }
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    onCleanup(() => {
      clearInterval(interval)
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    })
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

  const greeting = createMemo(() => getGreeting(now().getHours()))

  const togglePolarity = () => {
    const next: LookPreference = isDark() ? 'light' : 'dark'
    void cmd({ do: 'prefs.set', key: 'look', value: next })
  }

  return (
    <div
      class="canopy-stage harbor-stage"
      data-palette={paletteId()}
      data-custom-wall={!defaultWall() ? 'true' : 'false'}
      data-grid={particles() ? 'on' : 'off'}
    >
      <Show when={!defaultWall()}>
        <div class="harbor-wall-scrim" aria-hidden="true" />
      </Show>

      <header class="harbor-top harbor-rail">
        <div class="harbor-rail-group harbor-theme-anchor">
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

          <button
            ref={themeBtnRef}
            type="button"
            class="harbor-chip harbor-theme-trigger"
            aria-haspopup="dialog"
            aria-expanded={themeMenuOpen()}
            onClick={() => setThemeMenuOpen(v => !v)}
          >
            <span class="harbor-theme-dot" aria-hidden="true" />
            <span>{activePalette().name}</span>
            <HarborIcon name="sliders" />
          </button>

          <Show when={themeMenuOpen()}>
            <div
              ref={popoverRef}
              class="harbor-theme-popover"
              role="dialog"
              aria-label="Natural theme and preferences"
            >
              <div class="harbor-popover-head">
                <span class="harbor-popover-title">Natural theme</span>
                <span class="harbor-popover-mode">{isDark() ? 'Dusk' : 'Daylight'}</span>
              </div>

              <div class="harbor-palette-grid" role="group" aria-label="Color theme">
                <For each={NATURAL_PALETTES}>{pal => {
                  const swatch = () => (isDark() ? pal.dark : pal.light)
                  const selected = () => paletteId() === pal.id
                  return (
                    <button
                      type="button"
                      class="harbor-palette-card"
                      aria-pressed={selected()}
                      onClick={() => newTabStore.setPalette(pal.id)}
                    >
                      <span class="harbor-palette-dots" aria-hidden="true">
                        <span class="harbor-swatch-circle" style={{ background: swatch().ground }} />
                        <span class="harbor-swatch-circle" style={{ background: swatch().accent }} />
                      </span>
                      <span class="harbor-palette-name">{pal.shortName}</span>
                      <Show when={selected()}>
                        <span class="harbor-palette-check" aria-hidden="true"><HarborIcon name="check" /></span>
                      </Show>
                    </button>
                  )
                }}</For>
              </div>

              <div class="harbor-popover-section">
                <span class="harbor-popover-label">Appearance</span>
                <div class="harbor-segmented" role="group" aria-label="Appearance mode">
                  <For each={LOOK_OPTIONS}>{opt => (
                    <button
                      type="button"
                      aria-pressed={lookPref() === opt.id}
                      onClick={() => void cmd({ do: 'prefs.set', key: 'look', value: opt.id })}
                    >{opt.label}</button>
                  )}</For>
                </div>
              </div>

              <div class="harbor-popover-section">
                <span class="harbor-popover-label">Ambient sound</span>
                <div class="harbor-sound-grid" role="group" aria-label="Ambient soundscape">
                  <button
                    type="button"
                    aria-pressed={!ambientOn()}
                    onClick={() => { if (ambientOn()) newTabStore.toggleAmbient() }}
                  >Off</button>
                  <For each={SOUND_OPTIONS}>{opt => (
                    <button
                      type="button"
                      aria-pressed={ambientOn() && soundId() === opt.id}
                      onClick={() => {
                        newTabStore.setSound(opt.id)
                        if (!ambientOn()) newTabStore.toggleAmbient()
                      }}
                    >{opt.label}</button>
                  )}</For>
                </div>
              </div>

              <div class="harbor-popover-toggles">
                <button
                  type="button"
                  class="harbor-toggle-row"
                  role="switch"
                  aria-checked={particles()}
                  onClick={() => newTabStore.setParticles(!particles())}
                >
                  <span>Paper grid</span>
                  <span class="harbor-switch-track" aria-hidden="true"><span class="harbor-switch-thumb" /></span>
                </button>
                <button
                  type="button"
                  class="harbor-toggle-row"
                  role="switch"
                  aria-checked={use24h()}
                  onClick={() => newTabStore.setUse24h(!use24h())}
                >
                  <span>24-hour clock</span>
                  <span class="harbor-switch-track" aria-hidden="true"><span class="harbor-switch-thumb" /></span>
                </button>
              </div>
            </div>
          </Show>
        </div>

        <div class="harbor-rail-group">
          <button
            type="button"
            class="harbor-chip canopy-ambient-btn"
            aria-pressed={ambientOn()}
            onClick={() => newTabStore.toggleAmbient()}
          >
            <HarborIcon name="audio" />
            <span>{ambientOn() ? activeSoundLabel() : 'Sound off'}</span>
          </button>

          <button
            class="harbor-icon"
            type="button"
            title={isDark() ? 'Switch to Daylight' : 'Switch to Dusk'}
            aria-label={isDark() ? 'Switch to Daylight appearance' : 'Switch to Dusk appearance'}
            onClick={togglePolarity}
          >
            <HarborIcon name={isDark() ? 'sun' : 'moon'} />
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

      <main class="harbor-workspace">
        <div ref={overview} class="harbor-center harbor-overview" hidden={view() !== 'overview'}>
          <header class="harbor-greeting harbor-header">
            <div class="harbor-greeting-col">
              <h1>{greeting()}</h1>
              <p class="canopy-date">{dateFormat.format(now())}</p>
            </div>
            <div class="harbor-clock-group">
              <time class="canopy-clock" dateTime={now().toISOString()}>{formattedTime()}</time>
              <button
                type="button"
                class="harbor-clock-format"
                aria-pressed={use24h()}
                aria-label={use24h() ? 'Switch to 12-hour clock' : 'Switch to 24-hour clock'}
                title="Toggle 12h / 24h clock"
                onClick={() => newTabStore.setUse24h(!use24h())}
              >
                {use24h() ? '24H' : '12H'}
              </button>
            </div>
          </header>

          <div class="harbor-field-frame">
            <Field place="page" home />
          </div>

          <HomeGrid flow />

          <Show when={!state.field.text}>
            <div class="harbor-hints" aria-hidden="true">
              <span><kbd>Ctrl+T</kbd> New tab</span>
              <span><kbd>Ctrl+K</kbd> Quick jump</span>
              <span><kbd>Ctrl+S</kbd> Toggle sidebar</span>
            </div>
          </Show>
        </div>

        <HarborTimer
          visible={view() === 'focus'}
          resetIcon={<HarborIcon name="reset" />}
        />
      </main>

      <footer class="harbor-footer harbor-deck">
        <div class="canopy-footer-left">
          <button
            type="button"
            class="harbor-timer-status"
            onClick={() => newTabStore.setView('focus')}
            title="Open Focus timer"
          >
            <span class="harbor-timer-digits">{timerStatus().digits}</span>
            <span class="harbor-timer-state">{timerStatus().running ? 'Focusing' : 'Focus ready'}</span>
          </button>
        </div>

        <nav class="harbor-dock" aria-label="New tab tools">
          <button type="button" aria-pressed={view() === 'overview'} onClick={() => newTabStore.setView('overview')}>
            <HarborIcon name="overview" />
            <span>Overview</span>
          </button>
          <button type="button" aria-pressed={view() === 'focus'} onClick={() => newTabStore.setView('focus')}>
            <HarborIcon name="focus" />
            <span>Focus</span>
            <Show when={timerStatus().running}>
              <span class="canopy-dock-timer">{timerStatus().digits}</span>
            </Show>
          </button>
        </nav>

        <div class="harbor-footer-right">
          <button
            type="button"
            class="harbor-icon"
            title="Settings"
            aria-label="Open Settings"
            onClick={() => void cmd({ do: 'app.settings' })}
          >
            <HarborIcon name="settings" />
          </button>
        </div>
      </footer>
    </div>
  )
}
