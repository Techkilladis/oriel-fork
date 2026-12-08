import { createEffect, createSignal, onCleanup, Show } from 'solid-js'
import { activeTab } from '../lib/store'

/**
 * 4px progressive loading bar spanning the topmost edge of the window.
 * Trickles smoothly while the active non-empty tab is loading, then
 * completes to 100% and fades out on load completion.
 */
export function TopLoadingBar(p: { onVisible?: (visible: boolean) => void }) {
  const loading = () => !!activeTab()?.loading && !activeTab()?.empty
  const tabId = () => activeTab()?.id

  const [visible, setVisible] = createSignal(false)
  const [fading, setFading] = createSignal(false)
  const [width, setWidth] = createSignal(0)
  const [durationMs, setDurationMs] = createSignal(0)
  const [easing, setEasing] = createSignal('cubic-bezier(0.22, 1, 0.36, 1)')

  const show = (v: boolean) => {
    setVisible(v)
    p.onVisible?.(v)
  }

  let lastTab: string | undefined
  let wasLoading = false
  let timers: ReturnType<typeof setTimeout>[] = []

  const clearTimers = () => {
    for (const t of timers) clearTimeout(t)
    timers = []
  }

  onCleanup(() => {
    clearTimers()
    p.onVisible?.(false)
  })

  createEffect(() => {
    const id = tabId()
    const isLoading = loading()
    const tabChanged = id !== lastTab
    lastTab = id

    if (isLoading) {
      clearTimers()
      setFading(false)
      show(true)
      setDurationMs(0)
      setWidth(0)

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setEasing('cubic-bezier(0.22, 1, 0.36, 1)')
          setDurationMs(260)
          setWidth(32)
        })
      })

      timers.push(setTimeout(() => {
        setEasing('cubic-bezier(0.1, 0.8, 0.2, 1)')
        setDurationMs(2400)
        setWidth(88)
      }, 280))

      wasLoading = true
      return
    }

    if (wasLoading && !tabChanged) {
      clearTimers()
      setEasing('cubic-bezier(0.22, 1, 0.36, 1)')
      setDurationMs(180)
      setWidth(100)

      timers.push(setTimeout(() => {
        setFading(true)
      }, 180))

      timers.push(setTimeout(() => {
        show(false)
        setFading(false)
        setDurationMs(0)
        setWidth(0)
      }, 400))
    } else {
      clearTimers()
      show(false)
      setFading(false)
      setDurationMs(0)
      setWidth(0)
    }

    wasLoading = false
  })

  return (
    <Show when={visible()}>
      <div class="top-loading-bar" classList={{ fading: fading() }} data-window-ui="loading-line" aria-hidden="true">
        <span
          style={{
            width: `${width()}%`,
            'transition-property': 'width',
            'transition-duration': `${durationMs()}ms`,
            'transition-timing-function': easing(),
          }}
        />
      </div>
    </Show>
  )
}
