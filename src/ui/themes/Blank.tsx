// The blank tab's pieces: calm Night (Dusk) Linen & Stone surface for private
// blank tabs (zero procedural artwork) and a quiet door to Settings.

import { Show } from 'solid-js'
import { activeTab, cmd } from '../lib/store'

/** Quiet Night (Dusk) Linen & Stone backdrop for private/shy blank tabs only. */
export function BlankWall() {
  return (
    <Show when={activeTab()?.shy}>
      <div class="blank-night" data-look="dark" aria-hidden="true" />
    </Show>
  )
}

/** A gear of six teeth in the 16 box, 1.5 strokes with round ends. */
const gear = (() => {
  const c = 8, body = 4.6, tip = 6.5, n = 6
  const at = (r: number, deg: number) => {
    const a = (deg * Math.PI) / 180
    return `${(c + r * Math.cos(a)).toFixed(2)} ${(c + r * Math.sin(a)).toFixed(2)}`
  }
  let d = ''
  for (let i = 0; i < n; i++) {
    const t = i * (360 / n) - 90
    d += `${i ? 'L' : 'M'}${at(body, t - 15)}L${at(tip, t - 9)}L${at(tip, t + 9)}L${at(body, t + 15)}`
    d += `A${body} ${body} 0 0 1 ${at(body, t + 360 / n - 15)}`
  }
  return d + 'Z'
})()

export function Gear(p: { pt?: number }) {
  const box = () => +((p.pt ?? 11) * 1.1).toFixed(2)
  return (
    <svg width={box()} height={box()} viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"
      stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={gear} />
      <circle cx="8" cy="8" r="1.9" />
    </svg>
  )
}

/** The door to Settings in the card's bottom right corner (used on private blank tabs). */
export function SettingsDoor() {
  return (
    <button class="blank-door" classList={{ themed: !!activeTab()?.shy }} title="Settings" aria-label="Settings"
      onClick={() => void cmd({ do: 'app.settings' })}>
      <Gear pt={11} />
    </button>
  )
}
