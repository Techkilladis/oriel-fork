import type { BookmarkAskView, BookmarkLine, BookmarkNode, BookmarksPopover } from '../../shared/modules/data'
import type { ID, Rect } from '../../shared/state'

/** The popover's measures (Bookmarks.swift:1352, :1365-1371, :1186): 280
 * wide; rows of 28 (27 and 1 between), the list as tall as its rows up to
 * 360, 6 round it; the foot's row 27 with 6 round it; the card 280 by 154. */
export const POP = { width: 280, line: 28, most: 360, empty: 44, foot: 39, card: 154, room: 22, gap: 6 }

/** The questions' heights (ui/data/BookmarkDoor.tsx Ask): 14 round them, the
 * heading 16, 10 between; a field or a line of 15 (Rename Bookmark's two),
 * the buttons 26. */
const ASK = { name: 116, nameDetail: 156, sure: 106 }

export interface Margin {
  top: number
  right: number
  bottom: number
  left: number
}

export interface SidebarPlacementInfo {
  layout: 'side' | 'top'
  side?: 'left' | 'right'
  folded?: boolean
  width?: number
}

export interface PlacePopoverInput {
  bounds: { width: number; height: number }
  margin: Margin
  sidebar: SidebarPlacementInfo
  anchor: Rect
  height: number
  above?: boolean
}

export interface OpenState {
  anchor: Rect
  card: string | null
  expanded: Set<string>
  /** Opened off a folder on the bookmarks bar: that folder's list alone. */
  root?: string | null
  /** Opened from a bottom-docked button (e.g. New Tab Dock): anchor above. */
  above?: boolean
  /** A row's right-click menu is up. */
  menu?: boolean
  /** A question in the list's place. */
  ask?: { kind: 'rename' | 'folder' | 'remove'; id: string } | null
  /** Opened for a question off the bar's menu: answered or cancelled, it closes. */
  fromBar?: boolean
}

export interface DoorCoreDeps {
  getRoots(): BookmarkNode[]
  getBookmark(id: ID): BookmarkNode | undefined
  containsUrl(url: string): boolean
  homeGridEnabled(): boolean
  iconFor(url: string): string | null | undefined
  editableUrl?(url: string): string
  now?: () => number
}

export interface WindowViewContext {
  bounds: { width: number; height: number }
  margin: Margin
  sidebar: SidebarPlacementInfo
  keepableUrl: string | null
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, Math.max(lo, hi)))

const isFolder = (n: BookmarkNode) => Array.isArray(n.children)

function countNodes(nodes: BookmarkNode[]): number {
  let total = 0
  for (const n of nodes) total += isFolder(n) ? countNodes(n.children ?? []) : 1
  return total
}

function findHomeFolder(roots: BookmarkNode[]): BookmarkNode | undefined {
  return roots.find(n => isFolder(n) && n.title.trim().toLowerCase() === 'home')
}

function parseUrl(text: string): URL | null {
  try { return new URL(text) } catch { return null }
}

/** A top level that is one folder and nothing else opens with it open
 * (BookmarksDropdown.opening). */
export function opening(roots: BookmarkNode[]): Set<string> {
  return roots.length === 1 && isFolder(roots[0]) ? new Set([roots[0].id]) : new Set()
}

/** Every line that shows, the folders in `expanded` open (BookmarkOutline.lines). */
export function bookmarkLines(
  nodes: BookmarkNode[],
  expanded: Set<string>,
  iconFor: (url: string) => string | null | undefined,
  editableUrl: (url: string) => string = (u) => u,
  depth = 0,
  out: BookmarkLine[] = [],
): BookmarkLine[] {
  for (const n of nodes) {
    const folder = isFolder(n)
    const isOpen = folder && expanded.has(n.id)
    const unnamed = !folder && !n.title.trim()
    const u = n.url ? parseUrl(n.url) : null
    out.push({
      id: n.id, depth, folder, open: isOpen, count: folder ? countNodes(n.children ?? []) : 0,
      title: unnamed ? (n.url ? editableUrl(n.url) : '') : n.title, url: n.url, unnamed,
      icon: !folder && n.url ? iconFor(n.url) ?? null : null,
      letter: (u?.hostname.replace(/^www\./, '')[0] ?? '•').toUpperCase(),
    })
    if (!isOpen) continue
    const kids = n.children ?? []
    if (kids.length) bookmarkLines(kids, expanded, iconFor, editableUrl, depth + 1, out)
    else out.push({ id: n.id, depth: depth + 1, folder: false, open: false, count: 0, title: 'Empty', icon: null, letter: '', unnamed: false, empty: true })
  }
  return out
}

/** As tall as the rows it shows, up to 360 (BookmarksDropdown.listHeight). */
export function listHeight(
  roots: BookmarkNode[],
  expanded: Set<string>,
  iconFor: (url: string) => string | null | undefined,
  editableUrl: (url: string) => string = (u) => u,
): number {
  if (!roots.length) return POP.empty
  return Math.min(POP.most, bookmarkLines(roots, expanded, iconFor, editableUrl).length * POP.line + 12)
}

export function collectFolders(nodes: BookmarkNode[], depth = 0, out: { id: string; title: string; depth: number }[] = []) {
  for (const n of nodes) if (isFolder(n)) { out.push({ id: n.id, title: n.title, depth }); collectFolders(n.children ?? [], depth + 1, out) }
  return out
}

/** The folder a bookmark sits in, null at the top level. */
export function parentOf(id: string, nodes: BookmarkNode[], parent: BookmarkNode | null = null): BookmarkNode | null | undefined {
  for (const n of nodes) {
    if (n.id === id) return parent
    const found = n.children ? parentOf(id, n.children, n) : undefined
    if (found !== undefined) return found
  }
  return undefined
}

/** Compute popover rect and arrow edge/offset in window content coordinates. */
export function placePopover(input: PlacePopoverInput): Pick<BookmarksPopover, 'rect' | 'arrow'> {
  const { width: W, height: H } = input.bounds
  const m = input.margin
  const w = Math.min(POP.width, Math.max(0, W - m.left - m.right - 16))
  const h = Math.min(input.height, Math.max(0, H - m.top - m.bottom - 16))
  const cx = input.anchor.x + input.anchor.width / 2
  const cy = input.anchor.y + input.anchor.height / 2
  const sb = input.sidebar

  if (!input.above && sb.layout === 'side' && !sb.folded && cy > H / 2) {
    const sbWidth = sb.width ?? 260
    const inSidebar = sb.side !== 'right' ? cx <= sbWidth : cx >= W - sbWidth
    if (inSidebar) {
      const left = sb.side !== 'right'
      const x = left ? input.anchor.x + input.anchor.width + POP.gap : input.anchor.x - POP.gap - w
      const y = clamp(cy - h / 2, m.top + 8, H - m.bottom - h - 8)
      return {
        rect: { x: Math.round(clamp(x, m.left + 8, W - m.right - w - 8)), y: Math.round(y), width: w, height: h },
        arrow: { side: left ? 'left' : 'right', at: Math.round(cy) },
      }
    }
  }

  const x = clamp(cx - w / 2, m.left + 8, W - m.right - w - 8)
  if (input.above || cy > H / 2) {
    const y = clamp(input.anchor.y - POP.gap - h, m.top + 8, H - m.bottom - h - 8)
    return {
      rect: { x: Math.round(x), y: Math.round(y), width: w, height: h },
      arrow: { side: 'bottom', at: Math.round(cx) },
    }
  }

  return {
    rect: { x: Math.round(x), y: Math.round(input.anchor.y + input.anchor.height + POP.gap), width: w, height: h },
    arrow: { side: 'top', at: Math.round(cx) },
  }
}

export function createDoorCore(deps: DoorCoreDeps) {
  const open = new Map<ID, OpenState>()
  /** When a click elsewhere closed it: the button's own click that follows
   * closes rather than opens it again. */
  const closedAt = new Map<ID, number>()
  const now = deps.now ?? (() => Date.now())
  const editableUrl = deps.editableUrl ?? ((u: string) => u)

  function askView(o: OpenState): BookmarkAskView | null {
    const node = o.ask ? deps.getBookmark(o.ask.id) : undefined
    if (!o.ask || !node) return null
    const folder = isFolder(node)
    const label = !folder && !node.title.trim() && node.url ? editableUrl(node.url) : node.title
    return {
      kind: o.ask.kind, id: node.id, folder, title: node.title,
      placeholder: o.ask.kind === 'folder' ? 'Folder name' : label,
      count: folder ? countNodes(node.children ?? []) : 0,
    }
  }

  function askHeight(a: BookmarkAskView): number {
    if (a.kind === 'remove') return ASK.sure
    return a.kind === 'rename' && !a.folder ? ASK.nameDetail : ASK.name
  }

  return {
    get: (id: ID) => open.get(id),
    set: (id: ID, state: OpenState) => { open.set(id, state) },
    delete: (id: ID) => open.delete(id),
    clearClosedAt: (id: ID) => { closedAt.delete(id) },
    entries: () => open.entries(),

    close(id: ID, byClickElsewhere = false): boolean {
      if (!open.delete(id)) return false
      if (byClickElsewhere) closedAt.set(id, now())
      return true
    },

    toggle(id: ID, input: { anchor: Rect; folder?: ID; above?: boolean }): boolean {
      const was = open.get(id)
      // Another folder of the bar while one is open: that one's list instead.
      const other = !!was && (was.root ?? null) !== (input.folder ?? null)
      if (!other && (was || now() - (closedAt.get(id) ?? 0) < 300)) {
        closedAt.delete(id)
        open.delete(id)
        return false
      }
      const inside = input.folder ? deps.getBookmark(input.folder) : undefined
      const roots = inside?.children ?? deps.getRoots()
      open.set(id, {
        anchor: input.anchor,
        card: null,
        root: inside ? input.folder : null,
        above: input.above,
        expanded: opening(roots),
      })
      return true
    },

    fold(id: ID, folderId: ID): boolean {
      const o = open.get(id)
      if (!o) return false
      if (o.expanded.has(folderId)) o.expanded.delete(folderId)
      else o.expanded.add(folderId)
      return true
    },

    view(id: ID, win: WindowViewContext): BookmarksPopover | null {
      const o = open.get(id)
      if (!o) return null
      const all = deps.getRoots()
      const folder = o.root ? deps.getBookmark(o.root) : undefined
      const roots = folder && isFolder(folder) ? folder.children ?? [] : all
      const page = win.keepableUrl
      const card = o.card ? deps.getBookmark(o.card) : undefined
      const ask = card ? null : askView(o)
      const lh = listHeight(roots, o.expanded, deps.iconFor, editableUrl)
      const height = card ? POP.card : ask ? askHeight(ask) : lh + 1 + POP.foot
      const parent = card ? parentOf(card.id, all) ?? null : null
      return {
        ...placePopover({
          bounds: win.bounds,
          margin: win.margin,
          sidebar: win.sidebar,
          anchor: o.anchor,
          height,
          above: o.above,
        }),
        room: POP.room,
        lines: card || ask ? [] : bookmarkLines(roots, o.expanded, deps.iconFor, editableUrl),
        listHeight: lh,
        kept: !!page && deps.containsUrl(page),
        keepable: !!page,
        card: card ? {
          id: card.id, title: card.title, placeholder: card.url ? editableUrl(card.url) : '',
          folder: parent?.id ?? null, folderName: parent?.title ?? 'Top Level', folders: collectFolders(all),
        } : null,
        ask,
        menu: !!o.menu && !card && !ask,
        root: folder && isFolder(folder) ? folder.id : null,
        home: findHomeFolder(all)?.id ?? null,
        homeGrid: deps.homeGridEnabled(),
      }
    },
  }
}
