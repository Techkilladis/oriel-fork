import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { revealNavState } from '../src/ui/chrome/revealNav.ts'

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
