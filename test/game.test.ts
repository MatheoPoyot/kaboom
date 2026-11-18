import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findDemo } from '../src/shared/demo.ts'
import { addPlayer, advance, allAnswered, hostView, kick, LEAD, newRoom, playerView, replay, submit, togglePause } from '../src/server/game.ts'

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
  assert.deepEqual(hostView(r, 0).reveal, { correct: [1], counts: [1, 1, 0, 0] })
  assert.deepEqual(playerView(r, a.id, 0)!.result, { answered: true, correct: true, points: 950, streak: 1 })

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
