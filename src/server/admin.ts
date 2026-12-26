import express from 'express'
import { needAdmin } from './auth.ts'
import { db, one } from './db.ts'
import { ID } from './quizzes.ts'

/** Moderation: reported or hidden quizzes, hide/restore, dismiss reports, ban the author. */
export const admin = express.Router()
admin.use((_req, res, next) => (db ? next() : void res.status(503).json({ error: 'noDatabase' })), needAdmin)
admin.param('id', (_req, res, next, id) => (ID.test(id) ? next() : void res.status(404).json({ error: 'noQuiz' })))

admin.get('/', async (_req, res) => {
  const { rows } = await db!.query(
    `SELECT q.id, q.title, q.visibility, q.hidden_at, u.name AS author, u.email AS "authorEmail", u.banned_at AS "bannedAt",
       jsonb_path_query_array(q.questions, '$[*].answers[*].image') AS images,
       coalesce(json_agg(json_build_object('reason', r.reason, 'details', r.details, 'at', r.created_at) ORDER BY r.created_at DESC)
         FILTER (WHERE r.id IS NOT NULL), '[]') AS reports
     FROM quizzes q JOIN users u ON u.id = q.owner_id
     LEFT JOIN reports r ON r.quiz_id = q.id AND r.handled_at IS NULL
     WHERE r.id IS NOT NULL OR q.hidden_at IS NOT NULL
     GROUP BY q.id, u.id ORDER BY max(r.created_at) DESC NULLS LAST, q.hidden_at DESC LIMIT 200`,
  )
  res.json(rows)
})

/** Hide or put back; either way the pending reports are handled. */
admin.post('/quizzes/:id/hide', async (req, res) => {
  const hide = req.body?.hidden !== false
  await db!.query(`UPDATE quizzes SET hidden_at = ${hide ? 'coalesce(hidden_at, now())' : 'NULL'} WHERE id = $1`, [req.params.id])
  await db!.query('UPDATE reports SET handled_at = now() WHERE quiz_id = $1 AND handled_at IS NULL', [req.params.id])
  res.json({ ok: true })
})

admin.post('/quizzes/:id/dismiss', async (req, res) => {
  await db!.query('UPDATE reports SET handled_at = now() WHERE quiz_id = $1 AND handled_at IS NULL', [req.params.id])
  res.json({ ok: true })
})

/** The author can no longer log in; their shared quizzes disappear (they stay in the database, for an appeal). */
admin.post('/quizzes/:id/ban', async (req, res) => {
  const u = await one<{ id: number; admin: boolean }>('SELECT u.id, u.admin FROM quizzes q JOIN users u ON u.id = q.owner_id WHERE q.id = $1', [req.params.id])
  if (!u) return void res.status(404).json({ error: 'noQuiz' })
  if (u.admin) return void res.status(400).json({ error: 'notAdmin' })
  await db!.query('UPDATE users SET banned_at = coalesce(banned_at, now()) WHERE id = $1', [u.id])
  await db!.query('DELETE FROM sessions WHERE user_id = $1', [u.id])
  await db!.query(`UPDATE reports SET handled_at = now() WHERE handled_at IS NULL AND quiz_id IN (SELECT id FROM quizzes WHERE owner_id = $1)`, [u.id])
  res.json({ ok: true })
})
