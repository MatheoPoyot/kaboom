import { useSyncExternalStore } from 'react'
import { load, store } from './store'

// Everything is synthesised with Web Audio: no audio file to download, and the tunes are ours.
let ctx: AudioContext | null = null
let master: GainNode | null = null
let muted = load<boolean>('kaboom:mute', false)
const subs = new Set<() => void>()
const VOLUME = 0.8

/** Browsers only allow sound after a tap or a key: create/resume the context on any of them. */
function audio(): AudioContext | null {
  try {
    if (!ctx) {
      ctx = new AudioContext()
      master = ctx.createGain()
      master.gain.value = muted ? 0 : VOLUME
      master.connect(ctx.destination)
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    return ctx
  } catch {
    return null
  }
}
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', () => audio(), { passive: true })
  document.addEventListener('keydown', () => audio())
}

export function setMuted(v: boolean) {
  muted = v
  store('kaboom:mute', v)
  if (ctx && master) master.gain.setTargetAtTime(v ? 0 : VOLUME, ctx.currentTime, 0.05)
  subs.forEach((f) => f())
}
export const useMuted = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => muted)

const midi = (n: number) => 440 * 2 ** ((n - 69) / 12)

function tone(freq: number, at: number, dur: number, o: { type?: OscillatorType; vol?: number; slide?: number; out?: AudioNode } = {}) {
  const c = ctx!
  const osc = c.createOscillator()
  const g = c.createGain()
  osc.type = o.type ?? 'square'
  osc.frequency.setValueAtTime(freq, at)
  if (o.slide) osc.frequency.exponentialRampToValueAtTime(o.slide, at + dur)
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(o.vol ?? 0.1, at + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  osc.connect(g).connect(o.out ?? master!)
  osc.start(at)
  osc.stop(at + dur + 0.02)
}

let noiseBuf: AudioBuffer | null = null
function noise(at: number, dur: number, vol: number, freq = 7000, out: AudioNode = master!) {
  const c = ctx!
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate)
    const d = noiseBuf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  const src = c.createBufferSource()
  const f = c.createBiquadFilter()
  const g = c.createGain()
  src.buffer = noiseBuf
  f.type = 'highpass'
  f.frequency.value = freq
  g.gain.setValueAtTime(vol, at)
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  src.connect(f).connect(g).connect(out)
  src.start(at)
  src.stop(at + dur + 0.02)
}

/** Runs `fn` with the audio clock, unless muted or unavailable. */
const play = (fn: (t: number) => void) => {
  const c = audio()
  if (c && !muted) fn(c.currentTime + 0.01)
}

export const sfx = {
  tick: (urgent: boolean) => play((t) => tone(urgent ? 1500 : 1100, t, 0.05, { vol: 0.05 })),
  /** a player arrives in the lobby */
  pop: () => play((t) => tone(520, t, 0.14, { type: 'sine', vol: 0.25, slide: 1040 })),
  /** answers open */
  go: () => play((t) => [60, 67, 72].forEach((n, i) => tone(midi(n), t + i * 0.06, 0.16, { type: 'triangle', vol: 0.2 }))),
  good: () => play((t) => [72, 76, 79, 84].forEach((n, i) => tone(midi(n), t + i * 0.07, 0.2, { type: 'triangle', vol: 0.2 }))),
  bad: () => play((t) => tone(220, t, 0.4, { type: 'sawtooth', vol: 0.07, slide: 98 })),
  /** the reveal: a whoosh then a bright hit */
  reveal: () =>
    play((t) => {
      noise(t, 0.35, 0.25, 2500)
      tone(midi(79), t + 0.12, 0.5, { type: 'triangle', vol: 0.18 })
      tone(midi(84), t + 0.12, 0.5, { type: 'sine', vol: 0.12 })
    }),
  drumroll: (seconds: number) =>
    play((t) => {
      for (let i = 0; i < seconds * 22; i++) noise(t + i / 22, 0.06, 0.05 + (0.25 * i) / (seconds * 22), 1800)
    }),
  fanfare: () =>
    play((t) => {
      ;[67, 72, 76, 79].forEach((n, i) => tone(midi(n), t + i * 0.12, 0.22, { type: 'square', vol: 0.08 }))
      ;[72, 76, 79, 84].forEach((n) => tone(midi(n), t + 0.5, 1.1, { type: 'triangle', vol: 0.12 }))
      noise(t + 0.5, 0.8, 0.2, 5000)
    }),
}

// ---------- Music: a tiny 16th-note sequencer ----------

type Track = { bpm: number; lead: (number | null)[]; bass: (number | null)[]; hat: number; kick: number }
const _ = null
const TRACKS: Record<'lobby' | 'think', Track> = {
  // Bouncy I–vi–IV–V in C, oom-pah bass.
  lobby: {
    bpm: 112,
    lead: [72, _, 76, _, 79, _, 76, _, 74, _, 72, _, 69, _, _, _, 72, _, 76, _, 79, _, 81, _, 79, _, 76, _, 74, _, 76, _],
    bass: [48, _, _, _, 60, _, 55, _, 45, _, _, _, 57, _, 52, _, 41, _, _, _, 53, _, 48, _, 43, _, _, _, 55, _, 50, _],
    hat: 4,
    kick: 4,
  },
  // Tense A minor ostinato while players think.
  think: {
    bpm: 132,
    lead: [69, _, _, 72, _, _, 76, _, _, _, 72, _, 69, _, _, _],
    bass: [45, _, 52, _, 45, _, 52, _, 44, _, 52, _, 44, _, 52, _],
    hat: 2,
    kick: 8,
  },
}

let seq: { name: keyof typeof TRACKS; step: number; at: number; timer: ReturnType<typeof setInterval>; out: GainNode } | null = null

export function playMusic(name: keyof typeof TRACKS) {
  if (seq?.name === name) return
  stopMusic()
  const c = audio()
  if (!c || !master) return
  const out = c.createGain()
  out.gain.value = 0.32
  out.connect(master)
  const s = { name, step: 0, at: c.currentTime + 0.05, out, timer: setInterval(() => schedule(s), 25) }
  seq = s
}

function schedule(s: NonNullable<typeof seq>) {
  const c = ctx!
  const tr = TRACKS[s.name]
  const len = 60 / tr.bpm / 4
  while (s.at < c.currentTime + 0.12) {
    const i = s.step % tr.lead.length
    const lead = tr.lead[i]
    const bass = tr.bass[s.step % tr.bass.length]
    if (lead) tone(midi(lead), s.at, len * 1.8, { type: 'square', vol: 0.05, out: s.out })
    if (bass) tone(midi(bass), s.at, len * 1.6, { type: 'triangle', vol: 0.22, out: s.out })
    if (s.step % tr.hat === tr.hat / 2) noise(s.at, 0.04, 0.12, 8000, s.out)
    if (s.step % tr.kick === 0) tone(110, s.at, 0.12, { type: 'sine', vol: 0.5, slide: 40, out: s.out })
    s.at += len
    s.step++
  }
}

export function stopMusic() {
  if (!seq || !ctx) return
  clearInterval(seq.timer)
  const out = seq.out
  out.gain.setTargetAtTime(0, ctx.currentTime, 0.08)
  setTimeout(() => out.disconnect(), 400)
  seq = null
}
