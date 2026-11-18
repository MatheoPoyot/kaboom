import { randomUUID } from 'node:crypto'
import { cleanName, isRude } from '../shared/names.ts'
import { answerCount, correctOf, isCorrect, isMulti, rank, scoreAnswer } from '../shared/score.ts'
import { LIMITS, type Avatar, type HostView, type Phase, type PlayerResult, type PlayerView, type PublicPlayer, type QuestionView, type Quiz, type Ranked } from '../shared/types.ts'

/** Expected refusal: the message is a translation key (client side: `err.<key>`). */
export class GameError extends Error {}
export const fail = (key: string): never => {
  throw new GameError(key)
}

/** Reading time before answers open: the question shows first, then "3, 2, 1". */
export const LEAD = 3000

export type Player = PublicPlayer & {
  token: string
  ip: string
  streak: number
  joinedAt: number
  /** score and rank when the current question started, for the leaderboard animation */
  prevScore: number
  prevRank?: number
  last?: PlayerResult
}

export type Room = {
  pin: string
  hostToken: string
  hostIp: string
  quiz: Quiz
  phase: Phase
  /** current question, -1 in the lobby */
  index: number
  opensAt: number
  endsAt: number
  pausedAt?: number
  locked: boolean
  players: Player[]
  answers: Record<string, { picked: number[]; at: number }>
  /** addresses of players the host removed */
  banned: string[]
  updatedAt: number
}

export function newRoom(pin: string, quiz: Quiz, hostIp: string, now: number): Room {
  return { pin, hostToken: randomUUID(), hostIp, quiz, phase: 'lobby', index: -1, opensAt: 0, endsAt: 0, locked: false, players: [], answers: {}, banned: [], updatedAt: now }
}

const sameName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base' }) === 0

export function addPlayer(r: Room, rawName: unknown, avatar: Avatar, ip: string, now: number): Player {
  if (r.locked) fail('locked')
  if (r.phase === 'podium') fail('over')
  if (r.players.length >= LIMITS.players) fail('full')
  const name = cleanName(rawName)
  if (!name) fail('nameEmpty')
  if (isRude(name)) fail('nameRude')
  if (r.players.some((p) => sameName(p.name, name))) fail('nameTaken')
  const p: Player = { id: randomUUID().slice(0, 8), name, avatar, score: 0, connected: true, token: randomUUID(), ip, streak: 0, joinedAt: now, prevScore: 0 }
  r.players.push(p)
  return p
}

export const question = (r: Room) => r.quiz.questions[r.index]
const isLast = (r: Room) => r.index >= r.quiz.questions.length - 1
const pub = ({ id, name, avatar, score, connected }: Player): PublicPlayer => ({ id, name, avatar, score, connected })

function startQuestion(r: Room, now: number) {
  const before = new Map(rank(r.players).map((p) => [p.id, p.rank]))
  for (const p of r.players) {
    p.prevScore = p.score
    p.prevRank = before.get(p.id)
    p.last = undefined
  }
  r.index++
  r.phase = 'question'
  r.answers = {}
  r.pausedAt = undefined
  r.opensAt = now + LEAD
  r.endsAt = r.opensAt + question(r).time * 1000
}

export function submit(r: Room, pid: string, picked: unknown, now: number) {
  const q = question(r)
  if (r.phase !== 'question' || !q) fail('closed')
  if (r.pausedAt !== undefined) fail('paused')
  if (now < r.opensAt - 300) fail('tooEarly') // the phone blocks earlier taps; 300 ms of clock drift allowed
  if (r.answers[pid]) fail('already')
  const n = answerCount(q)
  const list = Array.isArray(picked) ? picked : []
  const ok = list.length > 0 && list.length <= n && new Set(list).size === list.length && list.every((i) => Number.isInteger(i) && i >= 0 && i < n)
  if (!ok || (!isMulti(q) && list.length !== 1)) fail('badAnswer')
  r.answers[pid] = { picked: list as number[], at: Math.min(Math.max(now, r.opensAt), r.endsAt) }
}

/** Every connected player has answered: no need to wait for the clock. */
export const allAnswered = (r: Room) => {
  const on = r.players.filter((p) => p.connected)
  return r.phase === 'question' && on.length > 0 && on.every((p) => r.answers[p.id])
}

function closeQuestion(r: Room) {
  const q = question(r)
  for (const p of r.players) {
    const a = r.answers[p.id]
    const correct = !!a && isCorrect(q, a.picked)
    const s = scoreAnswer(q, correct, a ? a.at - r.opensAt : 0, p.streak)
    p.score += s.points
    p.streak = s.streak
    p.last = { answered: !!a, correct, points: s.points, streak: s.streak }
  }
  r.phase = 'reveal'
  r.pausedAt = undefined
}

/** The host's "next" button: lobby → question → reveal → board → question … → podium. */
export function advance(r: Room, now: number) {
  if (r.phase === 'lobby') {
    if (!r.players.length) fail('noPlayers')
    startQuestion(r, now)
  } else if (r.phase === 'question') closeQuestion(r)
  else if (r.phase === 'reveal') r.phase = isLast(r) ? 'podium' : 'board'
  else if (r.phase === 'board') startQuestion(r, now)
  r.updatedAt = now
}

/** Pause/resume a running question: the clock (and the reading time) start again where they stopped. */
export function togglePause(r: Room, now: number) {
  if (r.phase !== 'question') fail('closed')
  if (r.pausedAt === undefined) r.pausedAt = now
  else {
    const d = now - r.pausedAt
    r.opensAt += d
    r.endsAt += d
    r.pausedAt = undefined
  }
}

/** Same room, same players, scores back to zero: nobody has to type a new PIN. */
export function replay(r: Room, now: number) {
  if (r.phase !== 'podium') fail('notOver')
  Object.assign(r, { phase: 'lobby', index: -1, answers: {}, pausedAt: undefined, updatedAt: now })
  for (const p of r.players) Object.assign(p, { score: 0, streak: 0, prevScore: 0, prevRank: undefined, last: undefined })
}

export function kick(r: Room, pid: string) {
  const p = r.players.find((x) => x.id === pid) ?? fail('noPlayer')
  r.players = r.players.filter((x) => x !== p)
  delete r.answers[pid]
  return p
}

function questionView(r: Room): QuestionView | undefined {
  const q = question(r)
  if (!q || r.phase === 'lobby') return undefined
  return {
    index: r.index,
    total: r.quiz.questions.length,
    type: q.type,
    text: q.text,
    time: q.time,
    points: q.points,
    answers: q.type === 'choice' ? q.answers.map((a) => a.text) : [],
    multi: isMulti(q),
    opensAt: r.opensAt,
    endsAt: r.endsAt,
    pausedLeft: r.pausedAt === undefined ? undefined : r.endsAt - r.pausedAt,
  }
}

const shown = (r: Room) => r.phase === 'reveal' || r.phase === 'board' || r.phase === 'podium'

/** Computed once per broadcast, shared by the host view and the 100 player views. */
export const ranking = (r: Room): Ranked[] => rank(r.players.map((p) => ({ ...pub(p), prevRank: p.prevRank, prevScore: p.prevScore })))

export function hostView(r: Room, now: number, ranked = ranking(r)): HostView {
  const q = question(r)
  let reveal: HostView['reveal']
  if (q && shown(r)) {
    const counts = Array<number>(answerCount(q)).fill(0)
    for (const a of Object.values(r.answers)) for (const i of a.picked) counts[i]++
    reveal = { correct: correctOf(q), counts }
  }
  return {
    role: 'host',
    pin: r.pin,
    phase: r.phase,
    quizTitle: r.quiz.title,
    total: r.quiz.questions.length,
    locked: r.locked,
    players: r.players.map(pub),
    question: questionView(r),
    answered: Object.keys(r.answers).length,
    reveal,
    ranking: r.phase === 'board' || r.phase === 'podium' ? ranked.slice(0, 10) : undefined,
    now,
  }
}

export function playerView(r: Room, pid: string, now: number, ranked = ranking(r)): PlayerView | null {
  const p = r.players.find((x) => x.id === pid)
  if (!p) return null
  const i = ranked.findIndex((x) => x.id === pid)
  const above = i > 0 ? ranked[i - 1] : undefined
  const q = question(r)
  return {
    role: 'player',
    pin: r.pin,
    phase: r.phase,
    me: { ...ranked[i], streak: p.streak },
    players: r.players.length,
    question: questionView(r),
    myAnswer: r.phase === 'lobby' ? undefined : r.answers[pid]?.picked,
    correct: q && shown(r) ? correctOf(q) : undefined,
    result: r.phase === 'reveal' ? p.last : undefined,
    ahead: above && (r.phase === 'board' || r.phase === 'podium') ? { name: above.name, gap: above.score - p.score } : undefined,
    now,
  }
}
