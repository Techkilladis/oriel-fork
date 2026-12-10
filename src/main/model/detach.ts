import type { ID } from '../../shared/state'
import type { TabRecord, WindowRecord } from './model'

export type DetachSlice = 'tabs' | 'activeID' | 'groups' | 'splits' | 'picked'

export interface DetachDeps {
  getTab: (id: ID) => TabRecord | undefined
  spaceTabs: (win: WindowRecord, space?: ID) => ID[]
  removeFromRow: (win: WindowRecord, id: ID) => number
  removeEmptyGroup: (win: WindowRecord, space: ID, groupID: ID) => void
  selectTab: (win: WindowRecord, id: ID) => void
  newWindow: (options: { shy?: boolean; restore?: boolean }) => WindowRecord
  dropTab: (id: ID) => void
  spaceExists: (space: ID) => boolean
  loadRow: (win: WindowRecord, space: ID) => void
  touch: (win: WindowRecord, slices: DetachSlice[]) => void
  sessionNow: (win: WindowRecord, space: ID) => void
  closeWindow: (id: ID) => void
  /** Off the tab you're on as closing it would (the tab before, never a pin put down). */
  leave: (win: WindowRecord, tab: TabRecord) => void
  /** Tabs in a space other than this one, in this window. */
  hasOtherTabs: (win: WindowRecord, space: ID) => boolean
  /** A new empty tab, selected, in a space left without tabs. */
  freshTab: (win: WindowRecord, space: ID) => void
  /** The page moves to its new space's cookie store when that differs (model.moveToSpace). */
  rehome: (id: ID, from: ID, to: ID) => void
}

/** Detach an ordinary (non-pinned) tab from `win` into `target` (or a newly
 * created window). Returns null if the tab is missing, not in `win`, pinned,
 * or is the sole tab in `win`'s space. */
export function detachTabCore(
  deps: DetachDeps,
  win: WindowRecord,
  id: ID,
  target?: WindowRecord,
  freshTarget = false,
): { source: WindowRecord; target: WindowRecord; tab: TabRecord } | null {
  const tab = deps.getTab(id)
  if (!tab || tab.win !== win.id) return null
  if (tab.pinID || tab.letter) return null

  const compatibleTarget = target && target.id !== win.id && !!tab.shy === !!target.shy ? target : undefined
  const isNewWindow = !compatibleTarget || freshTarget
  const sourceSpace = tab.space
  const sourceRow = deps.spaceTabs(win, sourceSpace)
  if (sourceRow.length <= 1 && isNewWindow) return null

  const dest = compatibleTarget ?? deps.newWindow({ shy: !!tab.shy, restore: false })
  // Preserve private partition when a shy tab leaves its original window.
  if (tab.shy && !tab.store) tab.store = win.id

  const wasActive = win.active[sourceSpace] === id
  if (wasActive && sourceRow.length > 1) deps.leave(win, tab)
  deps.removeFromRow(win, id) // out of its split too
  if (tab.groupID) {
    const g = tab.groupID
    delete tab.groupID
    deps.removeEmptyGroup(win, sourceSpace, g)
  }
  // Its space left empty: the window goes only when it holds no other tabs.
  const emptied = deps.spaceTabs(win, sourceSpace).length === 0
  if (emptied && deps.hasOtherTabs(win, sourceSpace)) deps.freshTab(win, sourceSpace)
  deps.touch(win, ['tabs', 'activeID', 'groups', 'splits', 'picked'])
  deps.sessionNow(win, sourceSpace)
  if (emptied && !deps.hasOtherTabs(win, sourceSpace)) deps.closeWindow(win.id)

  if (isNewWindow && !tab.shy && deps.spaceExists(sourceSpace) && dest.space !== sourceSpace) {
    dest.space = sourceSpace
    deps.loadRow(dest, sourceSpace)
  }
  const destSpace = dest.space
  const destRow = deps.spaceTabs(dest, destSpace)
  if (isNewWindow && destRow.length === 1) {
    const initial = deps.getTab(destRow[0])
    if (initial?.empty) {
      destRow.splice(0, 1)
      deps.dropTab(initial.id)
    }
  }
  tab.win = dest.id
  tab.space = destSpace
  if (!tab.shy && destSpace !== sourceSpace) deps.rehome(tab.id, sourceSpace, destSpace)
  destRow.push(tab.id)
  deps.selectTab(dest, tab.id)
  deps.touch(dest, ['tabs', 'activeID', 'groups', 'splits'])
  deps.sessionNow(dest, destSpace)
  return { source: win, target: dest, tab }
}
