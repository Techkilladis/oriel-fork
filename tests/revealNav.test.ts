import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { historyEntries, revealNavState } from '../src/ui/chrome/revealNav.ts'

describe('Top-Edge Reveal Bar navigation state', () => {
  it('disables both Back and Forward when there is no active tab or the active tab is empty', () => {
    const noTab = revealNavState(null)
    assert.equal(noTab.back.disabled, true)
    assert.equal(noTab.forward.disabled, true)
    assert.equal(noTab.back.title, 'Back   Ctrl+Backspace')
    assert.equal(noTab.forward.title, 'Forward   Ctrl+Shift+Backspace')
    assert.deepEqual(noTab.back.command, { do: 'tab.back' })
    assert.deepEqual(noTab.forward.command, { do: 'tab.forward' })

    const emptyTab = revealNavState({ empty: true, canGoBack: true, canGoForward: true })
    assert.equal(emptyTab.back.disabled, true)
    assert.equal(emptyTab.forward.disabled, true)
  })

  it('enables Back and Forward according to the active non-empty tab history state', () => {
    const canBackOnly = revealNavState({ empty: false, canGoBack: true, canGoForward: false })
    assert.equal(canBackOnly.back.disabled, false)
    assert.equal(canBackOnly.forward.disabled, true)

    const canForwardOnly = revealNavState({ empty: false, canGoBack: false, canGoForward: true })
    assert.equal(canForwardOnly.back.disabled, true)
    assert.equal(canForwardOnly.forward.disabled, false)

    const canBoth = revealNavState({ empty: false, canGoBack: true, canGoForward: true })
    assert.equal(canBoth.back.disabled, false)
    assert.equal(canBoth.forward.disabled, false)
  })
})

describe('Back and Forward held down: the history of the tab', () => {
  it('lists each page that way by title, the address standing in for a missing title, then the full history', () => {
    const entries = historyEntries([{ index: 3, title: 'Numbers', url: 'https://iana.org/numbers' }, { index: 2, title: '', url: 'https://example.org/' }], 't1')
    assert.deepEqual(entries.map(e => e.label), ['Numbers', 'https://example.org/', undefined, 'Show Full History'])
    assert.deepEqual(entries[0].act, { cmd: { do: 'tab.goToIndex', index: 3, id: 't1' } })
    assert.deepEqual(entries[1].act, { cmd: { do: 'tab.goToIndex', index: 2, id: 't1' } })
    assert.equal(entries[2].separator, true)
    assert.deepEqual(entries[3].act, { cmd: { do: 'history.show' } })
  })

  it('shows nothing with no page that way', () => {
    assert.deepEqual(historyEntries([]), [])
  })
})
