import { createEffect, For, on, onCleanup, Show, type JSX } from 'solid-js'
import { FOCUS_DURATIONS, SOUND_OPTIONS, type FocusMode } from './newTabStore'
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
  const ambientOn = () => { rev(); return newTabStore.isAmbientOn() }
  const sound = () => { rev(); return newTabStore.getSound() }
  const seconds = () => Math.ceil(timer().remaining / 1000)
  const digits = () => status().digits
  const running = () => status().running
  const complete = () => timer().remaining === 0
  const progress = () => {
    const total = FOCUS_DURATIONS[timer().mode]
    return Math.max(0, Math.min(1, (total - timer().remaining) / total))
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
    <section class="harbor-center harbor-focus harbor-focus-sheet" aria-label="Focus timer" hidden={!p.visible}>
      <div class="harbor-focus-head">
        <h2>{timer().mode === 'break' ? 'Restorative break' : 'Deep focus session'}</h2>
        <Show when={complete() || running()}>
          <span class="harbor-focus-badge" classList={{ running: running() && !complete() }}>
            {complete() ? 'Complete' : 'In progress'}
          </span>
        </Show>
      </div>

      <div class="harbor-timer" role="timer" aria-live="off" aria-label={`${Math.floor(seconds() / 60)} minutes and ${seconds() % 60} seconds remaining`}>{digits()}</div>

      <div class="harbor-progress-track" aria-hidden="true">
        <div class="harbor-progress-fill" style={{ transform: `scaleX(${progress()})` }} />
      </div>

      <label for="harbor-focus-intention" class="harbor-focus-prompt">
        {complete() ? 'Session complete. Take a quiet breath before starting the next block.' : 'What matters most in this block?'}
      </label>

      <input
        id="harbor-focus-intention"
        type="text"
        class="harbor-focus-input"
        value={timer().intention}
        placeholder="e.g. Finalize design tokens"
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

      <div class="harbor-focus-sound" role="group" aria-label="Ambient soundscape">
        <span class="harbor-focus-sound-label">Ambient sound</span>
        <div class="harbor-focus-sound-pills">
          <button
            type="button"
            aria-pressed={!ambientOn()}
            onClick={() => { if (ambientOn()) newTabStore.toggleAmbient() }}
          >Off</button>
          <For each={SOUND_OPTIONS}>{opt => (
            <button
              type="button"
              aria-pressed={ambientOn() && sound() === opt.id}
              onClick={() => {
                newTabStore.setSound(opt.id)
                if (!ambientOn()) newTabStore.toggleAmbient()
              }}
            >{opt.label}</button>
          )}</For>
        </div>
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
