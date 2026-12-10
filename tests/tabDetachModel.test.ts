import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { detachTabCore, type DetachDeps } from '../src/main/model/detach.ts'
import type { TabRecord, WindowRecord } from '../src/main/model/model'

function makeHarness() {
  const tabs = new Map<string, TabRecord>()
  const windows = new Map<string, WindowRecord>()
  let seq = 0

  const makeWin = (shy = false): WindowRecord => {
    const id = `win-${++seq}`
    const win = {
      id,
      shy,
      space: 'space-1',
      tabs: { 'space-1': [] as string[] },
      active: { 'space-1': null as string | null },
      groupsBy: {},
      splitsBy: { 'space-1': [] },
      picked: [] as string[],
      sidebar: { layout: 'side', width: 232, folded: false, side: 'left', icons: false },
      field: { open: false, target: 'new', text: '', suggestions: [], selected: 0, refused: 0 },
    } as unknown as WindowRecord
    windows.set(id, win)
    return win
  }

  const addTab = (win: WindowRecord, overrides: Partial<TabRecord> = {}): TabRecord => {
    const id = `tab-${++seq}`
    const tab: TabRecord = {
      id,
      url: `https://example.com/${seq}`,
      title: `Tab ${seq}`,
      loading: false,
      audible: false,
      muted: false,
      asleep: false,
      empty: false,
      canGoBack: false,
      canGoForward: false,
      win: win.id,
      space: win.space,
      ...overrides,
    }
    tabs.set(id, tab)
    win.tabs[win.space].push(id)
    win.active[win.space] = id
    return tab
  }

  const closedWindows: string[] = []
  const rehomed: string[] = []
  const touched: Array<{ winId: string; slices: string[] }> = []
  const deps: DetachDeps = {
    getTab: id => tabs.get(id),
    spaceTabs: (w, s = w.space) => (w.tabs[s] ??= []),
    removeFromRow: (w, id) => {
      const s = tabs.get(id)?.space ?? w.space
      const row = w.tabs[s] ?? []
      const idx = row.indexOf(id)
      if (idx >= 0) row.splice(idx, 1)
      const list = w.splitsBy[s]
      if (list) {
        w.splitsBy[s] = list.flatMap(sp => {
          if (!sp.tabs.includes(id)) return [sp]
          const nextTabs = sp.tabs.filter(x => x !== id)
          if (nextTabs.length < 2) return []
          const nextSizes = sp.sizes.filter((_, i) => sp.tabs[i] !== id)
          const sum = nextSizes.reduce((a, b) => a + b, 0) || 1
          return [{
            ...sp,
            tabs: nextTabs,
            sizes: nextSizes.map(x => x / sum),
            focused: sp.focused === id ? nextTabs[0] : sp.focused,
          }]
        })
      }
      w.picked = w.picked.filter(x => x !== id)
      return idx
    },
    removeEmptyGroup: () => {},
    selectTab: (w, id) => { w.active[w.space] = id },
    newWindow: opts => {
      const w = makeWin(!!opts.shy)
      addTab(w, { empty: true, url: '', title: 'New Tab' })
      return w
    },
    dropTab: id => { tabs.delete(id) },
    spaceExists: s => s === 'space-1' || s === 'space-2',
    loadRow: () => {},
    touch: (w, slices) => { touched.push({ winId: w.id, slices }) },
    sessionNow: () => {},
    closeWindow: id => { closedWindows.push(id) },
    // As model.leave: the most recently used awake tab, a loose one before a pin.
    leave: (w, t) => {
      const others = (w.tabs[t.space] ?? []).map(id => tabs.get(id)!).filter(x => x && x.id !== t.id && !x.asleep)
      const loose = others.filter(x => !x.pinID)
      const pool = loose.length ? loose : others
      const back = pool.reduce<TabRecord | null>((best, x) => (!best || (x.touched ?? 0) > (best.touched ?? 0) ? x : best), null)
      if (back) w.active[t.space] = back.id
    },
    hasOtherTabs: (w, s) => Object.entries(w.tabs).some(([k, ids]) => k !== s && ids.length > 0),
    freshTab: (w, s) => {
      const id = `tab-${++seq}`
      tabs.set(id, { id, url: '', title: 'New Tab', loading: false, audible: false, muted: false, asleep: false, empty: true, canGoBack: false, canGoForward: false, win: w.id, space: s } as TabRecord)
      ;(w.tabs[s] ??= []).push(id)
      w.active[s] = id
    },
    rehome: id => { rehomed.push(id) },
  }

  return { tabs, windows, closedWindows, touched, rehomed, makeWin, addTab, deps }
}

describe('detachTabCore', () => {
  it('detaches an ordinary tab into a new window, selects a remaining tab in source, and removes initial blank', () => {
    const h = makeHarness()
    const src = h.makeWin(false)
    const t1 = h.addTab(src)
    const t2 = h.addTab(src)
    assert.equal(src.active[src.space], t2.id)

    const res = detachTabCore(h.deps, src, t2.id)
    assert.ok(res)
    assert.notEqual(res.target.id, src.id)
    assert.equal(res.target.shy, false)
    assert.equal(t2.win, res.target.id)
    assert.deepEqual(h.deps.spaceTabs(res.target), [t2.id])
    assert.equal(res.target.active[res.target.space], t2.id)
    assert.deepEqual(h.deps.spaceTabs(src), [t1.id])
    assert.equal(src.active[src.space], t1.id)
  })

  it('preserves shy mode and store partition when detaching a shy tab from a normal window', () => {
    const h = makeHarness()
    const src = h.makeWin(false)
    h.addTab(src)
    const shyTab = h.addTab(src, { shy: true })

    const res = detachTabCore(h.deps, src, shyTab.id)
    assert.ok(res)
    assert.equal(res.target.shy, true)
    assert.equal(shyTab.shy, true)
    assert.equal(shyTab.store, src.id)
    assert.equal(res.target.active[res.target.space], shyTab.id)
  })

  it('rejects pinned tabs and leaves them in the source window', () => {
    const h = makeHarness()
    const src = h.makeWin(false)
    const pinned = h.addTab(src, { pinID: 'pin-1' })
    h.addTab(src)

    const beforeWindows = h.windows.size
    const res = detachTabCore(h.deps, src, pinned.id)
    assert.equal(res, null)
    assert.equal(h.windows.size, beforeWindows)
    assert.equal(pinned.win, src.id)
  })

  it('is a no-op when detaching the sole tab of a window onto desktop', () => {
    const h = makeHarness()
    const src = h.makeWin(false)
    const only = h.addTab(src)

    const beforeWindows = h.windows.size
    const res = detachTabCore(h.deps, src, only.id)
    assert.equal(res, null)
    assert.equal(h.windows.size, beforeWindows)
    assert.deepEqual(h.deps.spaceTabs(src), [only.id])
  })

  it('unpairs a detached split-view tab and leaves remaining split panes intact in source window', () => {
    const h = makeHarness()
    const src = h.makeWin(false)
    const t1 = h.addTab(src)
    const t2 = h.addTab(src)
    const t3 = h.addTab(src)
    src.splitsBy[src.space] = [{ tabs: [t1.id, t2.id, t3.id], axis: 'horizontal', sizes: [1 / 3, 1 / 3, 1 / 3], focused: t2.id }]

    const res = detachTabCore(h.deps, src, t2.id)
    assert.ok(res)
    assert.equal(src.splitsBy[src.space].length, 1)
    assert.deepEqual(src.splitsBy[src.space][0].tabs, [t1.id, t3.id])
    assert.deepEqual(res.target.splitsBy[res.target.space], [])
    assert.ok(h.touched.some(entry => entry.winId === src.id && entry.slices.includes('splits')))
  })

  it('drops a 2-pane split when one pane is detached as the only 2 tabs in source window', () => {
    const h = makeHarness()
    const src = h.makeWin(false)
    const t1 = h.addTab(src)
    const t2 = h.addTab(src)
    src.splitsBy[src.space] = [{ tabs: [t1.id, t2.id], axis: 'horizontal', sizes: [0.5, 0.5], focused: t2.id }]

    const res = detachTabCore(h.deps, src, t2.id)
    assert.ok(res)
    assert.notEqual(res.target.id, src.id)
    assert.deepEqual(h.closedWindows, [])
    assert.deepEqual(src.splitsBy[src.space], [])
    assert.deepEqual(h.deps.spaceTabs(src), [t1.id])
    assert.equal(src.active[src.space], t1.id)
    assert.deepEqual(h.deps.spaceTabs(res.target), [t2.id])
    assert.deepEqual(res.target.splitsBy[res.target.space], [])
    assert.ok(h.touched.some(entry => entry.winId === src.id && entry.slices.includes('splits')))
  })

  it('detaches one pane of a 3-pane split into a compatible target window as a standalone loose tab', () => {
    const h = makeHarness()
    const src = h.makeWin(false)
    const t1 = h.addTab(src)
    const t2 = h.addTab(src)
    const t3 = h.addTab(src)
    src.splitsBy[src.space] = [{ tabs: [t1.id, t2.id, t3.id], axis: 'horizontal', sizes: [0.5, 0.25, 0.25], focused: t2.id }]

    const dest = h.makeWin(false)
    const d1 = h.addTab(dest)

    const res = detachTabCore(h.deps, src, t2.id, dest)
    assert.ok(res)
    assert.equal(res.target.id, dest.id)
    assert.equal(src.splitsBy[src.space].length, 1)
    assert.deepEqual(src.splitsBy[src.space][0].tabs, [t1.id, t3.id])
    assert.equal(src.splitsBy[src.space][0].focused, t1.id)
    assert.ok(Math.abs(src.splitsBy[src.space][0].sizes[0] - 2 / 3) < 1e-9)
    assert.ok(Math.abs(src.splitsBy[src.space][0].sizes[1] - 1 / 3) < 1e-9)
    assert.deepEqual(h.deps.spaceTabs(dest), [d1.id, t2.id])
    assert.equal(dest.active[dest.space], t2.id)
    assert.deepEqual(dest.splitsBy[dest.space], [])
    assert.ok(h.touched.some(entry => entry.winId === src.id && entry.slices.includes('splits')))
  })

  it('transfers a tab into a compatible existing window active space without switching its space', () => {
    const h = makeHarness()
    const src = h.makeWin(false)
    const s1 = h.addTab(src)
    const s2 = h.addTab(src)

    const dest = h.makeWin(false)
    dest.space = 'space-2'
    dest.tabs['space-2'] = []
    dest.splitsBy['space-2'] = []
    const d1 = h.addTab(dest)

    const res = detachTabCore(h.deps, src, s2.id, dest)
    assert.ok(res)
    assert.equal(res.target.id, dest.id)
    assert.equal(dest.space, 'space-2')
    assert.equal(s2.win, dest.id)
    assert.equal(s2.space, 'space-2')
    assert.deepEqual(h.deps.spaceTabs(dest, 'space-2'), [d1.id, s2.id])
    assert.equal(dest.active['space-2'], s2.id)
    assert.deepEqual(h.deps.spaceTabs(src), [s1.id])
    assert.equal(src.active[src.space], s1.id)
  })

  it('closes the source window when its sole tab is transferred to a compatible target window', () => {
    const h = makeHarness()
    const src = h.makeWin(false)
    const only = h.addTab(src)
    const dest = h.makeWin(false)
    const existing = h.addTab(dest)

    const res = detachTabCore(h.deps, src, only.id, dest)
    assert.ok(res)
    assert.equal(res.target.id, dest.id)
    assert.deepEqual(h.deps.spaceTabs(dest), [existing.id, only.id])
    assert.equal(dest.active[dest.space], only.id)
    assert.deepEqual(h.closedWindows, [src.id])
  })

  it('transfers a shy tab into a shy target window and preserves store partition', () => {
    const h = makeHarness()
    const src = h.makeWin(true)
    h.addTab(src, { shy: true })
    const shyTab = h.addTab(src, { shy: true })
    const dest = h.makeWin(true)
    const destTab = h.addTab(dest, { shy: true })

    const res = detachTabCore(h.deps, src, shyTab.id, dest)
    assert.ok(res)
    assert.equal(res.target.id, dest.id)
    assert.equal(shyTab.store, src.id)
    assert.deepEqual(h.deps.spaceTabs(dest), [destTab.id, shyTab.id])
  })

  it('falls back to opening a new window of the tab privacy mode when dropped onto a privacy-mismatched window', () => {
    const h = makeHarness()
    const src = h.makeWin(false)
    h.addTab(src)
    const normalTab = h.addTab(src)
    const shyDest = h.makeWin(true)
    const shyExisting = h.addTab(shyDest, { shy: true })

    const res = detachTabCore(h.deps, src, normalTab.id, shyDest)
    assert.ok(res)
    assert.notEqual(res.target.id, shyDest.id)
    assert.notEqual(res.target.id, src.id)
    assert.equal(res.target.shy, false)
    assert.equal(normalTab.win, res.target.id)
    assert.deepEqual(h.deps.spaceTabs(shyDest), [shyExisting.id])
  })

  it('is a no-op when the sole tab is dropped onto a privacy-mismatched window', () => {
    const h = makeHarness()
    const src = h.makeWin(false)
    const only = h.addTab(src)
    const shyDest = h.makeWin(true)
    h.addTab(shyDest, { shy: true })

    const beforeWindows = h.windows.size
    const res = detachTabCore(h.deps, src, only.id, shyDest)
    assert.equal(res, null)
    assert.equal(h.windows.size, beforeWindows)
    assert.equal(only.win, src.id)
    assert.deepEqual(h.closedWindows, [])
  })

  it('drops the initial empty tab when detaching into a freshly opened target window', () => {
    const h = makeHarness()
    const src = h.makeWin(false)
    h.addTab(src)
    const t2 = h.addTab(src)
    const fresh = h.makeWin(false)
    h.addTab(fresh, { empty: true })

    const res = detachTabCore(h.deps, src, t2.id, fresh, true)
    assert.ok(res)
    assert.deepEqual(h.deps.spaceTabs(fresh), [t2.id])
  })

  it('keeps the source window when its space empties but other spaces still hold tabs', () => {
    const h = makeHarness()
    const src = h.makeWin(false)
    const only = h.addTab(src)
    src.tabs['space-2'] = ['tab-elsewhere-1', 'tab-elsewhere-2']
    const dest = h.makeWin(false)
    h.addTab(dest)

    const res = detachTabCore(h.deps, src, only.id, dest)
    assert.ok(res)
    assert.deepEqual(h.closedWindows, [])
    assert.deepEqual(src.tabs['space-2'], ['tab-elsewhere-1', 'tab-elsewhere-2'])
    const left = h.deps.spaceTabs(src, 'space-1')
    assert.equal(left.length, 1)
    assert.equal(h.tabs.get(left[0])?.empty, true)
    assert.equal(src.active['space-1'], left[0])
  })

  it('selects the tab used before, not a sleeping pin, when the active tab leaves', () => {
    const h = makeHarness()
    const src = h.makeWin(false)
    h.addTab(src, { pinID: 'pin-a', asleep: true, touched: 50 })
    h.addTab(src, { pinID: 'pin-b', asleep: true, touched: 60 })
    const before = h.addTab(src, { touched: 10 })
    const recent = h.addTab(src, { touched: 40 })
    const moving = h.addTab(src, { touched: 100 })
    assert.equal(src.active[src.space], moving.id)

    detachTabCore(h.deps, src, moving.id)
    assert.equal(src.active[src.space], recent.id)
    assert.notEqual(src.active[src.space], before.id)
  })

  it('moves the page to the target space cookie store when spaces differ', () => {
    const h = makeHarness()
    const src = h.makeWin(false)
    h.addTab(src)
    const moving = h.addTab(src)
    const dest = h.makeWin(false)
    dest.space = 'space-2'
    dest.tabs['space-2'] = []
    h.addTab(dest)

    const res = detachTabCore(h.deps, src, moving.id, dest)
    assert.ok(res)
    assert.equal(moving.space, 'space-2')
    assert.deepEqual(h.rehomed, [moving.id])
  })
})
