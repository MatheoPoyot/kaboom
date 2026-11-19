import { cleanQuestion, DEFAULT_TIME, TIMES } from './quiz.ts'
import type { Lang, Mult, Question, QuestionType } from './types.ts'

/**
 * Rows of a CSV/TSV text, as pasted from Excel or Sheets (tabs) or saved as CSV (";" in French Excel, "," elsewhere).
 * Quoted cells may hold the separator, doubled quotes and line breaks.
 */
export function parseTable(src: string): string[][] {
  const s = src.replace(/^﻿/, '')
  const head = (s.split(/\r?\n/, 1)[0] ?? '').replace(/"[^"]*"/g, '')
  const count = (c: string) => head.split(c).length - 1
  const sep = head.includes('\t') ? '\t' : count(';') >= count(',') && count(';') > 0 ? ';' : ','
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (quoted) {
      if (c !== '"') cell += c
      else if (s[i + 1] === '"') cell += s[++i]
      else quoted = false
    } else if (c === '"' && !cell.trim()) {
      quoted = true
      cell = ''
    } else if (c === sep) {
      row.push(cell)
      cell = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += c
  }
  if (cell || row.length) rows.push([...row, cell])
  return rows.map((r) => r.map((x) => x.trim()))
}

export type ImportError = {
  line: number
  key: 'noText' | 'fewAnswers' | 'badCorrect' | 'noCorrect' | 'badPoints' | 'badType' | 'noAccepted' | 'fewItems' | 'badNumber'
  value?: string
}

/** Lowercase without accents (not names.ts `fold`, which turns the digit 1 into an i). */
const low = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

const TRUE = new Set(['vrai', 'true', 'v', 't', 'oui', 'yes'])
const FALSE = new Set(['faux', 'false', 'f', 'non', 'no'])

/** "1", "1,3", "2+4", "A et C", "b/d" → [1, 3]… (1-based column numbers); null when unreadable. */
function correctColumns(x: string): number[] | null {
  const parts = low(x).split(/[\s,+/&;]+|\bet\b|\band\b/).filter(Boolean)
  const n = parts.map((p) => (/^[1-4]$/.test(p) ? Number(p) : /^[a-d]$/.test(p) ? p.charCodeAt(0) - 96 : NaN))
  return n.length && n.every((v) => !Number.isNaN(v)) ? [...new Set(n)] : null
}

// Column 9, optional: empty means multiple choice or true/false (guessed as before).
const TYPE_NAMES: Record<string, QuestionType> = {}
for (const [type, names] of [
  ['choice', 'qcm|mcq|choice|choix'],
  ['tf', 'vf|tf|vrai faux|vrai/faux|true false|true/false'],
  ['type', 'texte|text|tapee|reponse tapee|typed'],
  ['slider', 'curseur|slider|estimation'],
  ['order', 'ordre|order'],
  ['poll', 'sondage|poll'],
  ['cloud', 'nuage|cloud|nuage de mots|word cloud'],
] as const)
  for (const n of names.split('|')) TYPE_NAMES[n] = type
const typeOf = (x: string): QuestionType | '' | null => (!x ? '' : (TYPE_NAMES[low(x).replace(/[^a-z/]+/g, ' ').trim()] ?? null))

/** "1 889", "1889,0", "-12" → whole number; null when unreadable. */
function number(x: string): number | null {
  const n = Number(x.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.'))
  return x.trim() && Number.isFinite(n) ? Math.round(n) : null
}

function points(x: string): Mult | null {
  const v = x.replace(/^[x×*]/i, '').trim()
  return v === '' || v === '1' ? 1 : v === '0' ? 0 : v === '2' ? 2 : null
}

/** Closest allowed time: "25" → 20, "300" → 120, empty → default. */
function seconds(x: string): number {
  const n = Number.parseInt(x, 10)
  if (!Number.isFinite(n)) return DEFAULT_TIME
  return TIMES.reduce((best, t) => (Math.abs(t - n) < Math.abs(best - n) ? t : best))
}

/**
 * Columns: question ; answer 1 ; answer 2 ; answer 3 ; answer 4 ; correct answer(s) ; time (s) ; points ; type (optional).
 * Without a type, two answers "Vrai"/"Faux" (or True/False) make a true/false question, otherwise a multiple choice.
 * Typed answer: answers 1-4 are the accepted spellings. Slider: answer 1 = min, 2 = max, 3 = margin, 4 = unit,
 * correct = the value. Order: answers 1-4 in the right order. Poll: answers 1-4 are the options. A header row is skipped.
 */
export function importQuestions(src: string): { questions: Question[]; errors: ImportError[] } {
  const questions: Question[] = []
  const errors: ImportError[] = []
  parseTable(src).forEach((cells, r) => {
    const line = r + 1
    const [q = '', a1 = '', a2 = '', a3 = '', a4 = '', good = '', time = '', pts = '', kind = ''] = cells
    if (cells.every((c) => !c)) return
    if (r === 0 && low(q).includes('question') && !correctColumns(good)) return // header
    const fail = (key: ImportError['key'], value?: string) => void errors.push(value === undefined ? { line, key } : { line, key, value })
    if (!q) return fail('noText')
    const type = typeOf(kind)
    if (type === null) return fail('badType', kind)
    const p = points(pts)
    if (p === null && type !== 'poll' && type !== 'cloud') return fail('badPoints', pts)
    const base = { text: q, time: seconds(time), points: p ?? 1 }
    const texts = [a1, a2, a3, a4].filter(Boolean)

    if (type === 'cloud') return void questions.push(cleanQuestion({ type, ...base }))
    if (type === 'poll') return texts.length < 2 ? fail('fewAnswers') : void questions.push(cleanQuestion({ type, ...base, options: texts }))
    if (type === 'type') return texts.length ? void questions.push(cleanQuestion({ type, ...base, accepted: texts })) : fail('noAccepted')
    if (type === 'order') return texts.length < 3 ? fail('fewItems') : void questions.push(cleanQuestion({ type, ...base, items: texts }))
    if (type === 'slider') {
      const [min, max, answer] = [number(a1), number(a2), number(good)]
      const bad = [[a1, min], [a2, max], [good, answer]].find(([, n]) => n === null)
      if (bad) return fail('badNumber', String(bad[0]))
      const tolerance = a3 ? number(a3) : 0
      if (tolerance === null) return fail('badNumber', a3)
      return void questions.push(cleanQuestion({ type, ...base, min, max, answer, tolerance, unit: a4 }))
    }

    const answers = [a1, a2, a3, a4].map((text, i) => ({ text, col: i + 1 })).filter((a) => a.text)
    if (answers.length < 2) return fail('fewAnswers')
    const kinds = answers.map((a) => low(a.text))
    if (type !== 'choice' && answers.length === 2 && TRUE.has(kinds[0]) !== TRUE.has(kinds[1]) && kinds.every((k) => TRUE.has(k) || FALSE.has(k))) {
      // True/false: the "correct" cell may name the column (1/2) or say vrai/faux directly.
      const g = low(good)
      const col = correctColumns(good)
      const pick = TRUE.has(g) ? true : FALSE.has(g) ? false : col?.length === 1 && col[0] <= 2 ? TRUE.has(kinds[col[0] - 1]) : null
      if (pick === null) return fail(good ? 'badCorrect' : 'noCorrect', good || undefined)
      return void questions.push(cleanQuestion({ type: 'tf', ...base, correct: pick }))
    }

    if (!good) return fail('noCorrect')
    const cols = correctColumns(good)
    if (!cols || !cols.every((c) => answers.some((a) => a.col === c))) return fail('badCorrect', good)
    questions.push(cleanQuestion({ type: 'choice', ...base, answers: answers.map((a) => ({ text: a.text, correct: cols.includes(a.col) })) }))
  })
  return { questions, errors }
}

/** Template to fill in a spreadsheet: ";" separated with a BOM, so French Excel opens it in columns with accents intact. */
export function template(lang: Lang): string {
  const rows =
    lang === 'fr'
      ? [
          ['Question', 'Réponse 1', 'Réponse 2', 'Réponse 3', 'Réponse 4', 'Bonne(s) réponse(s)', 'Temps (s)', 'Points (0, 1 ou 2)', 'Type'],
          ['Quelle est la capitale de l’Italie ?', 'Milan', 'Rome', 'Naples', 'Turin', '2', '20', '1', 'QCM'],
          ['Lesquels sont des fruits ?', 'Tomate', 'Carotte', 'Fraise', 'Poireau', '1,3', '30', '1', 'QCM'],
          ['Le Soleil est une étoile.', 'Vrai', 'Faux', '', '', 'Vrai', '10', '2', 'Vrai/Faux'],
          ['Quelle est la capitale du Japon ?', 'Tokyo', 'Tokio', '', '', '', '30', '1', 'Texte'],
          ['En quelle année la tour Eiffel a-t-elle été inaugurée ?', '1800', '2000', '5', '', '1889', '30', '1', 'Curseur'],
          ['Range ces animaux du plus léger au plus lourd.', 'Souris', 'Chat', 'Cheval', 'Éléphant', '', '30', '1', 'Ordre'],
          ['Quelle est ta saison préférée ?', 'Printemps', 'Été', 'Automne', 'Hiver', '', '20', '', 'Sondage'],
          ['Un mot pour décrire ta journée ?', '', '', '', '', '', '30', '', 'Nuage'],
        ]
      : [
          ['Question', 'Answer 1', 'Answer 2', 'Answer 3', 'Answer 4', 'Correct answer(s)', 'Time (s)', 'Points (0, 1 or 2)', 'Type'],
          ['What is the capital of Italy?', 'Milan', 'Rome', 'Naples', 'Turin', '2', '20', '1', 'MCQ'],
          ['Which of these are fruits?', 'Tomato', 'Carrot', 'Strawberry', 'Leek', '1,3', '30', '1', 'MCQ'],
          ['The Sun is a star.', 'True', 'False', '', '', 'True', '10', '2', 'True/False'],
          ['What is the capital of Japan?', 'Tokyo', 'Tokio', '', '', '', '30', '1', 'Text'],
          ['In what year was the Eiffel Tower inaugurated?', '1800', '2000', '5', '', '1889', '30', '1', 'Slider'],
          ['Sort these animals from lightest to heaviest.', 'Mouse', 'Cat', 'Horse', 'Elephant', '', '30', '1', 'Order'],
          ['What is your favourite season?', 'Spring', 'Summer', 'Autumn', 'Winter', '', '20', '', 'Poll'],
          ['One word to describe your day?', '', '', '', '', '', '30', '', 'Cloud'],
        ]
  const quote = (c: string) => (/[;"\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)
  return '﻿' + rows.map((r) => r.map(quote).join(';')).join('\r\n') + '\r\n'
}
