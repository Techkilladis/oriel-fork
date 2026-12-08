import { createEffect, createMemo, createSignal, For, on, onCleanup, onMount, Show } from 'solid-js'
import { cmd, state } from '../lib/store'
import { Field } from '../field/Field'
import { HomeGrid } from '../tabs/HomeGrid'
import { HarborTimer } from './HarborTimer'
import {
  NATURAL_PALETTES,
  SCENE_VARIANTS,
  SCRIM_OPTIONS,
  type SceneVariant,
} from './newTabStore'
import { newTabStore, useNewTabRev } from './newTabInstance'
import sunlitStudyImg from './assets/sunlit-study.jpg'
import sunlitEveningImg from './assets/sunlit-evening.jpg'
import sunlitNightImg from './assets/sunlit-night.jpg'
import sunlitRainImg from './assets/sunlit-rain.jpg'
import './harbor.css'

const SCENE_IMAGES: Record<SceneVariant, string> = {
  daylight: sunlitStudyImg,
  evening: sunlitEveningImg,
  night: sunlitNightImg,
  rain: sunlitRainImg,
}

const dateFormat = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
})

const paths = {
  overview: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm4.2 5.8-2.4 6-6 2.4 2.4-6 6-2.4Z',
  focus: 'M10 2h4m-2 10 3-3m5 4a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
  panel: 'M8.5 4v16M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
  expand: 'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
  collapse: 'M4 9h5V4m11 5h-5V4M4 15h5v5m11-5h-5v5',
  reset: 'M4 10a8 8 0 1 1 1 7M4 5v5h5',
  play: 'M6 4l14 8-14 8V4Z',
  sun: 'M12 3v2m0 14v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M3 12h2m14 0h2M4.9 19.1l1.4-1.4m11.4-11.4 1.4-1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  moon: 'M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z',
  sliders: 'M4 7h6m4 0h6M10 5v4M4 17h10m4 0h2M14 15v4M4 12h2m4 0h10M6 10v4',
  settings: 'M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Zm7.4-2.1-.1-2.2 1.8-1.4-1.8-3.1-2.1.7a7.2 7.2 0 0 0-1.9-1.1L14.8 3h-3.6l-.5 2.1a7.2 7.2 0 0 0-1.9 1.1l-2.1-.7-1.8 3.1 1.8 1.4a7 7 0 0 0 0 2.2l-1.8 1.4 1.8 3.1 2.1-.7c.6.5 1.2.8 1.9 1.1l.5 2.1h3.6l.5-2.1c.7-.3 1.3-.6 1.9-1.1l2.1.7 1.8-3.1-1.9-1.5Z',
}

export function HarborIcon(p: { name: keyof typeof paths }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
      <path d={paths[p.name]} />
    </svg>
  )
}

export function HarborHome() {
  const rev = useNewTabRev()
  const [now, setNow] = createSignal(new Date())
  const [themeMenuOpen, setThemeMenuOpen] = createSignal(false)
  const [mounting, setMounting] = createSignal(true)

  const view = () => { rev(); return newTabStore.getView() }
  const use24h = () => { rev(); return newTabStore.getUse24h() }
  const showFocusAnchor = () => { rev(); return newTabStore.getShowFocusAnchor() }
  const paletteId = () => { rev(); return newTabStore.getPalette() }
  const scenePref = () => { rev(); return newTabStore.getScene() }
  const scrim = () => { rev(); return newTabStore.getScrim() }
  const intention = () => { rev(); return newTabStore.getIntention() }
  const timerStatus = () => { rev(); return newTabStore.timerStatus() }

  const isDark = () => state.look === 'dark'
  const effectiveScene = createMemo<SceneVariant>(() => {
    const s = scenePref()
    if (isDark()) return 'night'
    return s === 'night' ? 'daylight' : s
  })
  const activeScene = createMemo(
    () => SCENE_VARIANTS.find(s => s.id === effectiveScene()) ?? SCENE_VARIANTS[0],
  )
  const activePalette = createMemo(
    () => NATURAL_PALETTES.find(p => p.id === paletteId()) ?? NATURAL_PALETTES[0],
  )
  const scrimIndex = createMemo(() => {
    const idx = SCRIM_OPTIONS.findIndex(o => o.id === scrim())
    return idx >= 0 ? idx : 1
  })

  // Dual-layer backdrop crossfade state
  const [activeLayer, setActiveLayer] = createSignal<'a' | 'b'>('a')
  const [layerAImg, setLayerAImg] = createSignal(SCENE_IMAGES[effectiveScene()])
  const [layerBImg, setLayerBImg] = createSignal(SCENE_IMAGES[effectiveScene()])

  createEffect(() => {
    const nextImg = SCENE_IMAGES[effectiveScene()]
    const curImg = activeLayer() === 'a' ? layerAImg() : layerBImg()
    if (nextImg === curImg) return
    if (activeLayer() === 'a') {
      setLayerBImg(nextImg)
      setActiveLayer('b')
    } else {
      setLayerAImg(nextImg)
      setActiveLayer('a')
    }
  })

  createEffect(() => {
    const v = effectiveScene()
    const s = scrim()
    document.documentElement.dataset.variant = v
    document.documentElement.dataset.scrim = s
  })

  onCleanup(() => {
    delete document.documentElement.dataset.variant
    delete document.documentElement.dataset.scrim
  })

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
    const mountTimer = setTimeout(() => setMounting(false), 400)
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
      clearTimeout(mountTimer)
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    })
  })

  // Ctrl+L and Ctrl+K go through the existing native field, even from Focus.
  createEffect(on(() => state.field.focus, () => {
    if (view() !== 'focus') return
    newTabStore.setView('overview')
    queueMicrotask(() => overview.querySelector<HTMLInputElement>('.field input')?.focus())
  }, { defer: true }))

  const formattedTime = createMemo(() => {
    const d = now()
    if (use24h()) {
      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    }
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  })

  const selectScene = (variant: SceneVariant) => {
    newTabStore.setScene(variant)
    if (variant === 'night' && !isDark()) {
      void cmd({ do: 'prefs.set', key: 'look', value: 'dark' })
    } else if (variant !== 'night' && isDark()) {
      void cmd({ do: 'prefs.set', key: 'look', value: 'light' })
    }
  }

  const togglePolarity = () => {
    if (isDark()) {
      if (scenePref() === 'night') newTabStore.setScene('daylight')
      void cmd({ do: 'prefs.set', key: 'look', value: 'light' })
    } else {
      newTabStore.setScene('night')
      void cmd({ do: 'prefs.set', key: 'look', value: 'dark' })
    }
  }

  const beginFocus = () => {
    newTabStore.setView('focus')
    if (!newTabStore.timerStatus().running) newTabStore.toggleTimer()
  }

  return (
    <div
      class="canopy-stage harbor-stage"
      classList={{ 'focus-mode': view() === 'focus', 'is-mounting': mounting() }}
      data-palette={paletteId()}
      data-variant={effectiveScene()}
      data-scrim={scrim()}
    >
      <div
        class="harbor-scene-backdrop"
        classList={{ 'is-active': activeLayer() === 'a' }}
        style={{ 'background-image': `url("${layerAImg()}")` }}
        aria-hidden="true"
      />
      <div
        class="harbor-scene-backdrop"
        classList={{ 'is-active': activeLayer() === 'b' }}
        style={{ 'background-image': `url("${layerBImg()}")` }}
        aria-hidden="true"
      />
      <div class="harbor-scene-scrim" aria-hidden="true" />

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
            <span
              class="harbor-scene-thumb"
              style={{ 'background-image': `url("${SCENE_IMAGES[effectiveScene()]}")` }}
              aria-hidden="true"
            />
            <span>Sunlit Study · {activeScene().name}</span>
            <HarborIcon name="sliders" />
          </button>

          <div
            ref={popoverRef}
            class="harbor-theme-popover"
            role="dialog"
            aria-label="Sunlit Study atmosphere"
            data-open={themeMenuOpen() ? 'true' : 'false'}
            aria-hidden={!themeMenuOpen()}
            inert={!themeMenuOpen()}
          >
            <div class="harbor-popover-head">
              <span class="harbor-popover-title">Sunlit Study</span>
              <span class="harbor-popover-mode">{activeScene().name} · {activePalette().name}</span>
            </div>

            <div class="harbor-scene-grid" role="group" aria-label="Scene variation">
              <For each={SCENE_VARIANTS}>{variant => {
                const selected = () => effectiveScene() === variant.id
                return (
                  <button
                    type="button"
                    class="harbor-scene-card"
                    aria-pressed={selected()}
                    onClick={() => selectScene(variant.id)}
                  >
                    <span
                      class="harbor-scene-card-bg"
                      style={{ 'background-image': `url("${SCENE_IMAGES[variant.id]}")` }}
                      aria-hidden="true"
                    />
                    <span class="harbor-scene-card-scrim" aria-hidden="true" />
                    <span class="harbor-scene-card-title">{variant.name}</span>
                    <span class="harbor-scene-card-sub">{variant.subtitle}</span>
                  </button>
                )
              }}</For>
            </div>

            <div class="harbor-popover-section">
              <span class="harbor-popover-label">Backdrop calm</span>
              <div class="harbor-segmented" role="group" aria-label="Backdrop calm" data-index={scrimIndex()}>
                <span class="harbor-segmented-thumb" aria-hidden="true" />
                <For each={SCRIM_OPTIONS}>{opt => (
                  <button
                    type="button"
                    aria-pressed={scrim() === opt.id}
                    onClick={() => newTabStore.setScrim(opt.id)}
                  >{opt.label}</button>
                )}</For>
              </div>
            </div>

            <div class="harbor-popover-toggles">
              <button
                type="button"
                class="harbor-toggle-row"
                role="switch"
                aria-checked={showFocusAnchor()}
                onClick={() => newTabStore.setShowFocusAnchor(!showFocusAnchor())}
              >
                <span>Focus intention bar</span>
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
        </div>

        <div class="harbor-rail-group">
          <button
            class="harbor-icon"
            type="button"
            title={isDark() ? 'Switch to Daylight' : 'Switch to Night'}
            aria-label={isDark() ? 'Switch to Daylight appearance' : 'Switch to Night appearance'}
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
        <div
          ref={overview}
          class="harbor-view-layer"
          data-active={view() === 'overview' ? 'true' : 'false'}
          aria-hidden={view() !== 'overview'}
          inert={view() !== 'overview'}
        >
          <div class="harbor-center harbor-overview">
            <header class="harbor-greeting harbor-header stagger-1">
              <div class="harbor-greeting-col">
                <h1>{dateFormat.format(now())}</h1>
                <p class="canopy-date">Sunlit Study · {activeScene().name}</p>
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

            <Show when={showFocusAnchor()}>
              <div class="harbor-anchor-pill stagger-2">
                <div class="harbor-anchor-left">
                  <span class="harbor-anchor-dot" aria-hidden="true" />
                  <label class="harbor-anchor-label" for="harbor-anchor-input">Focus</label>
                  <input
                    id="harbor-anchor-input"
                    class="harbor-anchor-input"
                    type="text"
                    value={intention()}
                    placeholder="One task for this block"
                    onInput={e => newTabStore.setIntention(e.currentTarget.value)}
                  />
                </div>
                <button type="button" class="harbor-anchor-begin" onClick={beginFocus}>
                  <HarborIcon name="play" />
                  <span>Begin</span>
                </button>
              </div>
            </Show>

            <div class="harbor-field-frame stagger-3">
              <Field place="page" home />
            </div>

            <div class="harbor-grid-wrap stagger-4">
              <HomeGrid flow />
            </div>
          </div>
        </div>

        <div
          class="harbor-view-layer"
          data-active={view() === 'focus' ? 'true' : 'false'}
          aria-hidden={view() !== 'focus'}
          inert={view() !== 'focus'}
        >
          <HarborTimer
            visible={view() === 'focus'}
            resetIcon={<HarborIcon name="reset" />}
          />
        </div>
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

        <nav class="harbor-dock" data-view={view()} aria-label="New tab tools">
          <span class="harbor-dock-indicator" aria-hidden="true" />
          <button type="button" aria-pressed={view() === 'overview'} onClick={() => newTabStore.setView('overview')}>
            <HarborIcon name="overview" />
            <span>Overview</span>
          </button>
          <button type="button" aria-pressed={view() === 'focus'} onClick={() => newTabStore.setView('focus')}>
            <HarborIcon name="focus" />
            <span>Focus</span>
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
