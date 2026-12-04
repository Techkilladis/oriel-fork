// Updates, as Search for Mac has them (studio/06 §4, Updater.swift): checked
// at launch and then every hour (a 60-minute timer that checks once more
// than 50 minutes have gone by), fetched quietly and put in place for the
// next launch when "Install updates on its own" is on (update.install, on),
// otherwise said and waiting for Install. Settings › About shows the stage:
// Updates / Oriel <v> is downloading… / is ready (Relaunch now) / is out
// (Install).
//
// On Windows the feed is the repository's GitHub Releases, through
// electron-updater (latest.yml, sha512 of the installer, NSIS per user):
// the installer is run silently when Oriel quits, or at once with Relaunch
// now. Outside a package, ORIEL_UPDATE_FEED=<url> points it at a generic
// feed instead (tests); a test world with no feed uses the bench's fake one.
// An installed copy never reads that variable (testhooks.ts).
//
// The portable build can't put a new version in place (it runs from its own
// .exe, and electron-updater would run the NSIS installer): it never checks,
// and Settings says it updates by downloading the new version.

import fs from 'node:fs'
import path from 'node:path'
import { app, net } from 'electron'
import { model } from '../model/model'
import { handle } from '../router'
import { probe } from '../paths'
import { allControllers, overlayFree } from '../views/window'
import { openInternal, scheme, tellPages } from './internal'
import { hidePanel, markAllSettings, settingsPart, showPanel } from './slice'
import { said, setKey } from './prefs'
import { testEnv } from '../testhooks'
import {
  completeUpdateDownload,
  failUpdateDownload,
  onUpdateDownloadCancel,
  progressUpdateDownload,
  startUpdateDownload,
} from './downloads'
import {
  createUpdater,
  isPortableBuild,
  isStoreBuild,
  newer,
  plainNotes,
  selectUpdateSource,
  type DownloadProgress,
  type NotesCache,
  type ReleaseNotes,
  type Source,
  type Stage,
  type UpdatePopup,
} from './updaterCore'

export type { DownloadProgress, ReleaseNotes, Stage, UpdatePopup }
export { newer }

/** What the bench's fake feed offers, in a test world. */
const fake: { version: string | null; notes?: string; downloads: number; installs: number; checks: number; failDownload?: boolean } = {
  version: null,
  downloads: 0,
  installs: 0,
  checks: 0,
}

let real: import('electron-updater').AppUpdater | null = null
function electronUpdater(feed?: string): Source {
  const ensure = () => {
    if (real) return real
    // Loaded only where it runs: it reads the app's update config on first use.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { autoUpdater } = require('electron-updater') as typeof import('electron-updater')
    autoUpdater.autoDownload = false
    autoUpdater.autoInstallOnAppQuit = true
    autoUpdater.allowPrerelease = false
    autoUpdater.logger = {
      info: () => {},
      warn: (m: unknown) => console.warn('[update]', m),
      error: (m: unknown) => console.warn('[update]', m),
      debug: () => {},
    } as never
    if (feed) {
      autoUpdater.forceDevUpdateConfig = true
      autoUpdater.setFeedURL({ provider: 'generic', url: feed })
    }
    real = autoUpdater
    return autoUpdater
  }
  return {
    async check() {
      const r = await ensure().checkForUpdates()
      if (!r || !r.isUpdateAvailable) return null
      return { version: r.updateInfo.version, notes: plainNotes(r.updateInfo.releaseNotes) }
    },
    async download(onProgress, signal) {
      if (fakeActions) {
        fake.downloads++
        return
      }
      const updater = ensure()
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { CancellationToken } = require('electron-updater') as typeof import('electron-updater')
      const token = new CancellationToken()
      const onAbort = () => token.cancel()
      if (signal?.aborted) token.cancel()
      else signal?.addEventListener('abort', onAbort, { once: true })
      const onDownloadProgress = (p: DownloadProgress) => {
        onProgress?.({
          percent: p.percent,
          transferred: p.transferred,
          total: p.total,
          bytesPerSecond: p.bytesPerSecond,
        })
      }
      updater.on('download-progress', onDownloadProgress)
      try {
        await updater.downloadUpdate(token)
      } finally {
        signal?.removeEventListener('abort', onAbort)
        updater.off('download-progress', onDownloadProgress)
      }
    },
    install() {
      if (fakeActions) {
        fake.installs++
        return
      }
      ensure().quitAndInstall(true, true)
    },
  }
}

/** A test world with a real feed: what it finds is real, fetching and
 * installing are only counted (ORIEL_UPDATE_FAKE_INSTALL=1). */
const fakeActions = probe && testEnv('ORIEL_UPDATE_FAKE_INSTALL') === '1'

const fakeSource: Source = {
  async check() {
    fake.checks++
    return fake.version ? { version: fake.version, notes: fake.notes } : null
  },
  async download() {
    fake.downloads++
    await new Promise(r => setTimeout(r, 300))
    if (fake.failDownload) throw new Error('download failed')
  },
  install() {
    fake.installs++
  },
}

const feed = testEnv('ORIEL_UPDATE_FEED')
export const portable = isPortableBuild()
export const store = isStoreBuild(process.windowsStore, !!probe, testEnv('ORIEL_STORE'))
const source: Source | null = selectUpdateSource({
  portable,
  store,
  feed,
  probe: !!probe,
  isPackaged: app.isPackaged,
  createElectronUpdater: electronUpdater,
  fakeSource,
})

let popupWindow: string | null = null

function placePopup(tries = 0): void {
  const c = allControllers()[0]
  if (!core.getPopup()) return
  if (!c) {
    if (tries < 40) setTimeout(() => placePopup(tries + 1), 500)
    return
  }
  const layer = c.overlayLayer
  // Something else floats there (the field, a menu, a question, first-run setup): wait it out.
  if (!overlayFree(layer) && !(layer.kind === 'panel' && layer.name === 'settings.update')) {
    if (tries < 150) setTimeout(() => placePopup(tries + 1), 400)
    return
  }
  popupWindow = c.record.id
  const b = c.base.getContentBounds()
  // A plate over the whole window, with the panels' veil (studio/02 §4.6).
  showPanel(c, 'settings.update', { x: 0, y: 0, width: b.width, height: b.height }, core.getPopup())
  markAllSettings()
}

const core = createUpdater({
  source,
  portable,
  store,
  probe: !!probe,
  notesFeed: testEnv('ORIEL_NOTES_FEED'),
  getPref: <T>(key: string) => model.pref<T>(key),
  setKey,
  tellPages,
  markAllSettings,
  onShowPopup: () => placePopup(),
  onHidePopup: () => {
    for (const c of allControllers()) hidePanel(c, 'settings.update')
    popupWindow = null
  },
  said: (msg) => { said.push(msg) },
  fetchUrl: (url, init) => net.fetch(url, init),
  readNotesCache: () => {
    try {
      const file = path.join(app.getPath('userData'), 'release-notes-cache.json')
      const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as NotesCache
      return Array.isArray(raw?.list) && typeof raw?.at === 'number' ? raw : null
    } catch {
      return null
    }
  },
  writeNotesCache: (cache) => {
    try {
      const file = path.join(app.getPath('userData'), 'release-notes-cache.json')
      fs.writeFileSync(file, JSON.stringify(cache), 'utf8')
    } catch {
      // Ignore disk cache write errors.
    }
  },
  downloads: {
    start: (version) => { startUpdateDownload(version) },
    progress: (progress) => { progressUpdateDownload(progress) },
    complete: () => { completeUpdateDownload() },
    fail: (error) => { failUpdateDownload(error) },
  },
})

onUpdateDownloadCancel(() => core.cancelDownload())

export const update = core.update
export const updateFacts = core.updateFacts
export const dismissPopup = core.dismissPopup
export const updateNow = core.updateNow
export const check = core.check
export const install = core.install
export const relaunch = core.relaunch

settingsPart(c => ({ update: core.getPopup() && popupWindow === c.record.id ? core.getPopupView() : null }))

// Turned back on with an update waiting, it is fetched at once (06 §1.12).
let installWas = !!model.pref<boolean>('update.install')
model.on('window-changed', (_id: string, slices: string[]) => {
  if (!slices.includes('prefs')) return
  const now = !!model.pref<boolean>('update.install')
  if (now && !installWas && update.stage.kind === 'waiting') void install()
  installWas = now
})

// At launch, then every hour (Updater.swift:133).
const HOUR = 60 * 60 * 1000
app.whenReady().then(() => {
  installWas = !!model.pref<boolean>('update.install')
  if (!source) return
  setTimeout(() => void check(false, true), probe ? 1500 : 8000).unref?.()
  setInterval(() => {
    const last = update.checked
    if (!last || Date.now() - last > (50 / 60) * HOUR) void check()
  }, probe && testEnv('ORIEL_UPDATE_EVERY') ? Number(testEnv('ORIEL_UPDATE_EVERY')) : HOUR).unref?.()
})

handle('update.check', () => check(true))
handle('update.install', () => install())
handle('update.relaunch', () => relaunch())
handle('update.state', () => updateFacts())
handle('update.dismiss', () => dismissPopup())
handle('update.now', () => updateNow())

// What's New: every version's notes, from the repository's releases.
handle('update.notes', () => core.fetchReleaseNotes())

// After an update, What's New once (WhatsNew.swift due): never on a fresh
// install (this version counts as seen), never twice for one version, and
// in a test world only when asked (ORIEL_WHATSNEW=1). A tab of its own, as
// Oriel's pages are, in the first window.
function whatsNewDue(): boolean {
  if (probe && !testEnv('ORIEL_WHATSNEW')) return false
  const now = app.getVersion()
  const seen = model.pref<string>('whatsnew.seen')
  if (seen === now) return false
  setKey('whatsnew.seen', now)
  return !!seen
}

app.whenReady().then(() => setTimeout(() => {
  if (!whatsNewDue()) return
  let tries = 0
  const open = () => {
    const c = allControllers()[0]
    if (c) { void openInternal(c, `${scheme}://release-notes`); return }
    if (++tries < 40) setTimeout(open, 500)
  }
  open()
}, 1200))
