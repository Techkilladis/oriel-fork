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
