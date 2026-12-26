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

test('every type: cleaned, padded to its minimum, checked before the launch', () => {
  const q = cleanQuiz({
    title: 'T',
    questions: [
      { type: 'type', text: 'Q', accepted: ['', ' '], points: 2 },
      { type: 'slider', text: 'Q', min: 10, max: 5, answer: 7, tolerance: -3, unit: 'x'.repeat(30) },
      { type: 'slider', text: 'Q', min: 0, max: 10, answer: 11.4 },
      { type: 'order', text: 'Q', items: ['a', 'b'] },
      { type: 'poll', text: 'Q', options: ['a', 'b', 'c', 'd', 'e'], points: 2 },
      { type: 'cloud', text: 'Q', points: 2 },
    ],
  })
  assert.deepEqual(q.questions[1], { type: 'slider', text: 'Q', time: 20, points: 1, min: 10, max: 5, answer: 7, tolerance: 0, unit: 'x'.repeat(12) })
  assert.equal((q.questions[2] as any).answer, 11)
  assert.deepEqual((q.questions[3] as any).items, ['a', 'b', ''], 'at least 3 items')
  assert.deepEqual([(q.questions[4] as any).options.length, q.questions[4].points, q.questions[5].points], [4, 0, 0], 'polls and clouds never score')
  assert.deepEqual(problems(q), [
    { q: 0, key: 'noAccepted' },
    { q: 1, key: 'badRange' },
    { q: 2, key: 'answerOutOfRange' },
    { q: 3, a: 2, key: 'noAnswerText' },
  ])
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

test('any type of question keeps its picture', () => {
  for (const type of ['choice', 'tf', 'type', 'slider', 'order', 'poll', 'cloud']) {
    assert.equal(cleanQuiz({ questions: [{ type, image: 'abcdefghi_-' }] }).questions[0].image, 'abcdefghi_-')
    assert.equal('image' in cleanQuiz({ questions: [{ type, image: 'x"onerror=' }] }).questions[0], false)
  }
})

test('a picture can replace the text of an answer; a made-up picture id is dropped', () => {
  const q = cleanQuiz({ title: 'T', questions: [{ type: 'choice', text: 'Q', answers: [{ text: '', image: 'abcdefghi_-', correct: true }, { text: 'B', image: '../../etc/x' }, { text: '', image: 7 }] }] })
  assert.deepEqual((q.questions[0] as any).answers, [{ text: '', correct: true, image: 'abcdefghi_-' }, { text: 'B', correct: false }, { text: '', correct: false }])
  assert.deepEqual(problems(q), [{ q: 0, a: 2, key: 'noAnswerText' }])
})
