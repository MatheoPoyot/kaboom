import { useEffect, useSyncExternalStore } from 'react'
import { reconnect } from './socket'

export type Res<T> = { status: number; data: T; error?: string }

/** JSON call to the API. Never throws: a network failure is `error: 'offline'`. */
export async function api<T = any>(method: string, path: string, body?: unknown, keepalive = false): Promise<Res<T>> {
  const json = body === undefined ? undefined : JSON.stringify(body)
  try {
    const r = await fetch(path, {
      method,
      // browsers refuse keepalive bodies over 64 KB: a big quiz is then sent as a normal request
      keepalive: keepalive && (json?.length ?? 0) < 60_000,
      headers: json === undefined ? {} : { 'content-type': 'application/json' },
      body: json,
    })
    const data = await r.json().catch(() => ({}))
    return { status: r.status, data, error: r.ok ? undefined : (data.error ?? 'server') }
  } catch {
    return { status: 0, data: {} as T, error: 'offline' }
  }
}

export type Me = { name: string; email: string; lang: 'fr' | 'en'; admin?: boolean }

// undefined: not known yet; null: logged out.
let me: Me | null | undefined
let loading: Promise<void> | null = null
const subs = new Set<() => void>()

export function setMe(u: Me | null) {
  const changed = !!me !== !!u
  me = u
  subs.forEach((f) => f())
  // the socket handshake carries the session cookie: a new handshake for the new session
  if (changed) reconnect()
}

export function useMe() {
  useEffect(() => {
    if (me !== undefined) return
    loading ??= api<{ user: Me | null }>('GET', '/api/auth/me').then((r) => {
      me = r.data.user ?? null
      subs.forEach((f) => f())
    })
  }, [])
  return useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => me)
}
