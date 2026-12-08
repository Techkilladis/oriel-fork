// History › Archived Tabs… (oriel://archive, Archive.swift ArchivePanel,
// studio/01 §9.36): the tabs Oriel closed by itself, newest first, by day,
// with a search; a click opens one again in the space on screen.

import { createResource, createSignal, For, Show, onCleanup, onMount } from 'solid-js'
import type { Command } from '../../shared/commands'

interface Archived { id: string; url: string; title: string; closed: string }

type Bridge = { cmd(c: Command): Promise<unknown>; on(f: (u: { kind: string; value: unknown }) => void): () => void }
const bridge = () => (window as unknown as { oriel?: Bridge }).oriel
const cmd = (c: Command) => bridge()?.cmd(c) ?? Promise.resolve(null)

const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
const plain = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' })
function dayOf(ms: number, now = new Date()): string {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  if (ms >= start) return 'Today'
  if (ms >= start - 86_400_000) return 'Yesterday'
  return plain.format(new Date(ms))
}
const bare = (url: string) => { try { const u = new URL(url); return u.host.replace(/^www\./, '') + (u.pathname === '/' ? '' : u.pathname) } catch { return url } }

export function ArchivePage() {
  const [hunt, setHunt] = createSignal('')
  const [clearing, setClearing] = createSignal(false)
  let huntEl: HTMLInputElement | undefined
  const [list, { refetch }] = createResource(hunt, async q => ((await cmd({ do: 'archive.list', query: q })) as { tabs: Archived[] } | null)?.tabs ?? [])
  const off = bridge()?.on(u => { if (u.kind === 'archive') void refetch() })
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
    onCleanup(() => window.removeEventListener('keydown', onKey))
  })
  onCleanup(() => off?.())
  const days = () => {
    const out: { day: string; tabs: Archived[] }[] = []
    for (const a of list() ?? []) {
      const day = dayOf(Date.parse(a.closed))
      if (out[out.length - 1]?.day !== day) out.push({ day, tabs: [] })
      out[out.length - 1].tabs.push(a)
    }
    return out
  }
  const total = () => (list() ?? []).length
  return (
    <div class="inner-page">
      <header class="inner-header">
        <div class="inner-header-left">
          <h1>Archived Tabs</h1>
          <span class="count-chip">{total() === 1 ? '1 tab' : `${total().toLocaleString('en-US')} tabs`}</span>
        </div>
        <button
          type="button"
          class="btn btn-danger-outline"
          disabled={!total()}
          onClick={() => setClearing(c => !c)}
        >
          {clearing() ? 'Cancel' : 'Clear archive…'}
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
                placeholder="Search archived tabs"
                aria-label="Search archived tabs"
                autofocus
                value={hunt()}
                onInput={e => setHunt(e.currentTarget.value)}
                onKeyDown={e => {
                  if (e.key !== 'Escape') return
                  if (hunt()) { e.preventDefault(); setHunt('') }
                  else e.currentTarget.blur()
                }}
              />
              <span class="keycap">/</span>
            </div>
          </search>
          <Show when={clearing()}>
            <div class="surface-card hp-confirm" role="alertdialog" aria-label="Confirm clearing archived tabs">
              <div class="hp-confirm-row">
                <div class="row-copy">
                  <span class="row-title">Clear all archived tabs?</span>
                  <span class="row-detail">Permanently removes all tabs Pane closed automatically.</span>
                </div>
                <div class="hp-confirm-actions">
                  <button type="button" class="btn" onClick={() => setClearing(false)}>Cancel</button>
                  <button type="button" class="btn btn-danger" onClick={async () => { await cmd({ do: 'archive.clear' }); setClearing(false); void refetch() }}>Clear all</button>
                </div>
              </div>
            </div>
          </Show>
          <Show when={days().length} fallback={<div class="surface-card hp-empty">{hunt() ? 'Nothing matches.' : 'Tabs Pane closes because you left them alone come here for a month.'}</div>}>
            <For each={days()}>
              {group => (
                <section class="hp-day">
                  <div class="group-label">{group.day}</div>
                  <div class="surface-card">
                    <For each={group.tabs}>
                      {a => (
                        <div class="card-row interactive hp-row" data-archived={a.id}>
                          <a class="hp-go" href={a.url} onClick={e => { e.preventDefault(); void cmd({ do: 'archive.reopen', id: a.id }) }}>
                            <span class="icon-box-32" aria-hidden="true">
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                                <rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18" />
                              </svg>
                            </span>
                            <span class="row-copy">
                              <span class="row-title">{a.title || bare(a.url)}</span>
                              <Show when={a.title}><span class="row-detail">{bare(a.url)}</span></Show>
                            </span>
                            <span class="hp-time">{time.format(new Date(Date.parse(a.closed)))}</span>
                          </a>
                          <button type="button" class="hp-remove" aria-label={`Remove ${a.title || bare(a.url)} from archive`} onClick={() => void cmd({ do: 'archive.remove', id: a.id })}>Remove</button>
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
