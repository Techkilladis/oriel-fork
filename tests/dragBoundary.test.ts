import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  classifyDragPointer,
  clampDragPreviewPosition,
  createDragTargetTracker,
  dragBadgeLabel,
  isDetachEligible,
  resolveDragRelease,
  windowRelativePoint,
} from '../src/ui/lib/dragBoundary.ts'
import type { DragTargetResult } from '../src/shared/modules/tabs.ts'

describe('dragBoundary', () => {
  it('classifies ordinary non-pinned tabs outside window bounds as outside', () => {
    const ordinary = { id: 't1' }
    assert.equal(isDetachEligible(ordinary), true)
    assert.equal(classifyDragPointer({ x: -1, y: 100, width: 1000, height: 700, tab: ordinary }), 'outside')
    assert.equal(classifyDragPointer({ x: 1001, y: 100, width: 1000, height: 700, tab: ordinary }), 'outside')
    assert.equal(classifyDragPointer({ x: 200, y: -5, width: 1000, height: 700, tab: ordinary }), 'outside')
    assert.equal(classifyDragPointer({ x: 200, y: 705, width: 1000, height: 700, tab: ordinary }), 'outside')
    assert.equal(classifyDragPointer({ x: 0, y: 0, width: 1000, height: 700, tab: ordinary }), 'in-window')
    assert.equal(classifyDragPointer({ x: 1000, y: 700, width: 1000, height: 700, tab: ordinary }), 'in-window')
  })

  it('never classifies pinned tabs as outside even beyond window bounds', () => {
    const pinned = { id: 'p1', pinID: 'pin-1' }
    assert.equal(isDetachEligible(pinned), false)
    assert.equal(isDetachEligible(null), false)
    assert.equal(classifyDragPointer({ x: -50, y: 100, width: 1000, height: 700, tab: pinned }), 'in-window')
    assert.equal(classifyDragPointer({ x: 1200, y: 100, width: 1000, height: 700, tab: pinned }), 'in-window')
  })

  it('preserves Split View band classification inside window bounds', () => {
    const ordinary = { id: 't1' }
    assert.equal(
      classifyDragPointer({ x: 300, y: 200, width: 1000, height: 700, tab: ordinary, overSplitBand: true }),
      'split',
    )
    assert.equal(
      classifyDragPointer({ x: -10, y: 200, width: 1000, height: 700, tab: ordinary, overSplitBand: true }),
      'outside',
    )
  })

  it('resolves window-relative pointer coordinates for normal and folded overlay modes', () => {
    assert.deepEqual(
      windowRelativePoint({ clientX: 50, clientY: 80, screenX: 150, screenY: 180, innerWidth: 1200, innerHeight: 800 }),
      { x: 50, y: 80, width: 1200, height: 800 },
    )
    // Folded sidebar in overlay: overlay innerWidth is only 252px, but windowBounds is 1200x800 at (100, 100)
    // Pointer at screenX=400 is inside the source window (x=300) even though clientX > 252!
    assert.deepEqual(
      windowRelativePoint({
        clientX: 300,
        clientY: 80,
        screenX: 400,
        screenY: 180,
        innerWidth: 252,
        innerHeight: 800,
        windowBounds: { x: 100, y: 100, width: 1200, height: 800 },
      }),
      { x: 300, y: 80, width: 1200, height: 800 },
    )
  })

  it('classifies folded top tab strip drags using full window bounds', () => {
    const ordinary = { id: 't1' }
    const pinned = { id: 'p1', pinID: 'pin-1' }
    const windowBounds = { x: 100, y: 100, width: 1200, height: 800 }

    // Folded top strip overlay is only 52px tall, but dragging down onto the page
    // at screenY=300 (y=200 in window) is still inside the window.
    const overPage = windowRelativePoint({
      clientX: 400,
      clientY: 200,
      screenX: 500,
      screenY: 300,
      innerWidth: 1200,
      innerHeight: 52,
      windowBounds,
    })
    assert.equal(classifyDragPointer({ ...overPage, tab: ordinary }), 'in-window')
    assert.equal(classifyDragPointer({ ...overPage, tab: ordinary, overSplitBand: true }), 'split')

    // Dragging above or past the window edges classifies as outside for ordinary tabs, never for pinned tabs.
    const aboveWindow = windowRelativePoint({
      clientX: 400,
      clientY: -20,
      screenX: 500,
      screenY: 80,
      innerWidth: 1200,
      innerHeight: 52,
      windowBounds,
    })
    assert.equal(classifyDragPointer({ ...aboveWindow, tab: ordinary }), 'outside')
    assert.equal(classifyDragPointer({ ...aboveWindow, tab: pinned }), 'in-window')
  })

  it('opens a tab let go over its own page without Shift in a new window', () => {
    assert.deepEqual(
      resolveDragRelease({
        id: 't1',
        carrying: true,
        onto: null,
        split: { side: null, page: 't2', window: true },
        detach: false,
        to: null,
        screenX: 600,
        screenY: 400,
      }),
      { kind: 'detach', id: 't1', screenX: 600, screenY: 400, newWindow: true },
    )
  })

  it('resolves top tab strip release into detach, split, move, or noop', () => {
    assert.deepEqual(
      resolveDragRelease({
        id: 't1',
        carrying: true,
        onto: null,
        split: null,
        detach: true,
        to: null,
        screenX: 1450,
        screenY: 320,
      }),
      { kind: 'detach', id: 't1', screenX: 1450, screenY: 320 },
    )
    assert.deepEqual(
      resolveDragRelease({
        id: 't1',
        carrying: true,
        onto: null,
        split: { side: 'left', page: 't2' },
        detach: false,
        to: null,
        screenX: 120,
        screenY: 300,
      }),
      { kind: 'split', id: 't1', side: 'left', target: 't2' },
    )
    assert.deepEqual(
      resolveDragRelease({
        id: 't1',
        carrying: true,
        onto: null,
        split: null,
        detach: false,
        to: null,
        screenX: 600,
        screenY: 400,
      }),
      { kind: 'noop' },
    )
    assert.deepEqual(
      resolveDragRelease({
        id: 't1',
        carrying: true,
        onto: null,
        split: null,
        detach: false,
        to: 2,
        screenX: 300,
        screenY: 20,
      }),
      { kind: 'move', id: 't1', to: 2 },
    )
  })

  it('maps drag target results to user-facing badge labels', () => {
    assert.equal(dragBadgeLabel({ kind: 'move', windowId: 'w2' }), 'Move to Window')
    assert.equal(dragBadgeLabel({ kind: 'new' }), 'New Window')
    assert.equal(dragBadgeLabel({ kind: 'noop' }), null)
    assert.equal(dragBadgeLabel(null), null)
  })

  it('clamps floating drag preview within viewport bounds', () => {
    assert.deepEqual(
      clampDragPreviewPosition({ x: -120, y: 950, width: 180, height: 48, viewportWidth: 1000, viewportHeight: 700 }),
      { x: 6, y: 646 },
    )
    assert.deepEqual(
      clampDragPreviewPosition({ x: 1200, y: -40, width: 180, height: 48, viewportWidth: 1000, viewportHeight: 700 }),
      { x: 814, y: 6 },
    )
    // Folded top strip (52px tall): still clamps safely without negative coordinates
    assert.deepEqual(
      clampDragPreviewPosition({ x: 400, y: 80, width: 180, height: 40, viewportWidth: 1000, viewportHeight: 52 }),
      { x: 400, y: 6 },
    )
  })

  it('deduplicates, coalesces, and cancels stale drag target queries', async () => {
    const calls: Array<{ id: string; x: number; y: number }> = []
    const resolvers: Array<(r: DragTargetResult) => void> = []
    const observed: Array<DragTargetResult | null> = []

    const tracker = createDragTargetTracker(
      (id, x, y) => {
        calls.push({ id, x, y })
        return new Promise<DragTargetResult>(resolve => {
          resolvers.push(resolve)
        })
      },
      target => observed.push(target),
    )

    // Duplicate rounded coordinates should not trigger a second query
    tracker.update('t1', 100.2, 200.4)
    tracker.update('t1', 100.4, 199.8)
    assert.equal(calls.length, 1)

    // While in-flight, new coordinates coalesce to the latest pending position
    tracker.update('t1', 150, 220)
    tracker.update('t1', 300, 400)
    assert.equal(calls.length, 1)

    resolvers[0]({ kind: 'new' })
    await Promise.resolve()
    assert.deepEqual(observed, [{ kind: 'new' }])
    assert.equal(calls.length, 2)
    assert.deepEqual(calls[1], { id: 't1', x: 300, y: 400 })

    // Resetting while a query is in flight ignores the stale response and clears state
    tracker.reset()
    resolvers[1]({ kind: 'move', windowId: 'w2' })
    await Promise.resolve()
    assert.deepEqual(observed, [{ kind: 'new' }, null])
  })
})
