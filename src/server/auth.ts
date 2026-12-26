import express, { type NextFunction, type Request, type Response } from 'express'
import { argon2, createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { text } from '../shared/quiz.ts'
import type { Lang } from '../shared/types.ts'
import { db, one } from './db.ts'
import { ipKey, limiter } from './limit.ts'
import { mail } from './mail.ts'

// Argon2id with OWASP's parameters, stored in the hash so they can change later.
const argon2P = promisify(argon2)
const ARGON2 = { memory: 19456, passes: 2, parallelism: 1, tagLength: 32 }
const compute = (pw: string, nonce: Buffer, p: typeof ARGON2) => argon2P('argon2id', { message: pw, nonce, ...p })
export async function hashPassword(pw: string) {
  const nonce = randomBytes(16)
  const { memory, passes, parallelism } = ARGON2
  return `argon2id$m=${memory},t=${passes},p=${parallelism}$${nonce.toString('hex')}$${(await compute(pw, nonce, ARGON2)).toString('hex')}`
}
async function checkPassword(pw: string, stored: string) {
  const [, params, nonce, hash] = stored.split('$')
  const p = Object.fromEntries(params.split(',').map((x) => x.split('=')))
  const expected = Buffer.from(hash, 'hex')
  const got = await compute(pw, Buffer.from(nonce, 'hex'), { memory: Number(p.m), passes: Number(p.t), parallelism: Number(p.p), tagLength: expected.length })
  return timingSafeEqual(got, expected)
}
// Computed when the account does not exist: the answer takes as long, nobody can tell who has an account.
const FAKE = await hashPassword('factice')

export const sha = (s: string) => createHash('sha256').update(s).digest('hex')
const PROD = process.env.NODE_ENV === 'production'
export const COOKIE = PROD ? '__Host-kaboom' : 'kaboom'
const cookieOpts = { httpOnly: true, sameSite: 'lax' as const, secure: PROD, path: '/' }
export const cookieToken = (header?: string) => header?.split(/;\s*/).find((c) => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1)

export type User = { id: number; email: string; name: string; lang: Lang; admin: boolean }
/** What the browser gets: never the id. */
const pub = (u: User) => ({ name: u.name, email: u.email, lang: u.lang, ...(u.admin && { admin: true }) })

export async function userFromCookie(header?: string): Promise<User | undefined> {
  const token = cookieToken(header)
  if (!token || !db) return undefined
  return one<User>(
    `SELECT u.id, u.email, u.name, u.lang, u.admin FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token = $1 AND s.expires_at > now() AND u.verified_at IS NOT NULL AND u.banned_at IS NULL`,
    [sha(token)],
  )
}

async function openSession(res: Response, userId: number) {
  const token = randomBytes(32).toString('base64url')
  await db!.query(`INSERT INTO sessions (token, user_id, expires_at) VALUES ($1, $2, now() + interval '30 days')`, [sha(token), userId])
  res.cookie(COOKIE, token, { ...cookieOpts, maxAge: 30 * 864e5 })
}

// ——— One-time links sent by e-mail: only the token's hash is stored ———

const DURATION = { verify: '48 hours', reset: '1 hour' }
async function createToken(userId: number, purpose: keyof typeof DURATION, data: string | null = null) {
  const token = randomBytes(32).toString('base64url')
  await db!.query('INSERT INTO tokens (hash, user_id, purpose, data, expires_at) VALUES ($1, $2, $3, $4, now() + $5::interval)', [sha(token), userId, purpose, data, DURATION[purpose]])
  return token
}
const consumeToken = (t: unknown, purpose: keyof typeof DURATION) =>
  typeof t === 'string' && /^[\w-]{43}$/.test(t)
    ? one<{ user_id: number; data: string | null }>(
        'UPDATE tokens SET used_at = now() WHERE hash = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > now() RETURNING user_id, data',
        [sha(t), purpose],
      )
    : Promise.resolve(undefined)

// ——— Limits ———

const signups = limiter(10, 3600_000) // per address (IP) and per hour
const linkAsks = limiter(10, 3600_000) // "resend" and "forgot" per IP and per hour
const mailsTo = limiter(4, 3600_000) // e-mails per mailbox and per hour: nobody floods someone else's inbox
const loginIp = limiter(30, 900_000)
const loginEmail = limiter(10, 900_000)

/** Counted before the (slow) check: attempts sent at the same time cannot all slip under the limit. */
async function tryPassword(pw: unknown, stored: string, keys: [ReturnType<typeof limiter>, string][]) {
  if (keys.some(([l, k]) => l.over(k))) return 'tooMany' as const
  keys.forEach(([l, k]) => l.hit(k))
  return checkPassword(String(pw ?? ''), stored)
}

// One address, nothing a mail client would read as a list or a comment ("a@b.fr,1", "x<a@b.fr>").
const EMAIL = /^[^\s@,;:<>()[\]"\\]+@[^\s@,;:<>()[\]"\\]+\.[^\s@,;:<>()[\]"\\]+$/
const emailOf = (x: unknown) => String(x ?? '').trim().toLowerCase().slice(0, 200)
const pwOk = (x: unknown): x is string => typeof x === 'string' && x.length >= 8 && x.length <= 200
const langOf = (x: unknown): Lang => (x === 'en' ? 'en' : 'fr')
const ipOf = (req: Request) => ipKey(req.ip ?? '')
const fail = (res: Response, status: number, error: string) => void res.status(status).json({ error })

async function sendVerify(id: number, email: string, lang: Lang, name: string, hash: string) {
  if (mailsTo.hit(email)) return
  // The link activates the name and password of the sign-up it comes from (see /verify).
  const token = await createToken(id, 'verify', JSON.stringify({ name, hash }))
  await mail.verify(email, lang, name, token)
}

/** New password: other devices logged out (except `keep`), pending reset links cancelled, the owner warned. */
async function changePassword(id: number, pw: string, keep: string | null = null) {
  const u = (await one<User>('UPDATE users SET password = $2 WHERE id = $1 RETURNING name, email, lang', [id, await hashPassword(pw)]))!
  await db!.query('DELETE FROM sessions WHERE user_id = $1 AND token IS DISTINCT FROM $2', [id, keep])
  await db!.query(`UPDATE tokens SET used_at = now() WHERE user_id = $1 AND purpose = 'reset' AND used_at IS NULL`, [id])
  await mail.changed(u.email, u.lang, u.name)
}

export async function needUser(req: Request, res: Response, next: NextFunction) {
  const u = await userFromCookie(req.headers.cookie)
  if (!u) return fail(res, 401, 'loginRequired')
  res.locals.user = u
  next()
}

export async function needAdmin(req: Request, res: Response, next: NextFunction) {
  const u = await userFromCookie(req.headers.cookie)
  if (!u?.admin) return fail(res, 403, 'notAdmin')
  res.locals.user = u
  next()
}

export const auth = express.Router()
auth.use((_req, res, next) => (db ? next() : fail(res, 503, 'noDatabase')))

auth.get('/me', async (req, res) => {
  const u = await userFromCookie(req.headers.cookie)
  res.json({ user: u ? pub(u) : null })
})

// New address: account created, to activate with the e-mailed link. Known address: its owner is told, nothing is created.
// The answer is the same in both cases.
auth.post('/signup', async (req, res) => {
  if (signups.hit(ipOf(req))) return fail(res, 429, 'tooManyTries')
  const name = text(req.body?.name, 40).trim()
  const email = emailOf(req.body?.email)
  const password = req.body?.password
  const lang = langOf(req.body?.lang)
  if (!name) return fail(res, 400, 'nameEmpty')
  if (!EMAIL.test(email)) return fail(res, 400, 'badEmail')
  if (!pwOk(password)) return fail(res, 400, 'badPassword')
  const hash = await hashPassword(password)
  const created = await one<{ id: number }>('INSERT INTO users (email, name, password, lang) VALUES ($1, $2, $3, $4) ON CONFLICT (email) DO NOTHING RETURNING id', [email, name, hash, lang])
  if (created) await sendVerify(created.id, email, lang, name, hash)
  else {
    const u = await one<User & { verified_at: Date | null }>('SELECT id, name, lang, verified_at FROM users WHERE email = $1', [email])
    // Never activated: this sign-up replaces the previous one, otherwise the first comer would pick the password
    // of the account the real owner of the address activates later.
    if (u && !u.verified_at) {
      await db!.query('UPDATE users SET name = $2, password = $3, lang = $4, created_at = now() WHERE id = $1 AND verified_at IS NULL', [u.id, name, hash, lang])
      await sendVerify(u.id, email, lang, name, hash)
    } else if (u && !mailsTo.hit(email)) await mail.known(email, u.lang, u.name)
  }
  res.json({ ok: true })
})

auth.post('/resend', async (req, res) => {
  const email = emailOf(req.body?.email)
  if (!linkAsks.hit(ipOf(req))) {
    // With the password of the sign-up: otherwise the new link could activate the one chosen by somebody else
    // who signed up with this address in the meantime.
    const u = await one<User & { password: string }>('SELECT id, name, lang, password FROM users WHERE email = $1 AND verified_at IS NULL', [email])
    if ((await checkPassword(String(req.body?.password ?? ''), u?.password ?? FAKE)) && u) await sendVerify(u.id, email, u.lang, u.name, u.password)
  }
  res.json({ ok: true })
})

// The e-mailed link opens a page with a button: a mail client that opens links by itself does not activate anything.
auth.post('/verify', async (req, res) => {
  const t = await consumeToken(req.body?.token, 'verify')
  if (!t) return fail(res, 400, 'badLink')
  const { name = null, hash = null } = t.data ? JSON.parse(t.data) : {}
  const u = (await one<User>(
    `UPDATE users SET verified_at = coalesce(verified_at, now()),
       name = CASE WHEN verified_at IS NULL THEN coalesce($2, name) ELSE name END,
       password = CASE WHEN verified_at IS NULL THEN coalesce($3, password) ELSE password END
     WHERE id = $1 RETURNING id, name, email, lang, admin`,
    [t.user_id, name, hash],
  ))!
  // the links of the other sign-ups made with this address are void
  await db!.query(`UPDATE tokens SET used_at = now() WHERE user_id = $1 AND purpose = 'verify' AND used_at IS NULL`, [u.id])
  await openSession(res, u.id)
  res.json({ user: pub(u) })
})

auth.post('/login', async (req, res) => {
  const email = emailOf(req.body?.email)
  const u = await one<User & { password: string; verified_at: Date | null; banned_at: Date | null }>(
    'SELECT id, email, name, lang, admin, password, verified_at, banned_at FROM users WHERE email = $1',
    [email],
  )
  const ok = await tryPassword(req.body?.password, u?.password ?? FAKE, [[loginIp, ipOf(req)], [loginEmail, email]])
  if (ok === 'tooMany') return fail(res, 429, 'tooManyTries')
  if (!u || !ok) return fail(res, 401, 'badLogin')
  // only after the right password: nobody learns who signed up
  if (!u.verified_at) return fail(res, 403, 'notVerified')
  if (u.banned_at) return fail(res, 403, 'banned')
  if (req.body?.lang === 'fr' || req.body?.lang === 'en') {
    u.lang = req.body.lang
    await db!.query('UPDATE users SET lang = $2 WHERE id = $1', [u.id, u.lang])
  }
  await openSession(res, u.id)
  res.json({ user: pub(u) })
})

auth.post('/logout', async (req, res) => {
  const token = cookieToken(req.headers.cookie)
  if (token) await db!.query('DELETE FROM sessions WHERE token = $1', [sha(token)])
  res.clearCookie(COOKIE, cookieOpts).json({ ok: true })
})

// Always the same answer: nobody learns who has an account.
auth.post('/forgot', async (req, res) => {
  const email = emailOf(req.body?.email)
  if (!linkAsks.hit(ipOf(req))) {
    const u = await one<User>('SELECT id, name, lang FROM users WHERE email = $1', [email])
    if (u && !mailsTo.hit(email)) await mail.reset(email, u.lang, u.name, await createToken(u.id, 'reset'))
  }
  res.json({ ok: true })
})

auth.post('/reset', async (req, res) => {
  if (!pwOk(req.body?.password)) return fail(res, 400, 'badPassword')
  const t = await consumeToken(req.body?.token, 'reset')
  if (!t) return fail(res, 400, 'badLink')
  await changePassword(t.user_id, req.body.password)
  // opening the link proves the address is theirs
  const u = (await one<User & { banned_at: Date | null }>('UPDATE users SET verified_at = coalesce(verified_at, now()) WHERE id = $1 RETURNING id, name, email, lang, admin, banned_at', [t.user_id]))!
  if (u.banned_at) return fail(res, 403, 'banned')
  await openSession(res, u.id)
  res.json({ user: pub(u) })
})

/** From the account page: the current password is required (same counters as the login). */
async function currentPassword(req: Request, res: Response, field: string) {
  const u = res.locals.user as User
  const { password } = (await one<{ password: string }>('SELECT password FROM users WHERE id = $1', [u.id]))!
  const ok = await tryPassword(req.body?.[field], password, [[loginEmail, u.email]])
  if (ok === 'tooMany') fail(res, 429, 'tooManyTries')
  else if (!ok) fail(res, 400, 'wrongPassword')
  return ok === true
}

auth.post('/password', needUser, async (req, res) => {
  if (!pwOk(req.body?.next)) return fail(res, 400, 'badPassword')
  if (!(await currentPassword(req, res, 'current'))) return
  await changePassword(res.locals.user.id, req.body.next, sha(cookieToken(req.headers.cookie)!))
  res.json({ ok: true })
})

auth.post('/delete', needUser, async (req, res) => {
  if (!(await currentPassword(req, res, 'password'))) return
  // sessions, links and quizzes go with the account (ON DELETE CASCADE), then the pictures no other quiz uses
  const { rows } = await db!.query('SELECT id FROM images WHERE owner_id = $1', [res.locals.user.id])
  await db!.query('DELETE FROM users WHERE id = $1', [res.locals.user.id])
  await db!.query(`DELETE FROM images WHERE id = ANY($1) AND ${UNUSED}`, [rows.map((r) => r.id)])
  res.clearCookie(COOKIE, cookieOpts).json({ ok: true })
})

/** Pictures that no quiz and no running game refers to. */
// shortcut: reads every quiz, fine for thousands of them; keep a quiz/image table beyond that
const UNUSED = `id NOT IN (
  SELECT jsonb_path_query(questions, 'strict $.**.image') #>> '{}' FROM quizzes
  UNION SELECT jsonb_path_query(data->'room'->'quiz'->'questions', 'strict $.**.image') #>> '{}' FROM rooms)`

/** Hourly: expired sessions and links, and accounts never activated after 30 days (maybe somebody else's address). */
export async function purge() {
  await db?.query('DELETE FROM sessions WHERE expires_at < now()')
  await db?.query(`DELETE FROM tokens WHERE expires_at < now() - interval '7 days'`)
  await db?.query(`DELETE FROM users WHERE verified_at IS NULL AND created_at < now() - interval '30 days'`)
  // a day's grace: the picture was sent just before the quiz that uses it was saved
  await db?.query(`DELETE FROM images WHERE created_at < now() - interval '1 day' AND ${UNUSED}`)
  // a report's address only serves to count distinct reporters while it is pending
  await db?.query(`UPDATE reports SET ip = '' WHERE handled_at IS NOT NULL AND ip <> ''`)
  await db?.query(`DELETE FROM reports WHERE handled_at < now() - interval '1 year'`)
}
