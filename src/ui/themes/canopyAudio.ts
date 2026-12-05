export type CanopyWeather = 'clear' | 'rain' | 'fog' | 'starlight'

class CanopyAmbientEngine {
  private ctx: AudioContext | null = null
  private gain: GainNode | null = null
  private filter: BiquadFilterNode | null = null
  private source: AudioBufferSourceNode | null = null

  start(weather: CanopyWeather): void {
    if (typeof window === 'undefined' || !window.AudioContext) return
    if (!this.ctx) {
      this.ctx = new window.AudioContext()
      const bufferSize = this.ctx.sampleRate * 3
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate)
      const data = buffer.getChannelData(0)
      let lastOut = 0
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1
        data[i] = (lastOut + 0.02 * white) / 1.02
        lastOut = data[i]
        data[i] *= 2.4
      }
      const source = this.ctx.createBufferSource()
      source.buffer = buffer
      source.loop = true

      const filter = this.ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = this.cutoff(weather)

      const gain = this.ctx.createGain()
      gain.gain.value = 0.0001

      source.connect(filter)
      filter.connect(gain)
      gain.connect(this.ctx.destination)
      source.start()

      this.source = source
      this.filter = filter
      this.gain = gain
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume()
    this.filter?.frequency.setTargetAtTime(this.cutoff(weather), this.ctx.currentTime, 0.35)
    this.gain?.gain.setTargetAtTime(0.08, this.ctx.currentTime, 0.4)
  }

  updateWeather(weather: CanopyWeather): void {
    if (!this.ctx || !this.filter) return
    this.filter.frequency.setTargetAtTime(this.cutoff(weather), this.ctx.currentTime, 0.4)
  }

  stop(): void {
    if (!this.ctx || !this.gain) return
    this.gain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.25)
  }

  playChime(): void {
    if (typeof window === 'undefined' || !window.AudioContext) return
    const ctx = this.ctx ?? new window.AudioContext()
    if (!this.ctx) this.ctx = ctx
    if (ctx.state === 'suspended') void ctx.resume()
    const now = ctx.currentTime
    ;[523.25, 659.25].forEach((freq, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now + idx * 0.14)
      gain.gain.setValueAtTime(0.0001, now + idx * 0.14)
      gain.gain.exponentialRampToValueAtTime(0.07, now + idx * 0.14 + 0.04)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 1.1)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + idx * 0.14)
      osc.stop(now + idx * 0.14 + 1.15)
    })
  }

  dispose(): void {
    try { this.source?.stop() } catch { /* ignore */ }
    void this.ctx?.close()
    this.source = null
    this.filter = null
    this.gain = null
    this.ctx = null
  }

  private cutoff(weather: CanopyWeather): number {
    switch (weather) {
      case 'rain': return 950
      case 'fog': return 420
      case 'clear': return 600
      case 'starlight': return 320
    }
  }
}

export const canopyAudio = new CanopyAmbientEngine()
