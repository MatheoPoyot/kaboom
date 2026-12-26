import type { Lang, Mult, Question, QuestionType, Quiz } from './types.ts'

export const QUIZ_LIMITS = { title: 100, description: 300, question: 200, answer: 80, questions: 100, answers: 4, accepted: 5, items: 6, unit: 12 } as const
export const TYPES: QuestionType[] = ['choice', 'tf', 'type', 'slider', 'order', 'poll', 'cloud']

/** Library metadata: who can find the quiz, and how to file it. */
export const VISIBILITIES = ['private', 'link', 'public'] as const
export const SUBJECTS = ['general', 'history', 'science', 'math', 'languages', 'literature', 'arts', 'nature', 'cinema', 'sport', 'tech', 'business', 'fun'] as const
export const LEVELS = ['all', 'primary', 'middle', 'high', 'adult'] as const
export type Visibility = (typeof VISIBILITIES)[number]
export type Subject = (typeof SUBJECTS)[number]
export type Level = (typeof LEVELS)[number]
export type Meta = { visibility: Visibility; subject: Subject; level: Level }
export type Draft = Omit<Quiz, 'id'> & Meta
const oneOf = <T extends string>(list: readonly T[], x: unknown, fallback: T): T => (list.includes(x as T) ? (x as T) : fallback)
export const TIMES = [5, 10, 20, 30, 45, 60, 90, 120] as const
export const DEFAULT_TIME = 20

/** Plain text: no control characters (the NUL byte would break PostgreSQL), trimmed to `max`. */
export const text = (x: unknown, max: number) =>
  typeof x === 'string' ? [...x.replace(/[\0-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '')].slice(0, max).join('') : ''

/** Id of an uploaded picture (random, base64url). */
export const IMAGE_ID = /^[\w-]{11}$/

const image = (x: unknown) => (typeof x === 'string' && IMAGE_ID.test(x) ? { image: x } : {})

const time = (x: unknown) => (TIMES.includes(x as (typeof TIMES)[number]) ? (x as number) : DEFAULT_TIME)
const mult = (x: unknown): Mult => (x === 0 || x === 2 ? x : 1)
const obj = (x: unknown) => (typeof x === 'object' && x !== null && !Array.isArray(x) ? (x as Record<string, unknown>) : {})

/** A whole number within ±1e9, or the fallback. */
const int = (x: unknown, fallback: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(-1e9, Math.min(1e9, Math.round(x))) : fallback)
/** Up to `max` short texts, padded with empty ones up to `min`. */
function texts(x: unknown, min: number, max: number) {
  const out = (Array.isArray(x) ? x : []).slice(0, max).map((t) => text(t, QUIZ_LIMITS.answer))
  while (out.length < min) out.push('')
  return out
}

/** An empty question of this type, ready to fill in. */
export const newQuestion = (type: QuestionType = 'choice'): Question => cleanQuestion({ type, answers: ['', '', '', ''], options: ['', ''], items: ['', '', ''] })
export const newChoice = () => newQuestion('choice')
export const newTrueFalse = () => newQuestion('tf')

export function cleanQuestion(x: unknown): Question {
  const q = obj(x)
  const base = { text: text(q.text, QUIZ_LIMITS.question), time: time(q.time), points: mult(q.points), ...image(q.image) }
  switch (q.type) {
    case 'tf':
      return { type: 'tf', ...base, correct: q.correct !== false }
    case 'type':
      return { type: 'type', ...base, accepted: texts(q.accepted, 1, QUIZ_LIMITS.accepted) }
    case 'slider': {
      const min = int(q.min, 0)
      return { type: 'slider', ...base, min, max: int(q.max, 100), answer: int(q.answer, min), tolerance: Math.max(0, int(q.tolerance, 0)), unit: text(q.unit, QUIZ_LIMITS.unit) }
    }
    case 'order':
      return { type: 'order', ...base, items: texts(q.items, 3, QUIZ_LIMITS.items) }
    case 'poll':
      return { type: 'poll', ...base, points: 0, options: texts(q.options, 2, QUIZ_LIMITS.answers) }
    case 'cloud':
      return { type: 'cloud', ...base, points: 0 }
  }
  const answers = (Array.isArray(q.answers) ? q.answers : []).slice(0, QUIZ_LIMITS.answers).map((a) => {
    const o = obj(a)
    return { text: text(typeof a === 'string' ? a : o.text, QUIZ_LIMITS.answer), correct: o.correct === true, ...image(o.image) }
  })
  while (answers.length < 2) answers.push({ text: '', correct: false })
  return { type: 'choice', ...base, answers }
}

/**
 * What the editor sends, made safe to store: right types, bounded lengths, unknown fields dropped.
 * A draft may still be incomplete (empty texts, no correct answer): see `problems`.
 */
export function cleanQuiz(x: unknown): Draft {
  const q = obj(x)
  const questions = (Array.isArray(q.questions) ? q.questions : []).slice(0, QUIZ_LIMITS.questions).map(cleanQuestion)
  return {
    title: text(q.title, QUIZ_LIMITS.title),
    description: text(q.description, QUIZ_LIMITS.description),
    lang: (q.lang === 'en' ? 'en' : 'fr') as Lang,
    questions: questions.length ? questions : [newChoice()],
    visibility: oneOf(VISIBILITIES, q.visibility, 'private'),
    subject: oneOf(SUBJECTS, q.subject, 'general'),
    level: oneOf(LEVELS, q.level, 'all'),
  }
}

export type Problem = { q?: number; a?: number; key: 'noTitle' | 'noText' | 'noAnswerText' | 'noCorrect' | 'noAccepted' | 'badRange' | 'answerOutOfRange' }

/** Everything that stops a quiz from being played, pointed at the question/answer to fix. Empty = playable. */
export function problems(quiz: Omit<Quiz, 'id'>): Problem[] {
  const out: Problem[] = []
  if (!quiz.title.trim()) out.push({ key: 'noTitle' })
  quiz.questions.forEach((x, q) => {
    if (!x.text.trim()) out.push({ q, key: 'noText' })
    const empty = (list: string[]) => list.forEach((t, a) => !t.trim() && out.push({ q, a, key: 'noAnswerText' }))
    if (x.type === 'choice') {
      empty(x.answers.map((a) => a.text || (a.image ?? '')))
      if (!x.answers.some((a) => a.correct)) out.push({ q, key: 'noCorrect' })
    }
    if (x.type === 'poll') empty(x.options)
    if (x.type === 'order') empty(x.items)
    if (x.type === 'type' && !x.accepted.some((a) => a.trim())) out.push({ q, key: 'noAccepted' })
    if (x.type === 'slider') {
      if (x.min >= x.max) out.push({ q, key: 'badRange' })
      else if (x.answer < x.min || x.answer > x.max) out.push({ q, key: 'answerOutOfRange' })
    }
  })
  return out
}
