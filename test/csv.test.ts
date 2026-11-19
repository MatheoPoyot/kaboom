import assert from 'node:assert/strict'
import { test } from 'node:test'
import { importQuestions, parseTable, template } from '../src/shared/csv.ts'

test('tables: tabs from a spreadsheet, French ";" CSV, quotes, line breaks, BOM', () => {
  assert.deepEqual(parseTable('a\tb\tc\r\nd\te\tf'), [['a', 'b', 'c'], ['d', 'e', 'f']])
  assert.deepEqual(parseTable('﻿Qui ?;"A; B";"Il a dit ""oui""\nvraiment"'), [['Qui ?', 'A; B', 'Il a dit "oui"\nvraiment']])
  assert.deepEqual(parseTable('q,"1,3",x'), [['q', '1,3', 'x']])
  assert.deepEqual(parseTable('a;b\n\nc;d\n'), [['a', 'b'], [''], ['c', 'd']])
})

test('questions: QCM, several correct answers, letters, true/false, header skipped', () => {
  const src = [
    'Question;Réponse 1;Réponse 2;Réponse 3;Réponse 4;Bonne(s) réponse(s);Temps;Points',
    'Capitale de l’Italie ?;Milan;Rome;Naples;Turin;2;20;1',
    'Fruits ?;Tomate;Carotte;Fraise;;A et C;25;x2',
    'Le Soleil est une étoile.;Vrai;Faux;;;Vrai;;0',
    'Sky is green.;True;False;;;2;10;',
  ].join('\n')
  const { questions, errors } = importQuestions(src)
  assert.deepEqual(errors, [])
  assert.equal(questions.length, 4)
  assert.deepEqual(questions[0], {
    type: 'choice', text: 'Capitale de l’Italie ?', time: 20, points: 1,
    answers: [{ text: 'Milan', correct: false }, { text: 'Rome', correct: true }, { text: 'Naples', correct: false }, { text: 'Turin', correct: false }],
  })
  assert.deepEqual(questions[1].type === 'choice' && questions[1].answers.map((a) => a.correct), [true, false, true])
  assert.equal(questions[1].time, 20, '25 s → closest allowed time')
  assert.equal(questions[1].points, 2)
  assert.deepEqual(questions[2], { type: 'tf', text: 'Le Soleil est une étoile.', time: 20, points: 0, correct: true })
  assert.deepEqual(questions[3], { type: 'tf', text: 'Sky is green.', time: 10, points: 1, correct: false })
})

test('each broken line is reported with its spreadsheet line number', () => {
  const src = ['Q1;a;b;;;1', ';a;b;;;1', 'Q3;a;;;;1', 'Q4;a;b;;;5', 'Q5;a;b;;;', 'Q6;a;b;;;1;;3', 'Q7;Vrai;Faux;;;peut-être'].join('\n')
  const { questions, errors } = importQuestions(src)
  assert.equal(questions.length, 1)
  assert.deepEqual(errors, [
    { line: 2, key: 'noText' },
    { line: 3, key: 'fewAnswers' },
    { line: 4, key: 'badCorrect', value: '5' },
    { line: 5, key: 'noCorrect' },
    { line: 6, key: 'badPoints', value: '3' },
    { line: 7, key: 'badCorrect', value: 'peut-être' },
  ])
})

test('the downloadable template imports every type without errors', () => {
  for (const lang of ['fr', 'en'] as const) {
    const r = importQuestions(template(lang))
    assert.deepEqual(r.errors, [], lang)
    assert.deepEqual(r.questions.map((q) => q.type), ['choice', 'choice', 'tf', 'type', 'slider', 'order', 'poll', 'cloud'], lang)
  }
})

test('the type column: typed answers, slider, order, poll, cloud, and its errors', () => {
  const src = [
    'Capitale du Japon ?;Tokyo;Tokio;;;;30;1;Réponse tapée',
    'Tour Eiffel ?;1 800;2000;5;ans;1889;30;2;curseur',
    'Du plus petit au plus grand;Souris;Chat;Cheval;;;30;;Ordre',
    'Saison ?;Été;Hiver;;;;20;;sondage',
    'Un mot ?;;;;;;30;;Nuage de mots',
    'Q;a;b;;;1;;;Mystère',
    'Q;;;;;;;;texte',
    'Q;1800;deux mille;;;1889;;;curseur',
    'Q;a;b;;;;;;ordre',
  ].join('\n')
  const { questions, errors } = importQuestions(src)
  assert.deepEqual(questions[0], { type: 'type', text: 'Capitale du Japon ?', time: 30, points: 1, accepted: ['Tokyo', 'Tokio'] })
  assert.deepEqual(questions[1], { type: 'slider', text: 'Tour Eiffel ?', time: 30, points: 2, min: 1800, max: 2000, answer: 1889, tolerance: 5, unit: 'ans' })
  assert.deepEqual(questions[2], { type: 'order', text: 'Du plus petit au plus grand', time: 30, points: 1, items: ['Souris', 'Chat', 'Cheval'] })
  assert.deepEqual(questions[3], { type: 'poll', text: 'Saison ?', time: 20, points: 0, options: ['Été', 'Hiver'] })
  assert.deepEqual(questions[4], { type: 'cloud', text: 'Un mot ?', time: 30, points: 0 })
  assert.deepEqual(errors, [
    { line: 6, key: 'badType', value: 'Mystère' },
    { line: 7, key: 'noAccepted' },
    { line: 8, key: 'badNumber', value: 'deux mille' },
    { line: 9, key: 'fewItems' },
  ])
})
