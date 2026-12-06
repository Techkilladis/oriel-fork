import type { ID, Rect } from '../../shared/state'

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
