import type { Rect } from '../../shared/state'
import type { DragTargetResult } from '../../shared/modules/tabs'

export type DragZone = 'in-window' | 'split' | 'outside'

export interface DragPointerInput {
  x: number
  y: number
  width: number
  height: number
  tab: { pinID?: string } | null | undefined
  overSplitBand?: boolean
}

export interface WindowPointInput {
  clientX: number
  clientY: number
  screenX: number
  screenY: number
  innerWidth: number
  innerHeight: number
  windowBounds?: Rect | null
}

/** Ordinary (non-pinned) tabs can detach outside the source window. */
export function isDetachEligible(tab: { pinID?: string } | null | undefined): boolean {
  return !!tab && !tab.pinID
}

/** Resolve pointer coordinates relative to the source window's content bounds.
 * In folded mode (`FoldLayer` inside `overlay`), `windowBounds` maps screen
 * coordinates onto the full window rather than the peek-sized overlay view. */
export function windowRelativePoint(input: WindowPointInput): { x: number; y: number; width: number; height: number } {
  if (input.windowBounds) {
    return {
      x: input.screenX - input.windowBounds.x,
      y: input.screenY - input.windowBounds.y,
      width: input.windowBounds.width,
      height: input.windowBounds.height,
    }
  }
  return {
    x: input.clientX,
    y: input.clientY,
    width: input.innerWidth,
    height: input.innerHeight,
  }
}

/** Classify whether a pointer drag is inside the window, over a Split View
 * band, or outside the window bounds for detachment. */
export function classifyDragPointer(input: DragPointerInput): DragZone {
  const outside = input.x < 0 || input.x > input.width || input.y < 0 || input.y > input.height
  if (outside) return isDetachEligible(input.tab) ? 'outside' : 'in-window'
  return input.overSplitBand ? 'split' : 'in-window'
}

export interface DragReleaseInput {
  id: string
  carrying: boolean
  onto: string | null
  split: { side: 'left' | 'right' | null; page: string; window?: boolean } | null
  detach: boolean
  to: number | null
  screenX: number
  screenY: number
}

export type DragReleaseAction =
  | { kind: 'click' }
  | { kind: 'split'; id: string; side: 'left' | 'right'; target: string }
  | { kind: 'detach'; id: string; screenX: number; screenY: number; newWindow?: boolean }
  | { kind: 'move'; id: string; to: number }
  | { kind: 'noop' }

/** Resolve the command to dispatch when a pointer drag ends. */
export function resolveDragRelease(input: DragReleaseInput): DragReleaseAction {
  if (!input.carrying) return { kind: 'click' }
  if (input.onto) return { kind: 'split', id: input.id, side: 'right', target: input.onto }
  // Over its own window's page without Shift: a window of its own.
  if (input.split?.window) return { kind: 'detach', id: input.id, screenX: input.screenX, screenY: input.screenY, newWindow: true }
  if (input.split?.side) return { kind: 'split', id: input.id, side: input.split.side, target: input.split.page }
  if (input.detach) return { kind: 'detach', id: input.id, screenX: input.screenX, screenY: input.screenY }
  if (input.to !== null) return { kind: 'move', id: input.id, to: input.to }
  return { kind: 'noop' }
}

/** User-facing badge label for an outside-window drag target, or null for no-op. */
export function dragBadgeLabel(target: DragTargetResult | null): 'Move to Window' | 'New Window' | null {
  if (!target || target.kind === 'noop') return null
  return target.kind === 'move' ? 'Move to Window' : 'New Window'
}

/** Clamp a floating drag preview within the visible viewport with a small margin. */
export function clampDragPreviewPosition(input: {
  x: number
  y: number
  width: number
  height: number
  viewportWidth: number
  viewportHeight: number
  margin?: number
}): { x: number; y: number } {
  const m = input.margin ?? 6
  const maxX = Math.max(m, input.viewportWidth - input.width - m)
  const maxY = Math.max(m, input.viewportHeight - input.height - m)
  return {
    x: Math.min(Math.max(m, input.x), maxX),
    y: Math.min(Math.max(m, input.y), maxY),
  }
}

function sameDragTarget(a: DragTargetResult | null, b: DragTargetResult | null): boolean {
  if (a === b) return true
  if (!a || !b || a.kind !== b.kind) return false
  return a.kind === 'move' && b.kind === 'move' ? a.windowId === b.windowId : true
}

/** Deduplicate and coalesce live `tab.dragTarget` queries during pointermove. */
export function createDragTargetTracker(
  queryFn: (id: string, screenX: number, screenY: number) => Promise<DragTargetResult>,
  onChange: (target: DragTargetResult | null) => void,
): {
  update: (id: string, screenX: number, screenY: number) => void
  reset: () => void
} {
  let gen = 0
  let inFlight = false
  let lastKey: string | null = null
  let pending: { id: string; x: number; y: number; key: string } | null = null
  let current: DragTargetResult | null = null

  const run = (id: string, x: number, y: number, key: string) => {
    const myGen = gen
    inFlight = true
    lastKey = key
    void queryFn(id, x, y).then(
      res => {
        if (myGen !== gen) return
        inFlight = false
        if (!sameDragTarget(current, res)) {
          current = res
          onChange(res)
        }
        if (pending && pending.key !== key) {
          const next = pending
          pending = null
          run(next.id, next.x, next.y, next.key)
        } else {
          pending = null
        }
      },
      () => {
        if (myGen !== gen) return
        inFlight = false
        pending = null
      },
    )
  }

  return {
    update(id, screenX, screenY) {
      const x = Math.round(screenX)
      const y = Math.round(screenY)
      const key = `${id}:${x}:${y}`
      if (inFlight) {
        pending = { id, x, y, key }
        return
      }
      if (key === lastKey) return
      run(id, x, y, key)
    },
    reset() {
      gen++
      inFlight = false
      lastKey = null
      pending = null
      if (current !== null) {
        current = null
        onChange(null)
      }
    },
  }
}
