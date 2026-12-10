// Pure website blocker logic (F3) — Electron-free so it can be unit-tested directly.

import { randomUUID } from 'node:crypto'

export const FOCUS_BYPASS_ORIGIN = 'https://focus-bypass.oriel.local'
export const FOCUS_STAY_URL = 'https://focus-stay.oriel.local/'

export interface BeforeRequestInput {
  url: string
  resourceType?: string
  webContentsId?: number
}

/** What the blocker asks of the browser (focus/index.ts). Chromium refuses a
 * redirect to a data: page (ERR_UNSAFE_REDIRECT) and Oriel refuses one to
 * its own pages (settings/internal.ts), so a blocked request is cancelled and
 * the friction page is loaded into its tab instead. */
export interface FocusBlockerHooks {
  show?: (webContentsId: number | undefined, pageUrl: string) => void
  /** Stay: the tab leaves the friction page. */
  stay?: (webContentsId: number | undefined) => void
  /** A one-time bypass was granted (logged in the session history). */
  onBypass?: () => void
}

export interface BeforeRequestResult {
  cancel?: boolean
  redirectURL?: string
}

function getHost(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase()
  } catch {
    return null
  }
}

function buildFrictionHtml(bypassUrl: string, stayUrl: string): string {
  const safeBypass = JSON.stringify(bypassUrl)
  const safeStay = JSON.stringify(stayUrl)
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="color-scheme" content="light dark">
<title>Focus Session</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; font-family: system-ui, -apple-system, sans-serif; background: Canvas; color: CanvasText; }
  .card { text-align: center; padding: 32px; max-width: 360px; }
  .count { font-size: 48px; font-weight: 600; font-variant-numeric: tabular-nums; margin-bottom: 12px; }
  .msg { font-size: 16px; margin: 0 0 24px; }
  .actions { display: flex; gap: 12px; justify-content: center; }
  button { padding: 8px 18px; border-radius: 8px; font-size: 14px; font-weight: 500; cursor: pointer; border: 1px solid ButtonBorder; background: ButtonFace; color: ButtonText; }
  button:disabled { opacity: 0.45; cursor: not-allowed; }
  #stay { font-weight: 600; }
</style>
</head>
<body>
  <main class="card">
    <div id="count" class="count">10</div>
    <p class="msg">You're in a focus session. Leave?</p>
    <div class="actions">
      <button id="stay" type="button">Stay</button>
      <button id="leave" type="button" disabled>Leave</button>
    </div>
  </main>
  <script>
    (function () {
      var remaining = 10;
      var countEl = document.getElementById('count');
      var leaveBtn = document.getElementById('leave');
      var stayBtn = document.getElementById('stay');
      var timer = setInterval(function () {
        remaining -= 1;
        if (remaining <= 0) {
          clearInterval(timer);
          countEl.textContent = '0';
          leaveBtn.disabled = false;
        } else {
          countEl.textContent = String(remaining);
        }
      }, 1000);
      stayBtn.addEventListener('click', function () {
        if (history.length > 1) history.back();
        else location.href = ${safeStay};
      });
      leaveBtn.addEventListener('click', function () {
        if (!leaveBtn.disabled) location.href = ${safeBypass};
      });
    })();
  </script>
</body>
</html>`
}

export function createFocusBlocker(hooks: FocusBlockerHooks = {}) {
  let exactDomains = new Set<string>()
  let wildcardDomains = new Set<string>()
  let focusActive = false
  let bypassUsed = false
  // One per friction page shown: a second blocked tab doesn't void the first's Leave.
  const pendingTokens = new Set<string>()

  function reloadBlocklist(patterns: readonly string[]): void {
    const nextExact = new Set<string>()
    const nextWildcard = new Set<string>()
    for (const raw of patterns) {
      const clean = raw.trim().toLowerCase()
      if (!clean) continue
      if (clean.startsWith('*.')) {
        const base = clean.slice(2)
        if (base) nextWildcard.add(base)
      } else {
        nextExact.add(clean)
      }
    }
    exactDomains = nextExact
    wildcardDomains = nextWildcard
  }

  function setActive(active: boolean, resetBypass = false): void {
    focusActive = active
    if (resetBypass) {
      bypassUsed = false
      pendingTokens.clear()
    }
  }

  function isActive(): boolean {
    return focusActive
  }

  function isBypassed(): boolean {
    return bypassUsed
  }

  function bypassBlocker(): boolean {
    if (!focusActive || bypassUsed) return false
    bypassUsed = true
    pendingTokens.clear()
    hooks.onBypass?.()
    return true
  }

  function isBlockedUrl(url: string): boolean {
    if (!focusActive || bypassUsed) return false
    const host = getHost(url)
    if (!host) return false
    if (exactDomains.has(host)) return true
    if (wildcardDomains.size === 0) return false
    if (wildcardDomains.has(host)) return true
    let dot = host.indexOf('.')
    while (dot !== -1) {
      const suffix = host.slice(dot + 1)
      if (wildcardDomains.has(suffix)) return true
      dot = host.indexOf('.', dot + 1)
    }
    return false
  }

  function handleBeforeRequest(d: BeforeRequestInput): BeforeRequestResult | undefined {
    if (d.resourceType !== 'mainFrame') return undefined
    if (d.url.startsWith(FOCUS_STAY_URL)) {
      hooks.stay?.(d.webContentsId)
      return { cancel: true }
    }
    if (d.url.startsWith(`${FOCUS_BYPASS_ORIGIN}/`)) {
      try {
        const parsed = new URL(d.url)
        const token = parsed.searchParams.get('token')
        const target = parsed.searchParams.get('target')
        const targetProto = target ? new URL(target).protocol : ''
        if (
          token &&
          pendingTokens.has(token) &&
          target &&
          (targetProto === 'http:' || targetProto === 'https:') &&
          bypassBlocker()
        ) {
          return { redirectURL: target }
        }
      } catch { /* a bad bypass address: stay */ }
      hooks.stay?.(d.webContentsId)
      return { cancel: true }
    }
    if (!focusActive || bypassUsed) return undefined
    if (!isBlockedUrl(d.url)) return undefined
    const token = randomUUID()
    pendingTokens.add(token)
    const bypassUrl = `${FOCUS_BYPASS_ORIGIN}/?token=${encodeURIComponent(token)}&target=${encodeURIComponent(d.url)}`
    const html = buildFrictionHtml(bypassUrl, FOCUS_STAY_URL)
    hooks.show?.(d.webContentsId, 'data:text/html;charset=utf-8,' + encodeURIComponent(html))
    return { cancel: true }
  }

  return {
    reloadBlocklist,
    setActive,
    isActive,
    isBypassed,
    bypassBlocker,
    isBlockedUrl,
    handleBeforeRequest,
  }
}
