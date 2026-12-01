// Tabs you aren't using let their page go (Sleep.swift; studio/01 §9.22-
// §9.26): after the wait the pace sets, counted from when you left them, the
// longest left first, one at a time; never one with a reason to stay awake.

import { model, type TabRecord } from '../model/model'
import { runtimes, onPageSession } from '../views/tabs'
import { savingPower } from '../window/power'
import { testEnv } from '../testhooks'
import {
  TIGHT_AFTER,
  MAX_AWAKE_BACKGROUND_TABS,
  isMemoryTight,
  computeSleepAfter,
  exemptionReason,
  executeSleepPass,
  type SleepCandidate,
} from './sleepPolicy'

export { TIGHT_AFTER, MAX_AWAKE_BACKGROUND_TABS }

/** Windows short of memory (under 15% or 1.5 GB free): tabs left alone 2
 * minutes sleep, whatever the pace, as Chrome's Memory Saver does under
 * pressure (the user's wish, 26 Nov 2026: as little memory as can be).
 * ORIEL_MEMORY_TIGHT=1 stands in for it in a test world. */
export function memoryTight(): boolean {
  let info: { free: number; total: number } | null = null
  try { info = process.getSystemMemoryInfo() } catch {}
  return isMemoryTight(info, testEnv('ORIEL_MEMORY_TIGHT') === '1')
}

/** Later 2 h, Normal 7 min, Sooner 5 min; `sleep.after` (seconds) wins, for tests. */
export function sleepAfter(): number {
  return computeSleepAfter({
    forcedSeconds: model.pref<number>('sleep.after'),
    pace: model.pref<string>('tabs.sleep.pace'),
    memoryTight: memoryTight(),
    savingPower: savingPower(),
  })
}

function collectFrontOpeners(): Set<string> {
  const openers = new Set<string>()
  for (const w of model.windows.values()) {
    const front = w.active[w.space]
    const opener = front ? model.tabs.get(front)?.opener : undefined
    if (opener) openers.add(opener)
  }
  return openers
}

function toSleepCandidate(t: TabRecord, frontOpeners: Set<string>): SleepCandidate {
  const win = model.windows.get(t.win)
  return {
    id: t.id,
    touched: t.touched ?? 0,
    awake: !!runtimes.get(t.id)?.awake,
    asleep: !!t.asleep,
    onScreen: model.onScreen(t.id),
    pinnedInActiveSpace: !!(t.pinID && win && win.space === t.space),
    bench: !!t.bench,
    empty: !!t.empty,
    loading: !!t.loading,
    keptAwake: keptAwake(t),
    audible: !!t.audible,
    capturing: !!t.capturing,
    downloads: t.downloads ?? 0,
    openerOfFront: frontOpeners.has(t.id),
  }
}

/** Why a tab stays awake, in Sleep.swift's order, or null (awake(because:)). */
export function awakeBecause(t: TabRecord): string | null {
  return exemptionReason(toSleepCandidate(t, collectFrontOpeners()))
}

/** Keep This Site Awake (§9.24): the host exactly, any port, http(s) only;
 * a private tab's choice is its own, for as long as it lasts. */
export function siteOf(url: string): string | null {
  try { const u = new URL(url); return /^https?:$/.test(u.protocol) && u.hostname ? u.hostname.toLowerCase() : null } catch { return null }
}
export const shyAwake = new Map<string, Set<string>>()
export function keptAwake(t: TabRecord): boolean {
  const site = siteOf(t.url)
  if (!site) return false
  if (t.shy) return !!shyAwake.get(t.id)?.has(site)
  return (model.pref<string[]>('tabs.awakeSites') ?? []).includes(site)
}

const typedScript = `(() => {
  const kinds = new Set(['', 'text', 'email', 'url', 'tel', 'number'])
  for (const el of document.querySelectorAll('textarea, input')) {
    if (el.tagName === 'INPUT' && !kinds.has((el.getAttribute('type') || '').toLowerCase())) continue
    if (el.value.trim() && el.value !== el.defaultValue) return true
  }
  for (const el of document.querySelectorAll('[contenteditable=""], [contenteditable="true"]')) {
    if (el.dataset.searchTyped) return true
  }
  return false
})()`

/** Something typed and not sent, asked of the page apart from its own
 * scripts; a page that doesn't answer in 3 s is passed over (PageDrafts). */
export async function holdsTyping(id: string): Promise<boolean> {
  const wc = runtimes.get(id)?.contents
  if (!wc) return false
  const answer = wc.executeJavaScriptInIsolatedWorld(1001, [{ code: typedScript }]).catch(() => false)
  return Promise.race([answer, new Promise(r => setTimeout(() => r(true), 3000))]) as Promise<boolean>
}

/** Sleep.sleep: checked again at each step, since you may be back by then. */
export async function sleepTab(id: string): Promise<string | null> {
  const t = model.tabs.get(id)
  if (!t) return 'gone'
  const first = awakeBecause(t)
  if (first) return first
  const touched = t.touched
  if (await holdsTyping(id)) return 'holding something typed'
  const again = model.tabs.get(id)
  if (!again) return 'gone'
  const reason = awakeBecause(again)
  if (reason) return reason
  if (again.touched !== touched) return 'page changed'
  return runtimes.get(id)?.sleep() ? null : 'no page'
}

/** Put to Sleep, from the tab's menu: the reason it stays awake, if any. */
export async function putToSleep(id: string): Promise<{ asleep: boolean; awake?: string }> {
  const reason = await sleepTab(id)
  return reason ? { asleep: false, awake: `Stays awake: ${reason}` } : { asleep: true }
}

let running = false

/** One round: every tab left long enough, the longest left first, then LRU cap. */
export async function sleepIdle(within = sleepAfter()): Promise<string[]> {
  if (running || model.pref<boolean>('tabs.sleep') === false) return []
  running = true
  try {
    const now = Date.now()
    const frontOpeners = collectFrontOpeners()
    const candidates = [...model.tabs.values()].map(t => toSleepCandidate(t, frontOpeners))
    return await executeSleepPass(
      candidates,
      { now, withinSeconds: within, maxAwakeBackground: MAX_AWAKE_BACKGROUND_TABS },
      async (id, reason) => {
        const fresh = model.tabs.get(id)
        if (!fresh || fresh.asleep) return false
        if (reason === 'idle' && Date.now() - (fresh.touched ?? 0) < within * 1000) return false
        return !(await sleepTab(id))
      },
    )
  } finally {
    running = false
  }
}

/** Every min(60, max(5, wait/4)) s, worked out once at launch (§9.22). */
let timer: NodeJS.Timeout | null = null
export function startSleeping(): void {
  if (timer) return
  const every = Math.min(60, Math.max(5, sleepAfter() / 4))
  timer = setInterval(() => { void sleepIdle() }, every * 1000)
  timer.unref?.()
}

// A download keeps its tab awake while it runs (§9.23).
onPageSession(s => {
  s.on('will-download', (_e, item, wc) => {
    const entry = [...runtimes.entries()].find(([, r]) => r.contents === wc)
    const t = entry && model.tabs.get(entry[0])
    if (!t) return
    t.downloads = (t.downloads ?? 0) + 1
    item.once('done', () => { const x = model.tabs.get(t.id); if (x) x.downloads = Math.max(0, (x.downloads ?? 1) - 1) })
  })
})
