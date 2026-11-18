import type { Question } from './types.ts'

/** Indexes of the correct answers (true/false: 0 = true, 1 = false). */
export function correctOf(q: Question): number[] {
  if (q.type === 'tf') return [q.correct ? 0 : 1]
  return q.answers.flatMap((a, i) => (a.correct ? [i] : []))
}

export const answerCount = (q: Question) => (q.type === 'tf' ? 2 : q.answers.length)
export const isMulti = (q: Question) => correctOf(q).length > 1

/** Right only if exactly the correct set was picked (order does not matter). */
export function isCorrect(q: Question, picked: number[]): boolean {
  const good = correctOf(q)
  return picked.length === good.length && good.every((i) => picked.includes(i))
}

export const STREAK_STEP = 100
export const STREAK_MAX = 500

/**
 * Points for one answer: 500 to 1000 depending on speed, times the question multiplier,
 * plus +100 per correct answer in a row after the first (capped at +500).
 */
export function scoreAnswer(q: Question, correct: boolean, elapsedMs: number, streak: number) {
  if (!correct) return { points: 0, streak: 0 }
  const t = Math.min(Math.max(elapsedMs / (q.time * 1000), 0), 1)
  const next = streak + 1
  if (q.points === 0) return { points: 0, streak: next }
  const base = Math.round(1000 * (1 - t / 2)) * q.points
  return { points: base + Math.min((next - 1) * STREAK_STEP, STREAK_MAX), streak: next }
}

/** Competition ranking: equal scores share a rank (1, 2, 2, 4). Ties keep the given order. */
export function rank<T extends { score: number }>(list: T[]): (T & { rank: number })[] {
  const sorted = [...list].sort((a, b) => b.score - a.score)
  let r = 0
  return sorted.map((p, i) => {
    if (i === 0 || sorted[i - 1].score !== p.score) r = i + 1
    return { ...p, rank: r }
  })
}
