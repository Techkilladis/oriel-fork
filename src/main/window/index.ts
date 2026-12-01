// The window: shape, controls, dragging, menus, Split View, floating windows (studio/01 §1, 8, 10).
// Owned by the window module.

import { app, BaseWindow } from 'electron'
import './commands'
import './split'
import './zoom'
import './pagefull'
import './edges'
import './power'
import './column'
import './dusk'
import '../../shared/modules/window'
import { registerSlice } from '../views/window'
import { addDefaults } from '../../shared/prefs'
import { model } from '../model/model'
import { allControllers, controllerFor, focusedController } from '../views/window'

// (In a test world on Windows a window covered by another keeps drawing, so
// pictures and layout stay true: CalculateNativeWinOcclusion is switched off
// with the other disabled features, in src/main/index.ts.)

// Windows' own frame instead of ours, a hidden setting (read when a window opens).
addDefaults({ 'window.nativeFrame': false, 'window.buttons': 'inline' })

registerSlice('frame', c => c.frame.view())
// A window setting changed: the window drawn again at once.
model.on('window-changed', (id: string, slices: string[]) => { if (slices?.includes('prefs')) { controllerFor(id)?.mark('frame') } })
registerSlice('room', c => c.sideRoom())

const pick = (id?: unknown) => {
  const c = typeof id === 'string' ? controllerFor(id) : focusedController()
  if (!c) throw new Error('no window')
  return c
}

// For the tests: what the frame is, and putting the window somewhere.
// For the tests: every place a page view is put, with the time (ui_motion.py,
// Ctrl+S sliding the page with the column).
// Room beside the page, as the extensions' side panel asks for it.
const placed = new Map<string, unknown>()
// Above everything for a screen recording, without taking the keys from whoever works beside it.
// A press, a few moves with the button held, a release, as the interface's
// view gets them from a person (globalX/Y give the events their screen place).
