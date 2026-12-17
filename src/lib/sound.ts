/**
 * Tiny 8-bit sound kit on WebAudio oscillators. Starts MUTED; the audio
 * context is only created once the player unmutes (a user gesture, so
 * iOS lets it play).
 */

type Listener = () => void
type WebkitWindow = Window & { webkitAudioContext?: typeof AudioContext }

let muted = true
let ctx: AudioContext | null = null
let noiseBuffer: AudioBuffer | null = null
const listeners = new Set<Listener>()

export function subscribeSound(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const isMuted = (): boolean => muted

export function setMuted(next: boolean): void {
  muted = next
  if (!next) audio()
  listeners.forEach((listener) => listener())
}

function audio(): AudioContext | null {
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as WebkitWindow).webkitAudioContext
    if (!Ctor) return null
    ctx = new Ctor()
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

interface ToneOptions {
  freq: number
  to?: number
  start?: number
  dur: number
  type?: OscillatorType
  vol?: number
}

function tone(ac: AudioContext, { freq, to, start = 0, dur, type = 'square', vol = 0.05 }: ToneOptions) {
  const t = ac.currentTime + start
  const osc = ac.createOscillator()
  const gain = ac.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t)
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur)
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.008)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  osc.connect(gain).connect(ac.destination)
  osc.start(t)
  osc.stop(t + dur + 0.03)
}

function noise(ac: AudioContext): AudioBuffer {
  if (!noiseBuffer) {
    noiseBuffer = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.3), ac.sampleRate)
    const data = noiseBuffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  return noiseBuffer
}

/** A short low-passed noise knock: levers, reels landing. */
function thud(ac: AudioContext, { cutoff, dur, vol }: { cutoff: number; dur: number; vol: number }) {
  const t = ac.currentTime
  const src = ac.createBufferSource()
  const filter = ac.createBiquadFilter()
  const gain = ac.createGain()
  src.buffer = noise(ac)
  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(cutoff, t)
  gain.gain.setValueAtTime(vol, t)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  src.connect(filter).connect(gain).connect(ac.destination)
  src.start(t)
  src.stop(t + dur + 0.02)
}

function whoosh(ac: AudioContext) {
  const t = ac.currentTime
  const src = ac.createBufferSource()
  const filter = ac.createBiquadFilter()
  const gain = ac.createGain()
  src.buffer = noise(ac)
  filter.type = 'bandpass'
  filter.Q.value = 1.4
  filter.frequency.setValueAtTime(2600, t)
  filter.frequency.exponentialRampToValueAtTime(320, t + 0.2)
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(0.16, t + 0.02)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22)
  src.connect(filter).connect(gain).connect(ac.destination)
  src.start(t)
  src.stop(t + 0.25)
}

function play(fn: (ac: AudioContext) => void) {
  if (muted) return
  const ac = audio()
  if (!ac) return
  try {
    fn(ac)
  } catch {
    // sound is a nice-to-have; never let it break the game
  }
}

const WIN_NOTES = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5]
const JACKPOT_NOTES = [783.99, 987.77, 1174.66, 1567.98, 1174.66, 1567.98, 1975.53]
const ARRIVE_NOTES = [783.99, 1046.5, 1318.51]

export const sfx = {
  blip: () => play((ac) => tone(ac, { freq: 880, dur: 0.06 })),
  start: () =>
    play((ac) => [523.25, 783.99, 1046.5].forEach((freq, i) => tone(ac, { freq, start: i * 0.07, dur: 0.1 }))),
  error: () =>
    play((ac) => {
      tone(ac, { freq: 233, dur: 0.12 })
      tone(ac, { freq: 175, start: 0.14, dur: 0.24 })
    }),
  dodge: () =>
    play((ac) => {
      whoosh(ac)
      tone(ac, { freq: 1400, to: 260, dur: 0.14, type: 'triangle', vol: 0.05 })
    }),
  win: () =>
    play((ac) => {
      WIN_NOTES.forEach((freq, i) => tone(ac, { freq, start: i * 0.09, dur: 0.12 }))
      tone(ac, { freq: 1318.5, start: WIN_NOTES.length * 0.09, dur: 0.5, vol: 0.06 })
      tone(ac, { freq: 659.25, start: WIN_NOTES.length * 0.09, dur: 0.5, type: 'triangle', vol: 0.06 })
    }),
  /** slot lever slammed down */
  clunk: () =>
    play((ac) => {
      thud(ac, { cutoff: 700, dur: 0.16, vol: 0.32 })
      tone(ac, { freq: 140, to: 55, dur: 0.18, vol: 0.07 })
    }),
  /** one symbol passing the payline; `reel` shifts the pitch a little */
  tick: (reel = 0) => play((ac) => tone(ac, { freq: 1500 + reel * 220, dur: 0.02, vol: 0.022 })),
  /** a reel landing */
  reelStop: () =>
    play((ac) => {
      thud(ac, { cutoff: 520, dur: 0.09, vol: 0.22 })
      tone(ac, { freq: 240, to: 120, dur: 0.08, vol: 0.05 })
    }),
  /** STOP pressed: nope */
  nope: () =>
    play((ac) => {
      tone(ac, { freq: 392, dur: 0.07 })
      tone(ac, { freq: 262, start: 0.08, dur: 0.14 })
    }),
  jackpot: () =>
    play((ac) => {
      JACKPOT_NOTES.forEach((freq, i) => tone(ac, { freq, start: i * 0.075, dur: 0.1 }))
      const end = JACKPOT_NOTES.length * 0.075
      tone(ac, { freq: 2093, start: end, dur: 0.08, type: 'triangle', vol: 0.05 })
      tone(ac, { freq: 2637, start: end + 0.08, dur: 0.4, type: 'triangle', vol: 0.05 })
      tone(ac, { freq: 783.99, start: end, dur: 0.5, vol: 0.05 })
    }),
  /** one putt of the little car's engine (repeats while it drives) */
  putt: () =>
    play((ac) => {
      thud(ac, { cutoff: 380, dur: 0.07, vol: 0.14 })
      tone(ac, { freq: 98, to: 70, dur: 0.07, vol: 0.035 })
    }),
  /** a soft key tick while she writes */
  key: () => play((ac) => tone(ac, { freq: 1900, dur: 0.018, vol: 0.014 })),
  /** paper folding / the envelope flap shutting */
  fold: () =>
    play((ac) => {
      whoosh(ac)
      tone(ac, { freq: 520, to: 300, dur: 0.12, type: 'triangle', vol: 0.03 })
    }),
  /** the wax seal pressed on */
  stamp: () =>
    play((ac) => {
      thud(ac, { cutoff: 600, dur: 0.18, vol: 0.34 })
      tone(ac, { freq: 160, to: 70, dur: 0.16, vol: 0.06 })
    }),
  /** the padlock clicking shut */
  lock: () =>
    play((ac) => {
      tone(ac, { freq: 2200, dur: 0.02, vol: 0.04 })
      tone(ac, { freq: 1600, start: 0.06, dur: 0.03, vol: 0.04 })
    }),
  /** the car pulls up at a stop */
  arrive: () =>
    play((ac) => {
      ARRIVE_NOTES.forEach((freq, i) => tone(ac, { freq, start: i * 0.07, dur: 0.1, type: 'triangle', vol: 0.07 }))
      tone(ac, { freq: 1567.98, start: ARRIVE_NOTES.length * 0.07, dur: 0.32, vol: 0.04 })
    }),
}
