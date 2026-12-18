import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createDownloadsCore, type DownloadsCoreDeps } from '../src/main/settings/downloadsCore.ts'

function makeDeps(overrides: Partial<DownloadsCoreDeps> = {}) {
  const said: string[] = []
  const pages: unknown[] = []
  const taskbarCalls: { value: number; mode: string }[] = []
  let markedSettings = 0
  let markedDownloads = 0
  let nowMs = 1_700_000_000_000

  const deps: DownloadsCoreDeps = {
    getPref: (key: string) => (key === 'downloads.peek' ? true : undefined),
    getDownloadsFolder: () => 'C:\\Users\\test\\Downloads',
    getWindowIds: () => ['win-1'],
    getActiveWindowId: () => 'win-1',
    markAllSettings: () => { markedSettings++ },
    markDownloadsSlice: () => { markedDownloads++ },
    tellDownloadsPages: (data) => { pages.push(data) },
    setTaskbarProgress: (value, mode) => { taskbarCalls.push({ value, mode }) },
    said: (msg) => { said.push(msg) },
    now: () => nowMs,
    ...overrides,
  }

  const core = createDownloadsCore(deps)
  return {
    core,
    said,
    pages,
    taskbarCalls,
    getMarkedSettings: () => markedSettings,
    getMarkedDownloads: () => markedDownloads,
    advanceTime: (ms: number) => { nowMs += ms },
  }
}

describe('synthetic update download entry', () => {
  it('starts a synthetic update download entry with peek, counters, taskbar, and list notification', () => {
    const { core, pages, taskbarCalls, getMarkedSettings, getMarkedDownloads } = makeDeps()

    const id = core.startUpdateDownload('0.1.39')
    const list = core.listed()
    assert.equal(list.current.length, 1)
    const entry = list.current[0]
    assert.equal(entry.id, id)
    assert.equal(entry.name, 'Downloading update')
    assert.equal(entry.from, 'Pane 0.1.39')
    assert.equal(entry.state, 'downloading')
    assert.equal(entry.canResume, false)
    assert.equal(entry.canRetry, false)
    assert.equal(entry.received, 0)
    assert.equal(entry.total, 0)
    assert.equal(entry.speed, 0)
    assert.equal(entry.left, undefined)
    assert.equal(entry.synthetic, true)

    const part = core.settingsPart('win-1')
    assert.equal(part.downloadsStarted, 1)
    assert.equal(part.downloadsPeek, 1)
    assert.equal(part.downloadsButton, true)
    assert.equal(part.downloadsProgress, null)
    assert.deepEqual(part.downloadsNow, { active: 1, speed: 0, left: null })

    core.flushNotifications()
    assert.equal(getMarkedSettings() >= 1, true)
    assert.equal(getMarkedDownloads() >= 1, true)
    assert.equal(pages.length, 1)
    assert.deepEqual(taskbarCalls.at(-1), { value: 2, mode: 'indeterminate' })
  })

  it('updates received, total, speed, left, progress, summary, and taskbar on progressUpdateDownload', () => {
    const { core, pages, taskbarCalls } = makeDeps()

    core.startUpdateDownload('0.1.39')
    core.flushNotifications()

    core.progressUpdateDownload({
      transferred: 500_000,
      total: 1_000_000,
      bytesPerSecond: 100_000,
      percent: 50,
    })

    const entry = core.listed().current[0]
    assert.equal(entry.received, 500_000)
    assert.equal(entry.total, 1_000_000)
    assert.equal(entry.speed, 100_000)
    assert.equal(entry.left, 5)

    const part = core.settingsPart('win-1')
    assert.equal(part.downloadsProgress, 0.5)
    assert.deepEqual(part.downloadsNow, { active: 1, speed: 100_000, left: 5 })

    core.flushNotifications()
    assert.equal(pages.length, 2)
    assert.deepEqual(taskbarCalls.at(-1), { value: 0.5, mode: 'normal' })
  })

  it('completes the synthetic update download entry in memory without persisting to downloads.json or checking disk', () => {
    const { core, pages, taskbarCalls } = makeDeps()

    core.startUpdateDownload('0.1.39')
    core.progressUpdateDownload({
      transferred: 1_000_000,
      total: 1_000_000,
      bytesPerSecond: 200_000,
      percent: 100,
    })
    core.flushNotifications()

    core.completeUpdateDownload()

    const list = core.listed()
    assert.equal(list.current.length, 0)
    assert.equal(list.completed.length, 1)
    assert.equal(list.completed[0].name, 'Downloading update')
    assert.equal(list.completed[0].from, 'Pane 0.1.39')
    assert.equal(list.completed[0].state, 'completed')
    assert.equal(list.completed[0].size, 1_000_000)
    assert.equal(list.completed[0].synthetic, true)

    const part = core.settingsPart('win-1')
    assert.equal(part.downloadsDone, true)
    assert.equal(part.downloadsProgress, -1)
    assert.deepEqual(part.downloadsNow, { active: 0, speed: 0, left: null })

    core.flushNotifications()
    assert.equal(pages.length, 2)
    assert.deepEqual(taskbarCalls.at(-1), { value: -1, mode: 'none' })
  })

  it('transitions the synthetic update download entry to failed without persisting', () => {
    const { core, pages, taskbarCalls } = makeDeps()

    core.startUpdateDownload('0.1.39')
    core.progressUpdateDownload({
      transferred: 250_000,
      total: 1_000_000,
      bytesPerSecond: 50_000,
      percent: 25,
    })
    core.flushNotifications()

    core.failUpdateDownload('Network error')

    const list = core.listed()
    assert.equal(list.current.length, 1)
    assert.equal(list.completed.length, 0)
    const entry = list.current[0]
    assert.equal(entry.state, 'failed')
    assert.equal(entry.canResume, false)
    assert.equal(entry.canRetry, false)
    assert.equal(entry.speed, undefined)
    assert.equal(entry.left, undefined)
    assert.equal(entry.error, 'Network error')

    const part = core.settingsPart('win-1')
    assert.equal(part.downloadsDone, false)
    assert.equal(part.downloadsProgress, -1)
    assert.deepEqual(part.downloadsNow, { active: 0, speed: 0, left: null })

    core.flushNotifications()
    assert.equal(pages.length, 2)
    assert.deepEqual(taskbarCalls.at(-1), { value: -1, mode: 'none' })
  })

  it('treats file-system and URL actions (open, reveal, drag, copy) on synthetic entries as safe no-ops and supports cancel/remove', async () => {
    let cancelled = 0
    const { core } = makeDeps({
      onUpdateDownloadCancelled: () => { cancelled++ },
    })

    const id = core.startUpdateDownload('0.1.39')
    assert.equal(core.openDownload(id), false)
    assert.equal(core.revealDownload(id), false)
    assert.deepEqual(await core.dragDownload(id), { dragged: false })
    assert.deepEqual(core.copyDownloadAddress(id), { said: null })

    core.cancelDownload(id)
    assert.equal(cancelled, 1)
    assert.equal(core.listed().current.length, 0)

    // Also verify completed synthetic entry ignores open/reveal/drag/copy and can be removed
    const id2 = core.startUpdateDownload('0.1.40')
    core.completeUpdateDownload()
    assert.equal(core.openDownload(id2), false)
    assert.equal(core.revealDownload(id2), false)
    assert.deepEqual(await core.dragDownload(id2), { dragged: false })
    assert.deepEqual(core.copyDownloadAddress(id2), { said: null })

    core.removeDownload(id2)
    assert.equal(core.listed().completed.length, 0)
    assert.equal(cancelled, 1)
  })

  it('surfaces Downloads peek on startUpdateDownload and automatically minimizes it after 10 seconds without interrupting the download', () => {
    let nowMs = 1_700_000_000_000
    let nextTimerId = 1
    const timers = new Map<number, { at: number; fn: () => void }>()
    const hiddenWindows: string[] = []

    const setTimer = (fn: () => void, ms: number) => {
      const id = nextTimerId++
      timers.set(id, { at: nowMs + ms, fn })
      return id
    }
    const clearTimer = (id: unknown) => {
      if (typeof id === 'number') timers.delete(id)
    }
    const advanceBy = (ms: number) => {
      const target = nowMs + ms
      while (true) {
        let nextId: number | null = null
        let nextAt = Infinity
        for (const [id, t] of timers) {
          if (t.at <= target && t.at < nextAt) {
            nextAt = t.at
            nextId = id
          }
        }
        if (nextId === null) break
        const entry = timers.get(nextId)!
        timers.delete(nextId)
        nowMs = entry.at
        entry.fn()
      }
      nowMs = target
    }

    const { core } = makeDeps({
      now: () => nowMs,
      setTimer,
      clearTimer,
      onHidePeek: (winId) => { hiddenWindows.push(winId) },
    })

    core.startUpdateDownload('0.1.50')
    assert.equal(core.isPeekOpen('win-1'), true)
    assert.equal(hiddenWindows.length, 0)
    assert.equal(core.listed().current.length, 1)

    // Still open just before 10 seconds
    advanceBy(9999)
    assert.equal(core.isPeekOpen('win-1'), true)
    assert.equal(hiddenWindows.length, 0)

    // Automatically minimizes/closes at 10 seconds without interrupting the active download
    advanceBy(1)
    assert.equal(core.isPeekOpen('win-1'), false)
    assert.deepEqual(hiddenWindows, ['win-1'])
    assert.equal(core.listed().current.length, 1)
    assert.equal(core.listed().current[0].state, 'downloading')
  })

  it('asks the window to show the card itself the moment a file starts, without waiting on the chrome', () => {
    const shown: string[] = []
    const { core } = makeDeps({ onShowPeek: (winId) => { shown.push(winId) } })
    core.addLive('dl-1', { id: 'dl-1', name: 'Firefox Setup.exe', from: 'mozilla.org', received: 0, total: 100, state: 'downloading', canResume: false, canRetry: true, date: 0 }, { shy: false, winId: 'win-1' })
    assert.deepEqual(shown, ['win-1'])
    assert.equal(core.isPeekOpen('win-1'), true)
  })

  it('never shows the card when Settings turns the peek off', () => {
    const shown: string[] = []
    const { core } = makeDeps({ getPref: <T,>(key: string) => (key === 'downloads.peek' ? false : undefined) as T, onShowPeek: (winId) => { shown.push(winId) } })
    core.addLive('dl-1', { id: 'dl-1', name: 'a.zip', from: 'x', received: 0, total: 1, state: 'downloading', canResume: false, canRetry: false, date: 0 }, { shy: false, winId: 'win-1' })
    assert.deepEqual(shown, [])
  })
})
