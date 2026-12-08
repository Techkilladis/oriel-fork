// A blank tab's grid (HomeGrid.swift; Settings › Tabs › Show the Home
// bookmarks on a new tab): up to 16 direct site links from the Home folder
// (or top-level bookmarks when Home is empty), four to a row, each a tile
// with its favicon/monogram, saved title, and host. Nothing while typing.

import { createSignal, For, onCleanup, onMount, Show } from 'solid-js'
import { state, cmd, activeTab } from '../lib/store'

function siteLetter(title: string, url: string): string {
  const t = title.trim()
  if (t) return t[0].toUpperCase()
  try {
    const host = new URL(url).hostname.replace(/^www\./i, '')
    if (host) return host[0].toUpperCase()
  } catch { /* ignore invalid URL */ }
  return '•'
}

function siteHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, '')
  } catch {
    return url
  }
}

function TileIcon(p: { title: string; url: string; favicon?: string }) {
  const [broken, setBroken] = createSignal(false)
  const letter = () => siteLetter(p.title, p.url)
  return (
    <span class="home-tile-icon" aria-hidden="true">
      <Show when={p.favicon && !broken()} fallback={<span class="home-tile-letter">{letter()}</span>}>
        <img src={p.favicon} alt="" width={16} height={16} draggable={false} onError={() => setBroken(true)} />
      </Show>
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
                  <TileIcon title={s.title} url={s.url} favicon={s.favicon} />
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
