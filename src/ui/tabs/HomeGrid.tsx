// A blank tab's grid (HomeGrid.swift; Settings › Tabs › Show the Home
// bookmarks on a new tab): up to 18 direct site links from the Home folder
// (or top-level bookmarks when Home is empty), six to a row, each a launcher
// tile: a plate with the site's one-colour brand mark (or its first letter)
// and its short name under it (src/shared/sites.ts), the address on hover.
// A dashed + tile after them opens the bookmarks popover to add one.

import { createSignal, For, onCleanup, onMount, Show } from 'solid-js'
import { state, cmd, activeTab } from '../lib/store'
import { HOME_TILES_MAX, brandFor, siteIdentity } from '../../shared/sites'
import { SITE_GLYPHS } from '../../shared/siteIcons'

function TilePlate(p: { url: string; title: string; named?: boolean }) {
  const id = () => siteIdentity(p.url, p.title, p.named)
  const glyph = () => { const k = id().glyph; return k ? SITE_GLYPHS[k] : null }
  const brand = () => { const g = glyph(); return g ? brandFor(g.hex) : {} }
  return (
    <span class="home-tile-plate" aria-hidden="true"
      style={{ '--brand-light': brand().light, '--brand-dark': brand().dark }}>
      <Show when={glyph()} fallback={<span class="home-tile-letter">{id().letter}</span>}>
        {g => (
          <svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor">
            <path d={g().d} fill-rule={'evenodd' in g() ? 'evenodd' : undefined} />
          </svg>
        )}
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

  const addSite = (e: MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
    void cmd({ do: 'bookmark.popover', anchor: { x: r.x, y: r.y, width: r.width, height: r.height } })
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
            {s => {
              const name = () => siteIdentity(s.url, s.title, s.named).name
              return (
                <div class="home-tile-wrap">
                  <button
                    type="button"
                    class="home-tile"
                    title={`${name()}\n${s.url}`}
                    onClick={e => openSite(s.url, e.ctrlKey || e.metaKey || e.shiftKey)}
                    onAuxClick={e => { if (e.button === 1) { e.preventDefault(); openSite(s.url, true) } }}
                    onContextMenu={e => { e.preventDefault(); e.stopPropagation(); if (menuId() === s.id) closeMenu(false); else openMenu(s.id) }}
                  >
                    <TilePlate url={s.url} title={s.title} named={s.named} />
                    <span class="home-tile-title">{name()}</span>
                  </button>
                  <button
                    type="button"
                    class="home-tile-more"
                    data-site-id={s.id}
                    aria-label={`Actions for ${name()}`}
                    aria-haspopup="menu"
                    aria-expanded={menuId() === s.id}
                    title="Bookmark actions"
                    onPointerDown={e => e.stopPropagation()}
                    onClick={e => { e.stopPropagation(); if (menuId() === s.id) closeMenu(false); else openMenu(s.id) }}
                  >
                    <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true">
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
              )
            }}
          </For>
          <Show when={sites().length < HOME_TILES_MAX}>
            <div class="home-tile-wrap">
              <button type="button" class="home-tile home-tile-add" title="Add a bookmark" onClick={addSite}>
                <span class="home-tile-plate" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </span>
                <span class="home-tile-title">Add</span>
              </button>
            </div>
          </Show>
        </div>
      </Show>
    </Show>
  )
}
