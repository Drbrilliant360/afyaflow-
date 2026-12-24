/**
 * Background music and cue sounds, made in the browser with the Web Audio API. There are no audio
 * files: a slow pad, a soft pulse and a few bell notes are generated as the session plays.
 * Nobody chose these notes by ear on a device; treat the sound as a first draft.
 */
export type Mood = 'warm' | 'main' | 'cool'

interface MoodSpec { bpm: number; chords: number[][]; pulse: number[]; bells: number; cutoff: number }
// Notes are semitones above D3. Each mood loops four slow chords in D major.
const MOODS: Record<Mood, MoodSpec> = {
  warm: { bpm: 66, chords: [[0, 7, 11, 16], [5, 9, 12, 16], [-3, 7, 9, 14], [-5, 4, 7, 12]], pulse: [0, 2], bells: 0.3, cutoff: 1500 },
  main: { bpm: 80, chords: [[0, 7, 12, 16], [-5, 7, 11, 14], [-3, 5, 9, 12], [5, 9, 14, 16]], pulse: [0, 1, 2, 3], bells: 0.45, cutoff: 2100 },
  cool: { bpm: 56, chords: [[5, 12, 16, 19], [0, 7, 11, 16], [2, 9, 12, 17], [0, 7, 11, 14]], pulse: [], bells: 0.22, cutoff: 1100 },
}
const BELLS = [24, 26, 28, 31, 33, 36]
const D3 = 146.83
const hz = (semitones: number) => D3 * 2 ** (semitones / 12)
/** A small repeatable random number, so the same bar always sounds the same. */
const chance = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) }

interface Bus { music: GainNode; duck: GainNode; cue: GainNode; master: GainNode }
function bus(ctx: BaseAudioContext): Bus {
  const music = ctx.createGain(), duck = ctx.createGain(), cue = ctx.createGain(), master = ctx.createGain(), limit = ctx.createDynamicsCompressor()
  // A limiter last in the chain: whatever the notes add up to, the output cannot clip.
  limit.threshold.value = -9; limit.knee.value = 6; limit.ratio.value = 12; limit.attack.value = 0.003; limit.release.value = 0.25
  music.connect(duck).connect(master); cue.connect(master); master.connect(limit).connect(ctx.destination)
  return { music, duck, cue, master }
}
function tone(ctx: BaseAudioContext, out: AudioNode, type: OscillatorType, freq: number, at: number, attack: number, hold: number, release: number, level: number) {
  const o = ctx.createOscillator(), g = ctx.createGain()
  o.type = type; o.frequency.value = freq
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(level, at + attack)
  g.gain.setValueAtTime(level, at + attack + hold); g.gain.linearRampToValueAtTime(0, at + attack + hold + release)
  o.connect(g).connect(out); o.start(at); o.stop(at + attack + hold + release + 0.05)
}
/** One bar of music starting at `at`. Chords overlap as they fade, which is also how moods cross-fade. */
function bar(ctx: BaseAudioContext, out: AudioNode, mood: Mood, index: number, at: number, beat: number) {
  const m = MOODS[mood], chord = m.chords[index % m.chords.length], length = beat * 4
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'; filter.frequency.value = m.cutoff; filter.Q.value = 0.4
  filter.connect(out)
  for (const n of chord) {
    tone(ctx, filter, 'triangle', hz(n), at, 1.1, length - 1.1, 2.2, 0.034)
    tone(ctx, filter, 'sine', hz(n) * 1.004, at, 1.4, length - 1.4, 2.2, 0.026)
  }
  for (const b of m.pulse) tone(ctx, filter, 'sine', hz(chord[0] + (chord[0] < 0 ? 12 : 0)), at + b * beat, 0.012, 0.03, 0.42, b === 0 ? 0.085 : 0.05)
  for (let slot = 0; slot < 4; slot++) {
    const r = chance(index * 4 + slot)
    if (r > m.bells) continue
    const note = BELLS[Math.floor(chance(index * 4 + slot + 0.5) * BELLS.length)]
    tone(ctx, out, 'sine', hz(note), at + (slot + 0.5) * beat, 0.015, 0.02, 1.5, 0.03)
  }
}
const ramp = (g: AudioParam, ctx: BaseAudioContext, to: number, seconds: number) => {
  const now = ctx.currentTime
  g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(to, now + seconds)
}

const FADE_IN = 0.7, FADE_OUT = 0.45, DUCK = 0.25
type Ctor = typeof AudioContext
const AudioCtor = (): Ctor | undefined => (typeof window === 'undefined' ? undefined : window.AudioContext ?? (window as unknown as { webkitAudioContext?: Ctor }).webkitAudioContext)

export class Music {
  private ctx: AudioContext | null = null
  private bus: Bus | null = null
  private timer = 0
  private nextBar = 0
  private index = 0
  private mood: Mood = 'warm'
  private tempo = 1
  private volume = 0.35
  private enabled = true
  private muted = false
  private live = false
  private paused = false

  /** Call from a tap or key press, so the browser allows sound later. Safe to call twice. */
  unlock() {
    const C = AudioCtor()
    if (!C) return
    if (!this.ctx) {
      try { this.ctx = new C(); this.bus = bus(this.ctx); this.bus.master.gain.value = 0 } catch { this.ctx = null; return }
      // Opened for a session that then never started: close it again rather than leave it idle.
      window.setTimeout(() => { if (!this.live) this.stop() }, 8000)
    }
    if (this.ctx.state === 'suspended' && !this.paused) void this.ctx.resume().catch(() => {})
  }
  /** Starts the bed, fading in. If the browser still wants a gesture, the next tap or key starts it. */
  start(opts: { mood: Mood; volume: number; enabled: boolean }) {
    this.mood = opts.mood; this.volume = opts.volume; this.enabled = opts.enabled
    this.paused = false; this.muted = false
    this.unlock()
    if (!this.ctx || !this.bus || this.live) return
    this.live = true
    this.nextBar = this.ctx.currentTime + 0.15; this.index = 0
    this.timer = window.setInterval(this.schedule, 200)
    this.schedule()
    ramp(this.bus.master.gain, this.ctx, this.level(), FADE_IN)
    if (this.ctx.state !== 'running') { addEventListener('pointerdown', this.gesture, true); addEventListener('keydown', this.gesture, true) }
  }
  pause() {
    this.paused = true
    const ctx = this.ctx
    if (!ctx || !this.bus) return
    ramp(this.bus.master.gain, ctx, 0, FADE_OUT)
    window.setTimeout(() => { if (this.paused && this.ctx === ctx && ctx.state === 'running') void ctx.suspend() }, FADE_OUT * 1000 + 40)
  }
  resume() {
    this.paused = false
    const ctx = this.ctx, b = this.bus
    if (!ctx || !b) return
    void ctx.resume().then(() => { if (!this.paused && this.ctx === ctx) ramp(b.master.gain, ctx, this.level(), FADE_IN) }).catch(() => {})
  }
  /** Fades out and closes the audio device. With `chime`, a soft finishing chime plays first. */
  stop(chime = false) {
    const ctx = this.ctx, b = this.bus
    window.clearInterval(this.timer)
    removeEventListener('pointerdown', this.gesture, true); removeEventListener('keydown', this.gesture, true)
    this.ctx = null; this.bus = null; this.live = false; this.paused = false
    if (!ctx || !b) return
    const ring = chime && this.enabled && !this.muted && ctx.state === 'running'
    ramp(b.music.gain, ctx, 0, FADE_OUT)
    if (ring) this.ring(ctx, b)
    else ramp(b.master.gain, ctx, 0, FADE_OUT)
    window.setTimeout(() => void ctx.close().catch(() => {}), ring ? 2200 : FADE_OUT * 1000 + 60)
  }
  setVolume(v: number) { this.volume = Math.max(0, Math.min(1, v)); this.apply() }
  setEnabled(on: boolean) { this.enabled = on; this.apply() }
  /** Silences everything for now without changing the saved setting. */
  setMuted(on: boolean) { this.muted = on; this.apply() }
  setMood(mood: Mood) { this.mood = mood }
  /** Follows the pace of the movement loosely: 1 is normal. */
  setTempo(t: number) { this.tempo = 0.8 + 0.2 * Math.max(0.5, Math.min(1.2, t)) }
  /** Lowers the music under a spoken instruction and brings it back after. */
  duck(on: boolean) { if (this.ctx && this.bus) ramp(this.bus.duck.gain, this.ctx, on ? DUCK : 1, on ? 0.25 : 0.6) }
  /** A soft tick for a change of step. */
  tick() {
    if (!this.ctx || !this.bus || this.ctx.state !== 'running') return
    tone(this.ctx, this.bus.cue, 'sine', 880, this.ctx.currentTime + 0.01, 0.005, 0.02, 0.12, 0.09)
  }
  /** What the engine is doing, for automated checks. */
  debug() {
    return { context: this.ctx, state: this.ctx?.state ?? 'none', master: this.bus?.master.gain.value ?? 0, duck: this.bus?.duck.gain.value ?? 1, target: this.level(), mood: this.mood, live: this.live, paused: this.paused }
  }

  private level() { return this.enabled && !this.muted ? this.volume * 0.9 : 0 }
  private apply() { if (this.ctx && this.bus && !this.paused) ramp(this.bus.master.gain, this.ctx, this.level(), 0.2) }
  private gesture = () => {
    removeEventListener('pointerdown', this.gesture, true); removeEventListener('keydown', this.gesture, true)
    if (this.ctx && !this.paused) void this.ctx.resume().then(() => { if (this.ctx && this.bus && !this.paused) ramp(this.bus.master.gain, this.ctx, this.level(), FADE_IN) }).catch(() => {})
  }
  private ring(ctx: AudioContext, b: Bus) {
    const at = ctx.currentTime + 0.25
    tone(ctx, b.cue, 'sine', hz(24), at, 0.01, 0.05, 1.4, 0.1)
    tone(ctx, b.cue, 'sine', hz(31), at + 0.16, 0.01, 0.05, 1.5, 0.08)
  }
  private schedule = () => {
    const ctx = this.ctx, b = this.bus
    if (!ctx || !b) return
    // After a long pause in a background tab, pick up from now instead of playing the backlog.
    if (this.nextBar < ctx.currentTime - 0.5) this.nextBar = ctx.currentTime + 0.1
    while (this.nextBar < ctx.currentTime + 1.2) {
      const beat = 60 / (MOODS[this.mood].bpm * this.tempo)
      bar(ctx, b.music, this.mood, this.index++, this.nextBar, beat)
      this.nextBar += beat * 4
    }
  }
}

/** The one player for the active session. Nothing else in the app makes sound with it. */
export const music = new Music()

/** A few seconds of the bed, for the Settings preview. Returns a function that stops it early. */
export function previewMusic(volume: number, seconds = 6): () => void {
  const m = new Music()
  m.start({ mood: 'warm', volume, enabled: true })
  const id = window.setTimeout(() => m.stop(), seconds * 1000)
  return () => { window.clearTimeout(id); m.stop() }
}

/** Renders the same graph without playing it and measures the result. For automated checks. */
export async function renderMusic(seconds: number, mood: Mood, volume = 1) {
  const rate = 44100
  const ctx = new OfflineAudioContext(1, Math.ceil(rate * seconds), rate)
  const b = bus(ctx)
  b.master.gain.value = volume * 0.9
  const beat = 60 / MOODS[mood].bpm
  for (let i = 0, at = 0.05; at < seconds; i++, at += beat * 4) bar(ctx, b.music, mood, i, at, beat)
  const data = (await ctx.startRendering()).getChannelData(0)
  let peak = 0, sum = 0, squares = 0
  for (const v of data) { const a = Math.abs(v); if (a > peak) peak = a; sum += v; squares += v * v }
  return { seconds, mood, peak, rms: Math.sqrt(squares / data.length), dc: sum / data.length }
}
