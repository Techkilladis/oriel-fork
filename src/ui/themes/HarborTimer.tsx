// Focus mode (Obsidian, design/obsidian/01-focus.html): the timer card on the
// left, Shield (blocked sites, hard block), Sound and the Distraction pad on
// the right; the week's sessions under the timer.

import { createEffect, createSignal, For, on, onCleanup, Show, type JSX } from 'solid-js'
import { cmd } from '../lib/store'
import { AMBIENT_SOUNDS, createAmbientSoundController, syncAmbientSound } from './ambientSound'
import {
  DISTRACTION_PAD_MAX_LENGTH,
  formatSessionDate,
  formatSessionDuration,
  formatSessionLogMarkdown,
  formatWeeklySummary,
  type FocusMode,
} from './newTabStore'
import { newTabStore, refreshFocusSessions, useNewTabRev } from './newTabInstance'

const MODE_LABELS: { id: FocusMode; label: string }[] = [
  { id: 'focus15', label: '15m' },
  { id: 'focus25', label: '25m' },
  { id: 'focus45', label: '45m' },
  { id: 'break', label: 'Break' },
]

const clockOf = (ts: number) => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })

function formatPinnedTimestamp(ts: number): string {
  return new Date(ts).toLocaleString()
}

/** "youtube.com" from whatever the blocklist keeps. */
const siteName = (s: string) => s.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '')

export function HarborTimer(p: {
  visible: boolean
  resetIcon: JSX.Element
}) {
  const rev = useNewTabRev()
  const timer = () => { rev(); return newTabStore.getTimer() }
  const notice = () => { rev(); return newTabStore.getNotice() }
  const status = () => { rev(); return newTabStore.timerStatus() }
  const sounds = () => { rev(); return newTabStore.getSounds() }
  const ambientSound = createAmbientSoundController()
  const seconds = () => Math.ceil(timer().remaining / 1000)
  const digits = () => status().digits
  const running = () => status().running
  const complete = () => timer().remaining === 0
  const padText = () => { rev(); return newTabStore.getDistractionPadText() }
  const pendingNote = () => { rev(); return newTabStore.getPendingDistractionNote() }
  const pinnedNotes = () => { rev(); return newTabStore.getPinnedNotes() }
  const suggestedBreak = () => { rev(); return newTabStore.getSuggestedBreak() }
  const totalDuration = () => { rev(); return newTabStore.getTimerDuration() }
  const hardBlockEnabled = () => { rev(); return newTabStore.getHardBlockEnabled() }
  const blocklist = () => { rev(); return newTabStore.getBlocklist() }
  const [historyOpen, setHistoryOpen] = createSignal(false)
  const [copiedLog, setCopiedLog] = createSignal(false)
  const sessions = () => { rev(); return newTabStore.getSessionData() }
  const recentSessions = () => sessions().slice(0, 7)
  const weeklySummary = () => { rev(); return formatWeeklySummary(newTabStore.getWeeklySummary()) }
  const streak = () => { rev(); return newTabStore.getStreak() }
  const paused = () => !running() && !complete() && timer().remaining < totalDuration()
  const focusSessionActive = () => timer().mode !== 'break' && (running() || paused())
  const progress = () => {
    const total = totalDuration()
    return Math.max(0, Math.min(1, (total - timer().remaining) / total))
  }
  const state = () => (complete() ? 'complete' : running() ? 'running' : paused() ? 'paused' : 'ready')
  const label = () =>
    running() ? 'Pause' : complete() ? 'Start another' : paused() ? 'Resume' : timer().mode === 'break' ? 'Start break' : 'Start session'
  const span = () => {
    const d = timer().deadline
    if (d === null) return null
    return { start: clockOf(d - totalDuration()), end: clockOf(d) }
  }

  const tick = () => newTabStore.tickTimer()

  createEffect(on(() => timer().deadline, deadline => {
    if (deadline === null) return
    tick()
    const interval = setInterval(() => { if (!document.hidden) tick() }, 250)
    document.addEventListener('visibilitychange', tick)
    onCleanup(() => { clearInterval(interval); document.removeEventListener('visibilitychange', tick) })
  }))

  createEffect(() => {
    const { soundId, volume } = sounds()
    syncAmbientSound(ambientSound, { running: running(), soundId, volume })
  })

  createEffect(() => {
    const off = typeof window !== 'undefined' ? window.search?.onFocusVideoPlaying?.(playing => ambientSound.setVideoPlaying(playing)) : undefined
    onCleanup(() => { off?.() })
  })

  createEffect(on(() => p.visible, visible => {
    if (visible) void refreshFocusSessions()
  }))

  createEffect(() => {
    if (!p.visible) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (target && (['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'].includes(target.tagName) || target.isContentEditable)) return
      if (e.code === 'Space') {
        e.preventDefault()
        newTabStore.toggleTimer()
      } else if (e.key === 'r' || e.key === 'R') {
        if (!running() && timer().remaining === totalDuration()) return
        e.preventDefault()
        newTabStore.resetTimer(timer().mode)
        newTabStore.setTimerNotice('Timer reset.')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    onCleanup(() => window.removeEventListener('keydown', onKeyDown))
  })

  onCleanup(() => ambientSound.stop())

  return <>
    <div class="fx-layout" classList={{ 'fx-running': running() }}>
      <div class="fx-main">
        <Show when={!running()}>
          <button type="button" class="fx-back" onClick={() => newTabStore.setView('overview')}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
            Overview
          </button>
        </Show>
        <section class="nt-card fx-timer-card" aria-label="Focus timer">
          <div class="fx-head">
            <h2>{timer().mode === 'break' ? 'Restorative break' : 'Deep focus session'}</h2>
            <Show when={state() !== 'ready'}>
              <span class="fx-status" data-state={state()}>
                <span class="fx-status-dot" aria-hidden="true" />
                {state() === 'complete' ? 'Complete' : state() === 'running' ? 'In progress' : 'Paused'}
              </span>
            </Show>
          </div>

          <div class="fx-digits" role="timer" aria-live="off" aria-label={`${Math.floor(seconds() / 60)} minutes and ${seconds() % 60} seconds remaining`}>{digits()}</div>

          <div class="fx-track" aria-hidden="true"><div class="fx-fill" style={{ transform: `scaleX(${progress()})` }} /></div>
          <div class="fx-span">
            <span>{span() ? `Started ${span()!.start}` : complete() ? 'Session complete' : 'Not started'}</span>
            <span>{span() ? `Ends ${span()!.end}` : `${Math.round(totalDuration() / 60_000)} min`}</span>
          </div>

          <label class="fx-intention">
            <svg class="fx-target" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.5" /></svg>
            <input type="text" value={timer().intention} placeholder="One objective for this block" aria-label="Current task"
              onInput={e => newTabStore.setIntention(e.currentTarget.value)} />
          </label>

          <div class="fx-controls">
            <div class="seg fx-modes" role="group" aria-label="Timer duration" title={running() ? 'Pause the timer to change its length' : undefined}>
              <For each={MODE_LABELS}>{m => (
                <button type="button" disabled={running()} aria-pressed={timer().mode === m.id}
                  onClick={() => { if (!running() && timer().mode !== m.id) newTabStore.resetTimer(m.id) }}>{m.label}</button>
              )}</For>
            </div>
            <div class="fx-actions">
              <button type="button" class="fx-icon" disabled={!running() && timer().remaining === totalDuration()} aria-label="Reset timer" title="Reset timer"
                onClick={() => { newTabStore.resetTimer(timer().mode); newTabStore.setTimerNotice('Timer reset.') }}>{p.resetIcon}</button>
              <button type="button" class="fx-primary" onClick={() => newTabStore.toggleTimer()}>
                <Show when={running()} fallback={<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5.5v13l11-6.5-11-6.5Z" /></svg>}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
                </Show>
                {label()}
              </button>
            </div>
          </div>

          <Show when={suggestedBreak()}>
            {minutes => (
              <div class="fx-break" role="region" aria-label="Break suggestion">
                <span>Time for a {minutes()}-minute break?</span>
                <div class="fx-break-actions">
                  <button type="button" class="fx-small primary" onClick={() => newTabStore.acceptBreakSuggestion()}>Take {minutes()}m break</button>
                  <button type="button" class="fx-small" aria-label="Dismiss break suggestion" onClick={() => newTabStore.dismissBreakSuggestion()}>Dismiss</button>
                </div>
              </div>
            )}
          </Show>
        </section>

        <section class="fx-history">
          <button type="button" class="fx-history-summary" aria-expanded={historyOpen()} aria-controls="fx-history-panel" onClick={() => setHistoryOpen(v => !v)}>

            <span class="fx-history-weekly">{weeklySummary()}</span>
            <span class="fx-history-streak">{streak()}d streak</span>
            <svg class="fx-chevron" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
          </button>
          <div id="fx-history-panel" class="fx-history-panel" data-open={historyOpen() ? 'true' : 'false'} aria-hidden={!historyOpen()}>
            <Show when={recentSessions().length > 0} fallback={<p class="fx-history-empty">No focus sessions recorded yet.</p>}>
              <ul class="fx-history-log" aria-label="Recent sessions">
                <For each={recentSessions()}>{entry => (
                  <li class="fx-history-row">
                    <span class="fx-history-date">{formatSessionDate(entry.startedAt)}</span>
                    <span class="fx-history-intention">{entry.intention.trim() || (entry.mode === 'break' ? 'Break' : 'Focus session')}</span>
                    <span class="fx-history-duration">{formatSessionDuration(entry.duration)}</span>
                    <span class="fx-history-status" data-completed={entry.completed ? 'true' : 'false'}>{entry.completed ? 'Completed' : 'Interrupted'}</span>
                  </li>
                )}</For>
              </ul>
              <div class="fx-history-foot">
                <button
                  type="button"
                  class="fx-small"
                  onClick={() => {
                    const md = formatSessionLogMarkdown(recentSessions(), newTabStore.getWeeklySummary(), streak())
                    void navigator.clipboard?.writeText(md).then(() => {
                      setCopiedLog(true)
                      setTimeout(() => setCopiedLog(false), 1500)
                    }).catch(() => {})
                  }}
                >
                  {copiedLog() ? 'Copied' : 'Copy Markdown'}
                </button>
              </div>
            </Show>
          </div>
        </section>
      </div>

      <aside class="fx-side">
        <section class="nt-card fx-side-card" aria-label="Shield">
          <div class="nt-card-head">
            <span class="nt-label">Shield</span>
            <span class="fx-shield-state" data-on={running() && timer().mode !== 'break' ? 'true' : 'false'}>{running() && timer().mode !== 'break' ? 'On' : 'Ready'}</span>
          </div>
          <Show
            when={blocklist().length > 0}
            fallback={
              <p class="fx-side-note">
                No sites blocked.{' '}
                <button
                  type="button"
                  class="fx-inline-link"
                  onClick={() => void cmd({ do: 'tab.open', url: 'oriel://settings/focus', foreground: true })}
                >
                  Add them in Settings › Focus
                </button>
                .
              </p>
            }
          >
            <p class="fx-side-note">
              {running() && span() ? `${blocklist().length} ${blocklist().length === 1 ? 'site' : 'sites'} blocked until ${span()!.end}`
                : `${blocklist().length} ${blocklist().length === 1 ? 'site' : 'sites'} blocked while you focus`}
            </p>
          </Show>
          <Show when={blocklist().length > 0}>
            <div class="fx-chips"><For each={blocklist().slice(0, 8)}>{s => <span class="fx-chip">{siteName(s)}</span>}</For></div>
          </Show>
          <Show when={timer().mode !== 'break'}>
            <label class="fx-switch-row">
              <span>Hard block tabs</span>
              <input type="checkbox" role="switch" class="fx-switch" checked={hardBlockEnabled()} onChange={e => newTabStore.setHardBlockEnabled(e.currentTarget.checked)} />
            </label>
          </Show>
        </section>

        <section class="nt-card fx-side-card" aria-label="Sound">
          <div class="nt-card-head">
            <span class="nt-label">Sound</span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true" class="fx-side-icon"><path d="M11 5 6 9H3v6h3l5 4V5Z" /><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /></svg>
          </div>
          <div class="seg fx-sounds" role="group" aria-label="Ambient sound">
            <button type="button" aria-pressed={!sounds().soundId} onClick={() => newTabStore.setSounds({ ...sounds(), soundId: '' })}>Off</button>
            <For each={AMBIENT_SOUNDS.filter(s => s.id !== 'white-noise')}>{s => (
              <button type="button" aria-pressed={sounds().soundId === s.id} onClick={() => newTabStore.setSounds({ ...sounds(), soundId: s.id })}>{s.label}</button>
            )}</For>
          </div>
          <input type="range" class="fx-volume" min="0" max="1" step="0.05" aria-label="Ambient sound volume"
            disabled={!sounds().soundId} value={sounds().volume} style={{ '--v': `${sounds().volume * 100}%` }}
            onInput={e => newTabStore.setSounds({ ...sounds(), volume: Number(e.currentTarget.value) })} />
        </section>

        <section class="nt-card fx-side-card" aria-label="Distraction pad">
          <div class="nt-card-head">
            <label for="fx-pad" class="nt-label">Distraction pad</label>
            <Show when={focusSessionActive()}><span class="fx-pad-count">{padText().length}/{DISTRACTION_PAD_MAX_LENGTH}</span></Show>
          </div>
          <Show when={focusSessionActive()} fallback={<p class="fx-side-note">Park stray thoughts here while a session runs.</p>}>
            <textarea id="fx-pad" class="fx-pad" rows={2} maxLength={DISTRACTION_PAD_MAX_LENGTH} value={padText()}
              placeholder="Park a thought for later…" onInput={e => newTabStore.setDistractionPadText(e.currentTarget.value)} />
          </Show>
          <Show when={pendingNote() !== null}>
            <div class="fx-keep" role="region" aria-label="Keep this note?">
              <p class="fx-keep-title">Keep this note?</p>
              <p class="fx-keep-preview">{pendingNote()}</p>
              <div class="fx-break-actions">
                <button type="button" class="fx-small primary" onClick={() => newTabStore.pinDistractionNote()}>Pin</button>
                <button type="button" class="fx-small" onClick={() => newTabStore.pinAllDistractionNotes()}>Pin all</button>
                <button type="button" class="fx-small" onClick={() => newTabStore.discardDistractionNote()}>Discard</button>
              </div>
            </div>
          </Show>
          <Show when={pinnedNotes().length > 0}>
            <ul class="fx-notes" aria-label="Pinned notes">
              <For each={pinnedNotes()}>{(note, idx) => (
                <li title={formatPinnedTimestamp(note.timestamp)}>
                  <span class="fx-note-text">{note.text}</span>
                  <button type="button" class="fx-note-x" aria-label="Remove pinned note" title="Remove note" onClick={() => newTabStore.removePinnedNote(idx())}>×</button>
                </li>
              )}</For>
            </ul>
          </Show>
        </section>
      </aside>
    </div>
    <Show when={p.visible}>
      <span class="harbor-sr-only" role="status">{notice()}</span>
    </Show>
  </>
}
