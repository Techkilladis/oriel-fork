// oriel://history: everywhere you have been (Recall.swift HistoryPanel,
// studio/05 §3.5): a search, the pages by day (Today, Yesterday, 27 September),
// each with its time and a Remove, the count, and Clear… for the history.
// Cookies and the cache are cleared from Settings (the privacy module's).
//
// Talks to the main process through the bridge Oriel's own pages get
// (src/preload/page/internal.ts, the settings module's): `window.oriel.cmd`.

import { createResource, createSignal, For, onCleanup, onMount, Show } from 'solid-js'
import type { Command } from '../../shared/commands'

interface Page { url: string; title: string; address: string; count: number; last: number; favicon?: string }

const bridge = () => (window as unknown as { oriel?: { cmd(c: Command): Promise<unknown> } }).oriel
const cmd = (c: Command) => bridge()?.cmd(c) ?? Promise.resolve(null)

const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
const plain = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' })

export function dayOf(ms: number, now = new Date()): string {
  const d = new Date(ms)
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  if (ms >= start) return 'Today'
  if (ms >= start - 86_400_000) return 'Yesterday'
  return plain.format(d)
}

export function HistoryPage() {
  const [hunt, setHunt] = createSignal('')
  const [query, setQuery] = createSignal('')
  const [loaded, setLoaded] = createSignal(false)
  const [clearing, setClearing] = createSignal(false)
  let huntEl: HTMLInputElement | undefined
  let debounceTimer: ReturnType<typeof setTimeout> | undefined

  const onSearchInput = (value: string) => {
    setHunt(value)
    clearTimeout(debounceTimer)
    if (!value) { setQuery(''); return }
    debounceTimer = setTimeout(() => setQuery(value), 80)
  }

  onMount(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return
      e.preventDefault()
      huntEl?.focus()
      huntEl?.select()
    }
    window.addEventListener('keydown', onKey)
    onCleanup(() => {
      clearTimeout(debounceTimer)
      window.removeEventListener('keydown', onKey)
    })
  })

  const [list, { refetch }] = createResource(query, async q => {
    const res = (await cmd({ do: 'history.list', query: q } as Command)) as { total: number; pages: Page[] } | null
    setLoaded(true)
    return res
  })
  const days = () => {
    const out: { day: string; pages: Page[] }[] = []
    for (const p of list()?.pages ?? []) {
      const day = dayOf(p.last)
      if (out[out.length - 1]?.day !== day) out.push({ day, pages: [] })
      out[out.length - 1].pages.push(p)
    }
    return out
  }
  const total = () => list()?.total ?? 0
  return (
    <div class="inner-page">
      <header class="inner-header">
        <div class="inner-header-left">
          <h1>History</h1>
          <span class="count-chip">{total() === 1 ? '1 visit' : `${total().toLocaleString('en-US')} visits`}</span>
        </div>
        <button
          type="button"
          class="btn btn-danger-outline"
          disabled={!total()}
          onClick={() => setClearing(c => !c)}
        >
          {clearing() ? 'Cancel' : 'Clear history…'}
        </button>
      </header>
      <div class="inner-scroll">
        <div class="col-704">
          <search>
            <div class="compact-search">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style={{ color: 'var(--secondary)' }} aria-hidden="true">
                <circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" />
              </svg>
              <input
                ref={huntEl}
                type="search"
                placeholder="Search history"
                aria-label="Search history"
                autofocus
                value={hunt()}
                onInput={e => onSearchInput(e.currentTarget.value)}
                onKeyDown={e => {
                  if (e.key !== 'Escape') return
                  if (hunt()) { e.preventDefault(); onSearchInput('') }
                  else e.currentTarget.blur()
                }}
              />
              <span class="keycap">/</span>
            </div>
          </search>
          <Show when={clearing()}>
            <div class="surface-card hp-confirm" role="alertdialog" aria-label="Confirm clearing history">
              <div class="hp-confirm-row">
                <div class="row-copy">
                  <span class="row-title">Clear all browsing history?</span>
                  <span class="row-detail">Removes visited pages. Cookies and site data stay in Settings › Privacy</span>
                </div>
                <div class="hp-confirm-actions">
                  <button type="button" class="btn" onClick={() => setClearing(false)}>Cancel</button>
                  <button type="button" class="btn btn-danger" onClick={async () => { await cmd({ do: 'history.clear' } as Command); setClearing(false); void refetch() }}>Clear all</button>
                </div>
              </div>
            </div>
          </Show>
          <Show when={days().length} fallback={<Show when={loaded()}><div class="surface-card hp-empty">{query() ? 'Nothing matches.' : 'Nothing yet.'}</div></Show>}>
            <For each={days()}>
              {group => (
                <section class="hp-day">
                  <div class="group-label">{group.day}</div>
                  <div class="surface-card">
                    <For each={group.pages}>
                      {p => (
                        <div class="card-row interactive hp-row">
                          <a class="hp-go" href={p.url}>
                            <span class="icon-box-32" aria-hidden="true">
                              <Show when={p.favicon} fallback={
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                                  <circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
                                </svg>
                              }>
                                <img class="hp-icon" src={p.favicon} alt="" />
                              </Show>
                            </span>
                            <span class="row-copy">
                              <span class="row-title">{p.title || p.address}</span>
                              <Show when={p.title}><span class="row-detail">{p.address}</span></Show>
                            </span>
                            <span class="hp-time">{time.format(new Date(p.last))}</span>
                          </a>
                          <button type="button" class="hp-remove" aria-label={`Remove ${p.title || p.address} from history`} onClick={async () => { await cmd({ do: 'history.forget', url: p.url } as Command); void refetch() }}>Remove</button>
                        </div>
                      )}
                    </For>
                  </div>
                </section>
              )}
            </For>
          </Show>
        </div>
      </div>
    </div>
  )
}
