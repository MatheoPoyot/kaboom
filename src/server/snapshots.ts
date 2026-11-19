import { db } from './db.ts'
import type { Room } from './game.ts'

/** Bump when the shape of Room changes: older snapshots are then dropped at restore instead of misread. */
const VERSION = 2
const timers = new Map<string, NodeJS.Timeout>()
const gone = new WeakSet<Room>()

async function write(r: Room) {
  timers.delete(r.pin)
  if (gone.has(r)) return
  await db!.query('INSERT INTO rooms (pin, data, updated_at) VALUES ($1, $2, now()) ON CONFLICT (pin) DO UPDATE SET data = $2, updated_at = now()', [
    r.pin,
    { v: VERSION, room: r },
  ])
}

/** Debounced snapshot (1 s): a restart or a redeploy does not kill running games. */
export function save(r: Room) {
  if (!db || timers.has(r.pin)) return
  timers.set(r.pin, setTimeout(() => write(r).catch((e) => console.error('[db] save', e.message)), 1000))
}

/** The game is over: nothing is kept. */
export function forget(r: Room) {
  gone.add(r)
  clearTimeout(timers.get(r.pin))
  timers.delete(r.pin)
  db?.query('DELETE FROM rooms WHERE pin = $1', [r.pin]).catch((e) => console.error('[db] forget', e.message))
}

export async function flushAll(rooms: Map<string, Room>) {
  for (const [pin, t] of timers) {
    clearTimeout(t)
    const r = rooms.get(pin)
    if (r) await write(r).catch((e) => console.error('[db] flush', e.message))
  }
}

const isObj = (x: unknown): x is Record<string, any> => typeof x === 'object' && x !== null && !Array.isArray(x)

/** A snapshot row back into a room, or null if unusable (corrupt, or saved by another version). */
export function restore(d: unknown): Room | null {
  if (!isObj(d) || d.v !== VERSION || !isObj(d.room)) return null
  const r = d.room as Room
  if (typeof r.pin !== 'string' || typeof r.hostToken !== 'string' || !Array.isArray(r.players) || !Array.isArray(r.quiz?.questions) || !isObj(r.answers)) return null
  r.players.forEach((p) => (p.connected = false))
  return r
}

export async function loadAll(): Promise<Room[]> {
  if (!db) return []
  await db.query(`DELETE FROM rooms WHERE updated_at < now() - interval '3 hours'`)
  const { rows } = await db.query<{ pin: string; data: unknown }>('SELECT pin, data FROM rooms')
  return rows.flatMap((row) => {
    const r = restore(row.data)
    if (!r) console.error(`[db] partie ${row.pin} illisible, ignorée`)
    return r ? [r] : []
  })
}
