import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { computeDetachedWindowBounds } from '../src/main/window/detachBounds.ts'

describe('computeDetachedWindowBounds', () => {
  const workArea = { x: 0, y: 0, width: 1920, height: 1040 }
  const room = { top: 30, right: 40, bottom: 50, left: 40 }

  it('matches source window visual size and positions near drop coordinates', () => {
    const b = computeDetachedWindowBounds({
      drop: { x: 900, y: 300 },
      workArea,
      sourceSize: { width: 1000, height: 700 },
      margin: room,
    })
    assert.equal(b.width, 1000 + room.left + room.right)
    assert.equal(b.height, 700 + room.top + room.bottom)
    // Visual rect: x = 900 - 500 = 400, y = 300 - 24 = 276
    assert.equal(b.x, 400 - room.left)
    assert.equal(b.y, 276 - room.top)
  })

  it('uses default 1180x780 visual size when sourceSize is null (maximized or fullscreen)', () => {
    const b = computeDetachedWindowBounds({
      drop: { x: 960, y: 500 },
      workArea,
      sourceSize: null,
      margin: room,
    })
    assert.equal(b.width, 1180 + room.left + room.right)
    assert.equal(b.height, 780 + room.top + room.bottom)
  })

  it('clamps window inside target display workArea on multi-monitor and taskbar edges', () => {
    const secondaryWorkArea = { x: -1920, y: 40, width: 1920, height: 1000 }
    // Drop near top-left edge of secondary monitor
    const topLeft = computeDetachedWindowBounds({
      drop: { x: -1900, y: 45 },
      workArea: secondaryWorkArea,
      sourceSize: { width: 900, height: 600 },
    })
    assert.equal(topLeft.x, -1920)
    assert.equal(topLeft.y, 40)

    // Drop near bottom-right edge of secondary monitor
    const bottomRight = computeDetachedWindowBounds({
      drop: { x: -10, y: 1030 },
      workArea: secondaryWorkArea,
      sourceSize: { width: 900, height: 600 },
    })
    assert.equal(bottomRight.x, -1920 + 1920 - 900)
    assert.equal(bottomRight.y, 40 + 1000 - 600)
  })

  it('clamps window dimensions when workArea is smaller than source or default size', () => {
    const smallWorkArea = { x: 0, y: 0, width: 800, height: 600 }
    const b = computeDetachedWindowBounds({
      drop: { x: 400, y: 300 },
      workArea: smallWorkArea,
      sourceSize: null,
    })
    assert.equal(b.width, 800)
    assert.equal(b.height, 600)
    assert.equal(b.x, 0)
    assert.equal(b.y, 0)
  })
})
