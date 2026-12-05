// Pure tab-sleep policy and LRU cap helpers (zero Electron deps).

export const TIGHT_AFTER = 120
export const NORMAL_SLEEP_AFTER = 420
export const SOONER_SLEEP_AFTER = 300
export const LATER_SLEEP_AFTER = 7200
export const MAX_AWAKE_BACKGROUND_TABS = 5

const MEMORY_TIGHT_FREE_RATIO = 0.15
const MEMORY_TIGHT_FREE_KB = 1.5 * 1024 * 1024

export interface SleepCandidate {
  id: string
  touched: number
  awake: boolean
  asleep: boolean
  onScreen: boolean
  pinnedInActiveSpace: boolean
  bench: boolean
  empty: boolean
  loading: boolean
  keptAwake: boolean
  audible: boolean
  capturing: boolean
  downloads: number
  openerOfFront: boolean
}

export function isMemoryTight(info: { free: number; total: number } | null, forceTight = false): boolean {
  if (forceTight) return true
  if (!info) return false
  return info.free < info.total * MEMORY_TIGHT_FREE_RATIO || info.free < MEMORY_TIGHT_FREE_KB
}

export function computeSleepAfter(opts: {
  forcedSeconds?: number
  pace?: string
  memoryTight: boolean
  savingPower: boolean
}): number {
  if (typeof opts.forcedSeconds === 'number' && opts.forcedSeconds >= 0) return opts.forcedSeconds
  const paced =
    opts.pace === 'later'
      ? LATER_SLEEP_AFTER
      : opts.pace === 'sooner'
        ? SOONER_SLEEP_AFTER
        : NORMAL_SLEEP_AFTER
  const wait = opts.memoryTight ? Math.min(paced, TIGHT_AFTER) : paced
  return opts.savingPower ? Math.min(wait, SOONER_SLEEP_AFTER) : wait
}

/** Why a tab stays awake, in Sleep.swift's order, or null if eligible to sleep. */
export function exemptionReason(t: SleepCandidate): string | null {
  if (t.onScreen) return 'on screen'
  if (t.pinnedInActiveSpace) return 'pinned'
  if (t.bench) return 'a bench tab'
  if (t.empty) return 'blank'
  if (t.asleep) return 'already asleep'
  if (!t.awake) return 'no page'
  if (t.loading) return 'still loading'
  if (t.keptAwake) return 'kept awake for this site'
  if (t.audible) return 'playing sound'
  if (t.capturing) return 'on a call'
  if (t.downloads > 0) return 'downloading'
  if (t.openerOfFront) return 'the page on screen came from it'
  return null
}

export function selectTabsToSleep(
  tabs: readonly SleepCandidate[],
  opts: { now: number; withinSeconds: number; maxAwakeBackground?: number },
): { idleDue: SleepCandidate[]; remaining: SleepCandidate[]; lruOverflow: SleepCandidate[] } {
  const maxAwake = opts.maxAwakeBackground ?? MAX_AWAKE_BACKGROUND_TABS
  const eligible = tabs
    .filter(t => exemptionReason(t) === null)
    .sort((a, b) => a.touched - b.touched)

  const idleCutoffMs = opts.withinSeconds * 1000
  const idleDue: SleepCandidate[] = []
  const remaining: SleepCandidate[] = []

  for (const t of eligible) {
    if (opts.now - t.touched >= idleCutoffMs) idleDue.push(t)
    else remaining.push(t)
  }

  const excess = Math.max(0, remaining.length - maxAwake)
  const lruOverflow = remaining.slice(0, excess)
  return { idleDue, remaining, lruOverflow }
}

const SLEEP_PROBE_CONCURRENCY = 4

/** Runs one sleep pass: sleeps idle-due tabs first (with bounded concurrency),
 * then enforces the LRU cap on remaining non-exempt awake background tabs. */
export async function executeSleepPass(
  tabs: readonly SleepCandidate[],
  opts: { now: number; withinSeconds: number; maxAwakeBackground?: number },
  trySleep: (id: string, reason: 'idle' | 'lru') => Promise<boolean>,
): Promise<string[]> {
  const maxAwake = opts.maxAwakeBackground ?? MAX_AWAKE_BACKGROUND_TABS
  const { idleDue, remaining } = selectTabsToSleep(tabs, opts)
  const slept: string[] = []

  for (let i = 0; i < idleDue.length; i += SLEEP_PROBE_CONCURRENCY) {
    const batch = idleDue.slice(i, i + SLEEP_PROBE_CONCURRENCY)
    const results = await Promise.all(batch.map(async t => ((await trySleep(t.id, 'idle')) ? t.id : null)))
    for (const id of results) if (id) slept.push(id)
  }

  let stillAwake = 0
  while (remaining.length > 0 && remaining.length + stillAwake > maxAwake) {
    const oldest = remaining.shift()!
    if (await trySleep(oldest.id, 'lru')) slept.push(oldest.id)
    else stillAwake++
  }

  return slept
}
