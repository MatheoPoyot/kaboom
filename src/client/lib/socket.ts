import { useEffect, useRef, useState } from 'react'
import { io, type Socket } from 'socket.io-client'

let socket: Socket | null = null
export const getSocket = () => (socket ??= io({ transports: ['websocket', 'polling'] }))
/** After a login or a logout: a fresh handshake, so the server sees the current session. */
export function reconnect() {
  if (socket?.connected) socket.disconnect().connect()
}

export type Reply = { ok?: boolean; error?: string } & Record<string, any>

export async function call(ev: string, payload: unknown = {}): Promise<Reply> {
  return (await getSocket().timeout(8000).emitWithAck(ev, payload).catch(() => ({ error: 'offline' }))) as Reply
}

/** Server time minus local time, refreshed with every view: timers follow the server's clock. */
let offset = 0
export const serverNow = () => Date.now() + offset

/**
 * Subscribes to the views the server pushes for this room. `bind` (re)attaches the socket to the room:
 * it runs at mount and again after every reconnection (phone asleep, Wi-Fi switch, server restart).
 */
export function useRoom<V extends { now: number }>(bind: () => Promise<void>) {
  const [view, setView] = useState<V | null>(null)
  const [online, setOnline] = useState(true)
  const [ended, setEnded] = useState<'ended' | 'kicked' | null>(null)
  const bindRef = useRef(bind)
  bindRef.current = bind

  useEffect(() => {
    const s = getSocket()
    const onView = (v: V) => {
      offset = v.now - Date.now()
      setView(v)
    }
    const onConnect = () => {
      setOnline(true)
      void bindRef.current()
    }
    const onDisconnect = () => setOnline(false)
    const onEnded = () => setEnded('ended')
    const onKicked = () => setEnded('kicked')
    s.on('view', onView)
    s.on('connect', onConnect)
    s.on('disconnect', onDisconnect)
    s.on('ended', onEnded)
    s.on('kicked', onKicked)
    if (s.connected) void bindRef.current()
    return () => {
      s.off('view', onView)
      s.off('connect', onConnect)
      s.off('disconnect', onDisconnect)
      s.off('ended', onEnded)
      s.off('kicked', onKicked)
    }
  }, [])

  return { view, online, ended }
}
