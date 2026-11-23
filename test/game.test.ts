import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findDemo } from '../src/shared/demo.ts'
import { addPlayer, advance, allAnswered, chooseTeam, hostView, kick, LEAD, moveToTeam, newRoom, playerView, replay, setTeams, submit, teamRanking, togglePause } from '../src/server/game.ts'

const av = { body: 0, color: 0, eyes: 0, mouth: 0, hat: 0 }
const setup = () => {
  const r = newRoom('123456', findDemo('general-fr')!, '1.1.1.1', 0)
  const a = addPlayer(r, 'Alice', av, '2.2.2.2', 0)
  const b = addPlayer(r, 'Bob', av, '3.3.3.3', 0)
  return { r, a, b }
}
const throws = (fn: () => unknown, key: string) => assert.throws(fn, (e: Error) => e.message === key)

test('a full game: lobby → question → reveal → board → … → podium', () => {
  const { r, a, b } = setup()
  throws(() => addPlayer(r, 'alice', av, '4.4.4.4', 0), 'nameTaken')
  throws(() => addPlayer(r, 'connard', av, '4.4.4.4', 0), 'nameRude')
  advance(r, 1000)
  assert.equal(r.phase, 'question')
  // Q1 (Canberra = index 1). Before the reading time is over, taps are refused.
  throws(() => submit(r, a.id, [1], 1000), 'tooEarly')
  const open = 1000 + LEAD
  submit(r, a.id, [1], open + 2000)
  throws(() => submit(r, a.id, [1], open + 2500), 'already')
  throws(() => submit(r, b.id, [0, 1], open), 'badAnswer') // one answer only on a single-answer question
  assert.ok(!allAnswered(r))
  submit(r, b.id, [0], open + 1000)
  assert.ok(allAnswered(r))

  const hv = hostView(r, open)
  assert.equal(hv.reveal, undefined, 'no correct answer before the reveal')
  assert.equal(JSON.stringify(playerView(r, b.id, open)).includes('correct'), false, 'nothing leaks to players')

  advance(r, open + 3000)
  assert.equal(r.phase, 'reveal')
  assert.equal(a.score, 950) // 2 s of 20 s → 1000 × (1 − 0.1 / 2)
  assert.equal(b.score, 0)
  assert.deepEqual(hostView(r, 0).reveal, { kind: 'choice', correct: [1], counts: [1, 1, 0, 0] })
  assert.deepEqual(playerView(r, a.id, 0)!.result, { answered: true, graded: true, correct: true, points: 950, streak: 1 })

  advance(r, 0)
  assert.equal(r.phase, 'board')
  const pv = playerView(r, b.id, 0)!
  assert.deepEqual([pv.me.rank, pv.ahead], [2, { name: 'Alice', gap: 950 }])

  for (let i = 1; i < r.quiz.questions.length; i++) {
    advance(r, 0) // next question
    advance(r, 0) // nobody answers: the clock ran out
    assert.equal(r.phase, 'reveal')
    assert.equal(a.streak, 0, 'no answer breaks the streak')
    advance(r, 0)
  }
  assert.equal(r.phase, 'podium')
  assert.equal(hostView(r, 0).ranking![0].name, 'Alice')
  throws(() => addPlayer(r, 'Zoé', av, '5.5.5.5', 0), 'over')
  replay(r, 0)
  assert.deepEqual([r.phase, r.index, a.score, a.streak, r.players.length], ['lobby', -1, 0, 0, 2])
})

test('pause freezes the clock; kicked or disconnected players are not waited for', () => {
  const { r, a, b } = setup()
  advance(r, 0)
  const end = r.endsAt
  togglePause(r, 5000)
  throws(() => submit(r, a.id, [1], 5000), 'paused')
  assert.equal(hostView(r, 6000).question!.pausedLeft, end - 5000)
  togglePause(r, 65_000)
  assert.equal(r.endsAt, end + 60_000)
  submit(r, a.id, [1], 65_000)
  b.connected = false
  assert.ok(allAnswered(r))
  b.connected = true
  kick(r, b.id)
  assert.ok(allAnswered(r))
  r.locked = true
  throws(() => addPlayer(r, 'Zoé', av, '5.5.5.5', 0), 'locked')
})

test('every type: answers checked, order shuffled for everybody, reveal and solution per type', () => {
  const r = newRoom('654321', findDemo('tour-fr')!, '1.1.1.1', 0)
  const [a, b, c] = ['Ana', 'Ben', 'Cléo'].map((n, i) => addPlayer(r, n, av, `9.9.9.${i}`, 0))
  const play = (answers: [string, unknown][], check: (hv: ReturnType<typeof hostView>) => void) => {
    advance(r, 0)
    for (const [pid, x] of answers) submit(r, pid, x, LEAD)
    advance(r, LEAD + 1000)
    check(hostView(r, 0))
    advance(r, 0) // board
  }
  // poll: counts, no right answer, nobody scores, streaks untouched
  play([[a.id, [1]], [b.id, [1]], [c.id, [3]]], (hv) => assert.deepEqual(hv.reveal, { kind: 'choice', correct: [], counts: [0, 2, 0, 1] }))
  assert.deepEqual([a.score, a.last!.graded], [0, false])
  play([[a.id, [1]], [b.id, [0]]], () => {}) // choice
  play([[a.id, [0]]], () => {}) // true/false
  assert.equal(a.streak, 2)

  // typed: one typo forgiven, wrong answers grouped, rude ones never shown
  advance(r, 0)
  throws(() => submit(r, a.id, '   ', LEAD), 'badAnswer')
  submit(r, a.id, 'tokyo', LEAD)
  submit(r, b.id, 'Pékin', LEAD)
  submit(r, c.id, 'connard', LEAD)
  advance(r, LEAD)
  assert.deepEqual(hostView(r, 0).reveal, { kind: 'type', accepted: 'Tokyo', right: 1, answered: 3, others: [{ text: 'Pékin', count: 1 }] })
  assert.deepEqual(playerView(r, b.id, 0)!.solution, { kind: 'type', accepted: 'Tokyo' })
  assert.equal(a.streak, 3)
  advance(r, 0)

  // slider: whole numbers inside the range only
  advance(r, 0)
  throws(() => submit(r, a.id, 1889.5, LEAD), 'badAnswer')
  throws(() => submit(r, a.id, 2100, LEAD), 'badAnswer')
  submit(r, a.id, 1885, LEAD)
  submit(r, b.id, 1950, LEAD)
  advance(r, LEAD)
  const sv = hostView(r, 0).reveal
  assert.ok(sv?.kind === 'slider' && sv.guesses.length === 2 && sv.answer === 1889)
  assert.equal(a.last!.points, 1000 - 200 + 300, '4 away with a margin of 10: 80 %, plus a streak of 4')
  assert.equal(b.last!.correct, false)
  advance(r, 0)

  // order: phones see a shuffled list (never already right) and answer with the positions they saw
  advance(r, 0)
  const shown = hostView(r, 0).question!.answers
  assert.notDeepEqual(shown, ['Mercure', 'Vénus', 'Terre', 'Mars'])
  const right = ['Mercure', 'Vénus', 'Terre', 'Mars'].map((x) => shown.indexOf(x))
  submit(r, a.id, right, LEAD)
  throws(() => submit(r, b.id, [0, 0, 1, 2], LEAD), 'badAnswer')
  submit(r, b.id, [right[1], right[0], right[2], right[3]], LEAD)
  assert.deepEqual(playerView(r, a.id, LEAD)!.myAnswer, right, 'a phone gets back the positions it sent')
  advance(r, LEAD)
  assert.deepEqual(hostView(r, 0).reveal, { kind: 'order', items: ['Mercure', 'Vénus', 'Terre', 'Mars'], perfect: 1, answered: 2 })
  assert.deepEqual([b.last!.right, b.last!.of, b.last!.correct], [2, 4, false])
  advance(r, 0)
  advance(r, 0)
  advance(r, LEAD)
  advance(r, 0)

  // word cloud: grouped, most frequent first, rude words dropped
  advance(r, 0)
  submit(r, a.id, 'Génial', LEAD)
  submit(r, b.id, 'génial !', LEAD)
  submit(r, c.id, 'merde', LEAD)
  advance(r, LEAD)
  const cloud = hostView(r, 0).reveal
  // either spelling may be shown: answers are kept by player id, whose order is not the order of arrival
  assert.ok(cloud?.kind === 'cloud' && cloud.words.length === 1 && cloud.words[0].count === 2 && /^génial/i.test(cloud.words[0].text))
})

test('teams: balanced at random, picked by players, late comers, average score', () => {
  const r = newRoom('111111', findDemo('general-fr')!, '1.1.1.1', 0)
  const ps = ['A', 'B', 'C', 'D', 'E'].map((n, i) => addPlayer(r, n, av, `8.8.8.${i}`, 0))
  setTeams(r, 'random', 2)
  const sizes = () => [0, 1, 2].map((t) => r.players.filter((p) => p.team === t).length)
  assert.deepEqual(sizes().slice(0, 2).sort(), [2, 3])
  addPlayer(r, 'F', av, '8.8.8.9', 0)
  assert.deepEqual(sizes().slice(0, 2), [3, 3], 'a newcomer joins the smallest team')
  setTeams(r, 'random', 9)
  assert.equal(r.teams!.count, 6, 'at most 6 teams')

  // players choose; whoever did not choose is placed when the game starts
  setTeams(r, 'choose', 3)
  assert.ok(r.players.every((p) => p.team === undefined || p.team < 3))
  for (const p of r.players) p.team = undefined
  chooseTeam(r, ps[0].id, 2)
  chooseTeam(r, ps[1].id, 2)
  throws(() => chooseTeam(r, ps[2].id, 3), 'closed')
  moveToTeam(r, ps[1].id, 0)
  advance(r, 0)
  assert.ok(r.players.every((p) => p.team !== undefined))
  assert.deepEqual(sizes(), [2, 2, 2])
  throws(() => chooseTeam(r, ps[0].id, 1), 'closed')
  throws(() => setTeams(r, 'random', 2), 'closed')
  addPlayer(r, 'G', av, '8.8.8.10', 0)
  assert.ok(r.players.at(-1)!.team !== undefined, 'a late comer gets a team')

  // average, not sum: a team of 3 does not beat a team of 2 just by size
  for (const p of r.players) p.score = 0
  ps[0].score = 900
  const t0 = ps[0].team!
  const mates = r.players.filter((p) => p.team === t0)
  const ranked = teamRanking(r)
  assert.equal(ranked[0].id, t0)
  assert.equal(ranked[0].score, Math.round(900 / mates.length))
  advance(r, LEAD)
  advance(r, 0)
  assert.deepEqual(playerView(r, ps[0].id, 0)!.myTeam, { ...teamRanking(r)[0], of: teamRanking(r).length })
})

test('solo again: teams off clears every team', () => {
  const r = newRoom('222222', findDemo('general-fr')!, '1.1.1.1', 0)
  addPlayer(r, 'A', av, '1.2.3.4', 0)
  setTeams(r, 'random', 2)
  setTeams(r, 'off', 0)
  assert.deepEqual([r.teams, r.players[0].team, teamRanking(r)], [null, undefined, []])
})
