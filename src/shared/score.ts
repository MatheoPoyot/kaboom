import type { Answer, Question } from './types.ts'

/** Indexes of the correct answers of a choice or true/false question (0 = true, 1 = false); none otherwise. */
export function correctOf(q: Question): number[] {
  if (q.type === 'tf') return [q.correct ? 0 : 1]
  if (q.type === 'choice') return q.answers.flatMap((a, i) => (a.correct ? [i] : []))
  return []
}

/** How many tiles/items a phone shows for the question (0 when it shows a text field or a slider). */
export function answerCount(q: Question) {
  if (q.type === 'tf') return 2
  if (q.type === 'choice') return q.answers.length
  if (q.type === 'poll') return q.options.length
  if (q.type === 'order') return q.items.length
  return 0
}
export const isMulti = (q: Question) => correctOf(q).length > 1
/** Polls and word clouds have no right answer: no points, the streak is left alone. */
export const isGraded = (q: Question) => q.type !== 'poll' && q.type !== 'cloud'

/** Right only if exactly the correct set was picked (order does not matter). */
export function isCorrect(q: Question, picked: number[]): boolean {
  const good = correctOf(q)
  return picked.length === good.length && good.every((i) => picked.includes(i))
}

/** Lowercase, no accents or punctuation, no leading article: "L’Etna !" and "etna" compare equal. */
export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/^(le|la|les|l|un|une|des|the|a|an) (?=\S)/, '')
}

function levenshtein(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = row
  }
  return prev[b.length]
}

/** A typed answer matches an accepted one: same normalized text, or one typo in a word of 5+ letters (never in numbers). */
export function matches(guess: string, accepted: string): boolean {
  const a = normalize(accepted)
  const g = normalize(guess)
  if (!a || !g) return false
  return a === g || (a.length >= 5 && !/\d/.test(a) && Math.abs(a.length - g.length) <= 1 && levenshtein(a, g) <= 1)
}

export const STREAK_STEP = 100
export const STREAK_MAX = 500

export type Grade = { graded: boolean; correct: boolean; points: number; streak: number; right?: number; of?: number }

/**
 * Points for one answer: 500 to 1000 depending on speed, times the question multiplier and how right it is
 * (slider: closer = more; order: share of well-placed items), plus +100 per fully right answer in a row after
 * the first (capped at +500). `a` for an order question lists the items' original indexes in the player's order.
 */
export function grade(q: Question, a: Answer | undefined, elapsedMs: number, streak: number): Grade {
  if (!isGraded(q)) return { graded: false, correct: false, points: 0, streak }
  let k = 0 // how right, 0 to 1
  let extra: Pick<Grade, 'right' | 'of'> = {}
  if (a !== undefined) {
    if (q.type === 'choice' || q.type === 'tf') k = Array.isArray(a) && isCorrect(q, a) ? 1 : 0
    else if (q.type === 'type') k = typeof a === 'string' && q.accepted.some((x) => matches(a, x)) ? 1 : 0
    else if (q.type === 'slider' && typeof a === 'number') {
      const d = Math.abs(a - q.answer)
      k = d > q.tolerance ? 0 : q.tolerance ? 1 - d / q.tolerance / 2 : 1
    } else if (q.type === 'order' && Array.isArray(a)) {
      const right = a.filter((item, pos) => item === pos).length
      extra = { right, of: q.items.length }
      k = right / q.items.length
    }
  }
  const correct = k === 1 || (q.type === 'slider' && k > 0)
  const next = correct ? streak + 1 : 0
  if (!k || q.points === 0) return { graded: true, correct, points: 0, streak: next, ...extra }
  const t = Math.min(Math.max(elapsedMs / (q.time * 1000), 0), 1)
  const speed = Math.round(1000 * (1 - t / 2)) * q.points
  const bonus = correct ? Math.min((next - 1) * STREAK_STEP, STREAK_MAX) : 0
  return { graded: true, correct, points: Math.round(speed * k) + bonus, streak: next, ...extra }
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
