import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import {
  AMBIENT_SOUNDS,
  createAmbientSoundController,
  syncAmbientSound,
  type AudioLike,
} from '../src/ui/themes/ambientSound.ts'
import { createMediaTracker } from '../src/main/focus/mediaTracker.ts'
import { CANOPY_PREF_KEYS, createNewTabStore, FOCUS_DURATIONS } from '../src/ui/themes/newTabStore.ts'

interface FakeAudio extends AudioLike {
  src: string
  playCalls: number
  pauseCalls: number
  playing: boolean
}

function makeFakeAudioFactory() {
  const created: FakeAudio[] = []
  const factory = (src: string): FakeAudio => {
    const audio: FakeAudio = {
      src,
      loop: false,
      volume: 1,
      muted: false,
      playCalls: 0,
      pauseCalls: 0,
      playing: false,
      play() {
        audio.playCalls++
        audio.playing = true
        return Promise.resolve()
      },
      pause() {
        audio.pauseCalls++
        audio.playing = false
      },
    }
    created.push(audio)
    return audio
  }
  return { factory, created }
}

describe('Ambient Sound Mixer (F1)', () => {
  it('defines the 4 ambient sound options and bundles valid local audio files', () => {
    assert.deepEqual(
      AMBIENT_SOUNDS.map(s => s.id),
      ['rain', 'cafe', 'white-noise', 'forest'],
    )
    for (const sound of AMBIENT_SOUNDS) {
      const path = `src/ui/themes/sounds/${sound.id}.wav`
      assert.equal(existsSync(path), true, `Expected bundled sound file at ${path}`)
      const buf = readFileSync(path)
      assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF', `${path} must have RIFF header`)
      assert.equal(buf.subarray(8, 12).toString('ascii'), 'WAVE', `${path} must have WAVE format`)
      assert.ok(buf.length > 44, `${path} must contain audio samples`)
    }
  })

  it('lazy-loads on first play, caches in-memory, and keeps only one active sound instance', () => {
    const { factory, created } = makeFakeAudioFactory()
    const ctrl = createAmbientSoundController({
      createAudio: factory,
      resolveUrl: id => `sounds/${id}.wav`,
    })

    // Nothing loaded before first play
    assert.equal(created.length, 0)
    assert.equal(ctrl.getCachedCount(), 0)

    // First play of 'rain' creates 1 instance, loops, and sets volume
    ctrl.play('rain', 0.7)
    assert.equal(created.length, 1)
    assert.equal(created[0].src, 'sounds/rain.wav')
    assert.equal(created[0].loop, true)
    assert.equal(created[0].volume, 0.7)
    assert.equal(created[0].playing, true)
    assert.equal(ctrl.getActiveSoundId(), 'rain')
    assert.equal(ctrl.isPlaying(), true)

    // Switching to 'cafe' pauses 'rain' and creates 'cafe'
    ctrl.play('cafe', 0.4)
    assert.equal(created.length, 2)
    assert.equal(created[0].playing, false)
    assert.equal(created[1].src, 'sounds/cafe.wav')
    assert.equal(created[1].playing, true)
    assert.equal(created[1].volume, 0.4)
    assert.equal(ctrl.getActiveSoundId(), 'cafe')

    // Switching back to 'rain' reuses cached instance without creating a 3rd
    ctrl.play('rain', 0.6)
    assert.equal(created.length, 2)
    assert.equal(created[1].playing, false)
    assert.equal(created[0].playing, true)
    assert.equal(created[0].volume, 0.6)
    assert.equal(ctrl.getCachedCount(), 2)

    // Playing '' (None/Off) stops active sound
    ctrl.play('', 0.6)
    assert.equal(created[0].playing, false)
    assert.equal(ctrl.isPlaying(), false)
    assert.equal(ctrl.getActiveSoundId(), '')
  })

  it('clamps volume and updates active sound volume via setVolume', () => {
    const { factory, created } = makeFakeAudioFactory()
    const ctrl = createAmbientSoundController({
      createAudio: factory,
      resolveUrl: id => `sounds/${id}.wav`,
    })

    ctrl.play('forest', 1.5)
    assert.equal(created[0].volume, 1)

    ctrl.setVolume(-0.2)
    assert.equal(created[0].volume, 0)

    ctrl.setVolume(0.35)
    assert.equal(created[0].volume, 0.35)
  })

  it('auto-mutes when another tab video plays and resumes when it stops', () => {
    const { factory, created } = makeFakeAudioFactory()
    const ctrl = createAmbientSoundController({
      createAudio: factory,
      resolveUrl: id => `sounds/${id}.wav`,
    })

    ctrl.play('white-noise', 0.5)
    assert.equal(created[0].muted, false)
    assert.equal(ctrl.isMuted(), false)

    ctrl.setVideoPlaying(true)
    assert.equal(created[0].muted, true)
    assert.equal(ctrl.isMuted(), true)

    ctrl.setVideoPlaying(false)
    assert.equal(created[0].muted, false)
    assert.equal(ctrl.isMuted(), false)

    // Starting a sound while video is already playing starts muted
    ctrl.stop()
    ctrl.setVideoPlaying(true)
    ctrl.play('rain', 0.8)
    assert.equal(created[1].muted, true)
    ctrl.setVideoPlaying(false)
    assert.equal(created[1].muted, false)
  })

  it('persists soundId and volume in canopy.focusSounds via newTabStore', () => {
    const prefsMap = new Map<string, unknown>()
    const store = createNewTabStore({
      prefs: {
        get: <T>(key: string) => prefsMap.get(key) as T | undefined,
        set: (key, value) => { prefsMap.set(key, value) },
      },
    })

    assert.deepEqual(store.getSounds(), { soundId: '', volume: 0.5 })
    store.setSounds({ soundId: 'rain', volume: 0.75 })
    assert.deepEqual(store.getSounds(), { soundId: 'rain', volume: 0.75 })
    assert.deepEqual(prefsMap.get(CANOPY_PREF_KEYS.focusSounds), { soundId: 'rain', volume: 0.75 })
  })

  it('starts sound on timer start and stops on pause, reset, and completion', () => {
    let nowMs = 1_000_000
    const prefsMap = new Map<string, unknown>()
    const store = createNewTabStore({
      prefs: {
        get: <T>(key: string) => prefsMap.get(key) as T | undefined,
        set: (key, value) => { prefsMap.set(key, value) },
      },
      now: () => nowMs,
    })
    const { factory } = makeFakeAudioFactory()
    const ctrl = createAmbientSoundController({
      createAudio: factory,
      resolveUrl: id => `sounds/${id}.wav`,
    })

    const sync = () => {
      const { running } = store.timerStatus()
      const { soundId, volume } = store.getSounds()
      syncAmbientSound(ctrl, { running, soundId, volume })
    }

    store.setSounds({ soundId: 'rain', volume: 0.6 })
    sync()
    assert.equal(ctrl.isPlaying(), false)

    // Start timer -> sound plays
    store.toggleTimer()
    sync()
    assert.equal(ctrl.isPlaying(), true)
    assert.equal(ctrl.getActiveSoundId(), 'rain')

    // Pause timer -> sound stops
    store.toggleTimer()
    sync()
    assert.equal(ctrl.isPlaying(), false)

    // Resume timer -> sound plays again
    store.toggleTimer()
    sync()
    assert.equal(ctrl.isPlaying(), true)

    // Reset timer -> sound stops
    store.resetTimer('focus25')
    sync()
    assert.equal(ctrl.isPlaying(), false)

    // Start and complete timer -> sound stops
    store.toggleTimer()
    sync()
    assert.equal(ctrl.isPlaying(), true)
    nowMs += FOCUS_DURATIONS.focus25
    store.tickTimer()
    sync()
    assert.equal(ctrl.isPlaying(), false)
  })

  it('tracks media playing across tabs and emits only on state transitions', () => {
    const events: boolean[] = []
    const tracker = createMediaTracker(playing => events.push(playing))

    assert.equal(tracker.isPlaying(), false)

    // Tab 1 starts video -> emits true
    tracker.setTabPlaying(1, true)
    assert.equal(tracker.isPlaying(), true)
    assert.deepEqual(events, [true])

    // Tab 2 also starts video -> still playing, no duplicate emit
    tracker.setTabPlaying(2, true)
    assert.equal(tracker.isPlaying(), true)
    assert.deepEqual(events, [true])

    // Tab 1 pauses -> Tab 2 still playing, stays true
    tracker.setTabPlaying(1, false)
    assert.equal(tracker.isPlaying(), true)
    assert.deepEqual(events, [true])

    // Tab 2 pauses -> no tabs playing, emits false
    tracker.setTabPlaying(2, false)
    assert.equal(tracker.isPlaying(), false)
    assert.deepEqual(events, [true, false])

    // Duplicate false is a no-op
    tracker.setTabPlaying(2, false)
    assert.deepEqual(events, [true, false])
  })
})
