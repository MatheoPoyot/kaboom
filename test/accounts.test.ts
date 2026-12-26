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

  // Eve signs up with Leo's address, then asks for the link to be sent again: only the sign-up's own password gets one.
  await eve.call('POST', '/api/auth/signup', { name: 'Eve', email: 'leo@ecole.fr', password: 'mot-de-eve' })
  const mails = sent.length
  assert.deepEqual((await ana.call('POST', '/api/auth/resend', { email: 'leo@ecole.fr', password: 'mot-de-leo' })).body, { ok: true })
  assert.equal(sent.length, mails)
  await eve.call('POST', '/api/auth/resend', { email: 'leo@ecole.fr', password: 'mot-de-eve' })
  assert.equal(sent.length, mails + 1)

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

let hosts = 0
/** A host with a verified account, logged in. */
async function host(name: string, email: string) {
  const b = browser()
  // each host signs up from their own address: 10 sign-ups an hour per address
  await b.call('POST', '/api/auth/signup', { name, email, password: 'motdepasse1' }, { 'x-forwarded-for': `10.0.0.${++hosts}` })
  await b.call('POST', '/api/auth/verify', { token: linkIn(email) })
  return b
}
const quiz = (extra: object) => ({
  title: 'La Révolution française', description: 'Dates et personnages', lang: 'fr', subject: 'history', level: 'middle',
  questions: [{ type: 'choice', text: 'Prise de la Bastille ?', answers: [{ text: '1789', correct: true }, { text: '1815' }] }, { type: 'type', text: 'Roi guillotiné ?', accepted: ['Louis XVI'] }],
  ...extra,
})

test('library: only complete public quizzes, search without accents, filters, previews without answers', { skip }, async () => {
  const ana = await host('Ana', 'ana2@ecole.fr')
  const anon = browser()
  const make = async (extra: object) => {
    const { id } = (await ana.call('POST', '/api/quizzes', {})).body
    await ana.call('PUT', `/api/quizzes/${id}`, quiz(extra))
    return id as string
  }
  const pub = await make({ visibility: 'public' })
  const draft = await make({ visibility: 'public', title: 'Brouillon', questions: [{ type: 'choice', text: '' }] })
  const linked = await make({ visibility: 'link', title: 'Par lien' })
  const priv = await make({ title: 'Secret' })

  const list = async (qs = '') => (await anon.call('GET', `/api/library?${qs}`)).body.quizzes.map((q: any) => q.id)
  assert.deepEqual(await list(), [pub], 'drafts, link-only and private quizzes are not listed')
  assert.deepEqual(await list('q=REVOLUTION francaise'), [pub])
  assert.deepEqual(await list('q=napoleon'), [])
  assert.deepEqual(await list('subject=history&level=middle&lang=fr'), [pub])
  assert.deepEqual(await list('subject=math'), [])
  assert.ok(draft)

  const preview = (await anon.call('GET', `/api/library/${pub}`)).body
  assert.deepEqual(preview.questions, [{ type: 'choice', text: 'Prise de la Bastille ?' }, { type: 'type', text: 'Roi guillotiné ?' }])
  assert.equal(JSON.stringify(preview).includes('Louis XVI'), false, 'never the answers')
  assert.equal(preview.author, 'Ana')
  assert.equal((await anon.call('GET', `/api/library/${linked}`)).body.title, 'Par lien', 'reachable by its link')
  assert.equal((await anon.call('GET', `/api/library/${priv}`)).status, 404)

  // Anybody can launch a shared quiz without an account; never a private one.
  const s = io(base, { transports: ['websocket'], forceNew: true })
  socks.push(s)
  const ask = (ev: string, p: unknown) => s.emitWithAck(ev, p) as Promise<any>
  assert.match((await ask('host:create', { quizId: linked })).pin, /^\d{6}$/)
  assert.equal((await ask('host:create', { quizId: priv })).error, 'noQuiz')
})

test('likes, copies, reports that hide a quiz, moderation and bans', { skip }, async () => {
  const ana = browser()
  await ana.call('POST', '/api/auth/login', { email: 'ana2@ecole.fr', password: 'motdepasse1' })
  const bob = await host('Bob', 'bob@ecole.fr')
  const [pub] = (await bob.call('GET', '/api/library')).body.quizzes.map((q: any) => q.id)
  assert.equal((await browser().call('POST', `/api/library/${pub}/like`)).status, 401)
  assert.deepEqual((await bob.call('POST', `/api/library/${pub}/like`)).body, { liked: true, likes: 1 })
  assert.deepEqual((await bob.call('POST', `/api/library/${pub}/like`)).body, { liked: false, likes: 0 })
  await bob.call('POST', `/api/library/${pub}/like`)

  const copy = (await bob.call('POST', `/api/library/${pub}/duplicate`)).body.id
  const mine = (await bob.call('GET', '/api/quizzes')).body
  assert.deepEqual(mine.map((q: any) => [q.id, q.visibility, q.playable]), [[copy, 'private', true]])

  // Three different addresses report it: hidden until a moderator decides.
  const report = (ip: string) => browser().call('POST', `/api/library/${pub}/report`, { reason: 'inappropriate', details: 'Pas pour des élèves' }, { 'x-forwarded-for': ip })
  await report('10.0.0.1')
  await report('10.0.0.1')
  await report('10.0.0.2')
  assert.equal((await bob.call('GET', '/api/library')).body.quizzes.length, 1, 'two addresses are not enough')
  await report('10.0.0.3')
  assert.equal((await bob.call('GET', '/api/library')).body.quizzes.length, 0)

  assert.equal((await bob.call('GET', '/api/admin')).status, 403)
  await pool.query(`UPDATE users SET admin = true WHERE email = 'bob@ecole.fr'`)
  assert.equal((await bob.call('GET', '/api/auth/me')).body.user.admin, true)
  const queue = (await bob.call('GET', '/api/admin')).body
  assert.equal(queue[0].id, pub)
  assert.equal(queue[0].reports.length, 4)
  await bob.call('POST', `/api/admin/quizzes/${pub}/hide`, { hidden: false })
  assert.equal((await bob.call('GET', '/api/library')).body.quizzes.length, 1, 'put back')
  assert.equal((await bob.call('GET', '/api/admin')).body.length, 0, 'reports handled')

  // Ban: no more login, sessions gone, shared quizzes gone, cannot be launched.
  await bob.call('POST', `/api/admin/quizzes/${pub}/ban`)
  assert.equal((await ana.call('GET', '/api/auth/me')).body.user, null)
  assert.equal((await browser().call('POST', '/api/auth/login', { email: 'ana2@ecole.fr', password: 'motdepasse1' })).body.error, 'banned')
  assert.equal((await bob.call('GET', '/api/library')).body.quizzes.length, 0)
  const s = io(base, { transports: ['websocket'], forceNew: true })
  socks.push(s)
  assert.equal(((await s.emitWithAck('host:create', { quizId: pub })) as any).error, 'noQuiz')
})

test('pictures: JPEG only, for hosts only, shown in the game, kept while a quiz uses them', { skip }, async () => {
  const cleo = await host('Cleo', 'cleo@ecole.fr')
  const dan = await host('Dan', 'dan@ecole.fr')
  const jpeg = (n = 10) => 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(n)]).toString('base64')
  const add = async (data: string, who = cleo) => (await who.call('POST', '/api/images', { data })).body
  assert.equal((await browser().call('POST', '/api/images', { data: jpeg() })).status, 401)
  for (const bad of ['', 'data:image/jpeg;base64,', jpeg(200_000), 'data:image/svg+xml;base64,PHN2Zz4=', 'data:image/jpeg;base64,' + Buffer.from('<script>').toString('base64')]) assert.equal((await add(bad)).error, 'badImage')
  const [used, asked, shared, orphan] = [(await add(jpeg())).id, (await add(jpeg())).id, (await add(jpeg())).id, (await add(jpeg())).id]

  const r = await fetch(`${base}/api/images/${used}`)
  assert.deepEqual([r.status, r.headers.get('content-type'), r.headers.get('x-content-type-options')], [200, 'image/jpeg', 'nosniff'])
  assert.match(r.headers.get('cache-control')!, /immutable/)
  assert.equal((await r.arrayBuffer()).byteLength, 13)
  assert.equal((await fetch(`${base}/api/images/${'x'.repeat(11)}`)).status, 404)

  const make = async (image: string, visibility: string) => {
    const { id } = (await cleo.call('POST', '/api/quizzes', {})).body
    const q = quiz({ visibility, questions: [{ type: 'choice', text: 'Quel jeu ?', image: visibility === 'private' ? asked : undefined, answers: [{ text: '', image, correct: true }, { text: 'Autre' }] }] })
    assert.deepEqual((await cleo.call('PUT', `/api/quizzes/${id}`, q)).body.problems, [])
    return id as string
  }
  const priv = await make(used, 'private')
  const pub = await make(shared, 'public')
  assert.equal(JSON.stringify((await dan.call('GET', `/api/library/${pub}`)).body).includes(shared), false, 'the preview shows no answer, not even its picture')

  const s = io(base, { transports: ['websocket'], forceNew: true, extraHeaders: { cookie: cleo.cookie() } })
  socks.push(s)
  const ask = (ev: string, p: unknown = {}) => s.emitWithAck(ev, p) as Promise<any>
  const { pin } = await ask('host:create', { quizId: priv })
  const player = io(base, { transports: ['websocket'], forceNew: true })
  socks.push(player)
  assert.ok((await player.emitWithAck('join', { pin, name: 'Zoé' })).token)
  const view = new Promise<any>((ok) => s.on('view', (v) => v.question && ok(v)))
  assert.equal((await ask('host:next')).error, undefined)
  const { question } = await view
  assert.deepEqual([question.image, question.images], [asked, [used, null]], 'sent with the question')

  const { purge } = await import('../src/server/auth.ts')
  const left = async () => (await pool.query('SELECT id FROM images')).rows.map((x) => x.id).sort()
  await purge()
  assert.equal((await left()).length, 4, 'a day of grace')
  await pool.query(`UPDATE images SET created_at = now() - interval '2 days'`)
  await cleo.call('DELETE', `/api/quizzes/${priv}`)
  await new Promise((ok) => setTimeout(ok, 1200)) // the running game is saved
  await purge()
  assert.deepEqual(await left(), [used, asked, shared].sort(), `${orphan} is gone; a running game keeps its pictures`)
  await ask('host:end')
  await new Promise((ok) => setTimeout(ok, 200))

  await pool.query('UPDATE quizzes SET hidden_at = now() WHERE id = $1', [pub])
  await pool.query(`UPDATE quizzes SET questions = jsonb_set(questions, '{0,image}', to_jsonb($2::text)) WHERE id = $1`, [pub, asked])
  await pool.query(`UPDATE users SET admin = true WHERE email = 'dan@ecole.fr'`)
  assert.deepEqual((await dan.call('GET', '/api/admin')).body.find((q: any) => q.id === pub).images.sort(), [asked, shared].sort(), 'the moderator sees each picture once')
  await pool.query('UPDATE quizzes SET hidden_at = NULL WHERE id = $1', [pub])

  // The account goes away: its pictures too, except the one Dan copied.
  await dan.call('POST', `/api/library/${pub}/duplicate`)
  assert.deepEqual((await cleo.call('POST', '/api/auth/delete', { password: 'motdepasse1' })).body, { ok: true })
  assert.deepEqual(await left(), [asked, shared].sort())
})
