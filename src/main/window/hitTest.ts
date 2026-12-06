import type { ID, Rect } from '../../shared/state'
import type { DragTargetResult } from '../../shared/modules/tabs'

export interface WindowHitCandidate {
  id: ID
  shy: boolean
  bounds: Rect
  visible: boolean
  minimized: boolean
}

/** Return the topmost visible, non-minimized window in z-order at `point`, excluding `sourceId`. */
export function hitTestWindow(
  candidates: readonly WindowHitCandidate[],
  sourceId: ID,
  point: { x: number; y: number },
): WindowHitCandidate | null {
  for (const c of candidates) {
    if (c.id === sourceId || !c.visible || c.minimized) continue
    const { x, y, width, height } = c.bounds
    if (point.x >= x && point.x < x + width && point.y >= y && point.y < y + height) return c
  }
  return null
}

/** Return the topmost window at `point` only if its privacy mode (`shy`) matches `tabShy`. */
export function findCompatibleDropTarget(
  candidates: readonly WindowHitCandidate[],
  sourceId: ID,
  point: { x: number; y: number },
  tabShy: boolean,
): WindowHitCandidate | null {
  const hit = hitTestWindow(candidates, sourceId, point)
  if (!hit || !!hit.shy !== tabShy) return null
  return hit
}

/** Classify what releasing a dragged tab at `point` would do: move to a compatible
 * existing window, open a new window, or no-op (pinned or sole tab over desktop). */
export function classifyDragTarget(
  candidates: readonly WindowHitCandidate[],
  sourceId: ID,
  point: { x: number; y: number },
  tab: { win: ID; pinID?: string; letter?: string; shy?: boolean } | null | undefined,
  spaceTabCount: number,
): DragTargetResult {
  if (!tab || tab.win !== sourceId || tab.pinID || tab.letter) return { kind: 'noop' }
  const hit = findCompatibleDropTarget(candidates, sourceId, point, !!tab.shy)
  if (hit) return { kind: 'move', windowId: hit.id }
  if (spaceTabCount <= 1) return { kind: 'noop' }
  return { kind: 'new' }
}
