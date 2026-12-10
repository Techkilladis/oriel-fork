import type { Insets } from '../../shared/modules/window'
import type { Rect } from '../../shared/state'

const DEFAULT_SIZE = { width: 1180, height: 780, minWidth: 640, minHeight: 420 }
const DROP_TOP_OFFSET = 24
const ZERO_MARGIN: Insets = { top: 0, right: 0, bottom: 0, left: 0 }

export interface DetachedBoundsInput {
  drop: { x: number; y: number }
  workArea: Rect
  sourceSize?: { width: number; height: number } | null
  margin?: Insets
}

/** Compute outer BaseWindow bounds for a detached window near `drop`, sized to
 * `sourceSize` (or default 1180x780) and clamped inside `workArea`. */
export function computeDetachedWindowBounds(input: DetachedBoundsInput): Rect {
  const { drop, workArea, sourceSize } = input
  const m = input.margin ?? ZERO_MARGIN

  const targetW = sourceSize ? Math.max(DEFAULT_SIZE.minWidth, sourceSize.width) : DEFAULT_SIZE.width
  const targetH = sourceSize ? Math.max(DEFAULT_SIZE.minHeight, sourceSize.height) : DEFAULT_SIZE.height
  const width = Math.min(targetW, workArea.width)
  const height = Math.min(targetH, workArea.height)

  const rawX = Math.round(drop.x - width / 2)
  const rawY = Math.round(drop.y - DROP_TOP_OFFSET)
  const x = Math.max(workArea.x, Math.min(rawX, workArea.x + workArea.width - width))
  const y = Math.max(workArea.y, Math.min(rawY, workArea.y + workArea.height - height))

  return {
    x: x - m.left,
    y: y - m.top,
    width: width + m.left + m.right,
    height: height + m.top + m.bottom,
  }
}
