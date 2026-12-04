// The bookmark button's popover (BookmarkDoor, Bookmarks.swift:1133-1420;
// studio/05 §3.2, studio/01 §4.3, §5.9): a click on the button opens the list
// (BookmarksDropdown: the tree, then Add This Page or Edit This Bookmark…),
// ⇧⌘B the card for the page in front (BookmarkCard: its name, its folder,
// Remove, Done). It hangs under the button, up beside the window's buttons
// on Windows (ui/data/where.ts), toward the page from the column's foot. A
// row's right-click menu (BookmarkOutline.Row: Open, Rename…, New Folder
// Inside…, Move to, Remove) is drawn over it, and its questions in its place.
// It goes on a pick, a click elsewhere, Escape, or when anything else floats.
// Owned by the data module.

import type { WebContents } from 'electron'
import type { BookmarkNode, BookmarksPopover } from '../../shared/modules/data'
import type { ID, Rect } from '../../shared/state'
import { handle, run } from '../router'
import { need } from '../context'
import { model } from '../model/model'
import { addDefaults } from '../../shared/prefs'
import { controllerFor, type WindowController } from '../views/window'
import { runtimes } from '../views/tabs'
import { bookmarks, dataPart, mark, onBookmarks } from './store'
import { isFolder, isHome, homeFolder } from './bookmarks'
import { lastFolder } from './places'
import { iconFor } from './icons'
import { editable } from './urls'
import { POP, bookmarkLines, collectFolders, createDoorCore, opening } from './doorCore'

export { POP }

const core = createDoorCore({
  getRoots: () => bookmarks().roots,
  getBookmark: id => bookmarks().bookmark(id),
  containsUrl: url => bookmarks().contains(url),
  homeGridEnabled: () => !!model.pref<boolean>('home.grid'),
  iconFor,
  editableUrl: editable,
})

const mine = (c: WindowController) => c.overlayLayer.kind === 'panel' && c.overlayLayer.name === 'data.bookmarks'

const lines = (nodes: BookmarkNode[], expanded: Set<string>) => bookmarkLines(nodes, expanded, iconFor, editable)
const folders = (nodes: BookmarkNode[]) => collectFolders(nodes)

function keepable(c: WindowController): string | null {
  const tab = model.activeTab(c.record)
  return tab && !tab.empty && !tab.internal && tab.url ? tab.url : null
}

function view(c: WindowController): BookmarksPopover | null {
  return core.view(c.record.id, {
    bounds: c.base.getContentBounds(),
    margin: c.frame.margin(),
    sidebar: c.record.sidebar,
    keepableUrl: keepable(c),
  })
}

// Show the bookmarks bar only on new tabs: off unless turned on (Search 1.0.20).
addDefaults({ 'bookmarks.newTabOnly': false })

/** The bar's top level: all of it but the folder called Home while a new tab
 * shows that folder's sites (carpa, 27 Nov 2026: the Home folder up in the bar
 * "isn't the best", its sites are on every new tab). */
function barRoots(): BookmarkNode[] {
  const roots = bookmarks().roots
  return model.pref<boolean>('home.grid') ? roots.filter(n => !isHome(n)) : roots
}

dataPart(() => {
  const on = model.pref<boolean>('bookmarks.bar')
  const shown = on ? barRoots() : []
  return {
    bar: on ? lines(shown, new Set()) : null,
    barHidden: on && shown.length < bookmarks().roots.length,
    home: homeFolder(bookmarks().roots)?.id ?? null,
  }
})
dataPart(c => ({ popover: view(c) }))

// The bookmarks bar turned on or off in Settings: every window's data again.
model.on('window-changed', (id: ID, slices: string[]) => { if (slices?.includes('prefs')) mark(controllerFor(id)) })

function show(c: WindowController): void {
  const v = view(c)
  if (!v) return
  if (!mine(c)) c.sendOverlay({ kind: 'panel', name: 'data.bookmarks' })
  const r = v.rect, room = POP.room
  if (v.menu) {
    // Expand the overlay across the window so a row's right-click menu and
    // submenus have room to open on either side without clipping.
    const { width: W, height: H } = c.base.getContentBounds()
    c.setOverlayRegion({ x: 0, y: 0, width: W, height: H }, true)
  } else {
    c.setOverlayRegion({ x: r.x - room, y: r.y - room, width: r.width + room * 2, height: r.height + room * 2 }, true)
  }
  watchClicks(c)
  mark(c)
}

/** A transient popover: a press anywhere else in the window (the interface,
 * a page) or the window losing the keys closes it, as NSPopover's does. Not
 * the overlay's own blur: a page settling takes the keys without a click. */
const watching = new Map<ID, () => void>()
function watchClicks(c: WindowController): void {
  if (watching.has(c.record.id)) return
  const targets = [c.ui.webContents, ...model.spaceTabs(c.record).map(id => runtimes.get(id)?.contents)]
    .filter((wc): wc is WebContents => !!wc && !wc.isDestroyed())
  const press = (_e: unknown, input: { type: string }) => { if (input.type === 'mouseDown') closePopover(c, true) }
  const left = () => closePopover(c, true)
  for (const wc of targets) wc.on('input-event', press)
  c.base.on('blur', left)
  watching.set(c.record.id, () => {
    for (const wc of targets) if (!wc.isDestroyed()) wc.off('input-event', press)
    if (!c.base.isDestroyed()) c.base.off('blur', left)
  })
}
function unwatch(id: ID): void { watching.get(id)?.(); watching.delete(id) }

export function closePopover(c: WindowController, byClickElsewhere = false): void {
  if (!core.close(c.record.id, byClickElsewhere)) return
  unwatch(c.record.id)
  if (mine(c)) c.sendOverlay({ kind: 'none' })
  mark(c)
}

/** The button: the list, never a card left from before (Browser.toggleBookmarks). */
handle('bookmark.popover', ({ anchor, folder, above }, ctx) => {
  const c = need(ctx)
  const o = c.viewOrigin(ctx.sender)
  const winAnchor = o.x || o.y ? { x: anchor.x + o.x, y: anchor.y + o.y, width: anchor.width, height: anchor.height } : anchor
  if (!core.toggle(c.record.id, { anchor: winAnchor, folder, above })) {
    unwatch(c.record.id)
    if (mine(c)) c.sendOverlay({ kind: 'none' })
    mark(c)
    return { open: false }
  }
  show(c)
  return { open: true }
})

handle('bookmark.popoverClose', (_a, ctx) => closePopover(need(ctx), true))

handle('bookmark.popoverFold', ({ id }, ctx) => {
  const c = need(ctx)
  if (core.fold(c.record.id, id)) show(c)
})

/** In the tab in front only if it is empty and not a pin, else a new tab in
 * front (Browser.openBookmark); with a middle click behind, the list staying,
 * Shift with it in front and the list closing (Browser.pickBookmark). */
handle('bookmark.pick', async ({ url, newTab }, ctx) => {
  const c = need(ctx)
  const tab = model.activeTab(c.record)
  if (newTab) {
    await run({ do: 'tab.open', url, foreground: false, from: tab?.id, mayWait: true }, ctx)
    return
  }
  closePopover(c)
  if (tab && tab.empty && !tab.pinID) await run({ do: 'tab.go', id: tab.id, input: url }, ctx)
  else await run({ do: 'tab.open', url, foreground: true, from: tab?.id }, ctx)
})

/** ⇧⌘B (Browser.bookmarkCurrent): the page at the end of the list, filed in
 * the folder picked last on the card, and the card off the button; the card
 * for it if it was kept. With the tabs folded away there is no button to
 * hang the card from: it is only kept. */
handle('bookmarks.add', async (_a, ctx) => {
  const c = need(ctx)
  const page = keepable(c)
  if (!page) return null
  const tab = model.activeTab(c.record)!
  const was = bookmarks().forURL(page)
  const node = was ?? bookmarks().add(page, tab.title, lastFolder())
  if (!node) return null
  mark(c)
  const o = core.get(c.record.id)
  // With the tabs folded away the button is still up beside the window's
  // buttons on Windows; with none to hang the card from, it is only kept.
  const door = o ? null : await doorRect(c)
  if (c.record.sidebar.folded && !o && !door) return { id: node.id, added: !was, card: false }
  const anchor = o?.anchor ?? door ?? fallbackAnchor(c)
  core.set(c.record.id, { anchor, card: node.id, above: o?.above, expanded: o?.expanded ?? opening(bookmarks().roots) })
  show(c)
  return { id: node.id, added: !was, card: true }
})

/** Where the button is when ⇧⌘B asks and it wasn't pressed, read from the
 * window's interface. */
async function doorRect(c: WindowController): Promise<Rect | null> {
  try {
    const r = await c.ui.webContents.executeJavaScript(
      "(() => { const e = document.querySelector('.bookmark-door'); if (!e) return null; const b = e.getBoundingClientRect(); return b.width ? { x: b.x, y: b.y, width: b.width, height: b.height } : null })()")
    if (r) return r as Rect
  } catch {}
  return null
}

/** Else where it would be: the column's foot on the Mac, otherwise up
 * beside the window's buttons (12 before them). */
function fallbackAnchor(c: WindowController): Rect {
  const { width, height } = c.base.getContentBounds()
  const windows = c.chrome === 'windows'
  if ((!windows || c.frame.isFullScreen()) && c.record.sidebar.layout === 'side')
    return { x: c.record.sidebar.side === 'left' ? 52 : width - 78, y: height - 36, width: 26, height: 26 }
  const controls = windows ? (model.pref<string>('window.buttons') === 'classic' ? 138 : 96) : 0
  return { x: width - controls - 12 - 26, y: 13, width: 26, height: 26 }
}

// A row's right-click menu and its questions (BookmarkOutline.Row contextMenu,
// Bookmarks.askRename, askNewFolder, askRemove), the list staying open.

handle('bookmark.menu', ({ open: up }, ctx) => {
  const c = need(ctx)
  const o = core.get(c.record.id)
  if (!o) return null
  if (!!o.menu !== up) { o.menu = up; show(c) }
  return { folders: folders(bookmarks().roots) }
})

handle('bookmark.ask', ({ id, kind }, ctx) => {
  const c = need(ctx)
  const o = core.get(c.record.id)
  const node = bookmarks().bookmark(id)
  if (!o || !node) return
  o.menu = false
  // A folder with something in it asks first: it all goes with it, and there
  // is no taking it back. Anything else goes at once.
  if (kind === 'remove' && !(isFolder(node) && node.children?.length)) { bookmarks().remove(id); show(c); return }
  o.ask = { kind, id }
  show(c)
})

handle('bookmark.askClose', (_a, ctx) => {
  const c = need(ctx)
  const o = core.get(c.record.id)
  if (!o?.ask) return
  o.ask = null
  if (o.fromBar) { closePopover(c); return }
  show(c)
})

/** An empty name: a bookmark's is kept empty (its address then reads in the
 * list), a folder's changes nothing, a new folder isn't made. */
handle('bookmark.answer', ({ title }, ctx) => {
  const c = need(ctx)
  const o = core.get(c.record.id)
  const a = o?.ask
  if (!o || !a) return
  o.ask = null
  const node = bookmarks().bookmark(a.id)
  const name = (title ?? '').trim()
  if (node && a.kind === 'rename') {
    if ((name || !isFolder(node)) && name !== node.title) bookmarks().rename(a.id, name)
  } else if (node && a.kind === 'folder') {
    if (bookmarks().newFolder(name, a.id)) o.expanded.add(a.id)
  } else if (node) {
    bookmarks().remove(a.id)
  }
  if (o.fromBar) { closePopover(c); return }
  show(c)
})

handle('bookmark.moveTo', ({ id, folder }) => { bookmarks().move(id, folder) })

// Oriel's own ways to file bookmarks (carpa, 27 Nov 2026: "only Move to, into
// a folder or the top" was awkward): drag a bookmark in the bar or in the
// list, put a site on the new tab from its menu, and the same menu on the bar.

/** A drag let go: into a folder (or the top), before one of its bookmarks
 * (or at its end). Never a folder into itself or anything inside it. */
handle('bookmark.place', ({ id, into, before }) => {
  if (id === into || id === before) return false
  const store = bookmarks()
  if (!store.bookmark(id) || (into && !store.bookmark(into)) || (before && !store.bookmark(before))) return false
  const siblings = into ? store.bookmark(into)?.children ?? [] : store.roots
  const at = before ? siblings.findIndex(n => n.id === before) : siblings.length
  store.move(id, into, at < 0 ? siblings.length : at)
  return true
})

/** Show on New Tab: into the folder called Home (made if there is none), at
 * its end; off, out to the top level, after the Home folder. */
handle('bookmark.home', ({ id, on }) => {
  const store = bookmarks()
  const node = store.bookmark(id)
  if (!node || isFolder(node)) return false
  const home = homeFolder(store.roots) ?? (on ? store.newFolder('Home') : null)
  if (!home) return false
  if (on) store.move(id, home.id)
  else {
    const at = store.roots.findIndex(n => n.id === home.id)
    store.move(id, null, at + 1)
  }
  return true
})

handle('bookmark.folders', () => ({ folders: folders(bookmarks().roots) }))

/** From the bar's menu: a site's card, or a folder's question, under it. */
handle('bookmark.edit', ({ id, kind, anchor }, ctx) => {
  const c = need(ctx)
  const node = bookmarks().bookmark(id)
  if (!node) return false
  if (kind === 'card') {
    core.set(c.record.id, { anchor, card: node.id, expanded: new Set() })
  } else {
    // Remove on a site or an empty folder goes at once, as from the list.
    if (kind === 'remove' && !(isFolder(node) && node.children?.length)) { bookmarks().remove(id); return true }
    core.set(c.record.id, { anchor, card: null, expanded: new Set(), ask: { kind, id }, fromBar: true })
  }
  core.clearClosedAt(c.record.id)
  show(c)
  return true
})

// The popover goes when anything else takes the overlay's place, and with
// the bookmark it was a card for.
model.on('window-changed', (id: ID) => {
  const c = controllerFor(id)
  const o = core.get(id)
  if (!c || !o) return
  if (!mine(c)) { core.delete(id); unwatch(id); mark(c) }
})
onBookmarks(() => {
  for (const [id, o] of core.entries()) {
    const c = controllerFor(id)
    if (!c) continue
    if (o.card && !bookmarks().bookmark(o.card)) closePopover(c)
    else show(c)
  }
})

// bench: the popover as the window has it
