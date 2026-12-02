// Smooth FLIP animations when a page element (e.g. YouTube player, <video>,
// or any element calling requestFullscreen) enters or exits HTML fullscreen.

import { contextBridge, webFrame } from 'electron'

const ENTER_MS = 280
const EXIT_MS = 240
const BACKDROP_IN_MS = 260
const BACKDROP_OUT_MS = 220
const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)'
const EASE_FADE = 'cubic-bezier(0.33, 1, 0.68, 1)'

const BACKDROP_CLASS = '__oriel-fs-backdrop-in'
const BACKDROP_CSS = `
@keyframes __oriel_fs_backdrop_in {
  from { opacity: 0; }
  to { opacity: 1; }
}
.${BACKDROP_CLASS}::backdrop {
  animation: __oriel_fs_backdrop_in ${BACKDROP_IN_MS}ms ${EASE_FADE} both;
}
`

const SAVED_PROPS = [
  'position', 'left', 'top', 'width', 'height',
  'maxWidth', 'maxHeight', 'minWidth', 'minHeight',
  'margin', 'zIndex', 'transformOrigin', 'pointerEvents',
  'overflow', 'transition',
] as const

type SavedStyle = Partial<Record<(typeof SAVED_PROPS)[number], string>>

interface PendingReq {
  el: WeakRef<Element>
  rect: { left: number; top: number; width: number; height: number }
  time: number
}

function isRootElement(el: Element): boolean {
  return el === document.documentElement || el === document.body
}

function rectsMatch(a: { left: number; top: number; width: number; height: number }, b: DOMRect): boolean {
  return (
    Math.abs(a.width - b.width) < 4 &&
    Math.abs(a.height - b.height) < 4 &&
    Math.abs(a.left - b.left) < 4 &&
    Math.abs(a.top - b.top) < 4
  )
}

function saveStyle(el: HTMLElement): SavedStyle {
  const out: SavedStyle = {}
  for (const prop of SAVED_PROPS) out[prop] = el.style[prop]
  return out
}

function restoreStyle(el: HTMLElement, saved: SavedStyle): void {
  for (const prop of SAVED_PROPS) el.style[prop] = saved[prop] ?? ''
}

export function setupFullscreenAnimation(isInstant: () => boolean): { prepareFullAgain: () => void } {
  let cssInjected = false
  let pendingReq: PendingReq | null = null
  let lastFullEl: WeakRef<Element> | null = null
  let suppressNextEnter = false

  let activeEnter: { cancel: () => void } | null = null
  let activeExit: { cancel: () => void } | null = null

  const ensureBackdropCSS = () => {
    if (cssInjected) return
    cssInjected = true
    try { webFrame.insertCSS(BACKDROP_CSS, { cssOrigin: 'user' }) } catch {}
  }

  const cancelEnter = () => {
    activeEnter?.cancel()
    activeEnter = null
  }

  const cancelExit = () => {
    activeExit?.cancel()
    activeExit = null
  }

  // Hook requestFullscreen in the main world to capture the element's inline
  // bounding rect synchronously right before it enters the top layer.
  try {
    contextBridge.executeInMainWorld({
      func: () => {
        const proto = Element.prototype as unknown as Record<string, unknown>
        for (const name of ['requestFullscreen', 'webkitRequestFullscreen', 'webkitRequestFullScreen'] as const) {
          const orig = proto[name]
          if (typeof orig !== 'function') continue
          Object.defineProperty(Element.prototype, name, {
            value: {
              [name](this: Element, ...args: unknown[]) {
                try {
                  const r = this.getBoundingClientRect()
                  this.dispatchEvent(new CustomEvent('__oriel_fs_req', {
                    bubbles: true,
                    composed: true,
                    detail: `${r.left},${r.top},${r.width},${r.height}`,
                  }))
                } catch {}
                return Reflect.apply(orig as (...a: unknown[]) => unknown, this, args)
              },
            }[name],
            writable: true,
            enumerable: true,
            configurable: true,
          })
        }
      },
    })
  } catch {}

  document.addEventListener('__oriel_fs_req', e => {
    const ce = e as CustomEvent<string>
    const target = e.composedPath()[0]
    if (!(target instanceof Element) || typeof ce.detail !== 'string') return
    const parts = ce.detail.split(',').map(Number)
    if (parts.length !== 4 || parts.some(n => !Number.isFinite(n))) return
    pendingReq = {
      el: new WeakRef(target),
      rect: { left: parts[0], top: parts[1], width: parts[2], height: parts[3] },
      time: performance.now(),
    }
  }, true)

  const animateEnter = (el: Element) => {
    cancelExit()
    cancelEnter()

    const toRect = el.getBoundingClientRect()
    if (toRect.width <= 0 || toRect.height <= 0) return

    const req = pendingReq
    pendingReq = null
    const fromRect = req && req.el.deref() === el && performance.now() - req.time < 1500 ? req.rect : null

    ensureBackdropCSS()
    el.classList.add(BACKDROP_CLASS)

    const htmlEl = el instanceof HTMLElement ? el : null
    const prevOverflow = htmlEl ? htmlEl.style.overflow : ''
    let anim: Animation | null = null

    try {
      if (isRootElement(el) || !fromRect || fromRect.width < 10 || fromRect.height < 10 || rectsMatch(fromRect, toRect)) {
        anim = el.animate(
          [
            { transform: 'scale(0.965)', opacity: 0.85 },
            { transform: 'scale(1)', opacity: 1 },
          ],
          { duration: BACKDROP_IN_MS, easing: EASE_OUT }
        )
      } else {
        if (htmlEl) htmlEl.style.overflow = 'hidden'
        const dx = fromRect.left - toRect.left
        const dy = fromRect.top - toRect.top
        const sx = fromRect.width / toRect.width
        const sy = fromRect.height / toRect.height
        anim = el.animate(
          [
            {
              transformOrigin: '0 0',
              transform: `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy})`,
              borderRadius: '10px',
              opacity: 0.92,
            },
            {
              transformOrigin: '0 0',
              transform: 'translate3d(0px, 0px, 0) scale(1, 1)',
              borderRadius: '0px',
              opacity: 1,
            },
          ],
          { duration: ENTER_MS, easing: EASE_OUT }
        )
      }
    } catch {
      el.classList.remove(BACKDROP_CLASS)
      if (htmlEl) htmlEl.style.overflow = prevOverflow
      return
    }

    let cleaned = false
    const cleanup = () => {
      if (cleaned) return
      cleaned = true
      el.classList.remove(BACKDROP_CLASS)
      if (htmlEl) htmlEl.style.overflow = prevOverflow
      if (activeEnter === handle) activeEnter = null
    }
    const handle = {
      cancel: () => {
        try { anim?.cancel() } catch {}
        cleanup()
      },
    }
    activeEnter = handle
    anim.onfinish = cleanup
    anim.oncancel = cleanup
  }

  const animateExit = (el: Element) => {
    cancelEnter()
    cancelExit()

    if (!el.isConnected) return
    const vw = window.innerWidth
    const vh = window.innerHeight
    if (vw <= 0 || vh <= 0) return

    if (isRootElement(el)) {
      let anim: Animation | null = null
      try {
        anim = el.animate(
          [
            { transform: 'scale(1.03)', opacity: 0.9 },
            { transform: 'scale(1)', opacity: 1 },
          ],
          { duration: EXIT_MS, easing: EASE_OUT }
        )
      } catch { return }
      const handle = { cancel: () => { try { anim?.cancel() } catch {} if (activeExit === handle) activeExit = null } }
      activeExit = handle
      anim.onfinish = () => { if (activeExit === handle) activeExit = null }
      anim.oncancel = () => { if (activeExit === handle) activeExit = null }
      return
    }

    const targetRect = el.getBoundingClientRect()
    const visible =
      targetRect.width >= 10 &&
      targetRect.height >= 10 &&
      targetRect.bottom > 0 &&
      targetRect.top < vh &&
      targetRect.right > 0 &&
      targetRect.left < vw

    const backdrop = document.createElement('div')
    backdrop.setAttribute('aria-hidden', 'true')
    backdrop.style.cssText = 'position:fixed;inset:0;background:#000;z-index:2147483646;pointer-events:none;'
    document.documentElement.appendChild(backdrop)

    let bgAnim: Animation | null = null
    let elAnim: Animation | null = null
    try {
      bgAnim = backdrop.animate(
        [{ opacity: 1 }, { opacity: 0 }],
        { duration: BACKDROP_OUT_MS, easing: EASE_FADE, fill: 'forwards' }
      )
    } catch {}

    const htmlEl = el instanceof HTMLElement ? el : null
    const alreadyFull =
      Math.abs(targetRect.width - vw) < 4 &&
      Math.abs(targetRect.height - vh) < 4 &&
      Math.abs(targetRect.left) < 4 &&
      Math.abs(targetRect.top) < 4

    let saved: SavedStyle | null = null

    if (visible && alreadyFull) {
      try {
        elAnim = el.animate(
          [
            { transform: 'scale(1.03)' },
            { transform: 'scale(1)' },
          ],
          { duration: EXIT_MS, easing: EASE_OUT }
        )
      } catch {}
    } else if (visible && htmlEl) {
      saved = saveStyle(htmlEl)
      htmlEl.style.position = 'fixed'
      htmlEl.style.left = '0px'
      htmlEl.style.top = '0px'
      htmlEl.style.width = `${vw}px`
      htmlEl.style.height = `${vh}px`
      htmlEl.style.maxWidth = 'none'
      htmlEl.style.maxHeight = 'none'
      htmlEl.style.minWidth = '0px'
      htmlEl.style.minHeight = '0px'
      htmlEl.style.margin = '0px'
      htmlEl.style.zIndex = '2147483647'
      htmlEl.style.transformOrigin = '0 0'
      htmlEl.style.pointerEvents = 'none'
      htmlEl.style.overflow = 'hidden'
      htmlEl.style.transition = 'none'

      const sx = targetRect.width / vw
      const sy = targetRect.height / vh
      try {
        elAnim = htmlEl.animate(
          [
            {
              transformOrigin: '0 0',
              transform: 'translate3d(0px, 0px, 0) scale(1, 1)',
              borderRadius: '0px',
            },
            {
              transformOrigin: '0 0',
              transform: `translate3d(${targetRect.left}px, ${targetRect.top}px, 0) scale(${sx}, ${sy})`,
              borderRadius: '10px',
            },
          ],
          { duration: EXIT_MS, easing: EASE_OUT, fill: 'forwards' }
        )
      } catch {
        restoreStyle(htmlEl, saved)
        saved = null
      }
    }

    let cleaned = false
    const cleanup = () => {
      if (cleaned) return
      cleaned = true
      try { elAnim?.cancel() } catch {}
      try { bgAnim?.cancel() } catch {}
      if (htmlEl && saved) restoreStyle(htmlEl, saved)
      backdrop.remove()
      if (activeExit === handle) activeExit = null
    }
    const handle = { cancel: cleanup }
    activeExit = handle

    const primary = elAnim ?? bgAnim
    if (primary) {
      primary.onfinish = cleanup
      primary.oncancel = cleanup
    } else {
      cleanup()
    }
  }

  document.addEventListener('fullscreenchange', () => {
    const current = document.fullscreenElement
    if (current) {
      lastFullEl = new WeakRef(current)
      if (suppressNextEnter) {
        suppressNextEnter = false
        return
      }
      if (!isInstant()) animateEnter(current)
    } else {
      const prev = lastFullEl?.deref() ?? null
      lastFullEl = null
      if (prev && !isInstant()) animateExit(prev)
    }
  }, true)

  return {
    prepareFullAgain: () => {
      suppressNextEnter = true
      cancelExit()
    },
  }
}
