// The floating video's part in the page (studio/06 §3.5; Float.swift
// Isolate), in the preload's own world: the main process calls
// globalThis.__orielFloat with executeJavaScriptInIsolatedWorld.
//  - on: the video somebody watches (or the one a site's own picture in
//    picture button named) is picked, everything else made invisible and the
//    video stretched to the viewport, so the whole page can move into the
//    little window and keep playing (Isolate.on);
//  - off: the page as it was;
//  - toggle, skip, seek, where, gone: the little window's buttons and line.
// Chromium's own picture in picture can't wear Oriel's look, so it is never
// let open: a site's button for it (requestPictureInPicture) floats the video
// here instead, or is refused with Floating video off, and the player's
// built-in one is closed as it opens (holdPictureInPicture).
// Owned by the pages module.

import { contextBridge, ipcRenderer, webFrame } from 'electron'

const MARK = 'data-oriel-float'

/** Isolate.on's sheet: the user's origin, so no rule of the page's outranks it. */
const SHEET = [
  'html.oriel-floating, html.oriel-floating body { background:#000 !important; overflow:hidden !important; margin:0 !important }',
  'html.oriel-floating body > * { visibility:hidden !important }',
  `html.oriel-floating body *:not([${MARK}]):not(:has([${MARK}])) { visibility:hidden !important }`,
  `html.oriel-floating [${MARK}] { visibility:visible !important; position:fixed !important; left:0 !important; top:0 !important;`,
  ' right:0 !important; bottom:0 !important; width:100vw !important; height:100vh !important; max-width:none !important;',
  ' max-height:none !important; min-width:0 !important; min-height:0 !important; margin:0 !important; padding:0 !important;',
  ' border:0 !important; clip-path:none !important; mask:none !important; transform:none !important; translate:none !important;',
  ' rotate:none !important; scale:none !important; opacity:1 !important; object-fit:contain !important; z-index:2147483647 !important;',
  ' background:#000 !important }',
  `html.oriel-floating body :has([${MARK}]) { overflow:visible !important; transform:none !important; filter:none !important;`,
  ' contain:none !important; perspective:none !important; backdrop-filter:none !important; will-change:auto !important;',
  ' clip-path:none !important; mask:none !important; container-type:normal !important }',
].join('\n')

/** Floating video is on (float.enabled): told by the main process, as the page starts and when the switch moves. */
let floatOn = false
export function setFloatOn(on: boolean): void { floatOn = on }

/** The video a site's own button named, until it is floated (or a moment
 * has passed: a request that came to nothing names no video later). */
let named: HTMLVideoElement | null = null
function request(v: unknown): void {
  const mine = v instanceof HTMLVideoElement ? v : null
  named = mine
  setTimeout(() => { if (named === mine) named = null }, 3000)
  ipcRenderer.send('float:request')
}

/** Picture in picture is Oriel's floating video or nothing (the main world is
 * patched before the page's own scripts, the frames' too):
 *  - requestPictureInPicture asks this page's preload, which answers by
 *    cancelling the event and floating the video; with no answer (Floating
 *    video off, and in every frame but the top one) it is refused;
 *  - document.pictureInPictureEnabled says the same, so a site hides its button;
 *  - what still gets through (the player's own button, an extension's) is
 *    closed the moment Chromium opens it, and floated here if it is on. */
export function holdPictureInPicture(): void {
  try {
    contextBridge.executeInMainWorld({
      func: () => {
        const ask = (on: EventTarget, what: string) => {
          const e = new CustomEvent('__oriel_pip', { cancelable: true, bubbles: true, composed: true, detail: what })
          on.dispatchEvent(e)
          return e.defaultPrevented
        }
        Object.defineProperty(HTMLVideoElement.prototype, 'requestPictureInPicture', {
          value: { requestPictureInPicture(this: HTMLVideoElement) {
            if (!navigator.userActivation?.isActive) return Promise.reject(new DOMException('Must be handling a user gesture to request picture in picture.', 'NotAllowedError'))
            if (!ask(this, 'request')) return Promise.reject(new DOMException('Picture in picture is off.', 'NotAllowedError'))
            return Promise.resolve(Object.assign(new EventTarget(), { width: this.videoWidth, height: this.videoHeight, onresize: null }))
          } }.requestPictureInPicture,
          writable: true, enumerable: true, configurable: true,
        })
        Object.defineProperty(Document.prototype, 'pictureInPictureEnabled', {
          get(this: Document) { return ask(this, 'ask') }, enumerable: true, configurable: true,
        })
      },
    })
  } catch {}
  // The page's own call, answered: a trusted gesture was needed to get here.
  window.addEventListener('__oriel_pip', e => {
    if (!floatOn || !(e instanceof CustomEvent) || window.top !== window) return
    e.preventDefault()
    if (e.detail !== 'request') return
    request(e.composedPath()[0])
  }, true)
  // Chromium's own window, opened anyway: closed, and floated if it is on.
  document.addEventListener('enterpictureinpicture', e => {
    if (!e.isTrusted) return
    void document.exitPictureInPicture().catch(() => {})
    if (!floatOn || window.top !== window) return
    request(e.target)
  }, true)
}

export function setupFloat(): void {
  // Videos paused only because nobody could see the page, and videos heard
  // (Isolate.watch): what floats out on its own is one somebody watches.
  let unseen = new WeakSet<HTMLVideoElement>()
  const heard = new WeakSet<HTMLVideoElement>()
  document.addEventListener('pause', e => { if (e.isTrusted && document.visibilityState === 'hidden' && e.target instanceof HTMLVideoElement) unseen.add(e.target) }, true)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') unseen = new WeakSet() }, true)
  const listen = (e: Event) => { const v = e.target; if (v instanceof HTMLVideoElement && !v.paused && !v.muted && v.volume > 0) heard.add(v) }
  for (const n of ['play', 'playing', 'volumechange']) document.addEventListener(n, listen, true)
  /** Isolate.real: heard, long enough, big enough, not a preview in a link. */
  const real = (v: HTMLVideoElement) => {
    if (!(heard.has(v) || (!v.muted && v.volume > 0))) return false
    if (isFinite(v.duration) && v.duration > 0 && v.duration < 10) return false
    const b = v.getBoundingClientRect()
    if (v.videoWidth > 0 && b.width > 0 && b.height > 0 && b.width * b.height < 320 * 180) return false
    for (let up: HTMLElement | null = v; up && up !== document.body && up !== document.documentElement; up = up.parentElement) {
      if (up !== v && up.tagName === 'A' && up.hasAttribute('href')) return false
      const name = up.tagName + ' ' + (up.id || '') + ' ' + (typeof up.className === 'string' ? up.className : '')
      if (/(^|[\s_-])(preview|thumbnail)(?=$|[\s_-])/i.test(name) || /(^|[\s_-])(preview|thumbnail)[A-Z]/.test(name)) return false
    }
    return true
  }

  /** The largest playing video with a picture (Isolate.on's choice). */
  const pick = (quietly: boolean): HTMLVideoElement | null => {
    let best: HTMLVideoElement | null = null, area = -1
    for (const v of document.querySelectorAll('video')) {
      if ((v.paused && !unseen.has(v)) || v.ended || v.readyState < 2) continue
      if (quietly && !real(v)) continue
      const b = v.getBoundingClientRect()
      const a = b.width * b.height
      if (a >= area) { area = a; best = v }
    }
    return best
  }

  let sheet: string | null = null
  let video: HTMLVideoElement | null = null

  // Landing back in its tab (main/pages/float.ts land): the page arrives at
  // full size still in its floating look, under a cover of its own ground
  // colour; it lays itself out again, then the cover fades away. Nothing of
  // the stretched video or the player's relayout shows (the user's report,
  // 27 Nov 2026: going back to the tab "the transition is awful").
  /** The page's own ground, read before it went black for floating. */
  let ground = '#ffffff'
  let cover: string | null = null
  let landingRun = 0
  /** The run its landing() started: a landed() for any other (floated again since) does nothing. */
  let landingOf = -1
  /** How wide it was in the little window when it started back. */
  let landFrom = 0
  const groundOf = (): string => {
    for (const el of [document.documentElement, document.body]) {
      if (!el) continue
      const c = getComputedStyle(el).backgroundColor
      if (c && c !== 'transparent' && !/rgba\([^)]*,\s*0\)$/.test(c)) return c
    }
    // No ground of its own: Chromium's canvas, dark for a page that asks for
    // a dark scheme while the system is dark.
    const scheme = (getComputedStyle(document.documentElement).colorScheme || '') + ' ' +
      (document.querySelector('meta[name="color-scheme"]')?.getAttribute('content') || '')
    if (/dark/.test(scheme) && (!/light/.test(scheme) || matchMedia('(prefers-color-scheme: dark)').matches)) return '#121212'
    return '#ffffff'
  }
  const dropCover = () => {
    document.documentElement.classList.remove('oriel-landing', 'oriel-landing-in')
    if (cover) { try { webFrame.removeInsertedCSS(cover) } catch {} cover = null }
  }
  const frames = (n: number, then: () => void) => { if (n <= 0) then(); else requestAnimationFrame(() => frames(n - 1, then)) }
  /** A few frames to lay out, or a moment where frames come slowly (a machine without a GPU draws few). */
  const settle = (then: () => void) => { let done = false; const go = () => { if (!done) { done = true; then() } }; frames(3, () => setTimeout(go, 30)); setTimeout(go, 160) }

  // Where the picture is (main/pages/ghost.ts flies a still of it home): the
  // video's own picture inside its box (object-fit contain leaves bars),
  // cut to what its clipping boxes and the viewport let show, with the
  // corner it shows. CSS pixels of the viewport.
  type Spot = [x: number, y: number, w: number, h: number, radius: number, vw: number, vh: number]
  const spot = (v: HTMLVideoElement): Spot | null => {
    const b = v.getBoundingClientRect()
    const cs = getComputedStyle(v)
    const px = (s: string) => parseFloat(s) || 0
    let x = b.left + px(cs.borderLeftWidth) + px(cs.paddingLeft), y = b.top + px(cs.borderTopWidth) + px(cs.paddingTop)
    let w = b.width - px(cs.borderLeftWidth) - px(cs.paddingLeft) - px(cs.borderRightWidth) - px(cs.paddingRight)
    let h = b.height - px(cs.borderTopWidth) - px(cs.paddingTop) - px(cs.borderBottomWidth) - px(cs.paddingBottom)
    const iw = v.videoWidth, ih = v.videoHeight
    if (iw > 0 && ih > 0 && w > 0 && h > 0 && (cs.objectFit === 'contain' || cs.objectFit === 'scale-down')) {
      let s = Math.min(w / iw, h / ih)
      if (cs.objectFit === 'scale-down') s = Math.min(1, s)
      x += (w - iw * s) / 2; y += (h - ih * s) / 2; w = iw * s; h = ih * s
    }
    let x1 = Math.min(x + w, innerWidth), y1 = Math.min(y + h, innerHeight)
    x = Math.max(0, x); y = Math.max(0, y)
    // Its corners: the first box from the video up that rounds them and sits at the picture's edge.
    let radius = 0
    let up: Element | null = v
    for (let i = 0; up && up !== document.body && up !== document.documentElement && i < 8; i++, up = up.parentElement) {
      const s = getComputedStyle(up)
      const clips = up === v || s.overflowX !== 'visible' || s.overflowY !== 'visible' || s.clipPath !== 'none'
      if (!clips) continue
      const r = up.getBoundingClientRect()
      if (up !== v) { x = Math.max(x, r.left); y = Math.max(y, r.top); x1 = Math.min(x1, r.right); y1 = Math.min(y1, r.bottom) }
      const round = px(s.borderTopLeftRadius)
      if (!radius && round > 0 && Math.abs(r.left - x) < 4 && Math.abs(r.top - y) < 4 && Math.abs(r.right - x1) < 4 && Math.abs(r.bottom - y1) < 4) radius = round
    }
    if (x1 - x < 2 || y1 - y < 2) return null
    return [x, y, x1 - x, y1 - y, radius, innerWidth, innerHeight]
  }
  /** Where it sat in its page as it floated out: where it should come back to. */
  let home: Spot | null = null
  /** The video coming back, until it has landed. */
  let back: HTMLVideoElement | null = null
  // While the still flies home the video waits unseen in its place (its
  // player's own ground shows), so the page never shows it twice; the main
  // process shows it again as the still arrives (home), or this does after a while.
  const AWAY = 'data-oriel-home'
  let awaySheet: string | null = null
  let awayTimer: ReturnType<typeof setTimeout> | undefined
  const showAgain = () => {
    clearTimeout(awayTimer)
    for (const el of document.querySelectorAll(`[${AWAY}]`)) el.removeAttribute(AWAY)
    if (awaySheet) { try { webFrame.removeInsertedCSS(awaySheet) } catch {} awaySheet = null }
  }
  const keepAway = (v: HTMLVideoElement) => {
    showAgain()
    v.setAttribute(AWAY, '')
    try { awaySheet = webFrame.insertCSS(`[${AWAY}] { opacity:0 !important }`, { cssOrigin: 'user' }) } catch {}
    awayTimer = setTimeout(showAgain, 2000)
  }

  const api = {
    on(quietly: boolean): 'floating' | 'none' {
      // One a site's button named floats even paused; else the one playing.
      // Floating out on its own, only the video itself decides (real): a
      // button pressed a moment ago (the one that landed it) names nothing
      // then, now that any site's video floats on leaving (Search 1.0.22).
      const asked = !quietly && named && named.isConnected ? named : null
      if (!quietly) named = null
      const v = asked ?? pick(quietly)
      if (!v) return 'none'
      landingRun++
      dropCover()
      showAgain()
      api.off()
      ground = groundOf()
      home = spot(v)
      back = null
      video = v
      v.setAttribute(MARK, '')
      document.documentElement.classList.add('oriel-floating')
      try { sheet = webFrame.insertCSS(SHEET, { cssOrigin: 'user' }) } catch {}
      if (v.paused) v.play().catch(() => {})
      return 'floating'
    },
    off(): void {
      document.documentElement.classList.remove('oriel-floating')
      for (const el of document.querySelectorAll(`[${MARK}]`)) el.removeAttribute(MARK)
      if (sheet) { try { webFrame.removeInsertedCSS(sheet) } catch {} sheet = null }
      video = null
    },
    /** The picture in the little window, while it floats (for the still that flies home). */
    frame(): Spot | null {
      return video ? spot(video) : null
    },
    /** Coming back into sight: covered first, before the window shows it.
     * Says where the video sat before it floated, for a first guess of
     * where it lands. */
    landing(): Spot | true {
      landingRun++
      landingOf = landingRun
      dropCover()
      try {
        cover = webFrame.insertCSS(
          'html.oriel-landing::after { content:"" !important; display:block !important; position:fixed !important; inset:0 !important;' +
          ` z-index:2147483647 !important; background:${ground} !important; pointer-events:none !important; opacity:1 !important; visibility:visible !important }` +
          ' html.oriel-landing.oriel-landing-in::after { opacity:0 !important; transition:opacity .24s ease-out !important }',
          { cssOrigin: 'user' })
      } catch {}
      document.documentElement.classList.add('oriel-landing')
      landFrom = window.innerWidth
      back = video
      return home ?? true
    },
    /** In its tab, about `width` wide (CSS pixels, what the main process
     * read; the view may not have its new size yet): its own look again once
     * the page has changed size from the little window's, a few frames to
     * lay out (a player redraws at its new size), then the cover goes.
     * Answers, as the cover starts to go, where the video now is (null:
     * gone, or out of sight). flying: a still is on its way to it, so the
     * video waits unseen until home(). */
    landed(width: number, still: boolean, flying = false): Promise<Spot | null> {
      const run = landingRun
      // Floated out again after its landing began (a site's button at once): that video stays as it is.
      if (run !== landingOf) return Promise.resolve(null)
      let done = false
      return new Promise(resolve => {
        const finish = () => {
          if (done || run !== landingRun) { if (!done) resolve(null); done = true; return }
          done = true
          window.removeEventListener('resize', check)
          const v = back
          if (flying && v) keepAway(v)
          api.off()
          settle(() => {
            if (run !== landingRun) { resolve(null); return }
            const at = v && v.isConnected ? spot(v) : null
            back = null
            resolve(at)
            if (still || !cover) { dropCover(); return }
            document.documentElement.classList.add('oriel-landing-in')
            setTimeout(() => { if (run === landingRun) dropCover() }, 300)
          })
        }
        const check = () => {
          const w = window.innerWidth
          if (Math.abs(w - landFrom) > 2 || (Math.abs(width - landFrom) > 2 && Math.abs(w - width) <= 2)) finish()
        }
        window.addEventListener('resize', check)
        check()
        setTimeout(finish, 300)
      })
    },
    /** The still has arrived (or isn't coming): the video shows again under it. */
    home(): boolean {
      showAgain()
      return true
    },
    toggle(): boolean {
      const v = video
      if (!v) return false
      if (v.paused) { v.play().catch(() => {}); return true }
      v.pause()
      return false
    },
    skip(seconds: number): void {
      const v = video
      if (!v || !isFinite(v.currentTime)) return
      const end = isFinite(v.duration) ? v.duration : Infinity
      v.currentTime = Math.max(0, Math.min(end, v.currentTime + seconds))
    },
    /** A fraction of the video's length (the line along the foot). */
    seek(at: number): void {
      const v = video
      if (!v || !isFinite(v.duration) || v.duration <= 0 || !isFinite(at)) return
      v.currentTime = Math.max(0, Math.min(1, at)) * v.duration
    },
    where(): [number, boolean, boolean] {
      const v = video
      if (!v) return [0, false, false]
      const seekable = isFinite(v.duration) && v.duration > 0
      return [seekable ? v.currentTime / v.duration : 0, !v.paused, seekable]
    },
    /** The floated video gone from its page, or ended a while ago (Isolate.gone). */
    goneSince: 0,
    gone(): boolean {
      const v = video
      const shows = (x: HTMLVideoElement) => x.isConnected && !x.error && (!!x.currentSrc || !!x.srcObject) && x.readyState > 0
      const why = !v || !shows(v) ? 'gone' : v.ended ? 'ended' : null
      if (!why) { api.goneSince = 0; return false }
      if (!api.goneSince) { api.goneSince = Date.now(); return false }
      return Date.now() - api.goneSince >= (why === 'ended' ? 10000 : 1000)
    },
  }
  ;(globalThis as unknown as { __orielFloat: typeof api }).__orielFloat = api
}
