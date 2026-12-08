import { createSignal, For, onCleanup, onMount, Show } from 'solid-js'
import { cmd, state } from '../lib/store'
import { Dropdown } from '../lib/Dropdown'
import { appName, type ImportPanelState, type ImportPreview, type ImportSourceView } from '../../shared/modules/data'
import '../themes/harbor.css'
import './setup.css'

type Step = 'welcome' | 'import' | 'ready'

const n = (x: number) => x.toLocaleString('en-US')
const plural = (x: number, one: string) => x === 1 ? `1 ${one}` : `${n(x)} ${one}s`

function profileOf(s: ImportPanelState, v: ImportSourceView): string | null {
  const id = s.chosen[v.id] ?? v.usual ?? ''
  return id || null
}

function previewOf(s: ImportPanelState, v: ImportSourceView): ImportPreview | undefined {
  return s.previews[`${v.id}/${profileOf(s, v) ?? ''}`]
}

function sourceSummary(s: ImportPanelState, v: ImportSourceView): string {
  const p = previewOf(s, v)
  if (!p) return 'Checking…'
  const parts: string[] = []
  for (const [x, one] of [[p.bookmarks, 'bookmark'], [p.places, 'place'], [p.passwords, 'password']] as [number, string][]) {
    if (x > 0) parts.push(plural(x, one))
  }
  if (p.extensions.length > 0) parts.push(plural(p.extensions.length, 'extension'))
  return parts.length ? parts.join(' · ') : 'Nothing to bring in'
}

function CheckIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  )
}

function AlertIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v5m0 3.5h.01" />
    </svg>
  )
}

function ToggleChip(props: { label: string; detail?: string; on: boolean; disabled?: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      class="harbor-setup-chip"
      aria-pressed={props.on && !props.disabled}
      disabled={props.disabled}
      onClick={props.onToggle}
    >
      <span class="harbor-setup-chip-check" aria-hidden="true">
        <Show when={props.on && !props.disabled}>
          <CheckIcon />
        </Show>
      </span>
      <span class="harbor-setup-chip-text">
        <strong>{props.label}</strong>
        <Show when={props.detail}><span>{props.detail}</span></Show>
      </span>
    </button>
  )
}

export function FirstRunSetup() {
  const setup = () => state.settings?.firstRunSetup ?? null
  const imp = () => state.data?.import ?? null
  const [step, setStep] = createSignal<Step>('welcome')

  let shellEl: HTMLDivElement | undefined

  const goStep = (next: Step) => {
    setStep(next)
    queueMicrotask(() => shellEl?.focus({ preventScroll: true }))
  }

  const dismiss = () => void cmd({ do: 'settings.do', id: 'setup.dismiss' })
  const makeDefault = () => void cmd({ do: 'settings.do', id: 'general.default' })

  onMount(() => {
    queueMicrotask(() => shellEl?.focus({ preventScroll: true }))
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault()
        dismiss()
      }
    }
    window.addEventListener('keydown', onKey)
    onCleanup(() => window.removeEventListener('keydown', onKey))
  })

  const picked = () => imp()?.sources.find(v => v.id === imp()?.pick) ?? null

  const canBring = () => {
    const panel = imp(), v = picked()
    if (!panel || !v) return false
    const p = previewOf(panel, v)
    const w = panel.wants
    return !panel.bringing && !!p && (
      (w.passwords && p.passwords > 0 && v.passwords !== 'none' && v.passwords !== 'csv')
      || (w.bookmarks && p.bookmarks > 0)
      || (w.history && p.places > 0)
      || (w.extensions && p.extensions.length > 0)
    )
  }

  const toggleWant = (key: keyof ImportPanelState['wants']) => {
    const panel = imp()
    if (!panel) return
    void cmd({ do: 'import.option', key, on: !panel.wants[key] })
  }

  const stepIndex = () => step() === 'welcome' ? 0 : step() === 'import' ? 1 : 2

  return (
    <Show when={setup()}>
      {s => (
        <div class="harbor-home harbor-setup-root" role="dialog" aria-modal="true" aria-label={`Set up ${appName}`}>
          <div class="harbor-wall" aria-hidden="true" />
          <div class="harbor-shade" aria-hidden="true" />

          <div
            ref={el => { shellEl = el }}
            tabIndex={-1}
            class="harbor-setup-shell plate plate-modal"
          >
            <header class="harbor-setup-bar">
              <div class="harbor-setup-steps" aria-label={`Setup progress: Step ${stepIndex() + 1} of 3`}>
                <span class="harbor-setup-dot" classList={{ active: stepIndex() === 0, done: stepIndex() > 0 }} />
                <span class="harbor-setup-dot" classList={{ active: stepIndex() === 1, done: stepIndex() > 1 }} />
                <span class="harbor-setup-dot" classList={{ active: stepIndex() === 2 }} />
                <span class="harbor-setup-step-label">Step {stepIndex() + 1} of 3</span>
              </div>
              <button type="button" class="harbor-setup-skip" onClick={dismiss} title="Skip setup   Esc">
                Skip setup
              </button>
            </header>

            <main class="harbor-setup-stage">
              <Show when={step() === 'welcome'}>
                <section class="harbor-setup-pane harbor-setup-welcome">
                  <p class="harbor-setup-eyebrow">Welcome to {appName}</p>
                  <h1 class="harbor-setup-title">A calmer way to browse.</h1>
                  <p class="harbor-setup-sub">
                    Bring your bookmarks, history, passwords, and extensions over from your current browser — or start with a clean slate.
                  </p>
                  <div class="harbor-setup-cta">
                    <button type="button" class="harbor-primary harbor-setup-btn" onClick={() => goStep('import')}>
                      Import from another browser
                    </button>
                    <button type="button" class="harbor-setup-secondary harbor-setup-btn" onClick={() => goStep('ready')}>
                      Start fresh
                    </button>
                  </div>
                </section>
              </Show>

              <Show when={step() === 'import'}>
                <section class="harbor-setup-pane harbor-setup-import">
                  <p class="harbor-setup-eyebrow">Bring things over</p>
                  <h1 class="harbor-setup-title">Choose your browser.</h1>
                  <p class="harbor-setup-sub">
                    Nothing in your other browser changes. Passwords go into {appName}, sealed by Windows.
                  </p>

                  <Show when={imp()}>
                    {panel => (
                      <div class="harbor-setup-card">
                        <Show
                          when={!panel().looking}
                          fallback={<div class="harbor-setup-loading"><span class="harbor-setup-ring" />Looking for browsers on this PC…</div>}
                        >
                          <Show
                            when={panel().sources.length > 0}
                            fallback={
                              <div class="harbor-setup-empty">
                                No other browsers were found on this PC. You can import a bookmarks or passwords file instead.
                              </div>
                            }
                          >
                            <div class="harbor-setup-browsers" role="radiogroup" aria-label="Installed browsers">
                              <For each={panel().sources}>
                                {v => (
                                  <button
                                    type="button"
                                    role="radio"
                                    aria-checked={panel().pick === v.id}
                                    class="harbor-setup-browser"
                                    classList={{ chosen: panel().pick === v.id }}
                                    onClick={() => void cmd({ do: 'import.pick', source: v.id })}
                                  >
                                    <span class="harbor-setup-radio" aria-hidden="true" />
                                    <span class="harbor-setup-browser-meta">
                                      <strong>{v.name}</strong>
                                      <span>{sourceSummary(panel(), v)}</span>
                                    </span>
                                  </button>
                                )}
                              </For>
                            </div>
                          </Show>

                          <Show when={picked()}>
                            {v => {
                              const p = () => previewOf(panel(), v())
                              const passwordsNone = () =>
                                v().passwords === 'none'
                                || v().passwords === 'csv'
                                || p()?.passwords === 0
                                || (v().passwords === 'consent' && (p()?.passwordsReadable ?? 0) === 0)
                              const locked = () => v().passwords === 'csv' || (p()?.passwordsLocked ?? 0) > 0
                              const guided = () => !!v().assist && locked() && p()?.passwords !== 0
                              const waiting = () => panel().waiting?.source === v().id

                              return (
                                <div class="harbor-setup-options">
                                  <Show when={v().profiles.length > 1}>
                                    <div class="harbor-setup-profile-row">
                                      <span>Profile</span>
                                      <Dropdown
                                        class="bt-profile"
                                        size="small"
                                        label="Profile"
                                        value={panel().chosen[v().id] ?? v().usual ?? ''}
                                        set={profile => void cmd({ do: 'import.profile', source: v().id, profile })}
                                        options={[
                                          ...v().profiles.map((pr): [string, string] => [pr.id, pr.id === v().usual ? `Most recent: ${pr.name}` : pr.name]),
                                          null,
                                          ['', 'All profiles'],
                                        ]}
                                      />
                                    </div>
                                  </Show>

                                  <div class="harbor-setup-chips">
                                    <ToggleChip
                                      label="Bookmarks"
                                      detail={p() ? (p()!.bookmarks === 0 ? 'None' : plural(p()!.bookmarks, 'item')) : '…'}
                                      on={panel().wants.bookmarks}
                                      disabled={p()?.bookmarks === 0}
                                      onToggle={() => toggleWant('bookmarks')}
                                    />
                                    <ToggleChip
                                      label="History"
                                      detail={p() ? (p()!.places === 0 ? 'None' : plural(p()!.places, 'place')) : '…'}
                                      on={panel().wants.history}
                                      disabled={p()?.places === 0}
                                      onToggle={() => toggleWant('history')}
                                    />
                                    <ToggleChip
                                      label="Passwords"
                                      detail={
                                        passwordsNone()
                                          ? (locked() ? 'Export CSV' : 'None')
                                          : (p() ? plural(p()!.passwords, 'saved') : '…')
                                      }
                                      on={panel().wants.passwords}
                                      disabled={passwordsNone()}
                                      onToggle={() => toggleWant('passwords')}
                                    />
                                    <Show when={(p()?.extensions.length ?? 0) > 0}>
                                      <ToggleChip
                                        label="Extensions"
                                        detail={plural(p()!.extensions.length, 'found')}
                                        on={panel().wants.extensions}
                                        onToggle={() => toggleWant('extensions')}
                                      />
                                    </Show>
                                  </div>

                                  <Show when={v().passwords === 'consent' && panel().wants.passwords && !passwordsNone()}>
                                    <label class="harbor-setup-consent">
                                      <input
                                        type="checkbox"
                                        checked={!!panel().consent[v().id]}
                                        onChange={e => void cmd({ do: 'import.consent', source: v().id, on: e.currentTarget.checked })}
                                      />
                                      <span>Allow Windows to unlock {v().name}'s passwords for {appName} this once</span>
                                    </label>
                                  </Show>

                                  <Show when={guided()}>
                                    <div class="harbor-setup-note">
                                      <span>
                                        {waiting()
                                          ? `Waiting for ${v().name}'s exported CSV file…`
                                          : `${v().name} locks its passwords to itself. Start guided export to bring them in.`}
                                      </span>
                                      <Show
                                        when={waiting()}
                                        fallback={
                                          <button type="button" class="harbor-setup-mini" disabled={panel().bringing} onClick={() => void cmd({ do: 'import.export', source: v().id })}>
                                            Start export
                                          </button>
                                        }
                                      >
                                        <button type="button" class="harbor-setup-mini" onClick={() => void cmd({ do: 'import.exportStop' })}>
                                          Cancel
                                        </button>
                                      </Show>
                                    </div>
                                  </Show>
                                </div>
                              )
                            }}
                          </Show>

                          <Show when={panel().brought}>
                            {said => (
                              <div class="harbor-setup-results">
                                <For each={said()}>
                                  {line => (
                                    <div class="harbor-setup-result" classList={{ bad: !line.ok }}>
                                      <span class="harbor-setup-result-icon" aria-hidden="true">
                                        <Show when={line.ok} fallback={<AlertIcon />}>
                                          <CheckIcon />
                                        </Show>
                                      </span>
                                      <span>{line.text}</span>
                                    </div>
                                  )}
                                </For>
                              </div>
                            )}
                          </Show>
                        </Show>
                      </div>
                    )}
                  </Show>

                  <div class="harbor-setup-actions">
                    <div class="harbor-setup-actions-left">
                      <button type="button" class="harbor-setup-ghost" onClick={() => goStep('welcome')}>Back</button>
                      <button type="button" class="harbor-setup-ghost" disabled={imp()?.bringing} onClick={() => void cmd({ do: 'import.file' })}>
                        Import file…
                      </button>
                    </div>
                    <div class="harbor-setup-actions-right">
                      <Show
                        when={picked() && !imp()?.brought}
                        fallback={
                          <button type="button" class="harbor-primary harbor-setup-btn" onClick={() => goStep('ready')}>
                            {imp()?.brought ? 'Continue' : 'Skip for now'}
                          </button>
                        }
                      >
                        <button type="button" class="harbor-setup-secondary harbor-setup-btn" onClick={() => goStep('ready')}>
                          Skip
                        </button>
                        <button
                          type="button"
                          class="harbor-primary harbor-setup-btn"
                          disabled={!canBring()}
                          onClick={() => void cmd({ do: 'import.run' })}
                        >
                          {imp()?.bringing ? 'Bringing them in…' : 'Bring them in'}
                        </button>
                      </Show>
                    </div>
                  </div>
                </section>
              </Show>

              <Show when={step() === 'ready'}>
                <section class="harbor-setup-pane harbor-setup-ready">
                  <Show
                    when={s().canDefault && !s().isDefault}
                    fallback={
                      <>
                        <p class="harbor-setup-eyebrow">All set</p>
                        <h1 class="harbor-setup-title">You're ready to browse.</h1>
                        <p class="harbor-setup-sub">
                          {s().isDefault ? `${appName} is your default browser.` : `${appName} is set up and ready for you.`}
                        </p>
                        <div class="harbor-setup-cta">
                          <button type="button" class="harbor-primary harbor-setup-btn" onClick={dismiss}>
                            Start browsing
                          </button>
                        </div>
                      </>
                    }
                  >
                    <p class="harbor-setup-eyebrow">One last thing</p>
                    <h1 class="harbor-setup-title">Make {appName} your default.</h1>
                    <p class="harbor-setup-sub">
                      Links from Outlook, Slack, and PDFs will open right here in {appName}.
                    </p>
                    <Show when={s().asked}>
                      <p class="harbor-setup-hint">In Windows Settings, click Set default at the top.</p>
                    </Show>
                    <div class="harbor-setup-cta">
                      <button type="button" class="harbor-primary harbor-setup-btn" onClick={makeDefault}>
                        Make {appName} the default
                      </button>
                      <button type="button" class="harbor-setup-secondary harbor-setup-btn" onClick={dismiss}>
                        Not now
                      </button>
                    </div>
                  </Show>
                </section>
              </Show>
            </main>
          </div>
        </div>
      )}
    </Show>
  )
}
