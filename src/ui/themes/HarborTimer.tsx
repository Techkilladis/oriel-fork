import { createEffect, createSignal, on, onCleanup, type JSX } from 'solid-js'

const duration = { focus: 25 * 60_000, break: 5 * 60_000 }
type Mode = keyof typeof duration

// A renderer has one timer per window. Keep the deadline across tab switches.
let saved: { mode: Mode; remaining: number; deadline: number | null } =
  { mode: 'focus', remaining: duration.focus, deadline: null }

export function HarborTimer(p: { visible: boolean; resetIcon: JSX.Element }) {
  const [timer, setTimer] = createSignal(saved)
  const [notice, setNotice] = createSignal('')
  const update = (next: typeof saved) => { saved = next; setTimer(next) }
  const seconds = () => Math.ceil(timer().remaining / 1000)
  const digits = () => [Math.floor(seconds() / 60), seconds() % 60].map(n => String(n).padStart(2, '0')).join(':')
  const label = () => timer().deadline !== null ? 'Pause' : !timer().remaining ? 'Start again' :
    timer().remaining < duration[timer().mode] ? 'Resume' : timer().mode === 'focus' ? 'Start focus' : 'Start break'

  function tick() {
    const current = timer()
    if (current.deadline === null) return
    const remaining = Math.max(0, Math.min(duration[current.mode], current.deadline - Date.now()))
    if (remaining === 0) {
      update({ ...current, remaining, deadline: null })
      setNotice(current.mode === 'focus' ? 'Focus session complete.' : 'Break complete.')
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

  const reset = (mode: Mode) => update({ mode, remaining: duration[mode], deadline: null })

  function toggle() {
    const current = timer()
    if (current.deadline !== null) {
      const remaining = Math.max(0, Math.min(duration[current.mode], current.deadline - Date.now()))
      update({ ...current, remaining, deadline: null })
      setNotice(remaining ? 'Timer paused.' : current.mode === 'focus' ? 'Focus session complete.' : 'Break complete.')
    } else {
      const remaining = current.remaining || duration[current.mode]
      update({ ...current, remaining, deadline: Date.now() + remaining })
      setNotice('Timer started.')
    }
  }

  return <>
    <section class="harbor-center harbor-focus" aria-label="Focus timer" hidden={!p.visible}>
      <div class="harbor-modes" role="group" aria-label="Timer duration">
        <button type="button" aria-pressed={timer().mode === 'focus'} onClick={() => { if (timer().mode !== 'focus') reset('focus') }}>Focus</button>
        <button type="button" aria-pressed={timer().mode === 'break'} onClick={() => { if (timer().mode !== 'break') reset('break') }}>Break</button>
      </div>
      <div class="harbor-timer" role="timer" aria-label={`${Math.floor(seconds() / 60)} minutes and ${seconds() % 60} seconds remaining`}>{digits()}</div>
      <div class="harbor-actions">
        <button type="button" class="harbor-primary" onClick={toggle}>{label()}</button>
        <button type="button" class="harbor-icon" aria-label="Reset timer" title="Reset timer" onClick={() => { reset(timer().mode); setNotice('Timer reset.') }}>{p.resetIcon}</button>
      </div>
    </section>
    <span class="harbor-sr-only" role="status">{notice()}</span>
  </>
}
