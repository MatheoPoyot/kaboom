import { cleanQuestion, DEFAULT_TIME, TIMES } from './quiz.ts'
import type { Lang, Mult, Question } from './types.ts'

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

export type ImportError = { line: number; key: 'noText' | 'fewAnswers' | 'badCorrect' | 'noCorrect' | 'badPoints'; value?: string }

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
 * Columns: question ; answer 1 ; answer 2 ; answer 3 ; answer 4 ; correct answer(s) ; time (s) ; points.
 * Two answers "Vrai"/"Faux" (or True/False) make a true/false question. A header row is skipped.
 */
export function importQuestions(src: string): { questions: Question[]; errors: ImportError[] } {
  const questions: Question[] = []
  const errors: ImportError[] = []
  parseTable(src).forEach((cells, r) => {
    const line = r + 1
    const [q = '', a1 = '', a2 = '', a3 = '', a4 = '', good = '', time = '', pts = ''] = cells
    if (cells.every((c) => !c)) return
    if (r === 0 && low(q).includes('question') && !correctColumns(good)) return // header
    if (!q) return void errors.push({ line, key: 'noText' })
    const answers = [a1, a2, a3, a4].map((text, i) => ({ text, col: i + 1 })).filter((a) => a.text)
    if (answers.length < 2) return void errors.push({ line, key: 'fewAnswers' })
    const p = points(pts)
    if (p === null) return void errors.push({ line, key: 'badPoints', value: pts })
    const base = { text: q, time: seconds(time), points: p }

    const kinds = answers.map((a) => low(a.text))
    if (answers.length === 2 && TRUE.has(kinds[0]) !== TRUE.has(kinds[1]) && kinds.every((k) => TRUE.has(k) || FALSE.has(k))) {
      // True/false: the "correct" cell may name the column (1/2) or say vrai/faux directly.
      const g = low(good)
      const col = correctColumns(good)
      const pick = TRUE.has(g) ? true : FALSE.has(g) ? false : col?.length === 1 && col[0] <= 2 ? TRUE.has(kinds[col[0] - 1]) : null
      if (pick === null) return void errors.push({ line, key: good ? 'badCorrect' : 'noCorrect', value: good })
      return void questions.push(cleanQuestion({ type: 'tf', ...base, correct: pick }))
    }

    if (!good) return void errors.push({ line, key: 'noCorrect' })
    const cols = correctColumns(good)
    if (!cols || !cols.every((c) => answers.some((a) => a.col === c))) return void errors.push({ line, key: 'badCorrect', value: good })
    questions.push(cleanQuestion({ type: 'choice', ...base, answers: answers.map((a) => ({ text: a.text, correct: cols.includes(a.col) })) }))
  })
  return { questions, errors }
}

/** Template to fill in a spreadsheet: ";" separated with a BOM, so French Excel opens it in columns with accents intact. */
export function template(lang: Lang): string {
  const rows =
    lang === 'fr'
      ? [
          ['Question', 'Réponse 1', 'Réponse 2', 'Réponse 3', 'Réponse 4', 'Bonne(s) réponse(s)', 'Temps (s)', 'Points (0, 1 ou 2)'],
          ['Quelle est la capitale de l’Italie ?', 'Milan', 'Rome', 'Naples', 'Turin', '2', '20', '1'],
          ['Lesquels sont des fruits ?', 'Tomate', 'Carotte', 'Fraise', 'Poireau', '1,3', '30', '1'],
          ['Le Soleil est une étoile.', 'Vrai', 'Faux', '', '', 'Vrai', '10', '2'],
        ]
      : [
          ['Question', 'Answer 1', 'Answer 2', 'Answer 3', 'Answer 4', 'Correct answer(s)', 'Time (s)', 'Points (0, 1 or 2)'],
          ['What is the capital of Italy?', 'Milan', 'Rome', 'Naples', 'Turin', '2', '20', '1'],
          ['Which of these are fruits?', 'Tomato', 'Carrot', 'Strawberry', 'Leek', '1,3', '30', '1'],
          ['The Sun is a star.', 'True', 'False', '', '', 'True', '10', '2'],
        ]
  const quote = (c: string) => (/[;"\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)
  return '﻿' + rows.map((r) => r.map(quote).join(';')).join('\r\n') + '\r\n'
}
