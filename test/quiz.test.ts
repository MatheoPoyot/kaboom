import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cleanQuiz, problems } from '../src/shared/quiz.ts'

test('drafts are cleaned: types, lengths, unknown fields, control characters', () => {
  const q = cleanQuiz({
    title: 'x'.repeat(500), lang: 'de', evil: '<script>', owner_id: 1,
    questions: [
      { type: 'choice', text: 'Q\u0000?', time: 7, points: 9, answers: [{ text: 'A', correct: 'yes' }, { text: 'B', correct: true }, 1, 2, 3, 4] },
      { type: 'tf', text: 'T', time: 60, points: 0, correct: false, extra: 1 },
      'garbage',
    ],
  })
  assert.equal(q.title.length, 100)
  assert.equal(q.lang, 'fr')
  assert.equal((q as any).evil, undefined)
  assert.deepEqual(q.questions[0], {
    type: 'choice', text: 'Q?', time: 20, points: 1,
    answers: [{ text: 'A', correct: false }, { text: 'B', correct: true }, { text: '', correct: false }, { text: '', correct: false }],
  })
  assert.deepEqual(q.questions[1], { type: 'tf', text: 'T', time: 60, points: 0, correct: false })
  assert.equal(q.questions[2].type, 'choice', 'garbage becomes an empty question to fill in')
  assert.equal(cleanQuiz({}).questions.length, 1, 'never zero questions')
})

test('problems point at what blocks the launch', () => {
  const q = cleanQuiz({ title: ' ', questions: [{ type: 'choice', text: 'Q', answers: [{ text: 'A' }, { text: '' }] }, { type: 'tf', text: '' }] })
  assert.deepEqual(problems(q), [
    { key: 'noTitle' },
    { q: 0, a: 1, key: 'noAnswerText' },
    { q: 0, key: 'noCorrect' },
    { q: 1, key: 'noText' },
  ])
})
