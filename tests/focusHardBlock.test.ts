import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHardBlockManager } from '../src/main/focus/hardBlock.ts'
import { createNewTabStore } from '../src/ui/themes/newTabStore.ts'

describe('Hard Block Mode (F2)', () => {
  it('blocks non-whitelisted non-internal tabs only when focus is active and hard block is enabled', () => {
    const manager = createHardBlockManager()
    manager.reloadWhitelist([
      { type: 'domain', pattern: '*.github.com' },
      { type: 'domain', pattern: 'wikipedia.org' },
    ])

    // Inactive by default
    assert.equal(manager.shouldBlockTab({ url: 'https://news.ycombinator.com/', tabId: 't1' }), false)

    // Active + enabled
    manager.setActive(true, true)
    assert.equal(manager.shouldBlockTab({ url: 'https://news.ycombinator.com/', tabId: 't1' }), true)

    // Internal oriel:// tabs are never blocked
    assert.equal(manager.shouldBlockTab({ url: 'oriel://newtab', tabId: 't2' }), false)
    assert.equal(manager.shouldBlockTab({ url: 'oriel://settings?page=focus', tabId: 't3' }), false)

    // Domain whitelist: wildcard *.github.com matches root and subdomains, not evilgithub.com
    assert.equal(manager.shouldBlockTab({ url: 'https://github.com/explore', tabId: 't4' }), false)
    assert.equal(manager.shouldBlockTab({ url: 'https://gist.github.com/', tabId: 't5' }), false)
    assert.equal(manager.shouldBlockTab({ url: 'https://evilgithub.com/', tabId: 't6' }), true)

    // Domain whitelist: exact wikipedia.org matches only wikipedia.org
    assert.equal(manager.shouldBlockTab({ url: 'https://wikipedia.org/wiki/Main_Page', tabId: 't7' }), false)
    assert.equal(manager.shouldBlockTab({ url: 'https://en.wikipedia.org/', tabId: 't8' }), true)

    // Toggling hard block off for the session disables blocking
    manager.setHardBlockEnabled(false)
    assert.equal(manager.shouldBlockTab({ url: 'https://news.ycombinator.com/', tabId: 't1' }), false)
  })

  it('supports session-scoped per-tab whitelist that clears on new focus session', () => {
    const manager = createHardBlockManager()
    manager.setActive(true, true)

    assert.equal(manager.shouldBlockTab({ url: 'https://youtube.com/watch?v=1', tabId: 'yt-lecture' }), true)
    assert.equal(manager.shouldBlockTab({ url: 'https://youtube.com/watch?v=2', tabId: 'yt-other' }), true)

    // Whitelist only the lecture tab for this session
    assert.equal(manager.whitelistTab('yt-lecture', true), true)
    assert.equal(manager.shouldBlockTab({ url: 'https://youtube.com/watch?v=1', tabId: 'yt-lecture' }), false)
    assert.equal(manager.shouldBlockTab({ url: 'https://youtube.com/watch?v=2', tabId: 'yt-other' }), true)

    // Pause and resume preserves session-scoped tab whitelist
    manager.setActive(false, false)
    manager.setActive(true, false)
    assert.equal(manager.shouldBlockTab({ url: 'https://youtube.com/watch?v=1', tabId: 'yt-lecture' }), false)

    // Starting a new session clears session-scoped tab whitelist
    manager.setActive(true, true)
    assert.equal(manager.shouldBlockTab({ url: 'https://youtube.com/watch?v=1', tabId: 'yt-lecture' }), true)
  })

  it('produces dim and placeholder overlay states with 30s countdown and friction message', () => {
    const manager = createHardBlockManager()
    manager.setActive(true, true)

    // Default style is 'dim'
    const dimState = manager.getTabOverlayState({
      url: 'https://example.com',
      tabId: 't1',
      title: 'Example Domain',
      favicon: 'https://example.com/favicon.ico',
    })
    assert.deepEqual(dimState, {
      blocked: true,
      style: 'dim',
      countdownSeconds: 30,
      message: "You're in a focus session.",
      title: 'Example Domain',
      favicon: 'https://example.com/favicon.ico',
    })

    // Placeholder style
    manager.setOverlayStyle('placeholder')
    const placeholderState = manager.getTabOverlayState({
      url: 'https://example.com',
      tabId: 't1',
      title: 'Example Domain',
      favicon: 'https://example.com/favicon.ico',
    })
    assert.deepEqual(placeholderState, {
      blocked: true,
      style: 'placeholder',
      countdownSeconds: 30,
      message: "You're in a focus session.",
      title: 'Example Domain',
      favicon: 'https://example.com/favicon.ico',
    })
  })

  it('removes overlay on pause/reset/bypass and enforces one-time bypass per session', () => {
    const manager = createHardBlockManager()
    manager.setActive(true, true)
    assert.equal(manager.getTabOverlayState({ url: 'https://example.com', tabId: 't1' }).blocked, true)

    // Pause removes overlay
    manager.setActive(false, false)
    assert.equal(manager.getTabOverlayState({ url: 'https://example.com', tabId: 't1' }).blocked, false)

    // Resume re-applies overlay
    manager.setActive(true, false)
    assert.equal(manager.getTabOverlayState({ url: 'https://example.com', tabId: 't1' }).blocked, true)

    // One-time bypass removes overlay and cannot be triggered twice in the same session
    assert.equal(manager.bypassHardBlock(), true)
    assert.equal(manager.isBypassed(), true)
    assert.equal(manager.getTabOverlayState({ url: 'https://example.com', tabId: 't1' }).blocked, false)
    assert.equal(manager.bypassHardBlock(), false)

    // Pause + resume keeps bypass used
    manager.setActive(false, false)
    manager.setActive(true, false)
    assert.equal(manager.getTabOverlayState({ url: 'https://example.com', tabId: 't1' }).blocked, false)

    // New session resets bypass
    manager.setActive(true, true)
    assert.equal(manager.isBypassed(), false)
    assert.equal(manager.getTabOverlayState({ url: 'https://example.com', tabId: 't1' }).blocked, true)
  })

  it('manages hardBlockDefault, per-session hardBlock toggle, and overlayStyle in newTabStore', () => {
    const prefsData = new Map<string, unknown>()
    const hardBlockEvents: boolean[] = []
    const store = createNewTabStore({
      prefs: {
        get: <T>(k: string) => prefsData.get(k) as T | undefined,
        set: (k, v) => { prefsData.set(k, v) },
      },
      onHardBlockChange: enabled => hardBlockEvents.push(enabled),
    })

    // Defaults: hardBlock ON, overlayStyle 'dim'
    assert.equal(store.getHardBlockDefault(), true)
    assert.equal(store.getHardBlockEnabled(), true)
    assert.equal(store.getOverlayStyle(), 'dim')

    // Per-session toggle overrides default without mutating canopy.focusHardBlockDefault
    store.setHardBlockEnabled(false)
    assert.equal(store.getHardBlockEnabled(), false)
    assert.equal(store.getHardBlockDefault(), true)
    assert.deepEqual(hardBlockEvents, [false])

    // Overlay style persists to canopy.focusOverlayStyle
    store.setOverlayStyle('placeholder')
    assert.equal(store.getOverlayStyle(), 'placeholder')
    assert.equal(prefsData.get('canopy.focusOverlayStyle'), 'placeholder')

    // Global default persists to canopy.focusHardBlockDefault
    store.setHardBlockDefault(false)
    assert.equal(store.getHardBlockDefault(), false)
    assert.equal(prefsData.get('canopy.focusHardBlockDefault'), false)
  })

  it('wires overlay style, per-tab whitelist, and per-session checkbox in Settings, HarborTimer, commands, and preload', () => {
    const focusPage = readFileSync(new URL('../src/ui/settings/FocusPage.tsx', import.meta.url), 'utf8')
    const harborTimer = readFileSync(new URL('../src/ui/themes/HarborTimer.tsx', import.meta.url), 'utf8')
    const commands = readFileSync(new URL('../src/shared/commands.ts', import.meta.url), 'utf8')
    const preloadHardBlock = readFileSync(new URL('../src/preload/page/hardBlock.ts', import.meta.url), 'utf8')

    // oriel://settings has window.oriel only: the window store (window.search) isn't there.
    assert.match(focusPage, /from '\.\/bridge'/)
    assert.doesNotMatch(focusPage, /lib\/store|newTabInstance/)
    assert.match(focusPage, /setPref\(KEYS\.overlayStyle, 'dim'\)/)
    assert.match(focusPage, /setPref\(KEYS\.overlayStyle, 'placeholder'\)/)
    assert.match(focusPage, /focus\.whitelistTab', tabId, whitelisted:/)

    assert.match(harborTimer, /getHardBlockEnabled/)
    assert.match(harborTimer, /setHardBlockEnabled/)

    assert.match(commands, /'focus\.setHardBlock'/)
    assert.match(commands, /'focus\.whitelistTab'/)
    assert.match(commands, /'focus\.bypassHardBlock'/)

    assert.match(preloadHardBlock, /focus:hard-block/)
    assert.match(preloadHardBlock, /focus:hard-block-bypass/)
  })
})
