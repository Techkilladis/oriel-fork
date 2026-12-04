import { createEffect, createSignal, on, onCleanup, onMount, Show } from 'solid-js'
import { cmd, state } from '../lib/store'
import { Field } from '../field/Field'
import { themePrefs } from './model'
import { HarborTimer } from './HarborTimer'
import './harbor.css'

const looks = ['Dusk', 'Mist', 'Night'] as const
type Look = typeof looks[number]
const appearanceKey = 'harbor.appearance'
const readLook = (): Look => {
  try { return looks.find(look => look === localStorage.getItem(appearanceKey)) ?? 'Dusk' } catch { return 'Dusk' }
}
const dateFormat = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' })

const paths = {
  overview: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19m0-14-1.5 1.5m-11 11L5 19 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  focus: 'M9 2h6m-3 8v4l2 1m4-8 2-2 M19.5 13.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z',
  image: 'M4 18l5-5 3 3 4-5 4 5M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm6 5a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  panel: 'M8.5 4v16M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
  expand: 'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
  collapse: 'M4 9h5V4m11 5h-5V4M4 15h5v5m11-5h-5v5',
  reset: 'M4 10a8 8 0 1 1 1 7M4 5v5h5',
  bookmark: 'M6 4a1.5 1.5 0 0 1 1.5-1.5h9A1.5 1.5 0 0 1 18 4v16.5l-6-4-6 4V4Z',
}

export function HarborIcon(p: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d={paths[p.name]} /></svg>
}

export function HarborHome() {
  const [view, setView] = createSignal<'overview' | 'focus'>('overview')
  const [look, setLook] = createSignal<Look>(readLook())
  const [now, setNow] = createSignal(new Date())
  const defaultWall = () => themePrefs(state.prefs).theme === 'off'
  let overview!: HTMLDivElement
  let appearance!: HTMLButtonElement
  let menu!: HTMLDivElement

  onMount(() => {
    const interval = setInterval(() => setNow(new Date()), 30_000)
    onCleanup(() => clearInterval(interval))
  })

  // Ctrl+L and Ctrl+K go through the existing native field, even from Focus.
  createEffect(on(() => state.field.focus, () => {
    if (view() !== 'focus') return
    setView('overview')
    queueMicrotask(() => overview.querySelector('input')?.focus())
  }, { defer: true }))

  const greeting = () => {
    const hour = now().getHours()
    return hour < 12 ? 'Good morning.' : hour < 18 ? 'Good afternoon.' : 'Good evening.'
  }

  const selectLook = (choice: Look) => {
    setLook(choice)
    try { localStorage.setItem(appearanceKey, choice) } catch { /* Storage can be unavailable. */ }
    menu.hidePopover()
    appearance.focus()
  }

  return <>
    <Show when={defaultWall()}>
      <div class="harbor-wall" data-look={look().toLowerCase()} aria-hidden="true" />
    </Show>
    <div class="harbor-shade" aria-hidden="true" />
    <div class="harbor-top">
      <Show when={!state.prefs?.['sidebar.hides']}>
        <button class="harbor-icon" classList={{ 'harbor-flip': state.sidebar.layout === 'side' && state.sidebar.side === 'right' }} type="button"
          aria-label={state.sidebar.folded ? 'Show sidebar' : 'Hide sidebar'}
          title={state.sidebar.folded ? 'Show sidebar' : 'Hide sidebar'} onClick={() => void cmd({ do: 'sidebar.toggle' })}><HarborIcon name="panel" /></button>
      </Show>
      <Show when={view() === 'focus'}><span>Focus</span></Show>
      <button class="harbor-icon harbor-expand" type="button" title={state.fullScreen ? 'Exit full screen' : 'Full screen'} aria-label={state.fullScreen ? 'Exit full screen' : 'Enter full screen'}
        onClick={() => void cmd({ do: 'window.fullScreen', on: !state.fullScreen })}><HarborIcon name={state.fullScreen ? 'collapse' : 'expand'} /></button>
    </div>
    <div ref={overview} class="harbor-center harbor-overview" hidden={view() !== 'overview'}>
      <header class="harbor-greeting">
        <p>{dateFormat.format(now())}</p>
        <h1>{greeting()}</h1>
      </header>
      <Field place="page" home />
    </div>
    <HarborTimer visible={view() === 'focus'} resetIcon={<HarborIcon name="reset" />} />
    <footer class="harbor-footer">
      <Show when={defaultWall()}><div class="harbor-scene"><strong>Harbor dusk</strong><span>Pacific Northwest</span></div></Show>
      <nav class="harbor-dock" aria-label="New tab tools">
        <button type="button" aria-pressed={view() === 'overview'} onClick={() => setView('overview')}><HarborIcon name="overview" />Overview</button>
        <button type="button" aria-pressed={view() === 'focus'} onClick={() => setView('focus')}><HarborIcon name="focus" />Focus</button>
        <button type="button" aria-pressed={!!state.data?.popover} aria-haspopup="dialog" onClick={e => {
          const r = e.currentTarget.getBoundingClientRect()
          void cmd({ do: 'bookmark.popover', anchor: { x: r.x, y: r.y, width: r.width, height: r.height }, above: true })
        }}><HarborIcon name="bookmark" />Bookmarks</button>
      </nav>
      <Show when={defaultWall()}>
        <button ref={appearance} class="harbor-icon harbor-appearance" type="button" popovertarget="harbor-looks" aria-label="Wallpaper appearance" title="Wallpaper appearance"><HarborIcon name="image" /></button>
        <div ref={menu} class="harbor-looks" id="harbor-looks" popover="auto" role="group" aria-label="Wallpaper appearance">
          {looks.map(choice => <button type="button" aria-pressed={look() === choice} onClick={() => selectLook(choice)}>{choice}</button>)}
        </div>
      </Show>
    </footer>
  </>
}
