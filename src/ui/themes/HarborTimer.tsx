import { createEffect, For, on, onCleanup, Show, type JSX } from 'solid-js'
import { FOCUS_DURATIONS, type FocusMode } from './newTabStore'
import { newTabStore, useNewTabRev } from './newTabInstance'

const MODE_LABELS: { id: FocusMode; label: string }[] = [
  { id: 'focus15', label: '15m' },
  { id: 'focus25', label: '25m' },
  { id: 'focus45', label: '45m' },
  { id: 'break', label: 'Break' },
]

export function HarborTimer(p: {
  visible: boolean
  resetIcon: JSX.Element
}) {
  const rev = useNewTabRev()
  const timer = () => { rev(); return newTabStore.getTimer() }
  const notice = () => { rev(); return newTabStore.getNotice() }
  const status = () => { rev(); return newTabStore.timerStatus() }
  const seconds = () => Math.ceil(timer().remaining / 1000)
  const digits = () => status().digits
  const running = () => status().running
  const complete = () => timer().remaining === 0
  const progress = () => {
    const total = FOCUS_DURATIONS[timer().mode]
    return Math.max(0, Math.min(100, ((total - timer().remaining) / total) * 100))
  }
  const label = () =>
    running()
      ? 'Pause'
      : complete()
        ? 'Start another'
        : timer().remaining < FOCUS_DURATIONS[timer().mode]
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

  return <>
    <section class="harbor-center harbor-focus vellum-focus-sheet" aria-label="Focus timer" hidden={!p.visible}>
      <div class="vellum-focus-head">
        <h2>{timer().mode === 'break' ? 'Restorative Break' : 'Deep Focus Session'}</h2>
        <Show when={complete()}><span class="canopy-focus-badge">Complete</span></Show>
      </div>

      <div class="harbor-timer" role="timer" aria-live="off" aria-label={`${Math.floor(seconds() / 60)} minutes and ${seconds() % 60} seconds remaining`}>{digits()}</div>

      <div class="vellum-progress-track" aria-hidden="true">
        <div class="vellum-progress-fill" style={{ width: `${progress()}%` }} />
      </div>

      <p class="canopy-focus-prompt">
        {complete() ? 'Focus block complete. Take a quiet breath before your next block.' : 'What is your main focus for this block?'}
      </p>

      <input
        type="text"
        class="canopy-focus-input"
        aria-label="Current focus task"
        value={timer().intention}
        placeholder="e.g. Review quarterly design notes"
        onInput={e => newTabStore.setIntention(e.currentTarget.value)}
      />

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
          disabled={!running() && timer().remaining === FOCUS_DURATIONS[timer().mode]}
          aria-label="Reset timer"
          title="Reset timer"
          onClick={() => { newTabStore.resetTimer(timer().mode); newTabStore.setTimerNotice('Timer reset.') }}
        >{p.resetIcon}</button>
      </div>
    </section>
    <span class="harbor-sr-only" role="status">{notice()}</span>
  </>
}
