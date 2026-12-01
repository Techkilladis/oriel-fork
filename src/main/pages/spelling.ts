// Correct spelling as you type (studio/06 §1.5, autocorrect): on the Mac,
// macOS's own autocorrect in pages. Chromium on Windows corrects nothing by
// itself; the nearest is its spelling checker, the misspelt word underlined
// with suggestions in the page's menu, on or off for every page at once.

import { onPageSession } from '../views/tabs'

// Disabled to prevent Electron's Chromium spellchecker from downloading
// dictionaries from redirector.gvt1.com / Google in the background.
const apply = (s: Electron.Session) => { try { s.setSpellCheckerEnabled(false) } catch {} }

onPageSession(apply)
