import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createFocusBlocker } from '../src/main/focus/blocker.ts'
import { createNewTabStore, FOCUS_DURATIONS } from '../src/ui/themes/newTabStore.ts'

describe('Website Blocker (F3)', () => {
  it('matches exact and wildcard domain patterns only when focus session is active', () => {
    const blocker = createFocusBlocker()
    blocker.reloadBlocklist(['reddit.com', '*.twitter.com'])

    // Inactive by default
    assert.equal(blocker.isBlockedUrl('https://reddit.com/r/all'), false)
    assert.equal(blocker.isBlockedUrl('https://x.twitter.com/home'), false)

    // Active session
    blocker.setActive(true, true)
    assert.equal(blocker.isBlockedUrl('https://reddit.com/r/all'), true)
    assert.equal(blocker.isBlockedUrl('https://REDDIT.COM/'), true)
    assert.equal(blocker.isBlockedUrl('https://old.reddit.com/'), false)

    assert.equal(blocker.isBlockedUrl('https://twitter.com/'), true)
    assert.equal(blocker.isBlockedUrl('https://mobile.twitter.com/'), true)
    assert.equal(blocker.isBlockedUrl('https://a.b.twitter.com/'), true)
    assert.equal(blocker.isBlockedUrl('https://notwitter.com/'), false)
    assert.equal(blocker.isBlockedUrl('https://github.com/'), false)
  })

  it('intercepts only mainFrame navigations and shows a minimal 10s friction screen in the tab', () => {
    const shown: { id?: number; url: string }[] = []
    const blocker = createFocusBlocker({ show: (id, url) => shown.push({ id, url }) })
    blocker.reloadBlocklist(['reddit.com'])
    blocker.setActive(true, true)

    // Non-mainFrame requests are ignored
    assert.equal(blocker.handleBeforeRequest({ url: 'https://reddit.com/api.json', resourceType: 'xhr' }), undefined)
    assert.equal(blocker.handleBeforeRequest({ url: 'https://reddit.com/frame', resourceType: 'subFrame' }), undefined)

    // Non-blocked mainFrame is ignored
    assert.equal(blocker.handleBeforeRequest({ url: 'https://github.com/', resourceType: 'mainFrame' }), undefined)

    // Blocked mainFrame: cancelled (Chromium refuses a redirect to data:), the page loaded into its tab
    const res = blocker.handleBeforeRequest({ url: 'https://reddit.com/r/typescript', resourceType: 'mainFrame', webContentsId: 7 })
    assert.deepEqual(res, { cancel: true })
    assert.equal(shown.length, 1)
    assert.equal(shown[0].id, 7)
    assert.ok(shown[0].url.startsWith('data:text/html;charset=utf-8,'))
    const html = decodeURIComponent(shown[0].url.slice('data:text/html;charset=utf-8,'.length))
    assert.match(html, /You&#39;re in a focus session\. Leave\?|You're in a focus session\. Leave\?/)
    assert.match(html, />10</)
    assert.match(html, /Stay/)
    assert.match(html, /Leave/)
    assert.match(html, /disabled/)
  })

  it('disables blocker when paused, preserves session bypass on resume, and resets bypass on new session', () => {
    const pages: string[] = []
    let bypasses = 0
    const blocker = createFocusBlocker({ show: (_id, url) => pages.push(url), onBypass: () => bypasses++ })
    blocker.reloadBlocklist(['reddit.com', '*.youtube.com'])
    blocker.setActive(true, true)

    // Two blocked tabs before either is left: the first page's Leave still works.
    const bypassOf = (page: string) =>
      decodeURIComponent(page.slice('data:text/html;charset=utf-8,'.length)).match(/https:\/\/focus-bypass\.oriel\.local\/[^"']+/)
    blocker.handleBeforeRequest({ url: 'https://reddit.com/r/all', resourceType: 'mainFrame' })
    blocker.handleBeforeRequest({ url: 'https://www.youtube.com/watch', resourceType: 'mainFrame' })
    const match = bypassOf(pages[0])
    assert.ok(match && bypassOf(pages[1]), 'expected bypass URL in friction screen')

    // Navigating to the bypass URL grants the one-time bypass and redirects to target URL
    const bypassed = blocker.handleBeforeRequest({ url: match[0], resourceType: 'mainFrame' })
    assert.deepEqual(bypassed, { redirectURL: 'https://reddit.com/r/all' })
    assert.equal(blocker.isBypassed(), true)
    assert.equal(bypasses, 1)

    // Subsequent navigations in the same session are allowed (one-time bypass used)
    assert.equal(blocker.isBlockedUrl('https://reddit.com/r/all'), false)
    assert.equal(blocker.handleBeforeRequest({ url: 'https://www.youtube.com/', resourceType: 'mainFrame' }), undefined)

    // Calling bypassBlocker() a second time in the same session returns false
    assert.equal(blocker.bypassBlocker(), false)

    // Pausing and resuming the same session preserves bypass state
    blocker.setActive(false)
    assert.equal(blocker.isActive(), false)
    blocker.setActive(true, false)
    assert.equal(blocker.isBlockedUrl('https://reddit.com/'), false)

    // Starting a NEW focus session resets bypass state
    blocker.setActive(true, true)
    assert.equal(blocker.isBypassed(), false)
    assert.equal(blocker.isBlockedUrl('https://reddit.com/'), true)
  })

  it('supports direct bypassBlocker() command and Stay leaving the friction page', () => {
    const stayed: (number | undefined)[] = []
    const blocker = createFocusBlocker({ stay: id => stayed.push(id) })
    blocker.reloadBlocklist(['reddit.com'])
    blocker.setActive(true, true)

    assert.equal(blocker.bypassBlocker(), true)
    assert.equal(blocker.isBlockedUrl('https://reddit.com/'), false)

    const stay = blocker.handleBeforeRequest({ url: 'https://focus-stay.oriel.local/', resourceType: 'mainFrame', webContentsId: 3 })
    assert.deepEqual(stay, { cancel: true })
    assert.deepEqual(stayed, [3])
  })

  it('notifies onFocusActiveChange on newTabStore timer start, pause, resume, reset, and completion', () => {
    const events: { active: boolean; resetBypass?: boolean }[] = []
    let nowMs = 1_000_000
    const prefsMap = new Map<string, unknown>()
    const store = createNewTabStore({
      prefs: {
        get: <T>(k: string) => prefsMap.get(k) as T | undefined,
        set: (k, v) => { prefsMap.set(k, v) },
      },
      now: () => nowMs,
      onFocusActiveChange: (active, resetBypass) => {
        events.push({ active, resetBypass })
      },
    })

    // Start new focus session -> active: true, resetBypass: true
    store.toggleTimer()
    assert.deepEqual(events.at(-1), { active: true, resetBypass: true })

    // Pause -> active: false
    nowMs += 5_000
    store.toggleTimer()
    assert.deepEqual(events.at(-1), { active: false, resetBypass: undefined })

    // Resume same session -> active: true, resetBypass: false
    store.toggleTimer()
    assert.deepEqual(events.at(-1), { active: true, resetBypass: false })

    // Complete -> active: false
    nowMs += FOCUS_DURATIONS.focus25
    store.tickTimer()
    assert.deepEqual(events.at(-1), { active: false, resetBypass: undefined })

    // Reset after starting another session -> active: false
    store.resetTimer('focus25')
    store.toggleTimer()
    assert.deepEqual(events.at(-1), { active: true, resetBypass: true })
    store.resetTimer('focus25')
    assert.deepEqual(events.at(-1), { active: false, resetBypass: undefined })

    // Break mode does NOT activate blocker
    store.resetTimer('break')
    const countBeforeBreak = events.length
    store.toggleTimer()
    assert.equal(events.length, countBeforeBreak)
  })

  it('provides suggested distraction site toggles alongside manual blocklist input in FocusPage', () => {
    const focusPage = readFileSync(new URL('../src/ui/settings/FocusPage.tsx', import.meta.url), 'utf8')
    for (const label of ['Twitter / X', 'Reddit', 'YouTube', 'Facebook', 'TikTok', 'Instagram']) {
      assert.ok(focusPage.includes(label), `expected ${label} in FocusPage`)
    }
    assert.match(focusPage, /aria-pressed=/)
    assert.match(focusPage, /<textarea/)
  })

  it('links the Focus Shield empty state directly to oriel://settings/focus', () => {
    const timerTsx = readFileSync(new URL('../src/ui/themes/HarborTimer.tsx', import.meta.url), 'utf8')
    assert.match(timerTsx, /class="fx-inline-link"[\s\S]*oriel:\/\/settings\/focus/)
  })
})
