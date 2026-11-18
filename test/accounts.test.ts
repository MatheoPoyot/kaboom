// Accounts, quizzes and game snapshots against a real PostgreSQL (TEST_DATABASE_URL, emptied first).
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import pg from 'pg'
import { io, type Socket } from 'socket.io-client'

const URL_DB = process.env.TEST_DATABASE_URL
const skip = !URL_DB && 'TEST_DATABASE_URL absent'
process.env.DATABASE_URL = URL_DB ?? ''
process.env.NODE_ENV = 'test'
const PORT = 3997
const base = `http://localhost:${PORT}`
let server: typeof import('../src/server/index.ts')
let sent: typeof import('../src/server/mail.ts').sent
let pool: pg.Pool
const socks: Socket[] = []

before(async () => {
  if (skip) return
  pool = new pg.Pool({ connectionString: URL_DB })
  await pool.query('DROP SCHEMA IF EXISTS public CASCADE; DROP SCHEMA IF EXISTS migrations CASCADE; CREATE SCHEMA public')
  server = await import('../src/server/index.ts')
  sent = (await import('../src/server/mail.ts')).sent
  await server.start(PORT)
})
after(async () => {
  if (skip) return
  socks.forEach((s) => s.close())
  server.http.close()
  await pool.end()
  ;(await import('../src/server/db.ts')).db?.end()
})

/** A browser: keeps its session cookie. */
function browser() {
  let cookie = ''
  const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', cookie, ...headers }, body: body === undefined ? undefined : JSON.stringify(body) })
    const set = r.headers.get('set-cookie')
    if (set) cookie = set.split(';')[0].endsWith('=') ? '' : set.split(';')[0]
    return { status: r.status, body: (await r.json()) as any }
  }
  return { call, cookie: () => cookie }
}
const linkIn = (to: string) => sent.findLast((m) => m.to === to)!.text.match(/token=([\w-]{43})/)?.[1]

test('sign-up, e-mailed link, login, and nobody learns who has an account', { skip }, async () => {
  const ana = browser()
  const eve = browser()
  assert.equal((await ana.call('POST', '/api/auth/signup', { name: 'Ana', email: 'x', password: 'motdepasse1' })).body.error, 'badEmail')
  assert.equal((await ana.call('POST', '/api/auth/signup', { name: 'Ana', email: 'ana@ecole.fr', password: 'court' })).body.error, 'badPassword')
  assert.deepEqual((await ana.call('POST', '/api/auth/signup', { name: 'Ana', email: 'Ana@Ecole.fr', password: 'motdepasse1', lang: 'fr' })).body, { ok: true })
  const anaLink = linkIn('ana@ecole.fr')!
  assert.match(sent.at(-1)!.subject, /Active ton compte/)

  // Before activation: the right password says "not verified", a wrong one says nothing more than "bad login".
  assert.equal((await ana.call('POST', '/api/auth/login', { email: 'ana@ecole.fr', password: 'motdepasse1' })).body.error, 'notVerified')
  assert.equal((await ana.call('POST', '/api/auth/login', { email: 'ana@ecole.fr', password: 'nimportequoi' })).body.error, 'badLogin')
  assert.equal((await ana.call('POST', '/api/auth/login', { email: 'personne@ecole.fr', password: 'nimportequoi' })).body.error, 'badLogin')

  // Someone else signs up with Ana's address before she clicks: her own link still activates HER password.
  await eve.call('POST', '/api/auth/signup', { name: 'Eve', email: 'ana@ecole.fr', password: 'mot-de-eve' })
  assert.equal((await ana.call('POST', '/api/auth/verify', { token: 'x'.repeat(43) })).body.error, 'badLink')
  const v = await ana.call('POST', '/api/auth/verify', { token: anaLink })
  assert.deepEqual(v.body, { user: { name: 'Ana', email: 'ana@ecole.fr', lang: 'fr' } })
  assert.equal((await eve.call('POST', '/api/auth/verify', { token: linkIn('ana@ecole.fr') })).body.error, 'badLink', 'other sign-up links are void')
  assert.equal((await eve.call('POST', '/api/auth/login', { email: 'ana@ecole.fr', password: 'mot-de-eve' })).body.error, 'badLogin')
  assert.deepEqual((await ana.call('GET', '/api/auth/me')).body, { user: { name: 'Ana', email: 'ana@ecole.fr', lang: 'fr' } })

  // Signing up again with a verified address: same answer, the owner gets a warning instead of a link.
  assert.deepEqual((await eve.call('POST', '/api/auth/signup', { name: 'Eve', email: 'ana@ecole.fr', password: 'mot-de-eve' })).body, { ok: true })
  assert.match(sent.at(-1)!.subject, /déjà inscrite/)
  assert.equal(sent.at(-1)!.text.includes('token='), false)
  assert.deepEqual((await eve.call('POST', '/api/auth/forgot', { email: 'inconnu@ecole.fr' })).body, { ok: true })

  // Another site cannot act with Ana's cookie.
  assert.equal((await ana.call('POST', '/api/auth/logout', {}, { origin: 'https://evil.example' })).status, 403)
})

test('forgotten password: one-hour link, other devices logged out', { skip }, async () => {
  const phone = browser()
  const laptop = browser()
  await phone.call('POST', '/api/auth/login', { email: 'ana@ecole.fr', password: 'motdepasse1' })
  await laptop.call('POST', '/api/auth/forgot', { email: 'ana@ecole.fr' })
  const token = linkIn('ana@ecole.fr')!
  assert.equal((await laptop.call('POST', '/api/auth/reset', { token, password: 'court' })).body.error, 'badPassword')
  assert.equal((await laptop.call('POST', '/api/auth/reset', { token, password: 'nouveau-mdp-2' })).body.user.name, 'Ana')
  assert.match(sent.at(-1)!.subject, /mot de passe a été changé/)
  assert.equal((await laptop.call('POST', '/api/auth/reset', { token, password: 'nouveau-mdp-3' })).body.error, 'badLink', 'one use only')
  assert.equal((await phone.call('GET', '/api/auth/me')).body.user, null, 'the phone was logged out')
  assert.equal((await phone.call('POST', '/api/auth/login', { email: 'ana@ecole.fr', password: 'motdepasse1' })).body.error, 'badLogin')
  assert.equal((await laptop.call('POST', '/api/auth/password', { current: 'faux-mdp-1', next: 'encore-un-3' })).body.error, 'wrongPassword')
  assert.deepEqual((await laptop.call('POST', '/api/auth/password', { current: 'nouveau-mdp-2', next: 'encore-un-3' })).body, { ok: true })
  assert.equal((await laptop.call('GET', '/api/auth/me')).body.user.name, 'Ana', 'the device that changed it stays logged in')
})

test('quizzes: owner only, drafts saved, launched only when complete, snapshot while playing', { skip }, async () => {
  const ana = browser()
  await ana.call('POST', '/api/auth/login', { email: 'ana@ecole.fr', password: 'encore-un-3' })
  assert.equal((await browser().call('GET', '/api/quizzes')).status, 401)
  const { id } = (await ana.call('POST', '/api/quizzes', { lang: 'fr' })).body
  assert.match(id, /^[\w-]{11}$/)
  const draft = (await ana.call('GET', `/api/quizzes/${id}`)).body
  assert.equal(draft.questions.length, 1)

  const put = await ana.call('PUT', `/api/quizzes/${id}`, { ...draft, title: 'Mon quiz' })
  assert.deepEqual(put.body.problems.map((p: any) => p.key), ['noText', 'noAnswerText', 'noAnswerText', 'noAnswerText', 'noAnswerText', 'noCorrect'])
  const full = {
    title: 'Mon quiz', lang: 'fr',
    questions: [{ type: 'choice', text: '2 + 2 ?', time: 10, points: 1, answers: [{ text: '3' }, { text: '4', correct: true }] }, { type: 'tf', text: 'Vrai ?', correct: true }],
  }
  assert.deepEqual((await ana.call('PUT', `/api/quizzes/${id}`, full)).body, { ok: true, problems: [] })
  const list = (await ana.call('GET', '/api/quizzes')).body
  assert.deepEqual(list.map((q: any) => [q.title, q.count, q.playable]), [['Mon quiz', 2, true]])

  // Someone else: never sees, edits, copies or launches it.
  const eve = browser()
  await eve.call('POST', '/api/auth/signup', { name: 'Eve', email: 'eve@ecole.fr', password: 'mot-de-eve' })
  await eve.call('POST', '/api/auth/verify', { token: linkIn('eve@ecole.fr') })
  assert.equal((await eve.call('GET', `/api/quizzes/${id}`)).status, 404)
  assert.equal((await eve.call('PUT', `/api/quizzes/${id}`, full)).status, 404)
  assert.equal((await eve.call('POST', `/api/quizzes/${id}/duplicate`)).status, 404)

  const sock = (cookie: string) => {
    const s = io(base, { transports: ['websocket'], forceNew: true, extraHeaders: cookie ? { cookie } : {} })
    socks.push(s)
    return (ev: string, p: unknown = {}) => s.emitWithAck(ev, p) as Promise<any>
  }
  assert.equal((await sock(eve.cookie())('host:create', { quizId: id })).error, 'noQuiz')
  assert.equal((await sock('')('host:create', { quizId: id })).error, 'noQuiz')
  const host = sock(ana.cookie())
  const { pin } = await host('host:create', { quizId: id })
  assert.match(pin, /^\d{6}$/)

  // The running game is saved (debounced), then forgotten when it ends.
  await new Promise((r) => setTimeout(r, 1300))
  const saved = (await import('../src/server/snapshots.ts')).loadAll
  assert.deepEqual((await saved()).map((r) => [r.pin, r.quiz.title]), [[pin, 'Mon quiz']])
  await host('host:end')
  await new Promise((r) => setTimeout(r, 200))
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM rooms')).rows[0].n, 0)

  const copy = (await ana.call('POST', `/api/quizzes/${id}/duplicate`)).body.id
  assert.equal((await ana.call('GET', `/api/quizzes/${copy}`)).body.title, 'Copie de Mon quiz')
  await ana.call('DELETE', `/api/quizzes/${copy}`)
  assert.equal((await ana.call('GET', '/api/quizzes')).body.length, 1)

  // Deleting the account takes the quizzes along.
  assert.equal((await ana.call('POST', '/api/auth/delete', { password: 'faux-mdp-1' })).body.error, 'wrongPassword')
  assert.deepEqual((await ana.call('POST', '/api/auth/delete', { password: 'encore-un-3' })).body, { ok: true })
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM quizzes')).rows[0].n, 0)
})
