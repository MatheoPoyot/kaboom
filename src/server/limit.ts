import { isIP } from 'node:net'

/** Rate-limit key for an address: IPv6 clients are grouped by /64 (one home or phone = one key). */
export function ipKey(ip: string): string {
  const a = ip.replace(/^::ffff:/, '')
  if (isIP(a) !== 6) return a
  // shortcut: textual /64, assumes the first 4 groups are written out (true for global addresses)
  return a.split('::')[0].split(':').slice(0, 4).join(':') + '::/64'
}

/** Client address behind the single reverse proxy (same rule as Express `trust proxy = 1`). */
export function clientIp(forwarded: string | string[] | undefined, direct: string | undefined): string {
  const last = String(forwarded ?? '').split(',').at(-1)!.trim()
  return ipKey(last || direct || '')
}

// shortcut: in-memory sliding window, resets on restart; add a proxy rule too if abused
export function limiter(max: number, windowMs: number) {
  const hits = new Map<string, number[]>()
  const recent = (key: string, now: number) => (hits.get(key) ?? []).filter((t) => now - t < windowMs)
  setInterval(() => {
    const now = Date.now()
    for (const k of hits.keys()) if (!recent(k, now).length) hits.delete(k)
  }, windowMs).unref()
  return {
    /** Has this key already used up its quota? (does not count) */
    over: (key: string) => recent(key, Date.now()).length >= max,
    /** Counts one hit; true when this hit is over the quota. */
    hit(key: string) {
      const r = recent(key, Date.now())
      r.push(Date.now())
      hits.set(key, r.slice(-max - 1))
      return r.length > max
    },
  }
}
