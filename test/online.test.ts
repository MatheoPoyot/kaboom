import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { io, type Socket } from 'socket.io-client'
import { http, start } from '../src/server/index.ts'
import type { HostView, PlayerView } from '../src/shared/types.ts'

const PORT = 3998
const socks: Socket[] = []
before(() => start(PORT))
after(() => {
  socks.forEach((s) => s.close())
  http.close()
})

function client<V extends HostView | PlayerView>() {
  const s = io(`http://localhost:${PORT}`, { transports: ['websocket'], forceNew: true })
  socks.push(s)
  let last: V | null = null
  s.on('view', (v: V) => (last = v))
  const call = (ev: string, p: unknown = {}) => s.emitWithAck(ev, p) as Promise<any>
  const view = async (cond: (v: V) => boolean) => {
    for (let i = 0; i < 150 && !(last && cond(last)); i++) await new Promise((r) => setTimeout(r, 20))
    assert.ok(last && cond(last), 'view never matched')
    return last!
  }
  return { s, call, view }
}

test('a host and 3 phones play a question; one phone reconnects with its token', async () => {
  const h = client<HostView>()
  const { pin, token: hostToken } = await h.call('host:create', { quizId: 'science-en' })
  assert.match(pin, /^\d{6}$/)

  const [a, b, c] = [client<PlayerView>(), client<PlayerView>(), client<PlayerView>()]
  assert.ok((await a.call('join', { pin })).needName)
  const ja = await a.call('join', { pin, name: 'Ana', avatar: { body: 1, color: 1, eyes: 1, mouth: 1, hat: 1 } })
  await b.call('join', { pin, name: 'Ben' })
  const jc = await c.call('join', { pin, name: 'Cleo' })
  assert.equal((await client().call('join', { pin: '000000', name: 'X' })).error, 'roomNotFound')
  assert.equal((await a.call('host:next')).error, 'notHost')
  await h.view((v) => v.players.length === 3)

  await h.call('host:next')
  const q = await a.view((v) => v.phase === 'question')
  assert.equal(q.question!.text, 'Which planet is nicknamed “the Red Planet”?')
  assert.equal(JSON.stringify(q).includes('"correct"'), false, 'correct answers never sent before the reveal')
  await new Promise((r) => setTimeout(r, q.question!.opensAt - q.now + 50))

  c.s.close()
  const c2 = client<PlayerView>()
  assert.deepEqual(await c2.call('join', { pin, token: jc.token }), { ok: true, token: jc.token })
  assert.ok((await a.call('answer', { q: 0, picked: [1] })).ok)
  assert.equal((await a.call('answer', { q: 0, picked: [1] })).error, 'already')
  await b.call('answer', { q: 0, picked: [0] })
  assert.equal((await h.view(() => true)).phase, 'question', 'Cleo is back and has not answered yet')
  await c2.call('answer', { q: 0, picked: [1] })

  // Everybody answered: the reveal comes without waiting for the clock.
  const rev = await h.view((v) => v.phase === 'reveal')
  assert.deepEqual(rev.reveal, { kind: 'choice', correct: [1], counts: [1, 2, 0, 0] })
  const ra = await a.view((v) => v.phase === 'reveal')
  assert.ok(ra.result!.correct && ra.result!.points > 900)

  // The host screen reloads: its token brings it back.
  const h2 = client<HostView>()
  assert.ok((await h2.call('host:join', { pin, token: hostToken })).ok)
  assert.equal((await client().call('host:join', { pin, token: 'guess' })).error, 'roomNotFound')

  await h2.call('host:kick', { pid: (await b.view(() => true)).me.id })
  await h.view((v) => v.players.length === 2)
  assert.ok(ja.token)
  await h2.call('host:end')
})

test('the API answers JSON, unknown API routes are 404', async () => {
  const demos = await (await fetch(`http://localhost:${PORT}/api/demos`)).json()
  assert.ok(demos.length >= 8 && demos.every((d: any) => d.questions === undefined), 'only titles, never the answers')
  assert.equal((await fetch(`http://localhost:${PORT}/api/nope`)).status, 404)
})

test('remote control: one-time code, revoked by the big screen; reactions reach the big screen only', async () => {
  const h = client<HostView>()
  const { pin } = await h.call('host:create', { quizId: 'general-fr' })
  const phone = client<PlayerView>()
  await phone.call('join', { pin, name: 'Zoé' })
  const reactions: number[] = []
  h.s.on('reaction', (x: { e: number }) => reactions.push(x.e))

  const { code } = await h.call('host:remoteCode')
  const remote = client<HostView>()
  const joined = await remote.call('host:join', { pin, code })
  assert.ok(joined.token)
  assert.equal((await client().call('host:join', { pin, code })).error, 'roomNotFound', 'the code works once')
  assert.equal((await remote.call('host:remoteCode')).error, 'notHost', 'a remote cannot make codes')
  await h.view((v) => v.remotes === 1)
  await remote.call('host:teams', { mode: 'choose', count: 2 })
  assert.ok((await phone.call('team', { team: 1 })).ok)
  await h.view((v) => v.players[0].team === 1)

  await phone.call('react', { e: 2 })
  await phone.call('react', { e: 3 }) // too soon: dropped
  await new Promise((r) => setTimeout(r, 100))
  assert.deepEqual(reactions, [2])

  let kicked = false
  remote.s.on('kicked', () => (kicked = true))
  const { token } = await h.call('host:revoke')
  await h.view((v) => v.remotes === 0)
  assert.ok(kicked)
  assert.equal((await client().call('host:join', { pin, token: joined.token, remote: true })).error, 'roomNotFound', 'the old token is dead')
  assert.ok((await client().call('host:join', { pin, token })).ok)
  await h.call('host:end')
})
