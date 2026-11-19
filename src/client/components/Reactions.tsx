import { useEffect, useState } from 'react'
import { REACTIONS } from '@shared/types.ts'
import { useI18n } from '@/i18n'
import { call, getSocket } from '@/lib/socket'

/** Big screen: reactions rise from the bottom and fade (at most 30 at a time). Decorative for screen readers. */
export function FloatingReactions() {
  const [items, setItems] = useState<{ id: number; e: number; x: number }[]>([])
  useEffect(() => {
    let n = 0
    const s = getSocket()
    const onReaction = ({ e }: { e: number }) => {
      const id = ++n
      setItems((xs) => [...xs.slice(-29), { id, e, x: 4 + Math.random() * 88 }])
      setTimeout(() => setItems((xs) => xs.filter((i) => i.id !== id)), 2800)
    }
    s.on('reaction', onReaction)
    return () => void s.off('reaction', onReaction)
  }, [])
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
      {items.map((i) => (
        <span key={i.id} className="absolute bottom-6 animate-float-up font-emoji text-6xl" style={{ left: `${i.x}%` }}>
          {REACTIONS[i.e]}
        </span>
      ))}
    </div>
  )
}

/** Phones: six reactions, one per second (the server drops faster ones anyway). */
export function ReactionBar() {
  const { t, d } = useI18n()
  const [cool, setCool] = useState(false)
  return (
    <div role="group" aria-label={t('react.label')} className="mt-4 flex flex-wrap justify-center gap-2">
      {REACTIONS.map((e, i) => (
        <button
          key={e}
          type="button"
          disabled={cool}
          aria-label={d.react.names[i]}
          title={d.react.names[i]}
          onClick={() => {
            void call('react', { e: i })
            navigator.vibrate?.(10)
            setCool(true)
            setTimeout(() => setCool(false), 1000)
          }}
          className="neo grid size-12 place-items-center bg-card font-emoji text-2xl shadow-neo-sm transition-[translate,box-shadow,opacity] active:translate-0.5 active:shadow-none disabled:opacity-50"
        >
          {e}
        </button>
      ))}
    </div>
  )
}
