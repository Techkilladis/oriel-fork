import type { Rect } from '../../shared/state'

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
  split: { side: 'left' | 'right' | null; page: string } | null
  detach: boolean
  to: number | null
  screenX: number
  screenY: number
}

export type DragReleaseAction =
  | { kind: 'click' }
  | { kind: 'split'; id: string; side: 'left' | 'right'; target: string }
  | { kind: 'detach'; id: string; screenX: number; screenY: number }
  | { kind: 'move'; id: string; to: number }
  | { kind: 'noop' }

/** Resolve the command to dispatch when a pointer drag ends. */
export function resolveDragRelease(input: DragReleaseInput): DragReleaseAction {
  if (!input.carrying) return { kind: 'click' }
  if (input.onto) return { kind: 'split', id: input.id, side: 'right', target: input.onto }
  if (input.split?.side) return { kind: 'split', id: input.id, side: input.split.side, target: input.split.page }
  if (input.detach) return { kind: 'detach', id: input.id, screenX: input.screenX, screenY: input.screenY }
  if (input.to !== null) return { kind: 'move', id: input.id, to: input.to }
  return { kind: 'noop' }
}
