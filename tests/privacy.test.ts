import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_SEARCH_ENGINE,
  DEFAULT_SEARCH_SUGGEST,
  resolveEngineID,
  resolveEngineTemplate,
  resolveEngineName,
} from '../src/main/field/engineDefaults.ts'
import {
  PRIVACY_SWITCHES,
  disabledFeatures,
  isBlockedBackgroundGooglePing,
} from '../src/main/privacyFlags.ts'

describe('search engine privacy defaults', () => {
  it('defaults search engine to duckduckgo with suggestions off', () => {
    assert.equal(DEFAULT_SEARCH_ENGINE, 'duckduckgo')
    assert.equal(DEFAULT_SEARCH_SUGGEST, false)
  })

  it('falls back to duckduckgo for unknown or missing engine ids', () => {
    assert.equal(resolveEngineID(undefined), 'duckduckgo')
    assert.equal(resolveEngineID(''), 'duckduckgo')
    assert.equal(resolveEngineID('nonexistent'), 'duckduckgo')
    assert.equal(resolveEngineID('google'), 'google')
    assert.equal(resolveEngineID('custom'), 'custom')
  })

  it('falls back to duckduckgo template and title for invalid custom engine', () => {
    assert.equal(resolveEngineTemplate('custom', ''), 'https://duckduckgo.com/?q=%s')
    assert.equal(resolveEngineName('custom', ''), 'DuckDuckGo')
  })
})

describe('chromium privacy switches and background Google ping blocking', () => {
  it('includes background networking, component update, metrics, and field trial switches', () => {
    for (const sw of [
      'disable-background-networking',
      'disable-component-update',
      'disable-domain-reliability',
      'disable-breakpad',
      'metrics-recording-only',
      'disable-field-trial-config',
      'disable-client-side-phishing-detection',
      'safebrowsing-disable-auto-update',
      'no-pings',
    ]) {
      assert.ok(PRIVACY_SWITCHES.includes(sw), `missing switch: ${sw}`)
    }
  })

  it('disables FedCm, SafeBrowsingEnhancedProtection, OptimizationHints, and AutofillServerCommunication', () => {
    const features = disabledFeatures(false, 'win32')
    assert.ok(features.includes('FedCm'))
    assert.ok(features.includes('SafeBrowsingEnhancedProtection'))
    assert.ok(features.includes('OptimizationHints'))
    assert.ok(features.includes('AutofillServerCommunication'))
    assert.ok(!features.includes('CalculateNativeWinOcclusion'))

    const probeFeatures = disabledFeatures(true, 'win32')
    assert.ok(probeFeatures.includes('CalculateNativeWinOcclusion'))
  })

  it('blocks Google background ping endpoints while allowing manual Chrome Web Store navigation', () => {
    assert.equal(isBlockedBackgroundGooglePing('https://redirector.gvt1.com/edgedl/chrome/dict/en-us-10-1.bdic'), true)
    assert.equal(isBlockedBackgroundGooglePing('https://safebrowsing.googleapis.com/v4/threatListUpdates:fetch'), true)
    assert.equal(isBlockedBackgroundGooglePing('https://sb-ssl.google.com/safebrowsing/clientreport/download'), true)
    assert.equal(isBlockedBackgroundGooglePing('https://update.googleapis.com/service/update2'), true)
    assert.equal(isBlockedBackgroundGooglePing('https://clientservices.googleapis.com/chrome-variations/seed'), true)

    assert.equal(isBlockedBackgroundGooglePing('https://chromewebstore.google.com/category/extensions'), false)
    assert.equal(isBlockedBackgroundGooglePing('https://duckduckgo.com/?q=test'), false)
    assert.equal(isBlockedBackgroundGooglePing('https://www.google.com/search?q=test'), false)
  })
})
