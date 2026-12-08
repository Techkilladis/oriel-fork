// The update at launch, over the window (the user's wish, 24 Nov 2026): a
// plate with the new version and its notes in brief, Update and Restart,
// and an X that puts it away until a newer version comes (updates.dismissed).
// Measures of the Plate (studio/02 §4.6): 460 wide as the Mac's What's New
// card, padding 22, title 17 semibold, corners 16, the panels' veil.

import { onCleanup, onMount, Show } from 'solid-js'
import { brand } from '../../shared/brand'
import { state, cmd } from '../lib/store'
import { bytes, rate } from './Downloads'
import { Symbol } from './symbols'

export function UpdatePopup() {
  const u = () => state.settings?.update ?? null
  const title = () => {
    const v = u()
    if (!v) return ''
    return v.fetching
      ? `Downloading ${brand.name} ${v.version}…`
      : v.ready
        ? `${brand.name} ${v.version} is ready`
        : `${brand.name} ${v.version} is available`
  }
  const percent = () => {
    const p = u()?.percent
    return typeof p === 'number' && Number.isFinite(p) ? Math.max(0, Math.min(100, p)) : null
  }
  const progressDetail = () => {
    const v = u()
    if (!v || !v.fetching) return ''
    const parts: string[] = []
    if (typeof v.transferred === 'number' && typeof v.total === 'number' && v.total > 0) {
      parts.push(`${bytes(v.transferred)} of ${bytes(v.total)}`)
    } else if (typeof v.transferred === 'number' && v.transferred > 0) {
      parts.push(`${bytes(v.transferred)} downloaded`)
    } else {
      parts.push('Downloading differential update…')
    }
    if (typeof v.bytesPerSecond === 'number' && v.bytesPerSecond > 0) {
      parts.push(rate(v.bytesPerSecond))
    }
    return parts.join(' · ')
  }
  const dismiss = () => void cmd({ do: 'update.dismiss' })
  onMount(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); dismiss() } }
    window.addEventListener('keydown', key)
    onCleanup(() => window.removeEventListener('keydown', key))
  })
  return (
    <Show when={u()}>{v => (
      <div class="up-veil">
        <div class="up-plate plate plate-modal" role="dialog" aria-modal="true" aria-label={title()}>
          <div class="up-head">
            <span class="icon-box-32"><Symbol name="arrow.down.circle" size={16} weight="regular" /></span>
            <h2 class="up-title">{title()}</h2>
            <button class="up-x" title="Later   esc" aria-label="Close" onClick={dismiss}><Symbol name="xmark" size={11} weight="medium" /></button>
          </div>
          <p class="up-notes">
            {v().notes ?? (v().ready
              ? `${brand.name} ${v().version} has been downloaded. Shall we restart to apply the update?`
              : `A new ${brand.name} release is available. Would you like to download and install it now, or later?`)}
          </p>
          <Show when={v().fetching}>
            <div class="up-progress">
              <div
                class="dl-track"
                classList={{ unknown: percent() === null }}
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent() === null ? undefined : Math.round(percent()!)}
              >
                <i style={{ width: percent() === null ? undefined : `${percent()!}%` }} />
              </div>
              <div class="up-progress-meta">
                <span>{progressDetail()}</span>
                <Show when={percent() !== null}>
                  <span>{`${Math.round(percent()!)}%`}</span>
                </Show>
              </div>
            </div>
          </Show>
          <div class="up-foot">
            <button class="pill-st" onClick={dismiss}>Later</button>
            <button class="pill-st filled up-go" disabled={v().fetching} onClick={() => void cmd({ do: 'update.now' })}>
              {v().fetching
                ? (percent() !== null
                  ? (Math.round(percent()!) >= 100 ? 'Applying update…' : `Downloading ${Math.round(percent()!)}%`)
                  : 'Downloading…')
                : v().ready ? 'Restart now' : 'Download'}
            </button>
          </div>
        </div>
      </div>
    )}</Show>
  )
}
