import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { defaults } from '../src/shared/prefs.ts'
import { POP, placePopover } from '../src/main/data/doorCore.ts'

describe('right-side sidebar defaults and popover placement', () => {
  it('defaults sidebar.position to right', () => {
    assert.equal(defaults['sidebar.position'], 'right')
  })

  it('places bookmarks popover on the right beside a docked or folded right-side sidebar', () => {
    const bounds = { width: 1280, height: 800 }
    const margin = { top: 0, right: 0, bottom: 0, left: 0 }
    // Anchor inside the bottom-right sidebar foot (width 232 => x >= 1048)
    const anchor = { x: 1120, y: 760, width: 26, height: 26 }

    for (const folded of [false, true]) {
      const placed = placePopover({
        bounds,
        margin,
        sidebar: { layout: 'side', side: 'right', folded, width: 232 },
        anchor,
        height: 280,
      })

      assert.equal(placed.arrow.side, 'right')
      assert.equal(placed.rect.x, anchor.x - POP.gap - POP.width)
      assert.ok(placed.rect.x + placed.rect.width <= anchor.x)
      assert.ok(placed.rect.x >= bounds.width - 600, 'popover must stay on the right side of the window')
    }
  })

  it('places top-right corner bookmarks popover below button on the right', () => {
    const bounds = { width: 1280, height: 800 }
    const margin = { top: 0, right: 0, bottom: 0, left: 0 }
    const anchor = { x: 1140, y: 13, width: 26, height: 26 }

    const placed = placePopover({
      bounds,
      margin,
      sidebar: { layout: 'side', side: 'right', folded: false, width: 232 },
      anchor,
      height: 260,
    })

    assert.equal(placed.arrow.side, 'top')
    assert.equal(placed.rect.y, anchor.y + anchor.height + POP.gap)
    assert.equal(placed.rect.x, bounds.width - POP.width - 8)
  })
})
