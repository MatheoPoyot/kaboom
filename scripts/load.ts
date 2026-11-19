// Load test: one host and N phones (default 100) play 3 questions against a running server.
// Usage: node scripts/load.ts   (URL=http://localhost:3100 N=100)
import { io, type Socket } from 'socket.io-client'
import type { HostView, PlayerView } from '../src/shared/types.ts'

const URL = process.env.URL ?? 'http://localhost:3100'
const N = Number(process.env.N ?? 100)
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const connect = () => io(URL, { transports: ['websocket'], forceNew: true })
const ask = (s: Socket, ev: string, p: unknown = {}) => s.timeout(10_000).emitWithAck(ev, p) as Promise<any>
const stats = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  const at = (k: number) => s[Math.min(s.length - 1, Math.floor(k * s.length))]
  return `p50 ${at(0.5)} ms · p95 ${at(0.95)} ms · max ${s.at(-1)} ms`
}

const host = connect()
const { pin } = await ask(host, 'host:create', { quizId: 'general-en' })
const views: (PlayerView | null)[] = Array(N).fill(null)
const seen: number[] = Array(N).fill(0) // when each phone got the view we wait for
let hostView: HostView | null = null
host.on('view', (v: HostView) => (hostView = v))

const t0 = Date.now()
const phones = await Promise.all(
  Array.from({ length: N }, async (_, i) => {
    const s = connect()
    s.on('view', (v: PlayerView) => (views[i] = v))
    await new Promise<void>((r) => s.once('connect', () => r()))
    const r = await ask(s, 'join', { pin, name: `Bot ${i}` })
    if (r.error) throw new Error(`join ${i}: ${r.error}`)
    return s
  }),
)
console.log(`${N} phones joined in ${Date.now() - t0} ms`)

async function until(cond: (v: PlayerView) => boolean, label: string) {
  const start = Date.now()
  seen.fill(0)
  while (Date.now() - start < 15_000) {
    views.forEach((v, i) => !seen[i] && v && cond(v) && (seen[i] = Date.now() - start))
    if (seen.every(Boolean)) return console.log(`  ${label}: all ${N} phones updated · ${stats(seen)}`)
    await sleep(5)
  }
  throw new Error(`${label}: only ${seen.filter(Boolean).length}/${N} phones updated`)
}

for (let q = 0; q < 3; q++) {
  console.log(`Question ${q + 1}`)
  void ask(host, 'host:next')
  await until((v) => v.phase === 'question' && v.question?.index === q, 'question broadcast')
  const { opensAt, answers } = views[0]!.question!
  const opens = opensAt - views[0]!.now
  await sleep(opens + 50)
  const acks: number[] = []
  await Promise.all(
    phones.map(async (s, i) => {
      await sleep(Math.random() * 2000)
      const t = Date.now()
      const r = await ask(s, 'answer', { q, picked: [i % (answers.length || 2)] })
      if (r.error) throw new Error(`answer ${i}: ${r.error}`)
      acks.push(Date.now() - t)
    }),
  )
  console.log(`  answers acked · ${stats(acks)}`)
  await until((v) => v.phase === 'reveal', 'reveal (everybody answered)')
  const rv = hostView!.reveal!
  if (rv.kind !== 'choice' || rv.counts.reduce((a, b) => a + b) !== N) throw new Error('host did not count every answer')
  void ask(host, 'host:next')
  await until((v) => v.phase === 'board', 'leaderboard')
}

await ask(host, 'host:end')
phones.forEach((s) => s.close())
host.close()
console.log('OK')
