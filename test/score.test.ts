import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEMOS } from '../src/shared/demo.ts'
import { isCorrect, rank, scoreAnswer } from '../src/shared/score.ts'
import type { ChoiceQ, Question } from '../src/shared/types.ts'

const q = (o: Partial<ChoiceQ> = {}): Question => ({
  type: 'choice', text: '?', time: 20, points: 1,
  answers: [{ text: 'a', correct: true }, { text: 'b', correct: false }, { text: 'c', correct: true }], ...o,
})

test('speed gives 1000 to 500 points, the multiplier and the streak apply', () => {
  assert.deepEqual(scoreAnswer(q(), true, 0, 0), { points: 1000, streak: 1 })
  assert.deepEqual(scoreAnswer(q(), true, 20_000, 0), { points: 500, streak: 1 })
  assert.deepEqual(scoreAnswer(q(), true, 99_000, 0), { points: 500, streak: 1 }, 'late answers are clamped')
  assert.deepEqual(scoreAnswer(q({ points: 2 }), true, 10_000, 0), { points: 1500, streak: 1 })
  assert.deepEqual(scoreAnswer(q(), true, 0, 2), { points: 1200, streak: 3 }, '3rd in a row: +200')
  assert.equal(scoreAnswer(q(), true, 0, 40).points, 1500, 'streak bonus capped at +500')
  assert.deepEqual(scoreAnswer(q({ points: 0 }), true, 0, 4), { points: 0, streak: 5 }, '×0: no points, streak kept')
  assert.deepEqual(scoreAnswer(q(), false, 0, 4), { points: 0, streak: 0 })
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
    if (x.type === 'choice') {
      assert.ok(x.answers.length >= 2 && x.answers.length <= 4, `${quiz.id}: ${x.text}`)
      assert.ok(x.answers.some((a) => a.correct), `${quiz.id}: ${x.text}`)
    }
  }
  assert.equal(new Set(DEMOS.map((d) => d.id)).size, DEMOS.length)
})
