import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  shownAddress,
  truncateMiddle,
  ADDRESS_PLACEHOLDER,
  revealAddressDisplay,
} from '../src/ui/field/addressFormat.ts'

describe('Top-Edge Reveal Bar address formatting', () => {
  it('strips embedded username and password credentials from URLs', () => {
    assert.equal(
      shownAddress('https://alice:s3cr3t@example.com/path?q=1#frag'),
      'https://example.com/path?q=1#frag',
    )
    assert.equal(
      shownAddress('https://bob@example.com/login'),
      'https://example.com/login',
    )
    assert.equal(
      shownAddress('https://example.com/docs'),
      'https://example.com/docs',
    )
    assert.equal(
      shownAddress('not a valid url'),
      'not a valid url',
    )
  })

  it('truncates overflowing URLs in the middle with an ellipsis while preserving fitting URLs', () => {
    const measure = (s: string) => s.length * 10
    assert.equal(truncateMiddle('https://a.co', 120, measure), 'https://a.co')
    assert.equal(truncateMiddle('', 100, measure), '')
    assert.equal(truncateMiddle('https://a.co', 0, measure), 'https://a.co')

    const long = 'https://example.com/very/long/path/page'
    const truncated = truncateMiddle(long, 150, measure)
    assert.equal(truncated, 'https:/…th/page')
    assert.ok(measure(truncated) <= 150)
  })

  it('shows placeholder on blank, New Tab, or missing tabs', () => {
    const measure = (s: string) => s.length * 10
    assert.deepEqual(revealAddressDisplay(null, 300, measure), {
      empty: true,
      address: '',
      shown: ADDRESS_PLACEHOLDER,
      ariaLabel: 'Search or enter address',
    })
    assert.deepEqual(revealAddressDisplay({ empty: true, url: 'oriel://newtab' }, 300, measure), {
      empty: true,
      address: '',
      shown: 'Search or enter address',
      ariaLabel: 'Search or enter address',
    })
    assert.deepEqual(revealAddressDisplay({ empty: false, url: '' }, 300, measure), {
      empty: true,
      address: '',
      shown: 'Search or enter address',
      ariaLabel: 'Search or enter address',
    })
  })

  it('displays credential-stripped and middle-truncated URL for loaded pages', () => {
    const measure = (s: string) => s.length * 10
    const full = revealAddressDisplay(
      { empty: false, url: 'https://user:pass@example.com/docs' },
      500,
      measure,
    )
    assert.deepEqual(full, {
      empty: false,
      address: 'https://example.com/docs',
      shown: 'https://example.com/docs',
      ariaLabel: 'https://example.com/docs',
    })

    const narrow = revealAddressDisplay(
      { empty: false, url: 'https://user:pass@example.com/very/long/path/page' },
      150,
      measure,
    )
    assert.equal(narrow.empty, false)
    assert.equal(narrow.address, 'https://example.com/very/long/path/page')
    assert.equal(narrow.ariaLabel, 'https://example.com/very/long/path/page')
    assert.equal(narrow.shown, 'https:/…th/page')
  })
})
