import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createDownloadsCore } from '../src/main/settings/downloadsCore.ts'
import {
  DEFAULT_RELEASE_NOTES_URL,
  createUpdater,
  isPortableBuild,
  isStoreBuild,
  parseAtomReleases,
  plainNotes,
  selectUpdateSource,
  type DownloadProgress,
  type Found,
  type Source,
  type UpdateDownloadsCoordinator,
  type UpdatePopup,
} from '../src/main/settings/updaterCore.ts'

function makeDeps(overrides: {
  source?: Source | null
  portable?: boolean
  store?: boolean
  prefs?: Record<string, unknown>
  probe?: boolean
  notesFeed?: string
  fetchUrl?: (url: string, init?: RequestInit) => Promise<Response>
  onShowPopup?: (popup: UpdatePopup) => void
  onHidePopup?: () => void
  downloads?: UpdateDownloadsCoordinator
} = {}) {
  // Install updates on its own off unless a test turns it on: most tests here
  // drive the Download / Later prompt.
  const prefs: Record<string, unknown> = { 'update.install': false, ...overrides.prefs }
  const pages: unknown[] = []
  const said: string[] = []
  const shownPopups: UpdatePopup[] = []
  let markedSettings = 0

  const updater = createUpdater({
    source: overrides.source ?? null,
    portable: overrides.portable ?? false,
    store: overrides.store ?? false,
    probe: overrides.probe ?? false,
    notesFeed: overrides.notesFeed,
    getPref: <T>(key: string) => prefs[key] as T | undefined,
    setKey: (key: string, value: unknown) => { prefs[key] = value },
    tellPages: (_ch, data) => { pages.push(data) },
    markAllSettings: () => { markedSettings++ },
    onShowPopup: (p) => {
      shownPopups.push(p)
      overrides.onShowPopup?.(p)
    },
    onHidePopup: () => { overrides.onHidePopup?.() },
    said: (msg) => { said.push(msg) },
    fetchUrl: overrides.fetchUrl ?? (async () => new Response('[]', { status: 200 })),
    downloads: overrides.downloads,
  })

  return { updater, prefs, pages, said, shownPopups, getMarkedSettings: () => markedSettings }
}

describe('updater release notes endpoint', () => {
  it('defaults GitHub Releases Atom URL to Techkilladis/oriel-fork and parses Atom feed', async () => {
    assert.equal(
      DEFAULT_RELEASE_NOTES_URL,
      'https://github.com/Techkilladis/oriel-fork/releases.atom',
    )

    const requestedUrls: string[] = []
    const { updater } = makeDeps({
      fetchUrl: async (url) => {
        requestedUrls.push(url)
        return new Response(
          `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <id>tag:github.com,2008:Repository/1/v0.1.39</id>
    <updated>2026-12-01T00:00:00Z</updated>
    <link rel="alternate" type="text/html" href="https://github.com/Techkilladis/oriel-fork/releases/tag/v0.1.39"/>
    <title>Pane 0.1.39</title>
    <content type="html">&lt;h2&gt;Added&lt;/h2&gt;&lt;ul&gt;&lt;li&gt;Differential updates&lt;/li&gt;&lt;/ul&gt;</content>
  </entry>
</feed>`,
          { status: 200 },
        )
      },
    })

    const res = await updater.fetchReleaseNotes()
    assert.equal(res.error, null)
    assert.equal(res.list.length, 1)
    assert.equal(res.list[0].version, '0.1.39')
    assert.equal(res.list[0].name, 'Pane 0.1.39')
    assert.match(res.list[0].body, /# Added/)
    assert.match(res.list[0].body, /- Differential updates/)
    assert.deepEqual(requestedUrls, [
      'https://github.com/Techkilladis/oriel-fork/releases.atom',
    ])
  })

  it('distinguishes 403 rate limit and 404 from network errors when uncached', async () => {
    const rateLimited = makeDeps({
      fetchUrl: async () => new Response('rate limit', { status: 403 }),
    })
    const r403 = await rateLimited.updater.fetchReleaseNotes()
    assert.equal(r403.list.length, 0)
    assert.match(r403.error ?? '', /rate limit/i)

    const notFound = makeDeps({
      fetchUrl: async () => new Response('not found', { status: 404 }),
    })
    const r404 = await notFound.updater.fetchReleaseNotes()
    assert.equal(r404.list.length, 0)
    assert.match(r404.error ?? '', /no release notes/i)
  })

  it('treats "Building…" placeholder release notes as empty in plainNotes and Atom feed', () => {
    assert.equal(plainNotes('Building…'), undefined)
    assert.equal(plainNotes('Building...'), undefined)
    assert.equal(plainNotes('<p>Building…</p>'), undefined)
    assert.equal(plainNotes('## Added\n- Faster startup'), 'Added - Faster startup')

    const parsed = parseAtomReleases(`<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <id>tag:github.com,2008:Repository/1/v0.1.45</id>
    <updated>2026-12-04T17:58:52Z</updated>
    <link rel="alternate" type="text/html" href="https://github.com/Techkilladis/oriel-fork/releases/tag/v0.1.45"/>
    <title>Pane 0.1.45</title>
    <content type="html">&lt;p&gt;Building…&lt;/p&gt;</content>
  </entry>
</feed>`)
    assert.equal(parsed.length, 1)
    assert.equal(parsed[0].body, '')
  })

  it('keeps a line break between list items and following paragraphs in GitHub generated notes', () => {
    const parsed = parseAtomReleases(`<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <id>tag:github.com,2008:Repository/1/v0.1.47</id>
    <updated>2026-12-05T09:24:23Z</updated>
    <link rel="alternate" type="text/html" href="https://github.com/Techkilladis/oriel-fork/releases/tag/v0.1.47"/>
    <title>Pane 0.1.47</title>
    <content type="html">&lt;h2&gt;What&#39;s Changed&lt;/h2&gt;&lt;ul&gt;&lt;li&gt;refactor: deepen downloads by &lt;a href="https://github.com/Techkilladis"&gt;@Techkilladis&lt;/a&gt; in &lt;a href="https://github.com/Techkilladis/oriel-fork/pull/22"&gt;#22&lt;/a&gt;&lt;/li&gt;&lt;/ul&gt;&lt;p&gt;&lt;strong&gt;Full Changelog&lt;/strong&gt;: &lt;a href="https://github.com/Techkilladis/oriel-fork/compare/v0.1.46...v0.1.47"&gt;https://github.com/Techkilladis/oriel-fork/compare/v0.1.46...v0.1.47&lt;/a&gt;&lt;/p&gt;</content>
  </entry>
</feed>`)
    assert.equal(parsed.length, 1)
    assert.equal(
      parsed[0].body,
      "# What's Changed\n\n- refactor: deepen downloads by @Techkilladis in #22\n\nFull Changelog: https://github.com/Techkilladis/oriel-fork/compare/v0.1.46...v0.1.47",
    )
  })
})

describe('consent-first update prompt (Download vs Later) and ready/relaunch flow', () => {
  it('with Install updates on its own off, never auto-downloads on check, prompts Download/Later, and re-prompts on next 1-hour check after Later', async () => {
    let nowMs = 1_700_000_000_000
    let downloadCalls = 0
    let installCalls = 0
    let nextTimerId = 1
    const timers = new Map<number, { at: number; fn: () => void }>()

    const setTimer = (fn: () => void, ms: number) => {
      const id = nextTimerId++
      timers.set(id, { at: nowMs + ms, fn })
      return id
    }
    const clearTimer = (id: unknown) => {
      if (typeof id === 'number') timers.delete(id)
    }
    const advanceBy = async (ms: number) => {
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
        await new Promise(r => setImmediate(r))
      }
      nowMs = target
    }

    const source: Source = {
      async check(): Promise<Found | null> {
        return { version: '0.1.39', notes: 'Faster updates' }
      },
      async download(): Promise<void> {
        downloadCalls++
      },
      install() {
        installCalls++
      },
    }

    const shownPopups: UpdatePopup[] = []
    let hidPopups = 0
    const prefs: Record<string, unknown> = { 'update.install': false }
    const updater = createUpdater({
      source,
      portable: false,
      store: false,
      probe: false,
      getPref: <T>(key: string) => prefs[key] as T | undefined,
      setKey: (key: string, value: unknown) => { prefs[key] = value },
      tellPages: () => {},
      markAllSettings: () => {},
      onShowPopup: (p) => { shownPopups.push(p) },
      onHidePopup: () => { hidPopups++ },
      said: () => {},
      fetchUrl: async () => new Response('[]', { status: 200 }),
      now: () => nowMs,
      setTimer,
      clearTimer,
    })

    const HOUR = 60 * 60 * 1000
    updater.startSchedule({ launchDelayMs: 8000, intervalMs: HOUR })

    // Launch check detects update, never auto-downloads, and opens Download / Later prompt
    await advanceBy(8000)
    assert.equal(downloadCalls, 0)
    assert.equal(installCalls, 0)
    assert.equal(updater.update.stage.kind, 'waiting')
    assert.equal(shownPopups.length, 1)
    assert.deepEqual(shownPopups[0], {
      version: '0.1.39',
      notes: 'Faster updates',
      ready: false,
      fetching: false,
    })

    // User clicks "Later": dismisses prompt
    updater.dismissPopup()
    assert.equal(hidPopups, 1)
    assert.equal(updater.getPopup(), null)
    assert.equal(updater.update.stage.kind, 'waiting')
    assert.equal(updater.updateFacts().pending?.version, '0.1.39')

    // Next 1-hour check re-prompts with Download / Later
    await advanceBy(HOUR)
    assert.equal(downloadCalls, 0)
    assert.equal(shownPopups.length, 2)
    assert.deepEqual(updater.getPopup(), {
      version: '0.1.39',
      notes: 'Faster updates',
      ready: false,
      fetching: false,
    })
    updater.stopSchedule()
  })

  it('hides prompt on Download, propagates progress, and opens ready dialog on completion until Restart now', async () => {
    let emitProgress!: (p: DownloadProgress) => void
    let resolveDownload!: () => void
    let rejectDownload!: (err: Error) => void
    let attempt = 0
    let installCalls = 0

    const source: Source = {
      async check(): Promise<Found | null> {
        return { version: '0.1.40', notes: 'Live progress' }
      },
      async download(onProgress): Promise<void> {
        attempt++
        emitProgress = (p) => onProgress?.(p)
        return new Promise<void>((resolve, reject) => {
          resolveDownload = resolve
          rejectDownload = reject
        })
      },
      install() {
        installCalls++
      },
    }

    const { updater, pages, shownPopups } = makeDeps({ source })

    await updater.check(false, true)
    assert.equal(attempt, 0)
    assert.equal(shownPopups.length, 1)
    assert.equal(shownPopups[0].ready, false)

    // Clicking Download hides the consent dialog and starts downloading
    const nowPromise = updater.updateNow()
    await new Promise(r => setImmediate(r))
    assert.equal(updater.getPopup(), null)

    const pagesBefore = pages.length
    emitProgress({
      percent: 42.5,
      transferred: 4_250_000,
      total: 10_000_000,
      bytesPerSecond: 1_250_000,
    })

    assert.equal(pages.length > pagesBefore, true)
    assert.deepEqual(updater.updateFacts().pending, {
      version: '0.1.40',
      notes: 'Live progress',
      ready: false,
      fetching: true,
      percent: 42.5,
      transferred: 4_250_000,
      total: 10_000_000,
      bytesPerSecond: 1_250_000,
    })

    // Completing download automatically opens "Pane X.Y.Z is ready" without auto-restarting
    resolveDownload()
    await nowPromise

    assert.equal(attempt, 1)
    assert.equal(installCalls, 0)
    assert.equal(updater.update.stage.kind, 'ready')
    assert.equal(shownPopups.length, 2)
    assert.deepEqual(updater.getPopup(), {
      version: '0.1.40',
      notes: 'Live progress',
      ready: true,
      fetching: false,
    })

    // Clicking Restart now calls install()
    await updater.updateNow()
    assert.equal(installCalls, 1)
    assert.equal(updater.getPopup(), null)

    // Also verify failure clears progress fields and transitions back to waiting without opening ready or installing
    let failInstallCalls = 0
    const failSource: Source = {
      ...source,
      install() {
        failInstallCalls++
      },
    }
    const { updater: failingUpdater, shownPopups: failPopups } = makeDeps({ source: failSource })
    await failingUpdater.check(false, true)
    assert.equal(failPopups.length, 1)
    const failNow = failingUpdater.updateNow()
    await new Promise(r => setImmediate(r))

    emitProgress({
      percent: 15,
      transferred: 1_500_000,
      total: 10_000_000,
      bytesPerSecond: 500_000,
    })
    assert.equal(failingUpdater.updateFacts().pending?.percent, 15)

    rejectDownload(new Error('network lost'))
    await failNow

    assert.equal(failInstallCalls, 0)
    assert.equal(failingUpdater.update.stage.kind, 'waiting')
    assert.equal(failPopups.length, 1)
    assert.deepEqual(failingUpdater.updateFacts().pending, {
      version: '0.1.40',
      notes: 'Live progress',
      ready: false,
      fetching: false,
    })
  })
})

describe('portable and Microsoft Store exclusions', () => {
  it('disables update source selection for portable and Store builds', () => {
    const dummySource: Source = {
      async check() { return { version: '9.9.9' } },
      async download() {},
      install() {},
    }

    assert.equal(isPortableBuild({ PORTABLE_EXECUTABLE_DIR: 'C:\\Pane' }), true)
    assert.equal(isPortableBuild({ PORTABLE_EXECUTABLE_FILE: 'C:\\Pane\\Pane.exe' }), true)
    assert.equal(isPortableBuild({}), false)

    assert.equal(isStoreBuild(true, false, undefined), true)
    assert.equal(isStoreBuild(false, true, '1'), true)
    assert.equal(isStoreBuild(false, false, '1'), false)

    assert.equal(
      selectUpdateSource({
        portable: true,
        store: false,
        probe: false,
        isPackaged: true,
        createElectronUpdater: () => dummySource,
        fakeSource: dummySource,
      }),
      null,
    )

    assert.equal(
      selectUpdateSource({
        portable: false,
        store: true,
        probe: true,
        isPackaged: true,
        createElectronUpdater: () => dummySource,
        fakeSource: dummySource,
      }),
      null,
    )

    assert.equal(
      selectUpdateSource({
        portable: false,
        store: false,
        probe: false,
        isPackaged: true,
        createElectronUpdater: () => dummySource,
        fakeSource: dummySource,
      }),
      dummySource,
    )
  })

  it('keeps launch check and download disabled when source is null (portable/Store)', async () => {
    const { updater, shownPopups } = makeDeps({
      source: null,
      portable: true,
      store: false,
    })

    const res = await updater.check(false, true)
    assert.equal(res, null)
    assert.equal(updater.updateFacts().active, false)
    assert.equal(updater.updateFacts().portable, true)
    assert.equal(updater.update.stage.kind, 'none')
    assert.equal(shownPopups.length, 0)
  })
})

describe('updater downloads coordination', () => {
  it('drives downloads start, progress, complete, and fail on updateNow, and skips on portable/Store builds', async () => {
    const events: (
      | { kind: 'start'; version: string }
      | { kind: 'progress'; p: DownloadProgress }
      | { kind: 'complete' }
      | { kind: 'fail' }
    )[] = []
    const coordinator: UpdateDownloadsCoordinator = {
      start: (version) => events.push({ kind: 'start', version }),
      progress: (p) => events.push({ kind: 'progress', p }),
      complete: () => events.push({ kind: 'complete' }),
      fail: () => events.push({ kind: 'fail' }),
    }

    // Portable/Store (source: null) never starts an update download entry
    const portable = makeDeps({ source: null, portable: true, store: false, downloads: coordinator })
    await portable.updater.check(false, true)
    assert.deepEqual(events, [])

    // Successful download forwards start -> progress -> complete
    let emit!: (p: DownloadProgress) => void
    let resolveDl!: () => void
    const source: Source = {
      async check() { return { version: '0.1.39' } },
      async download(onProgress) {
        emit = onProgress!
        return new Promise<void>(r => { resolveDl = r })
      },
      install() {},
    }
    const { updater } = makeDeps({ source, downloads: coordinator, prefs: { 'update.install': false } })
    await updater.check(false, true)
    assert.deepEqual(events, [])

    const p = updater.updateNow()
    await new Promise(r => setImmediate(r))
    emit({ percent: 50, transferred: 500, total: 1000, bytesPerSecond: 250 })
    resolveDl()
    await p

    assert.deepEqual(events, [
      { kind: 'start', version: '0.1.39' },
      { kind: 'progress', p: { percent: 50, transferred: 500, total: 1000, bytesPerSecond: 250 } },
      { kind: 'complete' },
    ])

    // Failed download forwards start -> fail
    events.length = 0
    const failSource: Source = {
      async check() { return { version: '0.1.40' } },
      async download() { throw new Error('network lost') },
      install() {},
    }
    const failing = makeDeps({ source: failSource, downloads: coordinator, prefs: { 'update.install': false } })
    await failing.updater.check(false, true)
    await failing.updater.updateNow()
    assert.deepEqual(events, [
      { kind: 'start', version: '0.1.40' },
      { kind: 'fail' },
    ])
  })
})

function makeIntegratedUpdater(source: Source, initialPrefs: Record<string, unknown> = {}) {
  let onCancelled: (() => void) | null = null
  let hidPopup = 0
  const downloads = createDownloadsCore({
    getPref: <T>(key: string) => (key === 'downloads.peek' ? true : initialPrefs[key]) as T | undefined,
    getDownloadsFolder: () => 'C:\\Users\\test\\Downloads',
    readKept: () => [],
    writeKept: () => {},
    fileExists: () => false,
    statFile: async () => ({ there: false }),
    openPath: () => {},
    copyText: () => {},
    startDrag: async () => false,
    getWindowIds: () => ['win-1'],
    getActiveWindowId: () => 'win-1',
    markAllSettings: () => {},
    markDownloadsSlice: () => {},
    tellDownloadsPages: () => {},
    setTaskbarProgress: () => {},
    said: () => {},
    onUpdateDownloadCancelled: () => { onCancelled?.() },
  })

  const { updater, prefs, shownPopups } = makeDeps({
    source,
    prefs: initialPrefs,
    onHidePopup: () => { hidPopup++ },
    downloads: {
      start: (version) => { downloads.startUpdateDownload(version) },
      progress: (progress) => { downloads.progressUpdateDownload(progress) },
      complete: () => { downloads.completeUpdateDownload() },
      fail: (error) => { downloads.failUpdateDownload(error) },
    },
  })
  onCancelled = () => updater.cancelDownload()

  return { updater, downloads, prefs, shownPopups, getHidPopup: () => hidPopup }
}

describe('Update Download Entry, ready prompt, and dismissal/cancel/failure guards', () => {
  it('hides consent prompt on Download, marks Update Download Entry completed, opens ready prompt, and installs on Restart now', async () => {
    let installCalls = 0
    let resolveDownload!: () => void
    const source: Source = {
      async check() { return { version: '0.1.41', notes: 'Consent-first' } },
      async download(onProgress) {
        onProgress?.({ percent: 100, transferred: 2048, total: 2048, bytesPerSecond: 1024 })
        return new Promise<void>(r => { resolveDownload = r })
      },
      install() { installCalls++ },
    }

    const { updater, downloads, getHidPopup } = makeIntegratedUpdater(source)
    await updater.check(false, true)
    assert.equal(updater.update.stage.kind, 'waiting')
    assert.equal(updater.getPopup()?.ready, false)
    assert.equal(downloads.listed().current.length, 0)

    const nowPromise = updater.updateNow()
    await new Promise(r => setImmediate(r))

    assert.equal(updater.getPopup(), null)
    assert.equal(getHidPopup(), 1)
    assert.equal(downloads.listed().current.length, 1)
    assert.equal(downloads.listed().current[0].state, 'downloading')
    assert.equal(installCalls, 0)

    resolveDownload()
    await nowPromise

    assert.equal(updater.update.stage.kind, 'ready')
    assert.equal(installCalls, 0)
    assert.equal(updater.getPopup()?.ready, true)
    assert.equal(updater.getPopup()?.version, '0.1.41')
    assert.equal(downloads.listed().current.length, 0)
    assert.equal(downloads.listed().completed.length, 1)
    assert.equal(downloads.listed().completed[0].id, 'update-download')
    assert.equal(downloads.listed().completed[0].state, 'completed')

    await updater.updateNow()
    assert.equal(installCalls, 1)
    assert.equal(updater.getPopup(), null)
  })

  it('hides ready prompt on Later without persisting dismissal and allows manual Restart now', async () => {
    let installCalls = 0
    let resolveDownload!: () => void
    const source: Source = {
      async check() { return { version: '0.1.42', notes: 'Dismissable' } },
      async download() {
        return new Promise<void>(r => { resolveDownload = r })
      },
      install() { installCalls++ },
    }

    const { updater, downloads, prefs } = makeIntegratedUpdater(source)
    await updater.check(false, true)
    assert.equal(updater.getPopup()?.ready, false)

    const nowPromise = updater.updateNow()
    await new Promise(r => setImmediate(r))
    assert.equal(updater.getPopup(), null)
    assert.equal(downloads.listed().current.length, 1)

    resolveDownload()
    await nowPromise

    // Prompt appears once ready, without auto-restarting
    assert.equal(updater.update.stage.kind, 'ready')
    assert.equal(installCalls, 0)
    assert.equal(updater.getPopup()?.ready, true)
    assert.equal(downloads.listed().completed[0]?.state, 'completed')

    // Clicking "Later" dismisses without persisting updates.dismissed
    updater.dismissPopup()
    assert.equal(prefs['updates.dismissed'], undefined)
    assert.equal(updater.getPopup(), null)
    assert.equal(updater.updateFacts().pending?.version, '0.1.42')

    // Manual Restart now from Settings still works after dismissal
    await updater.updateNow()
    assert.equal(installCalls, 1)
  })

  it('returns to waiting cleanly when Update Download Entry is canceled or removed, and allows manual updateNow()', async () => {
    let installCalls = 0
    let attempt = 0
    let resolveFirst!: () => void
    let resolveSecond!: () => void
    const source: Source = {
      async check() { return { version: '0.1.43', notes: 'Cancelable' } },
      async download() {
        attempt++
        if (attempt === 1) return new Promise<void>(r => { resolveFirst = r })
        return new Promise<void>(r => { resolveSecond = r })
      },
      install() { installCalls++ },
    }

    // Cancel via cancelDownload('update-download')
    let aborted = false
    let resolveAbortable!: () => void
    const abortableSource: Source = {
      async check() { return { version: '0.1.43', notes: 'Cancelable' } },
      async download(_onProgress, signal) {
        signal?.addEventListener('abort', () => { aborted = true }, { once: true })
        return new Promise<void>(r => { resolveAbortable = r })
      },
      install() { installCalls++ },
    }
    const abortCheck = makeIntegratedUpdater(abortableSource)
    await abortCheck.updater.check(false, true)
    const abortPromise = abortCheck.updater.updateNow()
    await new Promise(r => setImmediate(r))
    abortCheck.downloads.cancelDownload('update-download')
    assert.equal(aborted, true)
    resolveAbortable()
    await abortPromise

    const { updater, downloads } = makeIntegratedUpdater(source)
    await updater.check(false, true)
    const firstNow = updater.updateNow()
    await new Promise(r => setImmediate(r))

    downloads.cancelDownload('update-download')
    assert.equal(updater.update.stage.kind, 'waiting')
    assert.equal(downloads.listed().current.length, 0)

    resolveFirst()
    await firstNow
    assert.equal(updater.update.stage.kind, 'waiting')
    assert.equal(installCalls, 0)
    assert.equal(downloads.listed().completed.length, 0)

    // Manual updateNow() after cancel downloads, opens ready prompt, and Restart now installs once
    const manualPromise = updater.updateNow()
    await new Promise(r => setImmediate(r))
    assert.equal(updater.update.stage.kind, 'fetching')
    resolveSecond()
    await manualPromise
    assert.equal(updater.update.stage.kind, 'ready')
    assert.equal(installCalls, 0)
    await updater.updateNow()
    assert.equal(installCalls, 1)

    // Also verify removeDownload('update-download') while downloading returns to waiting
    let installCalls2 = 0
    let resolveRemove!: () => void
    const source2: Source = {
      async check() { return { version: '0.1.44' } },
      async download() { return new Promise<void>(r => { resolveRemove = r }) },
      install() { installCalls2++ },
    }
    const second = makeIntegratedUpdater(source2)
    await second.updater.check(false, true)
    const p2 = second.updater.updateNow()
    await new Promise(r => setImmediate(r))

    second.downloads.removeDownload('update-download')
    assert.equal(second.updater.update.stage.kind, 'waiting')
    resolveRemove()
    await p2
    assert.equal(installCalls2, 0)
  })

  it('transitions Update Download Entry to failed and updater to waiting on download failure without auto-restarting', async () => {
    let installCalls = 0
    let fail = true
    const source: Source = {
      async check() { return { version: '0.1.45', notes: 'Failure test' } },
      async download() {
        if (fail) throw new Error('network lost')
      },
      install() { installCalls++ },
    }

    const { updater, downloads } = makeIntegratedUpdater(source)
    await updater.check(false, true)
    await updater.updateNow()

    assert.equal(updater.update.stage.kind, 'waiting')
    assert.equal(installCalls, 0)
    assert.equal(downloads.listed().current.length, 1)
    assert.equal(downloads.listed().current[0].id, 'update-download')
    assert.equal(downloads.listed().current[0].state, 'failed')
    assert.equal(downloads.listed().completed.length, 0)

    // Manual retry via updateNow() downloads, opens ready prompt, and Restart now installs once
    fail = false
    await updater.updateNow()
    assert.equal(updater.update.stage.kind, 'ready')
    assert.equal(installCalls, 0)
    assert.equal(updater.getPopup()?.ready, true)
    assert.equal(downloads.listed().completed[0]?.state, 'completed')

    await updater.updateNow()
    assert.equal(installCalls, 1)
  })
})

describe('launch and hourly automatic update checks', () => {
  it('checks on every launch (even if recently checked) and every hour thereafter', async () => {
    let nowMs = 1_700_000_000_000
    let checkCalls = 0
    let nextTimerId = 1
    const timers = new Map<number, { at: number; fn: () => void }>()

    const setTimer = (fn: () => void, ms: number) => {
      const id = nextTimerId++
      timers.set(id, { at: nowMs + ms, fn })
      return id
    }
    const clearTimer = (id: unknown) => {
      if (typeof id === 'number') timers.delete(id)
    }
    const advanceBy = async (ms: number) => {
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
        await new Promise(r => setImmediate(r))
      }
      nowMs = target
    }

    const source: Source = {
      async check() {
        checkCalls++
        return null
      },
      async download() {},
      install() {},
    }

    const HOUR = 60 * 60 * 1000
    // Even if prefs already has a recent update.checked from a previous session, launch still checks.
    const prefs: Record<string, unknown> = { 'update.checked': nowMs - 60_000 }
    const updater = createUpdater({
      source,
      portable: false,
      store: false,
      probe: false,
      getPref: <T>(key: string) => prefs[key] as T | undefined,
      setKey: (key: string, value: unknown) => { prefs[key] = value },
      tellPages: () => {},
      markAllSettings: () => {},
      onShowPopup: () => {},
      onHidePopup: () => {},
      said: () => {},
      fetchUrl: async () => new Response('[]', { status: 200 }),
      now: () => nowMs,
      setTimer,
      clearTimer,
    })

    updater.startSchedule({ launchDelayMs: 8000, intervalMs: HOUR })
    assert.equal(checkCalls, 0)

    // Launch check runs after launchDelayMs
    await advanceBy(8000)
    assert.equal(checkCalls, 1)

    // Next check runs 1 hour after the launch check
    await advanceBy(HOUR - 1)
    assert.equal(checkCalls, 1)
    await advanceBy(1)
    assert.equal(checkCalls, 2)

    // And again 1 hour later
    await advanceBy(HOUR)
    assert.equal(checkCalls, 3)

    // Manual check resets the 1-hour countdown so it checks 1 hour after the manual check
    await advanceBy(20 * 60 * 1000)
    await updater.check(true)
    assert.equal(checkCalls, 4)

    await advanceBy(40 * 60 * 1000)
    assert.equal(checkCalls, 4)
    await advanceBy(20 * 60 * 1000)
    assert.equal(checkCalls, 5)

    updater.stopSchedule()
    await advanceBy(2 * HOUR)
    assert.equal(checkCalls, 5)
  })

  it('keeps the 1-hour schedule alive even if a check is already in flight when the timer fires', async () => {
    let nowMs = 1_700_000_000_000
    let checkCalls = 0
    let nextTimerId = 1
    let resolveInFlight: ((f: Found | null) => void) | null = null
    const timers = new Map<number, { at: number; fn: () => void }>()

    const setTimer = (fn: () => void, ms: number) => {
      const id = nextTimerId++
      timers.set(id, { at: nowMs + ms, fn })
      return id
    }
    const clearTimer = (id: unknown) => {
      if (typeof id === 'number') timers.delete(id)
    }
    const advanceBy = async (ms: number) => {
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
        await new Promise(r => setImmediate(r))
      }
      nowMs = target
    }

    const source: Source = {
      async check() {
        checkCalls++
        if (checkCalls === 2) {
          return new Promise<Found | null>(r => { resolveInFlight = r })
        }
        return null
      },
      async download() {},
      install() {},
    }

    const HOUR = 60 * 60 * 1000
    const updater = createUpdater({
      source,
      portable: false,
      store: false,
      probe: false,
      getPref: () => undefined,
      setKey: () => {},
      tellPages: () => {},
      markAllSettings: () => {},
      onShowPopup: () => {},
      onHidePopup: () => {},
      said: () => {},
      fetchUrl: async () => new Response('[]', { status: 200 }),
      now: () => nowMs,
      setTimer,
      clearTimer,
    })

    updater.startSchedule({ launchDelayMs: 8000, intervalMs: HOUR })
    await advanceBy(8000)
    assert.equal(checkCalls, 1)

    // Start a manual check right before the 1-hour timer fires, and leave it in flight.
    await advanceBy(HOUR - 1000)
    const manualPromise = updater.check(true)
    assert.equal(checkCalls, 2)

    // The 1-hour timer fires while manual check is in flight; schedule must remain armed.
    await advanceBy(1000)
    assert.equal(checkCalls, 2)

    // Even if manual check resolves before we advance, or after, next 1-hour check must fire.
    resolveInFlight!(null)
    await manualPromise

    await advanceBy(HOUR)
    assert.equal(checkCalls, 3)
    updater.stopSchedule()
  })
})

describe("post-update What's New version range filtering", () => {
  it('filters fetchReleaseNotes to (previousVersion, currentVersion] for multi-hop, single-hop, and returns all when unfiltered', async () => {
    const releases = ['0.1.51', '0.1.50', '0.1.49', '0.1.48', '0.1.47', '0.1.46', '0.1.45'].map((v) => ({
      tag_name: `v${v}`,
      name: `Pane ${v}`,
      published_at: '2026-12-05T00:00:00Z',
      body: `- Feature in ${v}`,
      draft: false,
      prerelease: false,
    }))

    const { updater } = makeDeps({
      fetchUrl: async () => new Response(JSON.stringify(releases), { status: 200 }),
    })

    // Multi-hop upgrade: 0.1.46 -> 0.1.50 shows strictly 0.1.47..0.1.50
    const multiHop = await updater.fetchReleaseNotes({ after: '0.1.46', to: '0.1.50' })
    assert.equal(multiHop.error, null)
    assert.deepEqual(
      multiHop.list.map((r) => r.version),
      ['0.1.50', '0.1.49', '0.1.48', '0.1.47'],
    )

    // Single-hop upgrade: 0.1.49 -> 0.1.50 shows only 0.1.50
    const singleHop = await updater.fetchReleaseNotes({ after: '0.1.49', to: '0.1.50' })
    assert.equal(singleHop.error, null)
    assert.deepEqual(
      singleHop.list.map((r) => r.version),
      ['0.1.50'],
    )

    // Manual view from Settings > About (unfiltered) shows full release history
    const manual = await updater.fetchReleaseNotes()
    assert.equal(manual.error, null)
    assert.deepEqual(
      manual.list.map((r) => r.version),
      ['0.1.51', '0.1.50', '0.1.49', '0.1.48', '0.1.47', '0.1.46', '0.1.45'],
    )
  })

  it('tracks previous installed version across updates in consumeWhatsNew', () => {
    // Fresh install records currentVersion without opening What's New
    const fresh = makeDeps({ prefs: { 'whatsnew.seen': '' } })
    assert.equal(fresh.updater.consumeWhatsNew('0.1.50'), null)
    assert.equal(fresh.prefs['whatsnew.seen'], '0.1.50')

    // Same version does not re-open What's New
    assert.equal(fresh.updater.consumeWhatsNew('0.1.50'), null)

    // Upgrade from 0.1.46 to 0.1.50 returns (0.1.46, 0.1.50] and updates whatsnew.seen
    const upgraded = makeDeps({ prefs: { 'whatsnew.seen': '0.1.46' } })
    assert.deepEqual(upgraded.updater.consumeWhatsNew('0.1.50'), {
      after: '0.1.46',
      to: '0.1.50',
    })
    assert.equal(upgraded.prefs['whatsnew.seen'], '0.1.50')

    // Probe mode suppresses What's New unless forced
    const probed = makeDeps({ probe: true, prefs: { 'whatsnew.seen': '0.1.49' } })
    assert.equal(probed.updater.consumeWhatsNew('0.1.50'), null)
    assert.equal(probed.prefs['whatsnew.seen'], '0.1.49')
    assert.deepEqual(probed.updater.consumeWhatsNew('0.1.50', { force: true }), {
      after: '0.1.49',
      to: '0.1.50',
    })
    assert.equal(probed.prefs['whatsnew.seen'], '0.1.50')
  })
})

describe('Install updates on its own', () => {
  it('fetches quietly on check when on (or unset) and asks once, to relaunch', async () => {
    let downloads = 0
    let installs = 0
    const source: Source = {
      async check() { return { version: '0.1.54', notes: 'Quiet' } },
      async download() { downloads++ },
      install() { installs++ },
    }
    for (const prefs of [{ 'update.install': true }, { 'update.install': undefined }]) {
      downloads = 0
      installs = 0
      const { updater, shownPopups } = makeDeps({ source, prefs })
      await updater.check(false, true)
      assert.equal(downloads, 1)
      assert.equal(updater.update.stage.kind, 'ready')
      // No Download / Later prompt: the only popup is the ready one.
      assert.deepEqual(shownPopups, [{ version: '0.1.54', notes: 'Quiet', ready: true, fetching: false }])

      // Later hourly checks neither fetch again nor ask again.
      updater.dismissPopup()
      await updater.check(false)
      assert.equal(downloads, 1)
      assert.equal(shownPopups.length, 1)

      updater.relaunch()
      assert.equal(installs, 1)
    }
  })

  it('leaves a failed quiet fetch waiting for Install, and the next check tries again', async () => {
    let attempts = 0
    const source: Source = {
      async check() { return { version: '0.1.54' } },
      async download() { if (++attempts === 1) throw new Error('network lost') },
      install() {},
    }
    const { updater, shownPopups } = makeDeps({ source, prefs: { 'update.install': true } })
    await updater.check(false, true)
    assert.equal(updater.update.stage.kind, 'waiting')
    assert.equal(shownPopups.length, 0)

    await updater.check(false)
    assert.equal(attempts, 2)
    assert.equal(updater.update.stage.kind, 'ready')
    assert.equal(shownPopups.length, 1)
  })
})
