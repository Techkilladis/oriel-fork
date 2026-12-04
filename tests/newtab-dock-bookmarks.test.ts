import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createDoorCore, placePopover, type DoorCoreDeps } from '../src/main/data/doorCore.ts'
import type { BookmarkNode } from '../src/shared/modules/data.ts'

describe('New Tab Dock Bookmarks Popover Placement', () => {
  it('places the popover above a bottom-dock anchor within window bounds with arrow pointing down toward the anchor', () => {
    const bounds = { width: 1280, height: 800 }
    const margin = { top: 0, right: 0, bottom: 0, left: 0 }
    const anchor = { x: 650, y: 734, width: 112, height: 44 }
    const height = 220

    // Works in both top-tabs and side-tabs layouts (including when sidebar is open or folded)
    for (const sidebar of [
      { layout: 'top' as const, side: 'left' as const, folded: false, width: 0 },
      { layout: 'side' as const, side: 'left' as const, folded: false, width: 232 },
      { layout: 'side' as const, side: 'right' as const, folded: true, width: 232 },
    ]) {
      const placed = placePopover({ bounds, margin, sidebar, anchor, height, above: true })

      // Sits cleanly above the anchor
      assert.ok(placed.rect.y + placed.rect.height <= anchor.y, 'popover bottom must be above anchor top')
      assert.equal(placed.rect.y, anchor.y - 6 - height)

      // Within horizontal and vertical window bounds
      assert.ok(placed.rect.x >= 8)
      assert.ok(placed.rect.x + placed.rect.width <= bounds.width - 8)
      assert.ok(placed.rect.y >= 8)
      assert.ok(placed.rect.y + placed.rect.height <= bounds.height - 8)

      // Arrow points down toward the horizontal center of the anchor
      assert.equal(placed.arrow.side, 'bottom')
      assert.equal(placed.arrow.at, Math.round(anchor.x + anchor.width / 2))
    }
  })

  it('clamps bottom-dock popover within narrow and short window bounds', () => {
    const bounds = { width: 320, height: 260 }
    const margin = { top: 32, right: 8, bottom: 8, left: 8 }
    const anchor = { x: 10, y: 204, width: 100, height: 44 }

    const placed = placePopover({
      bounds,
      margin,
      sidebar: { layout: 'top', side: 'left', folded: true, width: 0 },
      anchor,
      height: 360,
      above: true,
    })

    assert.ok(placed.rect.x >= margin.left + 8)
    assert.ok(placed.rect.x + placed.rect.width <= bounds.width - margin.right - 8)
    assert.ok(placed.rect.y >= margin.top + 8)
    assert.ok(placed.rect.y + placed.rect.height <= bounds.height - margin.bottom - 8)
    assert.equal(placed.arrow.side, 'bottom')
  })

  it('places bottom-dock anchor above even when above flag is omitted in side-sidebar layout', () => {
    const bounds = { width: 1280, height: 800 }
    const margin = { top: 0, right: 0, bottom: 0, left: 0 }
    // Centered dock button, well outside the 232px left sidebar
    const anchor = { x: 680, y: 734, width: 112, height: 44 }

    const placed = placePopover({
      bounds,
      margin,
      sidebar: { layout: 'side', side: 'left', folded: false, width: 232 },
      anchor,
      height: 200,
    })

    assert.ok(placed.rect.y + placed.rect.height <= anchor.y)
    assert.equal(placed.arrow.side, 'bottom')
  })
})

function makeDoorTestHarness(roots: BookmarkNode[] = []) {
  let nowMs = 1_700_000_000_000
  const byId = new Map<string, BookmarkNode>()
  const index = (nodes: BookmarkNode[]) => {
    for (const n of nodes) {
      byId.set(n.id, n)
      if (n.children) index(n.children)
    }
  }
  index(roots)

  const deps: DoorCoreDeps = {
    getRoots: () => roots,
    getBookmark: (id) => byId.get(id),
    containsUrl: () => false,
    homeGridEnabled: () => false,
    iconFor: () => null,
    now: () => nowMs,
  }
  const core = createDoorCore(deps)
  const win = {
    bounds: { width: 1280, height: 800 },
    margin: { top: 0, right: 0, bottom: 0, left: 0 },
    sidebar: { layout: 'top' as const, side: 'left' as const, folded: true, width: 0 },
    keepableUrl: null,
  }
  return {
    core,
    win,
    advanceTime: (ms: number) => { nowMs += ms },
  }
}

describe('New Tab Dock Bookmarks Popover State & Root Items', () => {
  it('includes root bookmark folders and items in the popover view anchored above the dock button', () => {
    const roots: BookmarkNode[] = [
      {
        id: 'folder-work',
        title: 'Work',
        children: [
          { id: 'bm-docs', title: 'Docs', url: 'https://docs.example.com' },
        ],
      },
      { id: 'bm-news', title: 'News', url: 'https://news.example.com' },
    ]
    const { core, win } = makeDoorTestHarness(roots)
    const dockAnchor = { x: 660, y: 734, width: 112, height: 44 }

    const opened = core.toggle('win-1', { anchor: dockAnchor, above: true })
    assert.equal(opened, true)

    const v = core.view('win-1', win)
    assert.ok(v, 'expected popover view to be present')
    assert.ok(v.rect.y + v.rect.height <= dockAnchor.y)
    assert.equal(v.arrow.side, 'bottom')
    assert.deepEqual(
      v.lines.map(l => ({ id: l.id, title: l.title, folder: l.folder, depth: l.depth, url: l.url })),
      [
        { id: 'folder-work', title: 'Work', folder: true, depth: 0, url: undefined },
        { id: 'bm-news', title: 'News', folder: false, depth: 0, url: 'https://news.example.com' },
      ],
    )
  })

  it('toggles the popover closed when re-clicking the dock button directly or right after click-elsewhere close', () => {
    const roots: BookmarkNode[] = [
      { id: 'bm-1', title: 'Example', url: 'https://example.com' },
    ]
    const { core, win, advanceTime } = makeDoorTestHarness(roots)
    const dockAnchor = { x: 660, y: 734, width: 112, height: 44 }

    // 1st click opens
    assert.equal(core.toggle('win-1', { anchor: dockAnchor, above: true }), true)
    assert.ok(core.view('win-1', win))

    // Direct 2nd click toggles closed
    assert.equal(core.toggle('win-1', { anchor: dockAnchor, above: true }), false)
    assert.equal(core.view('win-1', win), null)

    // Re-open, then simulate mouseDown closing it 50ms before onClick fires toggle
    assert.equal(core.toggle('win-1', { anchor: dockAnchor, above: true }), true)
    assert.ok(core.view('win-1', win))
    assert.equal(core.close('win-1', true), true)
    advanceTime(50)
    assert.equal(core.toggle('win-1', { anchor: dockAnchor, above: true }), false)
    assert.equal(core.view('win-1', win), null)

    // Subsequent click after grace period opens it again
    advanceTime(400)
    assert.equal(core.toggle('win-1', { anchor: dockAnchor, above: true }), true)
    assert.ok(core.view('win-1', win))
  })
})

