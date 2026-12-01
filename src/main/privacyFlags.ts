// Privacy hardening constants and URL predicates (zero Electron deps).

export const PRIVACY_SWITCHES: readonly string[] = [
  'disable-background-networking',
  'disable-component-update',
  'disable-domain-reliability',
  'disable-breakpad',
  'metrics-recording-only',
  'disable-field-trial-config',
  'disable-client-side-phishing-detection',
  'safebrowsing-disable-auto-update',
  'no-pings',
]

export const RENDERER_PROCESS_LIMIT = 4

export const LOW_RAM_SWITCHES: ReadonlyArray<readonly [string, string?]> = [
  ['renderer-process-limit', String(RENDERER_PROCESS_LIMIT)],
]

export function disabledFeatures(probe: boolean, platform: string = process.platform): string[] {
  return [
    'FedCm',
    'SafeBrowsingEnhancedProtection',
    'OptimizationHints',
    'OptimizationGuideModelDownloading',
    'MediaRouter',
    'AutofillServerCommunication',
    'PreconnectToSearch',
    'Prerender2',
    'NoStatePrefetch',
    'SpareRendererForSitePerProcess',
    'BackForwardCache',
    'Translate',
    'InterestFeedContentSuggestions',
    ...(platform === 'win32' && probe ? ['CalculateNativeWinOcclusion'] : []),
  ]
}

const BLOCKED_BACKGROUND_GOOGLE_HOSTS = new Set([
  'redirector.gvt1.com',
  'safebrowsing.googleapis.com',
  'safebrowsing-cache.google.com',
  'sb-ssl.google.com',
  'update.googleapis.com',
  'clientservices.googleapis.com',
])

/** True for Chromium/Google background telemetry, Safe Browsing, component
 * update, and spellcheck dictionary download endpoints. Never blocks manual
 * Chrome Web Store browsing or user-initiated searches. */
export function isBlockedBackgroundGooglePing(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false
    return BLOCKED_BACKGROUND_GOOGLE_HOSTS.has(u.hostname.toLowerCase())
  } catch {
    return false
  }
}
