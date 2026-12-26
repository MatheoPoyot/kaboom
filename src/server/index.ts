import express, { type NextFunction, type Request, type Response } from 'express'
import { randomBytes, randomInt, randomUUID } from 'node:crypto'
import { createServer, type IncomingHttpHeaders } from 'node:http'
import path from 'node:path'
import { Server, type Socket } from 'socket.io'
import { DEMOS, findDemo } from '../shared/demo.ts'
import { cleanAvatar } from '../shared/names.ts'
import { REACTIONS } from '../shared/types.ts'
import {
  addPlayer,
  advance,
  allAnswered,
  chooseTeam,
  fail,
  GameError,
  hostView,
  kick,
  moveToTeam,
  newRoom,
  playerView,
  ranking,
  replay,
  setTeams,
  shuffleTeams,
  submit,
  teamRanking,
  togglePause,
  type Room,
} from './game.ts'
import { admin } from './admin.ts'
import { auth, purge, userFromCookie } from './auth.ts'
import { db } from './db.ts'
import { images } from './images.ts'
import { library } from './library.ts'
import { clientIp, limiter } from './limit.ts'
import { migrate } from './migrate.ts'
import { playableQuiz, quizzes } from './quizzes.ts'
import { flushAll, forget, loadAll, save } from './snapshots.ts'

const CSP =
  "default-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self' ws: wss:; " +
  "frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
const MAX_ROOMS = 500
const IDLE = 3 * 3600_000
const PROD = process.env.NODE_ENV === 'production'

/** A request sent by another site: Sec-Fetch-Site says so, otherwise Origin is compared with Host. */
function crossSite(h: IncomingHttpHeaders) {
  const site = h['sec-fetch-site']
  if (site) return site === 'cross-site' || site === 'same-site'
  if (!h.origin) return false
  try {
    return new URL(h.origin).host !== h.host
  } catch {
    return true // "null" or unreadable
  }
}

const app = express()
app.set('trust proxy', 1)
app.disable('x-powered-by')
app.use((_req, res, next) => {
  res.set({ 'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin' })
  next()
})
// The API speaks JSON only: a cross-site form cannot send it, and cross-site requests are refused anyway (CSRF).
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store')
  if (req.method !== 'GET' && crossSite(req.headers)) return void res.status(403).json({ error: 'crossSite' })
  next()
})
app.use('/api', express.json({ limit: '300kb' }))
app.use('/api/auth', auth)
app.use('/api/quizzes', quizzes)
app.use('/api/library', library)
app.use('/api/images', images)
app.use('/api/admin', admin)
// For uptime monitoring: also says whether the database answers.
app.get('/api/health', async (_req, res) => {
  const database = db ? await db.query('SELECT 1').then(() => true, () => false) : null
  res.status(database === false ? 503 : 200).json({ ok: database !== false, database, rooms: rooms.size })
})
app.get('/api/demos', (_req, res) =>
  void res.json(DEMOS.map(({ id, title, description, lang, questions }) => ({ id, title, description, lang, count: questions.length }))),
)

app.use('/api', (_req, res) => void res.status(404).json({ error: 'notFound' }))

const dist = path.resolve(import.meta.dirname, '../../dist')
app.use(express.static(dist, { maxAge: '1h', index: false }))
app.get('/{*any}', (_req, res) => res.sendFile(path.join(dist, 'index.html'), { maxAge: 0 }))
// Malformed requests: a short JSON answer, never a stack trace.
app.use((err: { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
  const status = Number.isInteger(err?.status) ? err.status! : 500
  if (status >= 500) console.error('[http]', err)
  res.status(status).json({ error: status >= 500 ? 'server' : 'badRequest' })
})

export const http = createServer(app)
// Same rule for sockets: another site may not open one with the host's session cookie.
const io = new Server(http, { maxHttpBufferSize: 16_000, allowRequest: (req, ok) => ok(null, !crossSite(req.headers)) })

export const rooms = new Map<string, Room>()
/** `remote`: a host socket opened from the phone remote control (it may not create codes or revoke). */
type Data = { pin?: string; pid?: string; host?: boolean; remote?: boolean }
const dataOf = (s: Socket) => s.data as Data
const socketsIn = (pin: string) => [...(io.sockets.adapter.rooms.get(pin) ?? [])].flatMap((id) => io.sockets.sockets.get(id) ?? [])

/** Sends each socket of the room its own view: the host sees everything, a player only what is theirs. */
function broadcast(r: Room, hostOnly = false) {
  save(r)
  const now = Date.now()
  const ranked = ranking(r)
  const teams = teamRanking(r)
  const sockets = socketsIn(r.pin)
  const hv = { ...hostView(r, now, ranked), remotes: sockets.filter((s) => dataOf(s).remote).length }
  for (const s of sockets) {
    const d = dataOf(s)
    if (d.host) s.emit('view', hv)
    else if (d.pid && !hostOnly) s.emit('view', playerView(r, d.pid, now, ranked, teams))
  }
}

// Joins and answers come in bursts (100 phones): one coalesced broadcast every 250 ms at most.
const soon = new Map<string, { timer: NodeJS.Timeout; hostOnly: boolean }>()
function later(r: Room, hostOnly = false) {
  const s = soon.get(r.pin)
  if (s) return void (s.hostOnly &&= hostOnly)
  soon.set(r.pin, {
    hostOnly,
    timer: setTimeout(() => {
      const { hostOnly: h } = soon.get(r.pin)!
      soon.delete(r.pin)
      if (rooms.get(r.pin) === r) broadcast(r, h)
    }, 250),
  })
}

/** Phase change: everybody at once, and the question clock armed again. */
function commit(r: Room) {
  clearTimeout(soon.get(r.pin)?.timer)
  soon.delete(r.pin)
  arm(r)
  broadcast(r)
}
const step = (r: Room) => {
  advance(r, Date.now())
  commit(r)
  // demo ids never match: only hosts' quizzes count their games
  if (r.phase === 'podium') db?.query('UPDATE quizzes SET plays = plays + 1 WHERE id = $1', [r.quiz.id]).catch((e) => console.error('[db] plays', e.message))
}

// The server owns the clock: the question closes at endsAt even if nobody touches anything.
const clocks = new Map<string, NodeJS.Timeout>()
function arm(r: Room) {
  clearTimeout(clocks.get(r.pin))
  clocks.delete(r.pin)
  if (r.phase !== 'question' || r.pausedAt !== undefined) return
  const index = r.index
  clocks.set(
    r.pin,
    setTimeout(() => {
      clocks.delete(r.pin)
      if (rooms.get(r.pin) === r && r.phase === 'question' && r.index === index) step(r)
    }, Math.max(0, r.endsAt - Date.now())).unref(),
  )
}

function closeRoom(r: Room) {
  clearTimeout(clocks.get(r.pin))
  clocks.delete(r.pin)
  clearTimeout(soon.get(r.pin)?.timer)
  soon.delete(r.pin)
  rooms.delete(r.pin)
  forget(r)
  for (const s of socketsIn(r.pin)) {
    s.emit('ended')
    s.leave(r.pin)
    s.data = {}
  }
}

function newPin() {
  for (;;) {
    const pin = String(randomInt(100_000, 1_000_000))
    if (!rooms.has(pin)) return pin
  }
}

const ipOf = (s: Socket) => clientIp(s.handshake.headers['x-forwarded-for'], s.handshake.address)
const creates = limiter(30, 3600_000) // games per address and per hour
const misses = limiter(30, 600_000) // wrong PINs per address and per 10 min…
const socketMisses = limiter(10, 60_000) // …and per socket and per minute

type Ack = (r: Record<string, unknown>) => void
/** Wraps a handler: refusals go back to the caller as a translation key, crashes never reach the client. */
const on = (s: Socket, ev: string, fn: (p: Record<string, unknown>) => unknown) =>
  s.on(ev, async (p: unknown, ack?: Ack) => {
    if (typeof p === 'function') [p, ack] = [undefined, p as Ack]
    const reply = typeof ack === 'function' ? ack : () => {}
    try {
      const out = await fn(typeof p === 'object' && p ? (p as Record<string, unknown>) : {})
      reply({ ok: true, ...(out as object) })
    } catch (e) {
      if (!(e instanceof GameError)) console.error(`[${ev}]`, e)
      reply({ error: e instanceof GameError ? e.message : 'server' })
    }
  })

function hosting(s: Socket) {
  const d = dataOf(s)
  const r = d.pin ? rooms.get(d.pin) : undefined
  if (!r || !d.host) fail('notHost')
  r!.updatedAt = Date.now()
  return r!
}
function playing(s: Socket) {
  const d = dataOf(s)
  const r = d.pin ? rooms.get(d.pin) : undefined
  const p = r?.players.find((x) => x.id === d.pid)
  if (!r || !p) fail('notInRoom')
  return { r: r!, p: p! }
}

/** The socket stops standing for its player (disconnect, or moving elsewhere). */
function unbind(s: Socket) {
  const { pin, pid, remote } = dataOf(s)
  s.data = {}
  const r = pin ? rooms.get(pin) : undefined
  if (!r) return
  s.leave(r.pin)
  if (remote) return later(r, true) // the big screen shows how many remotes are connected
  const p = r.players.find((x) => x.id === pid)
  if (!p || socketsIn(r.pin).some((o) => dataOf(o).pid === pid)) return
  p.connected = false
  if (allAnswered(r)) step(r)
  else later(r)
}

function bind(s: Socket, r: Room, d: Data) {
  if (dataOf(s).pin) unbind(s)
  s.data = { pin: r.pin, ...d } satisfies Data
  s.join(r.pin)
  const p = d.pid && r.players.find((x) => x.id === d.pid)
  if (p) p.connected = true
  if (d.host) return d.remote ? broadcast(r, true) : void s.emit('view', { ...hostView(r, Date.now()), remotes: socketsIn(r.pin).filter((o) => dataOf(o).remote).length })
  s.emit('view', playerView(r, d.pid!, Date.now()))
  later(r)
}

const lastReaction = new Map<string, number>()
setInterval(() => lastReaction.clear(), 3600_000).unref()

const pinOf = (x: unknown) => (typeof x === 'string' && /^\d{6}$/.test(x) ? x : '')

io.on('connection', (s) => {
  // No human sends 20 events a second: cut the socket instead of broadcasting in a loop.
  let since = 0
  let count = 0
  s.use((_ev, next) => {
    if (Date.now() - since > 1000) [since, count] = [Date.now(), 0]
    if (++count > 20) return void s.disconnect(true)
    next()
  })

  on(s, 'host:create', async (p) => {
    if (rooms.size >= MAX_ROOMS) fail('busy')
    if (creates.hit(ipOf(s))) fail('tooManyGames')
    // a demo, or one of the host's own quizzes (session cookie of the handshake), complete
    const quiz = findDemo(p.quizId) ?? (await playableQuiz(p.quizId, await userFromCookie(s.handshake.headers.cookie))) ?? fail('noQuiz')
    const r = newRoom(newPin(), quiz, ipOf(s), Date.now())
    rooms.set(r.pin, r)
    save(r) // a fresh lobby survives a restart too, before anybody joins
    bind(s, r, { host: true })
    return { pin: r.pin, token: r.hostToken }
  })

  on(s, 'host:join', (p) => {
    const r = rooms.get(pinOf(p.pin))
    if (!r) fail('roomNotFound')
    // the remote control's first visit: a one-time code from the QR, traded for the host token
    if (typeof p.code === 'string' && r!.remote && p.code === r!.remote.code && Date.now() < r!.remote.until) {
      r!.remote = undefined
      bind(s, r!, { host: true, remote: true })
      return { token: r!.hostToken }
    }
    if (p.token !== r!.hostToken) fail('roomNotFound')
    bind(s, r!, { host: true, remote: p.remote === true })
  })

  /** A code for the remote-control QR: valid 2 minutes, once. Only the big screen may ask. */
  on(s, 'host:remoteCode', () => {
    const r = hosting(s)
    if (dataOf(s).remote) fail('notHost')
    r.remote = { code: randomBytes(9).toString('base64url'), until: Date.now() + 120_000 }
    return { code: r.remote.code }
  })

  /** Someone else scanned the remote QR: cut every remote, and change the host token. */
  on(s, 'host:revoke', () => {
    const r = hosting(s)
    if (dataOf(s).remote) fail('notHost')
    r.remote = undefined
    r.hostToken = randomUUID()
    for (const o of socketsIn(r.pin))
      if (dataOf(o).remote) {
        o.emit('kicked')
        o.leave(r.pin)
        o.data = {}
      }
    broadcast(r, true)
    return { token: r.hostToken }
  })

  on(s, 'host:teams', (p) => {
    const r = hosting(s)
    setTeams(r, p.mode, p.count)
    broadcast(r)
  })

  on(s, 'host:shuffle', () => {
    const r = hosting(s)
    shuffleTeams(r)
    broadcast(r)
  })

  on(s, 'host:move', (p) => {
    const r = hosting(s)
    moveToTeam(r, String(p.pid), p.team)
    broadcast(r)
  })

  on(s, 'host:next', () => step(hosting(s)))

  on(s, 'host:pause', () => {
    const r = hosting(s)
    togglePause(r, Date.now())
    commit(r)
  })

  on(s, 'host:lock', () => {
    const r = hosting(s)
    r.locked = !r.locked
    broadcast(r, true)
  })

  on(s, 'host:kick', (p) => {
    const r = hosting(s)
    const gone = kick(r, String(p.pid))
    // This address may not come back under another name. Never the host's own address (same Wi-Fi at school).
    if (gone.ip !== r.hostIp && !r.banned.includes(gone.ip)) r.banned = [...r.banned, gone.ip].slice(-200)
    for (const o of socketsIn(r.pin)) {
      if (dataOf(o).pid !== gone.id) continue
      o.emit('kicked')
      o.leave(r.pin)
      o.data = {}
    }
    if (allAnswered(r)) step(r)
    else later(r)
  })

  on(s, 'host:replay', () => {
    const r = hosting(s)
    replay(r, Date.now())
    commit(r)
  })

  on(s, 'host:end', () => closeRoom(hosting(s)))

  on(s, 'join', (p) => {
    const ip = ipOf(s)
    const r = rooms.get(pinOf(p.pin))
    const known = r && typeof p.token === 'string' ? r.players.find((x) => x.token === p.token) : undefined
    if (known) {
      bind(s, r!, { pid: known.id })
      return { token: known.token }
    }
    // A 6-digit PIN can be guessed: wrong PINs are counted, per address and per socket.
    if (misses.over(ip) || socketMisses.over(s.id)) fail('tooManyTries')
    if (!r) {
      misses.hit(ip)
      socketMisses.hit(s.id)
      fail('roomNotFound')
    }
    if (r!.banned.includes(ip)) fail('kicked')
    if (r!.locked) fail('locked')
    if (p.name === undefined) return { needName: true }
    const pl = addPlayer(r!, p.name, cleanAvatar(p.avatar), ip, Date.now())
    bind(s, r!, { pid: pl.id })
    return { token: pl.token }
  })

  on(s, 'answer', (p) => {
    const { r, p: pl } = playing(s)
    if (p.q !== r.index) fail('closed')
    submit(r, pl.id, p.picked, Date.now())
    if (allAnswered(r)) step(r)
    else later(r, true)
  })

  on(s, 'team', (p) => {
    const { r, p: pl } = playing(s)
    chooseTeam(r, pl.id, p.team)
    later(r)
  })

  // Reactions float on the big screen: at most one per second and per player, never during a question.
  on(s, 'react', (p) => {
    const { r, p: pl } = playing(s)
    const now = Date.now()
    if (r.phase === 'question' || !Number.isInteger(p.e) || (p.e as number) < 0 || (p.e as number) >= REACTIONS.length) fail('closed')
    if (now - (lastReaction.get(pl.id) ?? 0) < 1000) return
    lastReaction.set(pl.id, now)
    for (const o of socketsIn(r.pin)) if (dataOf(o).host && !dataOf(o).remote) o.emit('reaction', { e: p.e })
  })

  on(s, 'leave', () => {
    const { r, p } = playing(s)
    kick(r, p.id)
    s.leave(r.pin)
    s.data = {}
    if (allAnswered(r)) step(r)
    else later(r)
  })

  s.on('disconnect', () => unbind(s))
})

/** Games left alone for 3 hours are forgotten (nothing is kept after a game). */
export function cleanup(now = Date.now()) {
  for (const r of rooms.values()) if (now - r.updatedAt > IDLE && !socketsIn(r.pin).some((s) => dataOf(s).host)) closeRoom(r)
}

export async function start(port = Number(process.env.PORT ?? 3100)) {
  if (db) {
    // in production, migrations run before the restart, with the owner role (README)
    if (!PROD) await migrate(db)
    for (const r of await loadAll()) {
      rooms.set(r.pin, r)
      arm(r)
    }
    if (rooms.size) console.log(`[db] ${rooms.size} partie(s) reprise(s)`)
    setInterval(() => purge().catch((e) => console.error('[db] purge', e.message)), 3600_000).unref()
  } else console.warn('[db] DATABASE_URL absent : quiz de démo seulement (pas de comptes ni de sauvegarde des parties)')
  setInterval(cleanup, 600_000).unref()
  await new Promise<void>((ok) => http.listen(port, process.env.HOST, ok)) // HOST=127.0.0.1 behind the reverse proxy
  console.log(`Kaboom → http://localhost:${port}`)
}

async function shutdown() {
  await flushAll(rooms)
  process.exit(0)
}

if (import.meta.main) {
  process.on('SIGTERM', shutdown)
  process.on('SIGINT', shutdown)
  await start()
}
