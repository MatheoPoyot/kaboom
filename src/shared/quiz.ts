import type { ChoiceQ, Lang, Mult, Question, Quiz, TrueFalseQ } from './types.ts'

export const QUIZ_LIMITS = { title: 100, description: 300, question: 200, answer: 80, questions: 100, answers: 4 } as const
export const TIMES = [5, 10, 20, 30, 45, 60, 90, 120] as const
export const DEFAULT_TIME = 20

/** Plain text: no control characters (the NUL byte would break PostgreSQL), trimmed to `max`. */
export const text = (x: unknown, max: number) =>
  typeof x === 'string' ? [...x.replace(/[\0-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '')].slice(0, max).join('') : ''

const time = (x: unknown) => (TIMES.includes(x as (typeof TIMES)[number]) ? (x as number) : DEFAULT_TIME)
const mult = (x: unknown): Mult => (x === 0 || x === 2 ? x : 1)
const obj = (x: unknown) => (typeof x === 'object' && x !== null && !Array.isArray(x) ? (x as Record<string, unknown>) : {})

export const newChoice = (): ChoiceQ => ({
  type: 'choice',
  text: '',
  time: DEFAULT_TIME,
  points: 1,
  answers: [0, 1, 2, 3].map(() => ({ text: '', correct: false })),
})
export const newTrueFalse = (): TrueFalseQ => ({ type: 'tf', text: '', time: DEFAULT_TIME, points: 1, correct: true })

export function cleanQuestion(x: unknown): Question {
  const q = obj(x)
  const base = { text: text(q.text, QUIZ_LIMITS.question), time: time(q.time), points: mult(q.points) }
  if (q.type === 'tf') return { type: 'tf', ...base, correct: q.correct !== false }
  const answers = (Array.isArray(q.answers) ? q.answers : []).slice(0, QUIZ_LIMITS.answers).map((a) => {
    const o = obj(a)
    return { text: text(o.text, QUIZ_LIMITS.answer), correct: o.correct === true }
  })
  while (answers.length < 2) answers.push({ text: '', correct: false })
  return { type: 'choice', ...base, answers }
}

/**
 * What the editor sends, made safe to store: right types, bounded lengths, unknown fields dropped.
 * A draft may still be incomplete (empty texts, no correct answer): see `problems`.
 */
export function cleanQuiz(x: unknown): Omit<Quiz, 'id'> {
  const q = obj(x)
  const questions = (Array.isArray(q.questions) ? q.questions : []).slice(0, QUIZ_LIMITS.questions).map(cleanQuestion)
  return {
    title: text(q.title, QUIZ_LIMITS.title),
    description: text(q.description, QUIZ_LIMITS.description),
    lang: (q.lang === 'en' ? 'en' : 'fr') as Lang,
    questions: questions.length ? questions : [newChoice()],
  }
}

export type Problem = { q?: number; a?: number; key: 'noTitle' | 'noText' | 'noAnswerText' | 'noCorrect' }

/** Everything that stops a quiz from being played, pointed at the question/answer to fix. Empty = playable. */
export function problems(quiz: Omit<Quiz, 'id'>): Problem[] {
  const out: Problem[] = []
  if (!quiz.title.trim()) out.push({ key: 'noTitle' })
  quiz.questions.forEach((x, q) => {
    if (!x.text.trim()) out.push({ q, key: 'noText' })
    if (x.type !== 'choice') return
    x.answers.forEach((a, i) => !a.text.trim() && out.push({ q, a: i, key: 'noAnswerText' }))
    if (!x.answers.some((a) => a.correct)) out.push({ q, key: 'noCorrect' })
  })
  return out
}
