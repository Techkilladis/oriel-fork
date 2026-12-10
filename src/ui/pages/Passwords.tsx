// oriel://passwords: the kept passwords, by site (Passwords.swift
// PasswordsPanel, studio/05 §2), over the data module's commands. Show and
// Copy ask Windows Hello first (the data module's proof).

import { createEffect, createMemo, createSignal, For, onCleanup, onMount, Show } from 'solid-js'
import type { KeptLogin } from '../../shared/modules/data'
import { brand } from '../../shared/brand'
import { announce, call, said } from '../settings/bridge'
import { Nothing } from '../settings/controls'
import { attachSlashSearchFocus } from '../data/listUtils'
import { Symbol } from '../settings/symbols'

export function PasswordsPage() {
  const [logins, setLogins] = createSignal<KeptLogin[]>([])
  const [loaded, setLoaded] = createSignal(false)
  const [query, setQuery] = createSignal('')
  const [adding, setAdding] = createSignal(false)
  const [open, setOpen] = createSignal<string | null>(null)
  const [confirmingRemoveAll, setConfirmingRemoveAll] = createSignal(false)
  let hunt: HTMLInputElement | undefined
  const load = async () => {
    const r = await call<{ logins: KeptLogin[] }>({ do: 'passwords.list' } as never)
    setLogins(r?.logins ?? [])
    setLoaded(true)
  }
  onMount(() => { document.title = 'Passwords'; void load(); hunt?.focus() })
  onMount(() => onCleanup(attachSlashSearchFocus(() => hunt)))
  createEffect(() => { void query(); setConfirmingRemoveAll(false) })

  const sites = createMemo(() => {
    const q = query().trim().toLowerCase()
    const shown = logins().filter(k => !q || k.host.includes(q) || k.user.toLowerCase().includes(q))
    const by = new Map<string, KeptLogin[]>()
    for (const k of shown) {
      const arr = by.get(k.host)
      if (arr) arr.push(k)
      else by.set(k.host, [k])
    }
    return [...by.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([host, list]) => ({ host, logins: list }))
  })
  const shownCount = () => sites().reduce((n, s) => n + s.logins.length, 0)

  const removeShown = async () => {
    setConfirmingRemoveAll(false)
    const r = await call<{ said: string }>({ do: 'passwords.removeAll', query: query() } as never)
    announce(r?.said)
    void load()
  }

  return (
    <div class="pg-shell">
      <header class="pg-header">
        <div class="pg-header-inner">
          <div class="pg-header-left">
            <h1>Passwords</h1>
            <Show when={loaded()}>
              <span class="pg-count">{logins().length}</span>
            </Show>
          </div>
          <button
            class="pg-btn"
            classList={{ 'pg-btn-primary': !adding() }}
            onClick={() => setAdding(!adding())}
          >
            {adding() ? 'Cancel' : 'Add'}
          </button>
        </div>
      </header>

      <div class="pg-scroll">
        <div class="pg-col">
          <div class="pw">
            <div class="pw-search">
              <Symbol name="magnifyingglass" size={14} weight="medium" class="pw-search-icon" />
              <input
                ref={el => (hunt = el)}
                value={query()}
                placeholder="Search sites and accounts"
                aria-label="Search sites and accounts"
                onInput={e => setQuery(e.currentTarget.value)}
                onKeyDown={e => {
                  if (e.key !== 'Escape') return
                  if (query()) { e.preventDefault(); setQuery('') }
                  else e.currentTarget.blur()
                }}
              />
              <Show when={query()}>
                <button class="pw-search-clear" aria-label="Clear search" onClick={() => setQuery('')}>
                  <Symbol name="xmark.circle.fill" size={13} />
                </button>
              </Show>
            </div>

            <Show when={adding()}>
              <div class="pg-card">
                <AddForm done={() => { setAdding(false); void load() }} />
              </div>
            </Show>

            <Show when={sites().length} fallback={
              <Show when={loaded()}>
                <div class="pg-card">
                  <Nothing text={logins().length ? 'Nothing matches.' : 'Nothing kept yet. Sign in somewhere and say yes, or bring yours in below.'} />
                </div>
              </Show>
            }>
              <div class="pg-card">
                <For each={sites()}>{(s, i) => (
                  <>
                    <Show when={i() > 0}><div class="pg-rule" /></Show>
                    <Site
                      host={s.host}
                      logins={s.logins}
                      open={open() === s.host}
                      toggle={() => setOpen(open() === s.host ? null : s.host)}
                      changed={load}
                    />
                  </>
                )}</For>
              </div>
            </Show>
          </div>

          <footer class="pw-foot">
            <div class="pw-foot-row">
              <span class="pw-foot-label">Bring in from</span>
              <button class="pg-btn" onClick={() => void call({ do: 'import.open' } as never)}>Bring in…</button>
              <button class="pg-btn" onClick={() => void call({ do: 'import.file' } as never).then(load)}>File…</button>
              <span class="pw-spacer" />
              <Show when={shownCount() > 0}>
                <Show
                  when={confirmingRemoveAll()}
                  fallback={
                    <button class="pg-btn pg-btn-danger-outline" onClick={() => setConfirmingRemoveAll(true)}>
                      {query().trim() ? `Remove ${shownCount()}…` : 'Remove All…'}
                    </button>
                  }
                >
                  <div class="pw-confirm-group" role="group" aria-label="Confirm removing passwords">
                    <button class="pg-btn pg-btn-danger" onClick={() => void removeShown()}>
                      {query().trim() ? `Remove ${shownCount()}` : 'Confirm Remove All'}
                    </button>
                    <button class="pg-btn" onClick={() => setConfirmingRemoveAll(false)}>Cancel</button>
                  </div>
                </Show>
              </Show>
              <span class="pw-total">{logins().length === 1 ? '1 password' : `${logins().length} passwords`}</span>
            </div>
            <div class="pw-note">{`Windows asks before a browser's passwords are read. Nothing is changed there; everything lands in ${brand.name}'s own vault, kept by Windows.`}</div>
          </footer>
        </div>
      </div>

      <Show when={said()}>{s => <div class="st-said">{s().text}</div>}</Show>
    </div>
  )
}

function SiteIcon() {
  return (
    <span class="icon-box-32" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="9" />
        <path d="M3.6 9h16.8M3.6 15h16.8" />
        <path d="M12 3a13.5 13.5 0 0 1 0 18 13.5 13.5 0 0 1 0-18Z" />
      </svg>
    </span>
  )
}

function Site(p: { host: string; logins: KeptLogin[]; open: boolean; toggle: () => void; changed: () => void }) {
  return (
    <div class="pw-site" data-site={p.host}>
      <button class="pw-site-row" classList={{ open: p.open }} onClick={p.toggle} aria-expanded={p.open}>
        <SiteIcon />
        <span class="pw-site-meta">
          <span class="pw-host">{p.host}</span>
          <Show when={p.logins.length > 1} fallback={<Show when={!p.open && p.logins[0]?.user}><span class="pw-sub">{p.logins[0].user}</span></Show>}>
            <span class="pw-sub">{p.logins.length} accounts</span>
          </Show>
        </span>
        <Symbol name="chevron.right" size={10} weight="semibold" class="pw-chevron" />
      </button>
      <Show when={p.open}>
        <div class="pw-accounts">
          <For each={p.logins}>{k => <Account login={k} changed={p.changed} />}</For>
        </div>
      </Show>
    </div>
  )
}

/** Ten dots whatever its length; Show and Copy ask first. Edit opens the
 * account in place. */
function Account(p: { login: KeptLogin; changed: () => void }) {
  const [editing, setEditing] = createSignal(false)
  return (
    <Show when={editing()} fallback={<Kept login={p.login} changed={p.changed} edit={() => setEditing(true)} />}>
      <EditForm login={p.login} done={() => { setEditing(false); p.changed() }} cancel={() => setEditing(false)} />
    </Show>
  )
}

function Kept(p: { login: KeptLogin; changed: () => void; edit: () => void }) {
  const [secret, setSecret] = createSignal<string | null>(null)
  const [confirmingRemove, setConfirmingRemove] = createSignal(false)
  let hide: ReturnType<typeof setTimeout> | undefined
  const reveal = async () => {
    const r = await call<{ password: string | null; seconds: number } | null>({ do: 'passwords.reveal', host: p.login.host, user: p.login.user } as never)
    if (r?.password == null) return
    setSecret(r.password)
    clearTimeout(hide)
    hide = setTimeout(() => setSecret(null), (r.seconds ?? 15) * 1000)
  }
  const copy = async () => { const r = await call<{ ok: boolean; said?: string }>({ do: 'passwords.copy', host: p.login.host, user: p.login.user } as never); announce(r?.said) }
  const forget = async () => {
    setConfirmingRemove(false)
    await call({ do: 'passwords.remove', host: p.login.host, user: p.login.user } as never)
    p.changed()
  }
  return (
    <div
      class="pw-account"
      classList={{ shown: secret() !== null, confirming: confirmingRemove() }}
      onKeyDown={e => { if (e.key === 'Escape' && confirmingRemove()) { e.preventDefault(); setConfirmingRemove(false) } }}
    >
      <div class="pw-account-info">
        <span class="pw-user" classList={{ none: !p.login.user }}>{p.login.user || 'No username'}</span>
        <span class="pw-secret" classList={{ shown: secret() !== null }}>{secret() ?? '••••••••••'}</span>
      </div>
      <div class="pw-actions">
        <Show
          when={confirmingRemove()}
          fallback={
            <>
              <button class="pw-act" onClick={() => (secret() !== null ? setSecret(null) : void reveal())}>
                {secret() !== null ? 'Hide' : 'Show'}
              </button>
              <button class="pw-act" onClick={() => void copy()}>Copy</button>
              <button class="pw-act" onClick={() => { clearTimeout(hide); setSecret(null); p.edit() }}>Edit</button>
              <button class="pw-act danger-text" onClick={() => setConfirmingRemove(true)}>Remove</button>
            </>
          }
        >
          <button class="pw-act danger" onClick={() => void forget()}>Confirm</button>
          <button class="pw-act" onClick={() => setConfirmingRemove(false)}>Cancel</button>
        </Show>
      </div>
    </div>
  )
}

/** The name and the password of one account, changed in place: an empty
 * password keeps the one there, Escape leaves things as they were. */
function EditForm(p: { login: KeptLogin; done: () => void; cancel: () => void }) {
  const [user, setUser] = createSignal(p.login.user)
  const [password, setPassword] = createSignal('')
  const changed = () => user().trim() !== p.login.user || !!password()
  const keep = async () => {
    if (!changed()) { p.cancel(); return }
    const r = await call<{ ok: boolean; said: string }>({ do: 'passwords.edit', host: p.login.host, user: p.login.user, newUser: user().trim(), password: password() } as never)
    announce(r?.said)
    if (r?.ok) p.done()
  }
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Enter') { e.preventDefault(); void keep() }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); p.cancel() }
  }
  return (
    <div class="pw-edit" data-editing={p.login.user}>
      <div class="pw-add-row">
        <input class="pw-field" placeholder="Username" aria-label="Username" value={user()} onInput={e => setUser(e.currentTarget.value)} onKeyDown={keys} />
        <input class="pw-field mono" type="password" placeholder="New password" aria-label="New password" value={password()} onInput={e => setPassword(e.currentTarget.value)} onKeyDown={keys}
          ref={el => setTimeout(() => el.focus())} />
      </div>
      <div class="pw-add-row">
        <span class="pw-edit-note">Leave the password empty to keep the one there.</span>
        <span class="pw-spacer" />
        <button class="pg-btn" onClick={p.cancel}>Cancel</button>
        <button class="pg-btn pg-btn-primary" disabled={!changed()} onClick={() => void keep()}>Save</button>
      </div>
    </div>
  )
}

function AddForm(p: { done: () => void }) {
  const [site, setSite] = createSignal('')
  const [user, setUser] = createSignal('')
  const [password, setPassword] = createSignal('')
  const keep = async () => {
    if (!site().trim() || !password()) return
    const r = await call<{ ok: boolean; said: string }>({ do: 'passwords.add', host: site().trim(), user: user().trim(), password: password() } as never)
    announce(r?.said)
    if (r?.ok) p.done()
  }
  return (
    <div class="pw-add">
      <div class="pw-add-row">
        <input class="pw-field" placeholder="Site" aria-label="Site" value={site()} onInput={e => setSite(e.currentTarget.value)} ref={el => setTimeout(() => el.focus())} />
        <input class="pw-field" placeholder="Username" aria-label="Username" value={user()} onInput={e => setUser(e.currentTarget.value)} />
      </div>
      <div class="pw-add-row">
        <input class="pw-field mono" type="password" placeholder="Password" aria-label="Password" value={password()} onInput={e => setPassword(e.currentTarget.value)} onKeyDown={e => { if (e.key === 'Enter') void keep() }} />
        <button class="pg-btn pg-btn-primary" disabled={!site().trim() || !password()} onClick={() => void keep()}>Save</button>
      </div>
    </div>
  )
}
