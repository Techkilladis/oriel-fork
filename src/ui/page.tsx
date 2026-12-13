// Oriel's own pages in a tab (oriel://settings, oriel://history...): one
// bundle; the page to draw is the host of the address. Each module registers
// its pages with registerPage in its src/ui/<module>/register.tsx.
// Owned by the orchestrator.

import { render } from 'solid-js/web'
import { Show } from 'solid-js'
import { Dynamic } from 'solid-js/web'
import '@fontsource-variable/inter'
import '@fontsource/roboto-mono/400.css'
import '@fontsource/roboto-mono/500.css'
import '../shared/tokens.css'
import './app.css'
import './lib/plates.css'
import { pageFor } from './lib/registry'
import { resolveLook, syncRootTheme } from './lib/theme'

import.meta.glob('./*/register.{ts,tsx}', { eager: true })

const name = location.protocol === 'oriel:' ? location.host : new URLSearchParams(location.search).get('page') ?? ''
document.documentElement.dataset.root = 'page'

const dark = matchMedia('(prefers-color-scheme: dark)')
const initial = (window as unknown as { oriel?: { theme?: { look?: string; palette?: string }; on?: (l: (u: { kind: string; value: unknown }) => void) => () => void } }).oriel
let lookPref: unknown = initial?.theme?.look ?? 'system'
let palettePref: unknown = initial?.theme?.palette ?? 'obsidian'
const sync = () => syncRootTheme(resolveLook(lookPref, dark.matches), palettePref)

sync()
dark.addEventListener('change', sync)
window.oriel?.on(u => {
  if (u?.kind === 'theme' && u.value && typeof u.value === 'object') {
    const t = u.value as { look?: unknown; palette?: unknown }
    if ('look' in t) lookPref = t.look
    if ('palette' in t) palettePref = t.palette
    sync()
  } else if (u?.kind === 'prefs' && u.value && typeof u.value === 'object') {
    const p = u.value as Record<string, unknown>
    if ('look' in p) lookPref = p.look
    if ('canopy.palette' in p) palettePref = p['canopy.palette']
    sync()
  }
})

render(() => (
  <Show when={pageFor(name)} fallback={<p style={{ padding: '44px 22px' }}>This page doesn't exist.</p>}>
    {c => <Dynamic component={c()} />}
  </Show>
), document.getElementById('root')!)
