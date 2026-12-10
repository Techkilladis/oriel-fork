// Tracks which tab webContents currently have media playing so Focus ambient
// sound can auto-mute when another tab plays video and resume when it stops.

export function createMediaTracker(onChange: (playing: boolean) => void) {
  const active = new Set<number>()

  function setTabPlaying(wcId: number, playing: boolean): void {
    const wasPlaying = active.size > 0
    if (playing) active.add(wcId)
    else active.delete(wcId)
    const nowPlaying = active.size > 0
    if (wasPlaying !== nowPlaying) onChange(nowPlaying)
  }

  return {
    setTabPlaying,
    isPlaying: () => active.size > 0,
  }
}

/** The tracker every tab page reports to (views/tabs.ts). A leaf module, so
 * the tab runtimes don't import the Focus module (which needs views/window). */
const listeners: ((playing: boolean) => void)[] = []
export const tabMedia = createMediaTracker(playing => { for (const f of listeners) f(playing) })
export function onTabMediaChange(f: (playing: boolean) => void): void {
  listeners.push(f)
}
