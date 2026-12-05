import { createEffect, createSignal, For, on, onCleanup, Show, type JSX } from 'solid-js'
import { canopyAudio } from './canopyAudio'

const duration = {
  focus15: 15 * 60_000,
  focus25: 25 * 60_000,
  focus45: 45 * 60_000,
  break: 5 * 60_000,
} as const
type Mode = keyof typeof duration

const MODE_LABELS: { id: Mode; label: string }[] = [
  { id: 'focus15', label: '15m' },
  { id: 'focus25', label: '25m' },
  { id: 'focus45', label: '45m' },
  { id: 'break', label: 'Break' },
]

// A renderer has one timer per window. Keep the deadline across tab switches.
let saved: { mode: Mode; remaining: number; deadline: number | null; intention: string } = {
  mode: 'focus25',
  remaining: duration.focus25,
  deadline: null,
  intention: 'Review quarterly design notes',
}

export function HarborTimer(p: {
  visible: boolean
  resetIcon: JSX.Element
  onStatusChange?: (status: { running: boolean; digits: string }) => void
}) {
  const [timer, setTimer] = createSignal(saved)
  const [notice, setNotice] = createSignal('')
  const update = (next: typeof saved) => { saved = next; setTimer(next) }
  const seconds = () => Math.ceil(timer().remaining / 1000)
  const digits = () => [Math.floor(seconds() / 60), seconds() % 60].map(n => String(n).padStart(2, '0')).join(':')
  const running = () => timer().deadline !== null
  const complete = () => timer().remaining === 0
  const label = () =>
    running()
      ? 'Pause'
      : complete()
        ? 'Start another'
        : timer().remaining < duration[timer().mode]
          ? 'Resume focus'
          : timer().mode === 'break'
            ? 'Start break'
            : 'Start focus'

  createEffect(() => {
    p.onStatusChange?.({ running: running(), digits: digits() })
  })

  function tick() {
    const current = timer()
    if (current.deadline === null) return
    const remaining = Math.max(0, Math.min(duration[current.mode], current.deadline - Date.now()))
    if (remaining === 0) {
      update({ ...current, remaining, deadline: null })
      setNotice(current.mode === 'break' ? 'Break complete.' : 'Focus session complete.')
      canopyAudio.playChime()
    } else if (Math.ceil(remaining / 1000) !== seconds()) {
      update({ ...current, remaining })
    }
  }

  createEffect(on(() => timer().deadline, deadline => {
    if (deadline === null) return
    tick()
    const interval = setInterval(() => { if (!document.hidden) tick() }, 250)
    document.addEventListener('visibilitychange', tick)
    onCleanup(() => { clearInterval(interval); document.removeEventListener('visibilitychange', tick) })
  }))

  const reset = (mode: Mode) => update({ ...timer(), mode, remaining: duration[mode], deadline: null })

  function toggle() {
    const current = timer()
    if (current.deadline !== null) {
      const remaining = Math.max(0, Math.min(duration[current.mode], current.deadline - Date.now()))
      update({ ...current, remaining, deadline: null })
      setNotice(remaining ? 'Timer paused.' : current.mode === 'break' ? 'Break complete.' : 'Focus session complete.')
    } else if (current.remaining === 0) {
      reset(current.mode)
      setNotice('Timer reset.')
    } else {
      const remaining = current.remaining || duration[current.mode]
      update({ ...current, remaining, deadline: Date.now() + remaining })
      setNotice('Timer started.')
    }
  }

  return <>
    <section class="harbor-center harbor-focus canopy-focus-card" aria-label="Focus timer" hidden={!p.visible}>
      <div class="canopy-focus-eyebrow">
        <span>{timer().mode === 'break' ? 'Restorative Break' : 'Deep Focus Session'}</span>
        <Show when={complete()}><span class="canopy-focus-badge">Complete</span></Show>
      </div>
      <div class="harbor-timer" role="timer" aria-live="off" aria-label={`${Math.floor(seconds() / 60)} minutes and ${seconds() % 60} seconds remaining`}>{digits()}</div>
      <p class="canopy-focus-prompt">
        {complete() ? 'Focus block complete. Take a quiet breath before your next block.' : 'What is your main focus for this block?'}
      </p>
      <input
        type="text"
        class="canopy-focus-input"
        aria-label="Current focus task"
        value={timer().intention}
        placeholder="Name your focus intention"
        onInput={e => update({ ...timer(), intention: e.currentTarget.value })}
      />
      <div class="harbor-modes" role="group" aria-label="Timer duration" title={running() ? 'Pause timer to change duration' : undefined}>
        <For each={MODE_LABELS}>{m => (
          <button
            type="button"
            disabled={running()}
            aria-pressed={timer().mode === m.id}
            onClick={() => { if (!running() && timer().mode !== m.id) reset(m.id) }}
          >{m.label}</button>
        )}</For>
      </div>
      <div class="harbor-actions">
        <button type="button" class="harbor-primary" onClick={toggle}>{label()}</button>
        <button
          type="button"
          class="harbor-icon"
          disabled={!running() && timer().remaining === duration[timer().mode]}
          aria-label="Reset timer"
          title="Reset timer"
          onClick={() => { reset(timer().mode); setNotice('Timer reset.') }}
        >{p.resetIcon}</button>
      </div>
    </section>
    <span class="harbor-sr-only" role="status">{notice()}</span>
  </>
}
