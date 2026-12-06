import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { classifyDragPointer, isDetachEligible, resolveDragRelease, windowRelativePoint } from '../src/ui/lib/dragBoundary.ts'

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
})
