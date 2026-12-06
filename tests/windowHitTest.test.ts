import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { findCompatibleDropTarget, hitTestWindow, type WindowHitCandidate } from '../src/main/window/hitTest.ts'

const win = (
  id: string,
  bounds: { x: number; y: number; width: number; height: number },
  opts: Partial<Omit<WindowHitCandidate, 'id' | 'bounds'>> = {},
): WindowHitCandidate => ({
  id,
  bounds,
  shy: false,
  visible: true,
  minimized: false,
  ...opts,
})

describe('hitTestWindow & findCompatibleDropTarget', () => {
  it('returns the topmost visible non-minimized window at the point excluding sourceId', () => {
    const src = win('src', { x: 0, y: 0, width: 800, height: 600 })
    const front = win('front', { x: 500, y: 100, width: 600, height: 500 })
    const back = win('back', { x: 400, y: 50, width: 800, height: 600 })

    const hit = hitTestWindow([src, front, back], 'src', { x: 600, y: 200 })
    assert.equal(hit?.id, 'front')
  })

  it('skips hidden and minimized windows', () => {
    const src = win('src', { x: 0, y: 0, width: 400, height: 400 })
    const hidden = win('hidden', { x: 400, y: 0, width: 600, height: 600 }, { visible: false })
    const minimized = win('min', { x: 400, y: 0, width: 600, height: 600 }, { minimized: true })
    const visible = win('vis', { x: 400, y: 0, width: 600, height: 600 })

    const hit = hitTestWindow([src, hidden, minimized, visible], 'src', { x: 500, y: 200 })
    assert.equal(hit?.id, 'vis')
  })

  it('returns null when point is over desktop or only over sourceId', () => {
    const src = win('src', { x: 0, y: 0, width: 800, height: 600 })
    const other = win('other', { x: 900, y: 0, width: 500, height: 500 })

    assert.equal(hitTestWindow([src, other], 'src', { x: 200, y: 200 }), null)
    assert.equal(hitTestWindow([src, other], 'src', { x: 850, y: 200 }), null)
  })

  it('returns null from findCompatibleDropTarget when topmost hit is privacy-mismatched even if a compatible window is behind it', () => {
    const src = win('src', { x: 0, y: 0, width: 400, height: 400 }, { shy: false })
    const shyFront = win('shy-front', { x: 500, y: 100, width: 600, height: 500 }, { shy: true })
    const normalBack = win('normal-back', { x: 400, y: 50, width: 800, height: 600 }, { shy: false })

    assert.equal(findCompatibleDropTarget([src, shyFront, normalBack], 'src', { x: 600, y: 200 }, false), null)
    assert.equal(findCompatibleDropTarget([src, shyFront, normalBack], 'src', { x: 420, y: 200 }, false)?.id, 'normal-back')
    assert.equal(findCompatibleDropTarget([src, shyFront, normalBack], 'src', { x: 600, y: 200 }, true)?.id, 'shy-front')
  })
})
