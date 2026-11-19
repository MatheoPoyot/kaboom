import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEMOS } from '../src/shared/demo.ts'
import { problems } from '../src/shared/quiz.ts'
import { grade, isCorrect, matches, normalize, rank } from '../src/shared/score.ts'
import type { ChoiceQ, Question } from '../src/shared/types.ts'

const q = (o: Partial<ChoiceQ> = {}): Question => ({
  type: 'choice', text: '?', time: 20, points: 1,
  answers: [{ text: 'a', correct: true }, { text: 'b', correct: false }, { text: 'c', correct: true }], ...o,
})

const pts = (q: Question, a: any, ms = 0, streak = 0) => {
  const g = grade(q, a, ms, streak)
  return { points: g.points, streak: g.streak }
}

test('speed gives 1000 to 500 points, the multiplier and the streak apply', () => {
  assert.deepEqual(pts(q(), [0, 2], 0), { points: 1000, streak: 1 })
  assert.deepEqual(pts(q(), [0, 2], 20_000), { points: 500, streak: 1 })
  assert.deepEqual(pts(q(), [0, 2], 99_000), { points: 500, streak: 1 }, 'late answers are clamped')
  assert.deepEqual(pts(q({ points: 2 }), [0, 2], 10_000), { points: 1500, streak: 1 })
  assert.deepEqual(pts(q(), [0, 2], 0, 2), { points: 1200, streak: 3 }, '3rd in a row: +200')
  assert.equal(pts(q(), [0, 2], 0, 40).points, 1500, 'streak bonus capped at +500')
  assert.deepEqual(pts(q({ points: 0 }), [0, 2], 0, 4), { points: 0, streak: 5 }, '×0: no points, streak kept')
  assert.deepEqual(pts(q(), [0], 0, 4), { points: 0, streak: 0 })
  assert.deepEqual(pts(q(), undefined, 0, 4), { points: 0, streak: 0 }, 'no answer breaks the streak')
})

test('typed answers: case, accents, punctuation, articles and one typo are forgiven, never in numbers', () => {
  assert.equal(normalize('  L’Etna !! '), 'etna')
  assert.equal(normalize('The Loire'), 'loire')
  for (const [guess, ok] of [['canberra', true], ['CANBERRA ', true], ['Canbera', true], ['Canberraa', true], ['Canbr', false], ['Sydney', false], ['', false]] as const)
    assert.equal(matches(guess, 'Canberra'), ok, guess)
  assert.equal(matches('1968', '1969'), false, 'a year is right or wrong')
  assert.equal(matches('Rome', 'Rome'), true)
  assert.equal(matches('Rone', 'Rome'), false, 'short words must be exact')
  const t: Question = { type: 'type', text: '?', time: 20, points: 1, accepted: ['Tokyo', 'Tokio'] }
  assert.deepEqual(pts(t, 'tokio'), { points: 1000, streak: 1 })
})

test('slider: full points on the answer, half at the edge of the margin, nothing outside', () => {
  const s: Question = { type: 'slider', text: '?', time: 20, points: 1, min: 1800, max: 2000, answer: 1889, tolerance: 10, unit: '' }
  assert.equal(pts(s, 1889).points, 1000)
  assert.equal(pts(s, 1884).points, 750)
  assert.equal(pts(s, 1899).points, 500)
  assert.deepEqual(pts(s, 1900), { points: 0, streak: 0 })
  assert.equal(pts({ ...s, tolerance: 0 }, 1890).points, 0, 'no margin: exact only')
})

test('order: points for each well-placed item, the streak only for a perfect order', () => {
  const o: Question = { type: 'order', text: '?', time: 20, points: 1, items: ['a', 'b', 'c', 'd'] }
  assert.deepEqual(grade(o, [0, 1, 2, 3], 0, 1), { graded: true, correct: true, points: 1100, streak: 2, right: 4, of: 4 })
  assert.deepEqual(grade(o, [0, 1, 3, 2], 0, 1), { graded: true, correct: false, points: 500, streak: 0, right: 2, of: 4 })
})

test('polls and word clouds: no points, the streak is left alone', () => {
  assert.deepEqual(grade({ type: 'poll', text: '?', time: 20, points: 0, options: ['a', 'b'] }, [1], 0, 3), { graded: false, correct: false, points: 0, streak: 3 })
  assert.deepEqual(grade({ type: 'cloud', text: '?', time: 20, points: 0 }, 'super', 0, 3), { graded: false, correct: false, points: 0, streak: 3 })
})

test('several correct answers: exactly the right set, in any order', () => {
  assert.ok(isCorrect(q(), [2, 0]))
  assert.ok(!isCorrect(q(), [0]))
  assert.ok(!isCorrect(q(), [0, 1, 2]))
  const tf: Question = { type: 'tf', text: '?', time: 10, points: 1, correct: false }
  assert.ok(isCorrect(tf, [1]) && !isCorrect(tf, [0]))
})

test('equal scores share a rank', () => {
  const r = rank([{ id: 'a', score: 5 }, { id: 'b', score: 9 }, { id: 'c', score: 5 }, { id: 'd', score: 1 }])
  assert.deepEqual(r.map((p) => [p.id, p.rank]), [['b', 1], ['a', 2], ['c', 2], ['d', 4]])
})

test('demo quizzes are well formed', () => {
  for (const quiz of DEMOS) for (const x of quiz.questions) {
    assert.ok(x.time >= 5 && x.time <= 120 && x.text.length > 0, quiz.id)
    assert.deepEqual(problems(quiz), [], quiz.id)
  }
  assert.equal(new Set(DEMOS.map((d) => d.id)).size, DEMOS.length)
})
