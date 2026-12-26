import { randomUUID } from 'node:crypto'
import { cleanName, isRude } from '../shared/names.ts'
import { text } from '../shared/quiz.ts'
import { answerCount, correctOf, grade, isMulti, matches, normalize, rank } from '../shared/score.ts'
import {
  LIMITS,
  type Answer,
  type Avatar,
  type HostView,
  type Phase,
  type PlayerResult,
  type PlayerView,
  type PublicPlayer,
  type Question,
  type QuestionView,
  type Quiz,
  type Ranked,
  type Reveal,
  type Solution,
  TEAM_LIMITS,
  type TeamRank,
  type Teams,
} from '../shared/types.ts'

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
  /** order questions store the items' original indexes; see `shuffle` */
  answers: Record<string, { picked: Answer; at: number }>
  /** order questions: original index of the item shown at each position (the same shuffle for everybody) */
  shuffle: number[]
  /** addresses of players the host removed */
  banned: string[]
  teams: Teams | null
  /** one-time code shown in the "remote control" QR, valid 2 minutes */
  remote?: { code: string; until: number }
  updatedAt: number
}

export function newRoom(pin: string, quiz: Quiz, hostIp: string, now: number): Room {
  return { pin, hostToken: randomUUID(), hostIp, quiz, phase: 'lobby', index: -1, opensAt: 0, endsAt: 0, locked: false, players: [], answers: {}, shuffle: [], banned: [], teams: null, updatedAt: now }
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
  // random teams fill as people arrive; once the game runs, a late comer joins the smallest team
  if (r.teams && (r.teams.mode === 'random' || r.phase !== 'lobby')) p.team = smallestTeam(r)
  return p
}

// ——— Teams ———

/** The emptiest team (ties broken at random, so the first teams do not always get the extra player). */
function smallestTeam(r: Room) {
  const sizes = Array.from({ length: r.teams!.count }, (_, t) => r.players.filter((p) => p.team === t).length)
  const min = Math.min(...sizes)
  const candidates = sizes.flatMap((n, t) => (n === min ? [t] : []))
  return candidates[Math.floor(Math.random() * candidates.length)]
}

/** Everybody dealt again into balanced teams, in a random order. */
export function shuffleTeams(r: Room) {
  if (!r.teams || r.phase !== 'lobby') fail('closed')
  shuffle([...r.players]).forEach((p, i) => (p.team = i % r.teams!.count))
}

/** Solo (`off`), random teams or teams picked by the players: only in the lobby. */
export function setTeams(r: Room, mode: unknown, count: unknown) {
  if (r.phase !== 'lobby') fail('closed')
  if (mode !== 'random' && mode !== 'choose') {
    r.teams = null
    for (const p of r.players) p.team = undefined
    return
  }
  const n = Number.isInteger(count) ? Math.min(TEAM_LIMITS.max, Math.max(TEAM_LIMITS.min, count as number)) : 2
  r.teams = { mode, count: n, offset: r.teams?.offset ?? Math.floor(Math.random() * 8) }
  if (mode === 'random') shuffleTeams(r)
  else for (const p of r.players) if (p.team !== undefined && p.team >= n) p.team = undefined
}

const teamOk = (r: Room, team: unknown): team is number => !!r.teams && Number.isInteger(team) && (team as number) >= 0 && (team as number) < r.teams.count

/** The host moves someone, in the lobby. */
export function moveToTeam(r: Room, pid: string, team: unknown) {
  const p = r.players.find((x) => x.id === pid) ?? fail('noPlayer')
  if (r.phase !== 'lobby' || !teamOk(r, team)) fail('closed')
  p.team = team as number
}

/** A player picks a team, when the host lets them choose. */
export function chooseTeam(r: Room, pid: string, team: unknown) {
  if (r.teams?.mode !== 'choose' || r.phase !== 'lobby' || !teamOk(r, team)) fail('closed')
  r.players.find((x) => x.id === pid)!.team = team as number
}

/** Scores and ranks of the teams that have members; a team's score is its members' average. */
export function teamRanking(r: Room): TeamRank[] {
  if (!r.teams) return []
  const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0)
  const list = Array.from({ length: r.teams.count }, (_, id) => {
    const m = r.players.filter((p) => p.team === id)
    return { id, size: m.length, score: avg(m.map((p) => p.score)), prevScore: avg(m.map((p) => p.prevScore)) }
  }).filter((x) => x.size > 0)
  const before = new Map(rank(list.map((x) => ({ ...x, score: x.prevScore }))).map((x) => [x.id, x.rank]))
  return rank(list).map((x) => ({ ...x, prevRank: before.get(x.id) }))
}

export const question = (r: Room) => r.quiz.questions[r.index]
const isLast = (r: Room) => r.index >= r.quiz.questions.length - 1
const pub = ({ id, name, avatar, score, connected, team }: Player): PublicPlayer => ({ id, name, avatar, score, connected, team })

function startQuestion(r: Room, now: number) {
  // players who did not pick a team join the smallest one when the game starts
  if (r.teams) for (const p of r.players) if (p.team === undefined) p.team = smallestTeam(r)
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
  r.shuffle = shuffled(answerCount(question(r)))
}

/** Fisher-Yates, in place. */
function shuffle<T>(xs: T[]) {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[xs[i], xs[j]] = [xs[j], xs[i]]
  }
  return xs
}

/** 0…n-1 in a random order, never the right one (n ≥ 2): the order question would be solved already. */
function shuffled(n: number) {
  const out = Array.from({ length: n }, (_, i) => i)
  if (n < 2) return out
  do shuffle(out)
  while (out.every((v, i) => v === i))
  return out
}

const isPermutation = (x: unknown, n: number): x is number[] =>
  Array.isArray(x) && x.length === n && new Set(x).size === n && x.every((i) => Number.isInteger(i) && i >= 0 && i < n)

/** What a phone sent, checked against the question and stored in a form `grade` reads; null if invalid. */
function readAnswer(q: Question, raw: unknown, shuffle: number[]): Answer | null {
  if (q.type === 'type' || q.type === 'cloud') {
    const t = text(raw, q.type === 'cloud' ? 30 : 80).trim()
    return t || null
  }
  if (q.type === 'slider') return Number.isInteger(raw) && (raw as number) >= q.min && (raw as number) <= q.max ? (raw as number) : null
  const n = answerCount(q)
  // order: the phone lists the positions it saw, from first to last
  if (q.type === 'order') return isPermutation(raw, n) ? raw.map((pos) => shuffle[pos]) : null
  const list = Array.isArray(raw) ? raw : []
  const ok = list.length > 0 && list.length <= n && new Set(list).size === list.length && list.every((i) => Number.isInteger(i) && i >= 0 && i < n)
  return ok && (isMulti(q) || list.length === 1) ? (list as number[]) : null
}

export function submit(r: Room, pid: string, picked: unknown, now: number) {
  const q = question(r)
  if (r.phase !== 'question' || !q) fail('closed')
  if (r.pausedAt !== undefined) fail('paused')
  if (now < r.opensAt - 300) fail('tooEarly') // the phone blocks earlier taps; 300 ms of clock drift allowed
  if (r.answers[pid]) fail('already')
  const a = readAnswer(q, picked, r.shuffle) ?? fail('badAnswer')
  r.answers[pid] = { picked: a, at: Math.min(Math.max(now, r.opensAt), r.endsAt) }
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
    const g = grade(q, a?.picked, a ? a.at - r.opensAt : 0, p.streak)
    p.score += g.points
    p.streak = g.streak
    p.last = { answered: !!a, ...g }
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
  Object.assign(r, { phase: 'lobby', index: -1, answers: {}, shuffle: [], pausedAt: undefined, updatedAt: now })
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
    ...(q.image && { image: q.image }),
    time: q.time,
    points: q.points,
    answers: q.type === 'choice' ? q.answers.map((a) => a.text) : q.type === 'poll' ? q.options : q.type === 'order' ? r.shuffle.map((i) => q.items[i]) : [],
    ...(q.type === 'choice' && q.answers.some((a) => a.image) && { images: q.answers.map((a) => a.image) }),
    ...(q.type === 'slider' && { min: q.min, max: q.max, unit: q.unit }),
    multi: isMulti(q),
    opensAt: r.opensAt,
    endsAt: r.endsAt,
    pausedLeft: r.pausedAt === undefined ? undefined : r.endsAt - r.pausedAt,
  }
}

const shown = (r: Room) => r.phase === 'reveal' || r.phase === 'board' || r.phase === 'podium'

/** The right answer, for the phones (no statistics). */
function solutionOf(q: Question): Solution {
  if (q.type === 'type') return { kind: 'type', accepted: q.accepted.find((a) => a.trim()) ?? '' }
  if (q.type === 'slider') return { kind: 'slider', answer: q.answer, tolerance: q.tolerance, unit: q.unit }
  if (q.type === 'order') return { kind: 'order', items: q.items }
  if (q.type === 'cloud') return { kind: 'cloud' }
  return { kind: 'choice', correct: correctOf(q) }
}

/** Same texts grouped (case, accents, articles ignored), most frequent first; rude ones never reach the big screen. */
function tally(texts: string[]) {
  const groups = new Map<string, { text: string; count: number }>()
  for (const t of texts) {
    const key = normalize(t)
    if (!key || isRude(t)) continue
    const g = groups.get(key) ?? { text: t, count: 0 }
    g.count++
    groups.set(key, g)
  }
  return [...groups.values()].sort((a, b) => b.count - a.count)
}

/** The answer and what the room answered, for the big screen. */
function revealOf(r: Room, q: Question): Reveal {
  const picked = Object.values(r.answers).map((a) => a.picked)
  if (q.type === 'type') {
    const ok = (a: Answer) => q.accepted.some((x) => matches(String(a), x))
    const others = tally(picked.filter((a) => !ok(a)).map(String)).slice(0, 3)
    return { kind: 'type', accepted: q.accepted.find((a) => a.trim()) ?? '', right: picked.filter(ok).length, answered: picked.length, others }
  }
  if (q.type === 'slider') return { kind: 'slider', answer: q.answer, tolerance: q.tolerance, unit: q.unit, min: q.min, max: q.max, guesses: picked as number[] }
  if (q.type === 'order') return { kind: 'order', items: q.items, perfect: (picked as number[][]).filter((a) => a.every((x, i) => x === i)).length, answered: picked.length }
  if (q.type === 'cloud') return { kind: 'cloud', words: tally(picked.map(String)).slice(0, 40) }
  const counts = Array<number>(answerCount(q)).fill(0)
  for (const a of picked as number[][]) for (const i of a) counts[i]++
  return { kind: 'choice', correct: correctOf(q), counts }
}

function myTeam(list: TeamRank[], p: Player, phase: Phase) {
  const t = phase === 'board' || phase === 'podium' ? list.find((x) => x.id === p.team) : undefined
  return t && { ...t, of: list.length }
}

/** A phone's own answer as it saw it (order questions: back to the shuffled positions). */
function mine(r: Room, q: Question | undefined, pid: string): Answer | undefined {
  const a = r.answers[pid]?.picked
  return q?.type === 'order' && Array.isArray(a) ? a.map((i) => r.shuffle.indexOf(i)) : a
}

/** Computed once per broadcast, shared by the host view and the 100 player views. */
export const ranking = (r: Room): Ranked[] => rank(r.players.map((p) => ({ ...pub(p), prevRank: p.prevRank, prevScore: p.prevScore })))

export function hostView(r: Room, now: number, ranked = ranking(r)): HostView {
  const q = question(r)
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
    reveal: q && shown(r) ? revealOf(r, q) : undefined,
    ranking: r.phase === 'board' || r.phase === 'podium' ? ranked.slice(0, 10) : undefined,
    teams: r.teams,
    teamRanking: r.teams && (r.phase === 'board' || r.phase === 'podium') ? teamRanking(r) : undefined,
    remotes: 0, // filled in by the server, which knows the sockets
    now,
  }
}

export function playerView(r: Room, pid: string, now: number, ranked = ranking(r), teamsRanked = teamRanking(r)): PlayerView | null {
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
    myAnswer: r.phase === 'lobby' ? undefined : mine(r, q, pid),
    solution: q && shown(r) ? solutionOf(q) : undefined,
    result: r.phase === 'reveal' ? p.last : undefined,
    ahead: above && (r.phase === 'board' || r.phase === 'podium') ? { name: above.name, gap: above.score - p.score } : undefined,
    teams: r.teams,
    myTeam: myTeam(teamsRanked, p, r.phase),
    now,
  }
}
