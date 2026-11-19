import express from 'express'
import { LEVELS, SUBJECTS } from '../shared/quiz.ts'
import { normalize } from '../shared/score.ts'
import { needUser, userFromCookie } from './auth.ts'
import { db, one } from './db.ts'
import { ipKey, limiter } from './limit.ts'
import { ID, MAX_QUIZZES, newId, toQuiz } from './quizzes.ts'

const PAGE = 24
const reports = limiter(5, 3600_000) // per address and per hour
/** Pending reports from this many different addresses hide the quiz until a moderator looks. */
const AUTO_HIDE = 3

/** Visible to everybody: shared, complete, not hidden, owner not banned. `listed` adds "public" (not just by link). */
const VISIBLE = `q.playable AND q.hidden_at IS NULL AND u.banned_at IS NULL`

export const library = express.Router()
library.use((_req, res, next) => (db ? next() : void res.status(503).json({ error: 'noDatabase' })))
library.param('id', (_req, res, next, id) => (ID.test(id) ? next() : void res.status(404).json({ error: 'noQuiz' })))

library.get('/', async (req, res) => {
  const me = await userFromCookie(req.headers.cookie)
  const args: unknown[] = [me?.id ?? null]
  const $ = (x: unknown) => `$${args.push(x)}`
  const where = [`q.visibility = 'public'`, VISIBLE]
  // every word must appear (search holds title + description, normalized the same way)
  for (const w of normalize(String(req.query.q ?? '')).split(' ').filter(Boolean).slice(0, 6)) where.push(`q.search LIKE ${$(`%${w}%`)}`)
  if (SUBJECTS.includes(req.query.subject as never)) where.push(`q.subject = ${$(req.query.subject)}`)
  if (LEVELS.includes(req.query.level as never) && req.query.level !== 'all') where.push(`q.level IN (${$(req.query.level)}, 'all')`)
  if (req.query.lang === 'fr' || req.query.lang === 'en') where.push(`q.lang = ${$(req.query.lang)}`)
  const order = req.query.sort === 'recent' ? 'q.updated_at DESC' : 'q.plays + 3 * (SELECT count(*) FROM likes l WHERE l.quiz_id = q.id) DESC, q.updated_at DESC' // a like counts for 3 games
  const page = Math.max(0, Math.min(50, Number.parseInt(String(req.query.page ?? '0'), 10) || 0))
  const { rows } = await db!.query(
    `SELECT q.id, q.title, q.description, q.lang, q.subject, q.level, q.plays, jsonb_array_length(q.questions) AS count, u.name AS author,
       (SELECT count(*)::int FROM likes l WHERE l.quiz_id = q.id) AS likes,
       EXISTS (SELECT 1 FROM likes l WHERE l.quiz_id = q.id AND l.user_id = $1) AS liked
     FROM quizzes q JOIN users u ON u.id = q.owner_id
     WHERE ${where.join(' AND ')}
     ORDER BY ${order} LIMIT ${PAGE + 1} OFFSET ${page * PAGE}`,
    args,
  )
  res.json({ quizzes: rows.slice(0, PAGE), more: rows.length > PAGE })
})

/** Preview of a shared quiz: the questions, never the answers (a pupil could look them up before the game). */
library.get('/:id', async (req, res) => {
  const me = await userFromCookie(req.headers.cookie)
  const r = await one(
    `SELECT q.*, u.name AS author, q.owner_id = $2 AS mine,
       (SELECT count(*)::int FROM likes l WHERE l.quiz_id = q.id) AS likes,
       EXISTS (SELECT 1 FROM likes l WHERE l.quiz_id = q.id AND l.user_id = $2) AS liked
     FROM quizzes q JOIN users u ON u.id = q.owner_id
     WHERE q.id = $1 AND q.visibility <> 'private' AND ${VISIBLE}`,
    [req.params.id, me?.id ?? null],
  )
  if (!r) return void res.status(404).json({ error: 'noQuiz' })
  const q = toQuiz(r as never)
  res.json({
    id: q.id, title: q.title, description: q.description, lang: q.lang, subject: q.subject, level: q.level, visibility: q.visibility,
    author: r.author, plays: r.plays, likes: r.likes, liked: r.liked, mine: r.mine,
    questions: q.questions.map((x) => ({ type: x.type, text: x.text })),
  })
})

library.post('/:id/like', needUser, async (req, res) => {
  const ok = await one(`SELECT 1 FROM quizzes q JOIN users u ON u.id = q.owner_id WHERE q.id = $1 AND q.visibility <> 'private' AND ${VISIBLE}`, [req.params.id])
  if (!ok) return void res.status(404).json({ error: 'noQuiz' })
  const removed = await db!.query('DELETE FROM likes WHERE user_id = $1 AND quiz_id = $2', [res.locals.user.id, req.params.id])
  if (!removed.rowCount) await db!.query('INSERT INTO likes (user_id, quiz_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [res.locals.user.id, req.params.id])
  const { n } = (await one<{ n: number }>('SELECT count(*)::int AS n FROM likes WHERE quiz_id = $1', [req.params.id]))!
  res.json({ liked: !removed.rowCount, likes: n })
})

/** A copy in "My quizzes", private, that the host can change at will. */
library.post('/:id/duplicate', needUser, async (req, res) => {
  const { n } = (await one<{ n: number }>('SELECT count(*)::int AS n FROM quizzes WHERE owner_id = $1', [res.locals.user.id]))!
  if (n >= MAX_QUIZZES) return void res.status(400).json({ error: 'tooManyQuizzes' })
  const r = await one<{ id: string }>(
    `INSERT INTO quizzes (id, owner_id, title, description, lang, questions, subject, level, search, playable)
     SELECT $2, $3, q.title, q.description, q.lang, q.questions, q.subject, q.level, q.search, q.playable
     FROM quizzes q JOIN users u ON u.id = q.owner_id WHERE q.id = $1 AND q.visibility <> 'private' AND ${VISIBLE} RETURNING id`,
    [req.params.id, newId(), res.locals.user.id],
  )
  if (!r) return void res.status(404).json({ error: 'noQuiz' })
  res.json({ id: r.id })
})

/** Anybody may report, no account needed; 3 different addresses hide the quiz until a moderator decides. */
library.post('/:id/report', async (req, res) => {
  const ip = ipKey(req.ip ?? '')
  if (reports.hit(ip)) return void res.status(429).json({ error: 'tooManyTries' })
  const reason = ['inappropriate', 'wrong', 'spam', 'other'].includes(req.body?.reason) ? req.body.reason : 'other'
  const details = String(req.body?.details ?? '').replace(/[\0-\x1f\x7f]/g, ' ').trim().slice(0, 500)
  const r = await one(`SELECT 1 FROM quizzes WHERE id = $1 AND visibility <> 'private'`, [req.params.id])
  if (!r) return void res.status(404).json({ error: 'noQuiz' })
  await db!.query('INSERT INTO reports (quiz_id, reason, details, ip) VALUES ($1, $2, $3, $4)', [req.params.id, reason, details, ip])
  await db!.query(
    `UPDATE quizzes SET hidden_at = now() WHERE id = $1 AND hidden_at IS NULL
       AND (SELECT count(DISTINCT ip) FROM reports WHERE quiz_id = $1 AND handled_at IS NULL) >= $2`,
    [req.params.id, AUTO_HIDE],
  )
  res.json({ ok: true })
})
