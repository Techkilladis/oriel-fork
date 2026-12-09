import { createEffect, createSignal, For, on, onCleanup, Show, type JSX } from 'solid-js'
import { AMBIENT_SOUNDS, createAmbientSoundController, syncAmbientSound } from './ambientSound'
import {
  DISTRACTION_PAD_MAX_LENGTH,
  formatSessionDate,
  formatSessionDuration,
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

function formatPinnedTimestamp(ts: number): string {
  return new Date(ts).toLocaleString()
}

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
  const [historyOpen, setHistoryOpen] = createSignal(false)
  const sessions = () => { rev(); return newTabStore.getSessionData() }
  const recentSessions = () => sessions().slice(0, 7)
  const weeklySummary = () => { rev(); return formatWeeklySummary(newTabStore.getWeeklySummary()) }
  const streak = () => { rev(); return newTabStore.getStreak() }
  const focusSessionActive = () =>
    timer().mode !== 'break' && (running() || (timer().remaining < totalDuration() && !complete()))
  const progress = () => {
    const total = totalDuration()
    return Math.max(0, Math.min(1, (total - timer().remaining) / total))
  }
  const label = () =>
    running()
      ? 'Pause'
      : complete()
        ? 'Start another'
        : timer().remaining < totalDuration()
          ? 'Resume focus'
          : timer().mode === 'break'
            ? 'Start break'
            : 'Start focus'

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

  onCleanup(() => ambientSound.stop())

  return <>
    <section class="harbor-center harbor-focus harbor-focus-sheet" aria-label="Focus timer">
      <div class="harbor-focus-head">
        <h2>{timer().mode === 'break' ? 'Restorative break' : 'Deep focus session'}</h2>
        <span class="harbor-focus-badge" classList={{ running: running() && !complete() }}>
          {complete() ? 'Complete' : running() ? 'In progress' : 'Ready'}
        </span>
      </div>

      <div class="harbor-timer" role="timer" aria-live="off" aria-label={`${Math.floor(seconds() / 60)} minutes and ${seconds() % 60} seconds remaining`}>{digits()}</div>

      <div class="harbor-progress-track" aria-hidden="true">
        <div class="harbor-progress-fill" style={{ transform: `scaleX(${progress()})` }} />
      </div>

      <label for="harbor-focus-intention" class="harbor-focus-prompt">
        {complete() ? 'Session complete. Take a quiet breath before starting the next block.' : 'Current task'}
      </label>

      <input
        id="harbor-focus-intention"
        type="text"
        class="harbor-focus-input"
        value={timer().intention}
        placeholder="One task for this block"
        onInput={e => newTabStore.setIntention(e.currentTarget.value)}
      />

      <div class="harbor-sound-row" role="group" aria-label="Ambient sound controls">
        <select
          class="harbor-sound-select"
          aria-label="Ambient sound"
          value={sounds().soundId}
          onChange={e => newTabStore.setSounds({ ...sounds(), soundId: e.currentTarget.value })}
        >
          <option value="">Sound: Off</option>
          <For each={AMBIENT_SOUNDS}>{s => (
            <option value={s.id}>{s.label}</option>
          )}</For>
        </select>
        <input
          type="range"
          class="harbor-sound-volume"
          min="0"
          max="1"
          step="0.05"
          aria-label="Ambient sound volume"
          disabled={!sounds().soundId}
          value={sounds().volume}
          onInput={e => newTabStore.setSounds({ ...sounds(), volume: Number(e.currentTarget.value) })}
        />
      </div>

      <div class="harbor-modes" role="group" aria-label="Timer duration" title={running() ? 'Pause timer to change duration' : undefined}>
        <For each={MODE_LABELS}>{m => (
          <button
            type="button"
            disabled={running()}
            aria-pressed={timer().mode === m.id}
            onClick={() => { if (!running() && timer().mode !== m.id) newTabStore.resetTimer(m.id) }}
          >{m.label}</button>
        )}</For>
      </div>

      <div class="harbor-actions">
        <button type="button" class="harbor-primary" onClick={() => newTabStore.toggleTimer()}>{label()}</button>
        <button
          type="button"
          class="harbor-icon"
          disabled={!running() && timer().remaining === totalDuration()}
          aria-label="Reset timer"
          title="Reset timer"
          onClick={() => { newTabStore.resetTimer(timer().mode); newTabStore.setTimerNotice('Timer reset.') }}
        >{p.resetIcon}</button>
      </div>

      <Show when={suggestedBreak()}>
        {minutes => (
          <div class="harbor-break-chip" role="region" aria-label="Break suggestion">
            <span class="harbor-break-chip-text">
              Time for a {minutes()}-minute break?
            </span>
            <div class="harbor-break-chip-actions">
              <button
                type="button"
                class="harbor-pad-btn primary"
                onClick={() => newTabStore.acceptBreakSuggestion()}
              >Take {minutes()}m break</button>
              <button
                type="button"
                class="harbor-pad-btn"
                aria-label="Dismiss break suggestion"
                onClick={() => newTabStore.dismissBreakSuggestion()}
              >Dismiss</button>
            </div>
          </div>
        )}
      </Show>

      <Show when={timer().mode !== 'break'}>
        <label class="harbor-hardblock-toggle">
          <input
            type="checkbox"
            checked={hardBlockEnabled()}
            onChange={e => newTabStore.setHardBlockEnabled(e.currentTarget.checked)}
          />
          <span>Hard block tabs</span>
        </label>
      </Show>

      <Show when={focusSessionActive()}>
        <div class="harbor-pad">
          <div class="harbor-pad-head">
            <label for="harbor-distraction-pad" class="harbor-pad-label">Distraction pad</label>
            <span class="harbor-pad-count">{padText().length}/{DISTRACTION_PAD_MAX_LENGTH}</span>
          </div>
          <textarea
            id="harbor-distraction-pad"
            class="harbor-pad-input"
            rows={2}
            maxLength={DISTRACTION_PAD_MAX_LENGTH}
            value={padText()}
            placeholder="Park a distracting thought…"
            onInput={e => newTabStore.setDistractionPadText(e.currentTarget.value)}
          />
        </div>
      </Show>

      <Show when={pendingNote() !== null}>
        <div class="harbor-pad-prompt" role="region" aria-label="Keep this note?">
          <p class="harbor-pad-prompt-title">Keep this note?</p>
          <p class="harbor-pad-prompt-preview">{pendingNote()}</p>
          <div class="harbor-pad-prompt-actions">
            <button type="button" class="harbor-pad-btn primary" onClick={() => newTabStore.pinDistractionNote()}>Pin</button>
            <button type="button" class="harbor-pad-btn" onClick={() => newTabStore.pinAllDistractionNotes()}>Pin all</button>
            <button type="button" class="harbor-pad-btn" onClick={() => newTabStore.discardDistractionNote()}>Discard</button>
          </div>
        </div>
      </Show>

      <Show when={pinnedNotes().length > 0}>
        <ul class="harbor-pinned-notes" aria-label="Pinned notes">
          <For each={pinnedNotes()}>{(note, idx) => (
            <li class="harbor-pinned-note" title={formatPinnedTimestamp(note.timestamp)}>
              <span class="harbor-pinned-note-text">{note.text}</span>
              <button
                type="button"
                class="harbor-pinned-note-remove"
                aria-label="Remove pinned note"
                title="Remove note"
                onClick={() => newTabStore.removePinnedNote(idx())}
              >×</button>
            </li>
          )}</For>
        </ul>
      </Show>

      <div class="harbor-history">
        <button
          type="button"
          class="harbor-history-summary"
          aria-expanded={historyOpen()}
          aria-controls="harbor-history-panel"
          onClick={() => setHistoryOpen(v => !v)}
        >
          <span class="harbor-history-weekly">{weeklySummary()}</span>
          <span class="harbor-history-meta">
            <span class="harbor-history-streak">{streak()}d streak</span>
            <span class="harbor-history-chevron" aria-hidden="true">▾</span>
          </span>
        </button>

        <div
          id="harbor-history-panel"
          class="harbor-history-collapse"
          data-open={historyOpen() ? 'true' : 'false'}
          aria-hidden={!historyOpen()}
        >
          <div class="harbor-history-collapse-inner">
            <Show
              when={recentSessions().length > 0}
              fallback={<p class="harbor-history-empty">No focus sessions recorded yet.</p>}
            >
              <ul class="harbor-history-log" aria-label="Recent sessions">
                <For each={recentSessions()}>{entry => (
                  <li class="harbor-history-row">
                    <span class="harbor-history-date">{formatSessionDate(entry.startedAt)}</span>
                    <span class="harbor-history-intention">
                      {entry.intention.trim() || (entry.mode === 'break' ? 'Break' : 'Focus session')}
                    </span>
                    <span class="harbor-history-duration">{formatSessionDuration(entry.duration)}</span>
                    <span class="harbor-history-status" data-completed={entry.completed ? 'true' : 'false'}>
                      {entry.completed ? 'Completed' : 'Interrupted'}
                    </span>
                  </li>
                )}</For>
              </ul>
            </Show>
          </div>
        </div>
      </div>
    </section>
    <Show when={p.visible}>
      <span class="harbor-sr-only" role="status">{notice()}</span>
    </Show>
  </>
}
