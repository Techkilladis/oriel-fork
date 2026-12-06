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
  const index = deps.removeFromRow(win, id)
  if (tab.groupID) {
    const g = tab.groupID
    delete tab.groupID
    deps.removeEmptyGroup(win, sourceSpace, g)
  }
  const remaining = deps.spaceTabs(win, sourceSpace)
  if (wasActive) {
    const next = remaining[Math.min(index, remaining.length - 1)]
    win.active[sourceSpace] = null
    if (next) deps.selectTab(win, next)
  }
  deps.touch(win, ['tabs', 'activeID', 'groups', 'splits', 'picked'])
  deps.sessionNow(win, sourceSpace)
  if (remaining.length === 0) deps.closeWindow(win.id)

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
  destRow.push(tab.id)
  deps.selectTab(dest, tab.id)
  deps.touch(dest, ['tabs', 'activeID', 'groups', 'splits'])
  deps.sessionNow(dest, destSpace)
  return { source: win, target: dest, tab }
}
