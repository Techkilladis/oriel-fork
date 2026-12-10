// Per-tab Hard Block overlay (F2) injected in the isolated preload world.
// Uses a closed Shadow DOM so page styles cannot interfere and page scripts cannot dismiss it.

import { ipcRenderer } from 'electron'

interface HardBlockState {
  blocked: boolean
  style?: 'dim' | 'placeholder'
  countdownSeconds?: number
  message?: string
  title?: string
  favicon?: string
}

const HOST_ID = 'oriel-hard-block-host'
let hostEl: HTMLElement | null = null
let countdownTimer: ReturnType<typeof setInterval> | null = null
let active = false

function stopTimer(): void {
  if (countdownTimer !== null) {
    clearInterval(countdownTimer)
    countdownTimer = null
  }
}

function blockKey(e: KeyboardEvent): void {
  if (!active) return
  if (e.target === hostEl && (e.key === 'Enter' || e.key === ' ')) return
  e.preventDefault()
  e.stopImmediatePropagation()
}

function removeOverlay(): void {
  active = false
  stopTimer()
  window.removeEventListener('keydown', blockKey, true)
  window.removeEventListener('keyup', blockKey, true)
  window.removeEventListener('keypress', blockKey, true)
  if (hostEl && hostEl.parentNode) hostEl.parentNode.removeChild(hostEl)
  hostEl = null
}

function mountOverlay(state: HardBlockState): void {
  if (!document.documentElement) {
    window.addEventListener('DOMContentLoaded', () => { if (active) mountOverlay(state) }, { once: true })
    return
  }

  removeOverlay()
  active = true
  window.addEventListener('keydown', blockKey, true)
  window.addEventListener('keyup', blockKey, true)
  window.addEventListener('keypress', blockKey, true)

  const host = document.createElement('div')
  host.id = HOST_ID
  host.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:all;margin:0;padding:0;'
  const shadow = host.attachShadow({ mode: 'closed' })

  const styleEl = document.createElement('style')
  const isPlaceholder = state.style === 'placeholder'
  styleEl.textContent = `
    .backdrop {
      position: fixed; inset: 0; display: grid; place-items: center;
      font-family: system-ui, -apple-system, sans-serif;
      user-select: none;
      ${isPlaceholder
        ? 'background: Canvas; color: CanvasText;'
        : 'background: rgba(0, 0, 0, 0.65); backdrop-filter: blur(4px); color: #fff; cursor: pointer;'}
    }
    .card {
      text-align: center; padding: 28px 32px; border-radius: 14px; max-width: 360px;
      ${isPlaceholder
        ? 'background: Canvas; color: CanvasText; border: 1px solid ButtonBorder;'
        : 'background: rgba(20, 20, 20, 0.92); color: #fff; border: 1px solid rgba(255,255,255,0.16); cursor: default;'}
    }
    .dim-prompt { display: ${isPlaceholder ? 'block' : 'none'}; }
    .dim-prompt.visible { display: block; }
    .tab-meta { display: flex; align-items: center; justify-content: center; gap: 8px; margin-bottom: 14px; font-size: 13px; opacity: 0.8; }
    .tab-meta img { width: 16px; height: 16px; border-radius: 3px; object-fit: contain; }
    .tab-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 240px; }
    .msg { font-size: 16px; font-weight: 500; margin: 0 0 14px; }
    .count { font-size: 40px; font-weight: 600; font-variant-numeric: tabular-nums; margin-bottom: 16px; }
    button {
      padding: 8px 18px; border-radius: 8px; font-size: 13px; font-weight: 500; cursor: pointer;
      border: 1px solid ${isPlaceholder ? 'ButtonBorder' : 'rgba(255,255,255,0.28)'};
      background: ${isPlaceholder ? 'ButtonFace' : 'rgba(255,255,255,0.14)'};
      color: ${isPlaceholder ? 'ButtonText' : '#fff'};
    }
    button:disabled { opacity: 0.45; cursor: not-allowed; }
  `

  const backdrop = document.createElement('div')
  backdrop.className = 'backdrop'

  const card = document.createElement('div')
  card.className = 'card dim-prompt'

  if (isPlaceholder) {
    const meta = document.createElement('div')
    meta.className = 'tab-meta'
    if (state.favicon) {
      const img = document.createElement('img')
      img.src = state.favicon
      img.alt = ''
      meta.appendChild(img)
    }
    const titleSpan = document.createElement('span')
    titleSpan.className = 'tab-title'
    titleSpan.textContent = state.title || document.title || 'Blocked tab'
    meta.appendChild(titleSpan)
    card.appendChild(meta)
  }

  const msg = document.createElement('p')
  msg.className = 'msg'
  msg.textContent = state.message || "You're in a focus session."
  card.appendChild(msg)

  const total = state.countdownSeconds ?? 30
  let remaining = total

  const count = document.createElement('div')
  count.className = 'count'
  count.textContent = String(remaining)
  card.appendChild(count)

  const bypassBtn = document.createElement('button')
  bypassBtn.type = 'button'
  bypassBtn.disabled = true
  bypassBtn.textContent = `Bypass (${remaining}s)`
  card.appendChild(bypassBtn)

  let countdownStarted = isPlaceholder
  function startCountdown(): void {
    if (countdownStarted) return
    countdownStarted = true
    runTimer()
  }

  function runTimer(): void {
    stopTimer()
    countdownTimer = setInterval(() => {
      remaining -= 1
      if (remaining <= 0) {
        stopTimer()
        count.textContent = '0'
        bypassBtn.disabled = false
        bypassBtn.textContent = 'Bypass for this session'
      } else {
        count.textContent = String(remaining)
        bypassBtn.textContent = `Bypass (${remaining}s)`
      }
    }, 1000)
  }

  if (isPlaceholder) {
    runTimer()
  } else {
    backdrop.addEventListener('click', e => {
      e.preventDefault()
      e.stopPropagation()
      card.classList.add('visible')
      startCountdown()
    })
  }

  bypassBtn.addEventListener('click', e => {
    e.stopPropagation()
    if (!bypassBtn.disabled) ipcRenderer.send('focus:hard-block-bypass')
  })

  backdrop.appendChild(card)
  shadow.appendChild(styleEl)
  shadow.appendChild(backdrop)
  document.documentElement.appendChild(host)
  hostEl = host
}

// The main process re-sends the state on every prefs change, load event and
// in-page navigation: an overlay already up for the same state keeps its
// countdown rather than starting it again (a page retitling itself included).
let shownKey = ''
ipcRenderer.on('focus:hard-block', (_e, state: HardBlockState) => {
  if (!state || !state.blocked) { shownKey = ''; removeOverlay(); return }
  const key = JSON.stringify([state.style, state.countdownSeconds, state.message])
  if (active && hostEl?.isConnected && key === shownKey) return
  shownKey = key
  mountOverlay(state)
})

window.addEventListener('pagehide', removeOverlay)
