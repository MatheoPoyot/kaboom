import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { serverNow } from './socket'

/** Server time, refreshed every `ms` while `active`: drives countdowns. */
export function useNow(active: boolean, ms = 100) {
  const [now, setNow] = useState(serverNow)
  useEffect(() => {
    if (!active) return
    setNow(serverNow())
    const id = setInterval(() => setNow(serverNow()), ms)
    return () => clearInterval(id)
  }, [active, ms])
  return now
}

/** Keeps the screen awake (projector, phone in hand). Silently does nothing where unsupported. */
export function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined
    const get = () => {
      if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then((l) => (lock = l), () => {})
    }
    get()
    document.addEventListener('visibilitychange', get)
    return () => {
      document.removeEventListener('visibilitychange', get)
      lock?.release().catch(() => {})
    }
  }, [])
}

export const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** A number that climbs from `from` to `to` (scores). */
export function useCountUp(to: number, from = 0, ms = 900) {
  const [v, setV] = useState(from)
  useEffect(() => {
    if (reducedMotion()) return setV(to)
    const t0 = performance.now()
    let raf = 0
    const tick = (t: number) => {
      const k = Math.min((t - t0) / ms, 1)
      setV(Math.round(from + (to - from) * (1 - (1 - k) ** 3)))
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [to, from, ms])
  return v
}

/**
 * FLIP: when the order of keyed children changes, each one slides from its old place to the new one.
 * Put `data-flip={key}` on the children of the returned ref.
 */
export function useFlip<T extends HTMLElement>(dep: unknown) {
  const ref = useRef<T>(null)
  const last = useRef(new Map<string, DOMRect>())
  useLayoutEffect(() => {
    const items = [...(ref.current?.querySelectorAll<HTMLElement>('[data-flip]') ?? [])]
    const next = new Map(items.map((el) => [el.dataset.flip!, el.getBoundingClientRect()]))
    if (!reducedMotion())
      for (const el of items) {
        const a = last.current.get(el.dataset.flip!)
        const b = next.get(el.dataset.flip!)!
        if (a && a.top !== b.top)
          el.animate([{ transform: `translateY(${a.top - b.top}px)` }, { transform: 'none' }], { duration: 600, easing: 'cubic-bezier(.34,1.3,.64,1)' })
      }
    last.current = next
  }, [dep])
  return ref
}
