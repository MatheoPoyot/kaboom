import { cn } from '@/lib/utils'

/** Countdown ring: turns coral for the last 5 seconds. */
export function Timer({ left, total, className, label }: { left: number; total: number; className?: string; label: string }) {
  const s = Math.ceil(left / 1000)
  const k = total ? Math.max(0, Math.min(1, left / (total * 1000))) : 0
  const urgent = s <= 5
  return (
    <div className={cn('relative grid size-24 place-items-center', className)} role="timer" aria-label={`${s} ${label}`}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r="42" fill="#fff" stroke="#1a1a2e" strokeWidth="6" />
        <circle
          cx="50"
          cy="50"
          r="36"
          fill="none"
          stroke={urgent ? '#ff6b6b' : '#3dd6c6'}
          strokeWidth="10"
          strokeDasharray={`${k * 226.2} 226.2`}
          className="transition-[stroke-dasharray] duration-100 ease-linear"
        />
      </svg>
      <span className={cn('relative font-display text-4xl font-bold tabular-nums', urgent && 'animate-pulse')}>{s}</span>
    </div>
  )
}
