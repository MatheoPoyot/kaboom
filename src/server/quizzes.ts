import express from 'express'
import { randomBytes } from 'node:crypto'
import { cleanQuiz, problems } from '../shared/quiz.ts'
import type { Quiz } from '../shared/types.ts'
import { db, one } from './db.ts'
import { needUser, type User } from './auth.ts'

const MAX_QUIZZES = 200
const ID = /^[\w-]{11}$/
const newId = () => randomBytes(8).toString('base64url')
type Row = { id: string; title: string; description: string; lang: 'fr' | 'en'; questions: unknown; updated_at: Date }

/** A stored quiz, cleaned again on the way out: the shape in the database may predate today's rules. */
const toQuiz = (r: Row): Quiz => ({ id: r.id, ...cleanQuiz(r) })

/** The host's own quiz, ready to play (null if missing, someone else's, or incomplete). */
export async function playableQuiz(id: unknown, user: User | undefined): Promise<Quiz | null> {
  if (!user || typeof id !== 'string' || !ID.test(id)) return null
  const r = await one<Row>('SELECT * FROM quizzes WHERE id = $1 AND owner_id = $2', [id, user.id])
  const q = r && toQuiz(r)
  return q && !problems(q).length ? q : null
}

export const quizzes = express.Router()
quizzes.use((_req, res, next) => (db ? next() : void res.status(503).json({ error: 'noDatabase' })), needUser)
quizzes.param('id', (_req, res, next, id) => (ID.test(id) ? next() : void res.status(404).json({ error: 'noQuiz' })))

quizzes.get('/', async (_req, res) => {
  const { rows } = await db!.query<Row>('SELECT * FROM quizzes WHERE owner_id = $1 ORDER BY updated_at DESC', [res.locals.user.id])
  res.json(
    rows.map((r) => {
      const q = toQuiz(r)
      return { id: q.id, title: q.title, lang: q.lang, count: q.questions.length, playable: !problems(q).length, updatedAt: r.updated_at }
    }),
  )
})

quizzes.post('/', async (req, res) => {
  const { n } = (await one<{ n: number }>('SELECT count(*)::int AS n FROM quizzes WHERE owner_id = $1', [res.locals.user.id]))!
  if (n >= MAX_QUIZZES) return void res.status(400).json({ error: 'tooManyQuizzes' })
  const q = cleanQuiz({ lang: req.body?.lang ?? res.locals.user.lang })
  const id = newId()
  await db!.query('INSERT INTO quizzes (id, owner_id, title, description, lang, questions) VALUES ($1, $2, $3, $4, $5, $6)', [
    id, res.locals.user.id, q.title, q.description, q.lang, JSON.stringify(q.questions),
  ])
  res.json({ id })
})

quizzes.get('/:id', async (req, res) => {
  const r = await one<Row>('SELECT * FROM quizzes WHERE id = $1 AND owner_id = $2', [req.params.id, res.locals.user.id])
  if (!r) return void res.status(404).json({ error: 'noQuiz' })
  res.json(toQuiz(r))
})

// Autosave: drafts may be incomplete, `problems` tells the editor what still blocks the launch.
quizzes.put('/:id', async (req, res) => {
  const q = cleanQuiz(req.body)
  const r = await one('UPDATE quizzes SET title = $3, description = $4, lang = $5, questions = $6, updated_at = now() WHERE id = $1 AND owner_id = $2 RETURNING id', [
    req.params.id, res.locals.user.id, q.title, q.description, q.lang, JSON.stringify(q.questions),
  ])
  if (!r) return void res.status(404).json({ error: 'noQuiz' })
  res.json({ ok: true, problems: problems(q) })
})

quizzes.post('/:id/duplicate', async (req, res) => {
  const { n } = (await one<{ n: number }>('SELECT count(*)::int AS n FROM quizzes WHERE owner_id = $1', [res.locals.user.id]))!
  if (n >= MAX_QUIZZES) return void res.status(400).json({ error: 'tooManyQuizzes' })
  const prefix = res.locals.user.lang === 'en' ? 'Copy of ' : 'Copie de '
  const r = await one<{ id: string }>(
    `INSERT INTO quizzes (id, owner_id, title, description, lang, questions)
     SELECT $3, owner_id, left($4 || title, 100), description, lang, questions FROM quizzes WHERE id = $1 AND owner_id = $2 RETURNING id`,
    [req.params.id, res.locals.user.id, newId(), prefix],
  )
  if (!r) return void res.status(404).json({ error: 'noQuiz' })
  res.json({ id: r.id })
})

quizzes.delete('/:id', async (req, res) => {
  await db!.query('DELETE FROM quizzes WHERE id = $1 AND owner_id = $2', [req.params.id, res.locals.user.id])
  res.json({ ok: true })
})
