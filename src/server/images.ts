import express from 'express'
import { IMAGE_ID } from '../shared/quiz.ts'
import { needUser } from './auth.ts'
import { db, one } from './db.ts'
import { newId } from './quizzes.ts'

const MAX_BYTES = 200_000
/** Enough for a full quiz of 100 questions with 5 pictures each. */
const MAX_IMAGES = 500

/** Pictures of the questions and answers: JPEG only, already resized by the browser (see lib/image.ts). */
export const images = express.Router()
images.use((_req, res, next) => (db ? next() : void res.status(503).json({ error: 'noDatabase' })))

images.post('/', needUser, async (req, res) => {
  const [, base64] = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(req.body?.data ?? '')) ?? []
  const data = Buffer.from(base64 ?? '', 'base64')
  // the signature of a JPEG, whatever the sender claims
  if (data.length > MAX_BYTES || !data.toString('hex', 0, 3).startsWith('ffd8ff')) return void res.status(400).json({ error: 'badImage' })
  const { n } = (await one<{ n: number }>('SELECT count(*)::int AS n FROM images WHERE owner_id = $1', [res.locals.user.id]))!
  if (n >= MAX_IMAGES) return void res.status(400).json({ error: 'tooManyImages' })
  const id = newId()
  await db!.query('INSERT INTO images (id, owner_id, data) VALUES ($1, $2, $3)', [id, res.locals.user.id, data])
  res.json({ id })
})

// Players have no account: whoever knows the random id sees the picture, as during a game.
images.get('/:id', async (req, res) => {
  const r = IMAGE_ID.test(req.params.id) ? await one<{ data: Buffer }>('SELECT data FROM images WHERE id = $1', [req.params.id]) : undefined
  if (!r) return void res.status(404).json({ error: 'notFound' })
  // never changes under the same id
  res.set('Cache-Control', 'public, max-age=31536000, immutable').type('image/jpeg').send(r.data)
})
