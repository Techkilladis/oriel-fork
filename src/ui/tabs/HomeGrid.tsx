// A blank tab's grid (HomeGrid.swift; Settings › Tabs › Show the Home
// bookmarks on a new tab): up to 16 direct site links from the Home folder
// (or top-level bookmarks when Home is empty), four to a row, each a tile
// with its favicon/monogram and saved title, hung just under the field.
// Nothing while something is typed.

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

export function HomeGrid() {
  const sites = () => state.homeSites ?? []
  const [menuId, setMenuId] = createSignal<string | null>(null)

  onMount(() => {
    const close = () => setMenuId(null)
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', e => { if (e.key === 'Escape') close() })
    onCleanup(() => window.removeEventListener('pointerdown', close))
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
    <Show when={sites().length && !state.field.text}>
      <div class="home-grid" data-home-grid>
        <For each={sites()}>
          {s => (
            <div class="home-tile-wrap">
              <button
                type="button"
                class="home-tile"
                title={`${s.title}\n${s.url}`}
                onClick={e => openSite(s.url, e.ctrlKey || e.metaKey || e.shiftKey)}
                onAuxClick={e => { if (e.button === 1) { e.preventDefault(); openSite(s.url, true) } }}
                onContextMenu={e => { e.preventDefault(); e.stopPropagation(); setMenuId(menuId() === s.id ? null : s.id) }}
              >
                <TileIcon title={s.title} url={s.url} favicon={s.favicon} />
                <span class="home-tile-title">{s.title || s.url}</span>
              </button>
              <button
                type="button"
                class="home-tile-more"
                aria-label={`Actions for ${s.title || s.url}`}
                title="Bookmark actions"
                onPointerDown={e => e.stopPropagation()}
                onClick={e => { e.stopPropagation(); setMenuId(menuId() === s.id ? null : s.id) }}
              >⋯</button>
              <Show when={menuId() === s.id}>
                <div class="home-tile-menu" role="menu" onPointerDown={e => e.stopPropagation()}>
                  <button type="button" role="menuitem" onClick={() => openSite(s.url, true)}>Open in new tab</button>
                  <button type="button" role="menuitem" class="danger" onClick={() => { setMenuId(null); void cmd({ do: 'bookmark.remove', id: s.id }) }}>Remove bookmark</button>
                </div>
              </Show>
            </div>
          )}
        </For>
      </div>
    </Show>
  )
}
