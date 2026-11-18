import { create } from 'canvas-confetti'

// No web worker: the CSP refuses blob: workers, and a few hundred particles do not need one.
const confetti = create(undefined, { resize: true, useWorker: false })
const COLORS = ['#ff6b6b', '#ffd23f', '#3dd6c6', '#b69cff', '#4ade80', '#ff8fc7']
const base = { colors: COLORS, disableForReducedMotion: true, zIndex: 60 }

/** Big burst from the bottom corners (podium, winner). */
export function boom() {
  void confetti({ ...base, particleCount: 120, spread: 70, angle: 60, origin: { x: 0, y: 0.9 }, startVelocity: 60 })
  void confetti({ ...base, particleCount: 120, spread: 70, angle: 120, origin: { x: 1, y: 0.9 }, startVelocity: 60 })
}

/** Small pop from the middle (correct answer, streak). */
export function pop() {
  void confetti({ ...base, particleCount: 60, spread: 80, origin: { y: 0.6 }, scalar: 0.9 })
}
