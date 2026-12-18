import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { HOME_TILES_MAX, addressName, brandFor, contrast, siteIdentity } from '../src/shared/sites.ts'
import { SITE_GLYPHS } from '../src/shared/siteIcons.ts'

describe('site identity: the Home grid tile names and marks', () => {
  it('names known sites by brand, not by the page title saved with them', () => {
    assert.equal(siteIdentity('https://www.youtube.com/', '(2824) YouTube').name, 'YouTube')
    assert.equal(siteIdentity('https://gemini.google.com/app', 'Google Gemini').name, 'Gemini')
    assert.equal(siteIdentity('https://mail.google.com/mail/u/0/#inbox', 'Inbox (688) - suriy…').name, 'Gmail')
    assert.equal(siteIdentity('https://leetcode.com/problemset/', 'Problems - LeetCode').name, 'LeetCode')
    assert.equal(siteIdentity('https://colab.research.google.com/', 'Welcome To Colab').name, 'Colab')
    assert.equal(siteIdentity('https://vtopcc.vit.ac.in/vtop/', 'VIT Chennai - VTOP').name, 'VTOP')
  })

  it('prefers the most specific match: subdomain, then path', () => {
    assert.equal(siteIdentity('https://music.youtube.com/').name, 'YouTube Music')
    assert.equal(siteIdentity('https://music.youtube.com/').glyph, 'youtubemusic')
    assert.equal(siteIdentity('https://docs.google.com/spreadsheets/d/abc').name, 'Sheets')
    assert.equal(siteIdentity('https://docs.google.com/presentation/d/abc').name, 'Slides')
    assert.equal(siteIdentity('https://docs.google.com/document/d/abc').name, 'Docs')
    assert.equal(siteIdentity('https://www.google.com/maps/place/x').name, 'Maps')
    assert.equal(siteIdentity('https://www.google.com/search?q=x').name, 'Google')
    assert.equal(siteIdentity('https://en.wikipedia.org/wiki/Pane').name, 'Wikipedia')
  })

  it("keeps a name you gave the bookmark yourself", () => {
    assert.equal(siteIdentity('https://www.youtube.com/', 'Videos', true).name, 'Videos')
    assert.equal(siteIdentity('https://www.youtube.com/', 'Videos', true).glyph, 'youtube')
    assert.equal(siteIdentity('https://www.youtube.com/', '   ', true).name, 'YouTube')
  })

  it("falls back to the address's own name, skipping generic labels and the suffix", () => {
    assert.equal(addressName(new URL('https://docs.python.org/3/')), 'Python')
    assert.equal(addressName(new URL('https://my-site.dev/')), 'My Site')
    assert.equal(addressName(new URL('https://portal.example.co.uk/')), 'Example')
    assert.equal(addressName(new URL('https://www.bbc.co.uk/')), 'Bbc')
    assert.equal(addressName(new URL('http://localhost:5173/')), 'localhost:5173')
    assert.equal(addressName(new URL('http://127.0.0.1:8080/')), '127.0.0.1:8080')
    assert.equal(siteIdentity('https://example.org/').glyph, null)
  })

  it('draws a site with no mark as its first letter', () => {
    assert.equal(siteIdentity('https://vtopcc.vit.ac.in/').letter, 'V')
    assert.equal(siteIdentity('https://www.primevideo.com/').letter, 'P')
    assert.equal(siteIdentity('https://example.org/', '', false).letter, 'E')
  })

  it('names a non-web bookmark by its title', () => {
    assert.equal(siteIdentity('file:///C:/notes.txt', 'Notes').name, 'Notes')
    assert.equal(siteIdentity('not a url', '').name, 'not a url')
  })

  it('every known mark exists, and brand colours only show where they read on the plate', () => {
    const src = readFileSync(new URL('../src/shared/sites.ts', import.meta.url), 'utf8')
    for (const [, key] of src.matchAll(/glyph: '([a-z0-9]+)'/g)) assert.ok(key in SITE_GLYPHS, key)
    assert.ok(contrast('000000', 'FFFFFF') > 20)
    // GitHub's near-black: fine on light, not on dark
    const github = brandFor(SITE_GLYPHS.github.hex)
    assert.ok(github.light && !github.dark)
    // YouTube red reads on both
    const youtube = brandFor(SITE_GLYPHS.youtube.hex)
    assert.ok(youtube.light && youtube.dark)
  })

  it('caps the grid at three rows of six', () => {
    assert.equal(HOME_TILES_MAX, 18)
    const home = readFileSync(new URL('../src/main/tabs/home.ts', import.meta.url), 'utf8')
    assert.match(home, /slice\(0, HOME_TILES_MAX\)/)
    assert.match(home, /!seen\.has\(n\.url!\)/)
  })
})
