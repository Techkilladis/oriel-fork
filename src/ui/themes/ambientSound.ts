export type AmbientSoundId = 'rain' | 'cafe' | 'white-noise' | 'forest'

export interface AmbientSoundOption {
  id: AmbientSoundId
  label: string
}

export const AMBIENT_SOUNDS: readonly AmbientSoundOption[] = [
  { id: 'rain', label: 'Rain' },
  { id: 'cafe', label: 'Café' },
  { id: 'white-noise', label: 'White Noise' },
  { id: 'forest', label: 'Forest' },
] as const

export interface AudioLike {
  loop: boolean
  volume: number
  muted: boolean
  play(): Promise<void> | void
  pause(): void
}

export interface AmbientSoundControllerDeps {
  createAudio?: (src: string) => AudioLike
  resolveUrl?: (id: AmbientSoundId) => string
}

function defaultResolveUrl(id: AmbientSoundId): string {
  return new URL(`./sounds/${id}.wav`, import.meta.url).href
}

function defaultCreateAudio(src: string): AudioLike {
  return new Audio(src)
}

function clampVolume(v: number): number {
  if (!Number.isFinite(v)) return 0.5
  return Math.max(0, Math.min(1, v))
}

function isAmbientSoundId(id: string): id is AmbientSoundId {
  return id === 'rain' || id === 'cafe' || id === 'white-noise' || id === 'forest'
}

export function createAmbientSoundController(deps: AmbientSoundControllerDeps = {}) {
  const createAudio = deps.createAudio ?? defaultCreateAudio
  const resolveUrl = deps.resolveUrl ?? defaultResolveUrl
  const cache = new Map<AmbientSoundId, AudioLike>()

  let activeId: AmbientSoundId | '' = ''
  let activeAudio: AudioLike | null = null
  let playing = false
  let volume = 0.5
  let videoPlaying = false

  function getOrLoad(id: AmbientSoundId): AudioLike {
    let audio = cache.get(id)
    if (!audio) {
      audio = createAudio(resolveUrl(id))
      audio.loop = true
      cache.set(id, audio)
    }
    return audio
  }

  function stop(): void {
    if (activeAudio) {
      activeAudio.pause()
    }
    activeAudio = null
    activeId = ''
    playing = false
  }

  function play(soundId: string, nextVolume?: number): void {
    if (nextVolume !== undefined) volume = clampVolume(nextVolume)
    if (!soundId || !isAmbientSoundId(soundId)) {
      stop()
      return
    }
    if (activeAudio && activeId !== soundId) {
      activeAudio.pause()
    }
    const audio = getOrLoad(soundId)
    audio.loop = true
    audio.volume = volume
    audio.muted = videoPlaying
    activeId = soundId
    activeAudio = audio
    playing = true
    void Promise.resolve(audio.play()).catch(() => {})
  }

  function setVolume(nextVolume: number): void {
    volume = clampVolume(nextVolume)
    if (activeAudio) activeAudio.volume = volume
  }

  function setVideoPlaying(next: boolean): void {
    videoPlaying = next
    if (activeAudio) activeAudio.muted = next
  }

  return {
    play,
    stop,
    setVolume,
    setVideoPlaying,
    isPlaying: () => playing,
    isMuted: () => videoPlaying,
    getActiveSoundId: () => activeId,
    getCachedCount: () => cache.size,
  }
}

export type AmbientSoundController = ReturnType<typeof createAmbientSoundController>

export function syncAmbientSound(
  ctrl: AmbientSoundController,
  state: { running: boolean; soundId: string; volume: number },
): void {
  if (state.running && state.soundId) {
    ctrl.play(state.soundId, state.volume)
  } else {
    ctrl.stop()
  }
}
