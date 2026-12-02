// Camera, microphone or screen in use by the page (studio/01 §2.21, §9.23):
// Electron says nothing of it, and a tab on a call must never sleep. The
// page's getUserMedia and getDisplayMedia are wrapped before its scripts run;
// live tracks are counted, and the count's turning on or off is told to the
// main process. Owned by the tabs module (wired in page.ts by the
// orchestrator).

import { contextBridge, ipcRenderer } from 'electron'

try {
  contextBridge.executeInMainWorld({
    func: () => {
      const media = navigator.mediaDevices as MediaDevices | undefined
      if (!media) return
      const live = new Set<MediaStreamTrack>()
      let was = false
      const tell = () => {
        const on = live.size > 0
        if (on === was) return
        was = on
        document.dispatchEvent(new Event(on ? '__tabs_capture_on' : '__tabs_capture_off'))
      }
      for (const name of ['getUserMedia', 'getDisplayMedia'] as const) {
        const original = media[name]?.bind(media) as ((...a: unknown[]) => Promise<MediaStream>) | undefined
        if (!original) continue
        const wrapped = async (...args: unknown[]) => {
          const stream = await original(...args)
          for (const track of stream.getTracks()) {
            live.add(track)
            track.addEventListener('ended', () => { live.delete(track); tell() })
            const stop = track.stop.bind(track)
            track.stop = () => { stop(); live.delete(track); tell() }
          }
          tell()
          return stream
        }
        Object.defineProperty(media, name, { value: wrapped, configurable: true, writable: true })
      }
    },
  })
  document.addEventListener('__tabs_capture_on', () => ipcRenderer.send('search:tab-capture', true))
  document.addEventListener('__tabs_capture_off', () => ipcRenderer.send('search:tab-capture', false))
} catch {
  // An older Electron, or a page that won't take it: nothing said, as before.
}

// Where a link goes (Settings › Browsing › Show where links go, StatusLine.swift;
// studio/08 B `links.show`): the address under the pointer, told only when it
// changes, from every frame. Read here, apart from the page's scripts.
{
  let shown = ''
  const linkIn = (path: EventTarget[]): string => {
    for (const node of path) {
      const el = node as Element
      if (el.nodeType !== 1 || (el.localName !== 'a' && el.localName !== 'area')) continue
      const raw = (el as HTMLAnchorElement).href as unknown
      const href = typeof raw === 'string' ? raw : (raw as { baseVal?: string } | null)?.baseVal
      if (!href) continue
      try {
        const address = new URL(href, el.baseURI).href
        return address.startsWith('javascript:') ? '' : address.slice(0, 600)
      } catch { return '' }
    }
    return ''
  }
  const report = (address: string, e?: MouseEvent) => {
    if (address === shown) return
    shown = address
    ipcRenderer.send('search:tab-link', { url: address, x: e?.clientX ?? 0, y: e?.clientY ?? 0, w: innerWidth, h: innerHeight })
  }
  addEventListener('mouseover', e => report(linkIn(e.composedPath()), e), { passive: true, capture: true })
  addEventListener('mouseout', e => { if (!e.relatedTarget) report('') }, { passive: true, capture: true })
  addEventListener('pagehide', () => report(''))
}

// A swipe back or forward with two fingers on a precision touchpad, as a
// horizontal wheel the page doesn't scroll with (studio/01 §7.36-§7.38; the
// tabs module needs it for Swipe back closes a tab a link opened). Windows
// gives no start or end of the gesture: a run of wheel events across, then
// a quiet moment, is one.
{
  const THRESHOLD = 120
  let run = 0
  let quiet: ReturnType<typeof setTimeout> | null = null
  let can: { back: boolean; close: boolean; forward: boolean } | null = null
  let probing = false
  let hasNativeTouchpad = false
  let fingersDown = false
  let badge: HTMLDivElement | null = null
  let badgeIcon: SVGPathElement | null = null
  let hideTimer: ReturnType<typeof setTimeout> | null = null

  const ensureBadge = () => {
    if (badge) return badge
    const el = document.createElement('div')
    el.setAttribute('popover', 'manual')
    el.style.cssText = 'all:initial;position:fixed;top:50%;left:0;width:42px;height:42px;margin:0;padding:0;border:0;border-radius:999px;' +
      'display:flex;align-items:center;justify-content:center;pointer-events:none;z-index:2147483647;' +
      'background:rgba(28,28,30,0.84);color:#fff;box-shadow:0 4px 18px rgba(0,0,0,0.28),inset 0 0 0 1px rgba(255,255,255,0.14);' +
      'backdrop-filter:blur(12px);opacity:0;transition:background-color 140ms ease,color 140ms ease,opacity 140ms ease;'
    const ns = 'http://www.w3.org/2000/svg'
    const svg = document.createElementNS(ns, 'svg')
    svg.setAttribute('width', '18')
    svg.setAttribute('height', '18')
    svg.setAttribute('viewBox', '0 0 16 16')
    svg.setAttribute('fill', 'none')
    svg.setAttribute('stroke', 'currentColor')
    svg.setAttribute('stroke-width', '1.8')
    svg.setAttribute('stroke-linecap', 'round')
    svg.setAttribute('stroke-linejoin', 'round')
    const path = document.createElementNS(ns, 'path')
    svg.appendChild(path)
    el.appendChild(svg)
    badge = el
    badgeIcon = path
    return el
  }

  const hideBadge = () => {
    if (!badge) return
    badge.style.transition = 'transform 160ms cubic-bezier(0.22,1,0.36,1), opacity 140ms ease'
    badge.style.opacity = '0'
    const side = badge.dataset.side
    badge.style.transform = side === 'right' ? 'translate3d(48px, -50%, 0) scale(0.85)' : 'translate3d(-48px, -50%, 0) scale(0.85)'
    if (hideTimer) clearTimeout(hideTimer)
    hideTimer = setTimeout(() => {
      hideTimer = null
      try { badge?.hidePopover() } catch {}
      badge?.remove()
    }, 170)
  }

  const updateBadge = () => {
    if (!can || !run) return
    const dir = run < 0 ? 'back' : 'forward'
    const allowed = dir === 'back' ? (can.back || can.close) : can.forward
    if (!allowed) { hideBadge(); return }
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = null }
    const el = ensureBadge()
    if (!el.isConnected && document.documentElement) {
      document.documentElement.appendChild(el)
      try { el.showPopover() } catch {}
    }
    const abs = Math.abs(run)
    const p = Math.min(1, abs / THRESHOLD)
    const extra = Math.max(0, abs - THRESHOLD)
    const travel = p * 64 + Math.min(96, extra * 0.25)
    const armed = abs >= THRESHOLD
    el.dataset.side = dir === 'back' ? 'left' : 'right'
    if (dir === 'back') {
      el.style.left = '0'
      el.style.right = 'auto'
      const tx = -42 + travel
      el.style.transform = `translate3d(${tx}px, -50%, 0) scale(${armed ? 1.08 : 0.92 + p * 0.08})`
      badgeIcon?.setAttribute('d', !can.back && can.close ? 'M4.5 4.5l7 7m0-7l-7 7' : 'M10 3.5L5.5 8 10 12.5')
    } else {
      el.style.left = 'auto'
      el.style.right = '0'
      const tx = 42 - travel
      el.style.transform = `translate3d(${tx}px, -50%, 0) scale(${armed ? 1.08 : 0.92 + p * 0.08})`
      badgeIcon?.setAttribute('d', 'M6 3.5L10.5 8 6 12.5')
    }
    el.style.transition = 'background-color 140ms ease,color 140ms ease'
    el.style.opacity = String(Math.min(1, p * 1.4))
    el.style.background = armed ? '#ffffff' : 'rgba(28,28,30,0.84)'
    el.style.color = armed ? '#111111' : '#ffffff'
  }

  const reset = () => {
    run = 0
    can = null
    probing = false
    if (quiet) { clearTimeout(quiet); quiet = null }
    hideBadge()
  }

  const commitOrCancel = () => {
    if (quiet) { clearTimeout(quiet); quiet = null }
    const total = run
    run = 0
    can = null
    probing = false
    hideBadge()
    if (Math.abs(total) >= THRESHOLD) ipcRenderer.send('search:tab-swipe', total < 0 ? 'back' : 'forward')
  }

  ipcRenderer.on('search:touchpad-fingers', (_e, down: boolean) => {
    hasNativeTouchpad = true
    fingersDown = down
    if (!down && run !== 0) commitOrCancel()
  })

  const scrolls = (el: Element, dx: number) => (dx < 0 ? el.scrollLeft > 0 : el.scrollLeft + el.clientWidth < el.scrollWidth - 1)
  const scrollsAcross = (target: EventTarget | null, dx: number): boolean => {
    for (let el = target as Element | null; el && el.nodeType === 1; el = el.parentElement) {
      if (/(auto|scroll)/.test(getComputedStyle(el).overflowX) && scrolls(el, dx)) return true
    }
    const root = document.scrollingElement
    return !!root && scrolls(root, dx)
  }
  addEventListener('wheel', e => {
    if (!e.isTrusted || window !== window.top || e.ctrlKey) return
    if (hasNativeTouchpad && !fingersDown) return
    const active = Math.abs(run) > 20
    const vertical = active ? Math.abs(e.deltaY) > Math.abs(e.deltaX) : Math.abs(e.deltaX) < Math.abs(e.deltaY) * 2
    if (vertical || scrollsAcross(e.target, e.deltaX)) { reset(); return }
    if (!probing && !can) {
      probing = true
      ipcRenderer.invoke('search:tab-swipe-can').then((res: { back: boolean; close: boolean; forward: boolean }) => {
        if (probing) { can = res; probing = false; updateBadge() }
      }, () => { probing = false })
    }
    run += e.deltaX
    updateBadge()
    if (quiet) { clearTimeout(quiet); quiet = null }
    if (!hasNativeTouchpad) quiet = setTimeout(commitOrCancel, 320)
  }, { passive: true, capture: true })
}
