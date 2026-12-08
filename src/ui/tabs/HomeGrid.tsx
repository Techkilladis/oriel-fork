// A blank tab's grid (HomeGrid.swift; Settings › Tabs › Show the Home
// bookmarks on a new tab): up to 16 direct site links from the Home folder
// (or top-level bookmarks when Home is empty), four to a row, each a tile
// with its 32px monochrome 1.5px-stroke SVG box, saved title, and host.

import { createSignal, For, onCleanup, onMount, Show } from 'solid-js'
import { state, cmd, activeTab } from '../lib/store'

function siteHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, '')
  } catch {
    return url
  }
}

const SITE_ICON_PATHS: { match: RegExp; d: string }[] = [
  { match: /github\.com|gitlab\.com|bitbucket\.org/i, d: 'M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.4 5.4 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65S8.93 17.38 9 18v4' },
  { match: /mail\.|fastmail|gmail|outlook|proton/i, d: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm18 3-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7' },
  { match: /docs|mdn|mozilla|wiki|solidjs|react|typescript|devdocs/i, d: 'M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2V3Zm20 0h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7V3Z' },
  { match: /localhost|127\.0\.0\.1|vercel|netlify|linear|jira/i, d: 'm8 9 3 3-3 3m5 0h3M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z' },
  { match: /notion|obsidian|notes/i, d: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6Zm0 0v6h6M8 13h8M8 17h5' },
  { match: /figma|openpencil|dribbble|design/i, d: 'm12 19 7-7 3 3-7 7-3-3Zm6-6-1.5-7.5L2 2l3.5 14.5L13 18l5-5ZM2 2l7.586 7.586' },
  { match: /duckduckgo|kagi|google|search|bing/i, d: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm10 17-4.35-4.35' },
]

const DEFAULT_SITE_PATH = 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM2 12h20M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20Z'

function iconPathFor(title: string, url: string): string {
  const haystack = `${title} ${url}`
  for (const entry of SITE_ICON_PATHS) {
    if (entry.match.test(haystack)) return entry.d
  }
  return DEFAULT_SITE_PATH
}

function TileIcon(p: { title: string; url: string }) {
  return (
    <span class="home-tile-icon" aria-hidden="true">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
        <path d={iconPathFor(p.title, p.url)} />
      </svg>
    </span>
  )
}

export function HomeGrid(p: { flow?: boolean }) {
  const sites = () => state.homeSites ?? []
  const gridEnabled = () => state.prefs?.['home.grid'] !== false
  const [menuId, setMenuId] = createSignal<string | null>(null)
  let gridEl: HTMLDivElement | undefined

  const closeMenu = (restoreFocus = false) => {
    const id = menuId()
    setMenuId(null)
    if (restoreFocus && id && gridEl) {
      queueMicrotask(() => {
        gridEl?.querySelector<HTMLButtonElement>(`.home-tile-more[data-site-id="${CSS.escape(id)}"]`)?.focus()
      })
    }
  }

  const openMenu = (id: string) => {
    setMenuId(id)
    queueMicrotask(() => {
      gridEl?.querySelector<HTMLButtonElement>('.home-tile-menu [role="menuitem"]')?.focus()
    })
  }

  const onMenuKeyDown = (e: KeyboardEvent) => {
    const menu = e.currentTarget as HTMLElement
    const items = Array.from(menu.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'))
    if (!items.length) return
    const idx = items.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      items[(idx + 1) % items.length].focus()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      items[(idx - 1 + items.length) % items.length].focus()
    } else if (e.key === 'Home') {
      e.preventDefault()
      items[0].focus()
    } else if (e.key === 'End') {
      e.preventDefault()
      items[items.length - 1].focus()
    } else if (e.key === 'Tab') {
      closeMenu(false)
    }
  }

  onMount(() => {
    const close = () => closeMenu(false)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && menuId() !== null) {
        e.stopPropagation()
        closeMenu(true)
      }
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', onKey)
    onCleanup(() => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', onKey)
    })
  })

  const openSite = (url: string, newTab: boolean) => {
    setMenuId(null)
    if (newTab) {
      void cmd({ do: 'bookmark.pick', url, newTab: true })
      return
    }
    const t = activeTab()
    void cmd({ do: 'tab.go', id: t?.id, input: url })
  }

  return (
    <Show when={gridEnabled() && !state.field.text}>
      <Show
        when={sites().length > 0}
        fallback={
          <Show when={p.flow}>
            <div class="home-empty" data-home-empty>
              <p class="home-empty-title">No Home bookmarks yet</p>
              <p class="home-empty-detail">Save a site with Ctrl+D or add bookmarks to your Home folder for one-click access.</p>
            </div>
          </Show>
        }
      >
        <div ref={gridEl} class="home-grid" classList={{ 'home-grid-flow': !!p.flow }} data-home-grid>
          <For each={sites()}>
            {s => (
              <div class="home-tile-wrap">
                <button
                  type="button"
                  class="home-tile"
                  title={`${s.title}\n${s.url}`}
                  onClick={e => openSite(s.url, e.ctrlKey || e.metaKey || e.shiftKey)}
                  onAuxClick={e => { if (e.button === 1) { e.preventDefault(); openSite(s.url, true) } }}
                  onContextMenu={e => { e.preventDefault(); e.stopPropagation(); if (menuId() === s.id) closeMenu(false); else openMenu(s.id) }}
                >
                  <TileIcon title={s.title} url={s.url} />
                  <span class="home-tile-meta">
                    <span class="home-tile-title">{s.title || s.url}</span>
                    <span class="home-tile-host">{siteHost(s.url)}</span>
                  </span>
                </button>
                <button
                  type="button"
                  class="home-tile-more"
                  data-site-id={s.id}
                  aria-label={`Actions for ${s.title || s.url}`}
                  aria-haspopup="menu"
                  aria-expanded={menuId() === s.id}
                  title="Bookmark actions"
                  onPointerDown={e => e.stopPropagation()}
                  onClick={e => { e.stopPropagation(); if (menuId() === s.id) closeMenu(false); else openMenu(s.id) }}
                >
                  <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true">
                    <circle cx="3" cy="8" r="1.25" />
                    <circle cx="8" cy="8" r="1.25" />
                    <circle cx="13" cy="8" r="1.25" />
                  </svg>
                </button>
                <Show when={menuId() === s.id}>
                  <div class="home-tile-menu" role="menu" onKeyDown={onMenuKeyDown} onPointerDown={e => e.stopPropagation()}>
                    <button type="button" role="menuitem" onClick={() => openSite(s.url, true)}>Open in new tab</button>
                    <button type="button" role="menuitem" class="danger" onClick={() => { closeMenu(false); void cmd({ do: 'bookmark.remove', id: s.id }) }}>Remove bookmark</button>
                  </div>
                </Show>
              </div>
            )}
          </For>
        </div>
      </Show>
    </Show>
  )
}
