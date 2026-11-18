import { cn } from '@/lib/utils'

/** Starburst + wordmark. The burst is the "boom". */
export function Logo({ className, big = false }: { className?: string; big?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2 font-display font-bold tracking-tight', big ? 'text-6xl sm:text-8xl' : 'text-2xl', className)}>
      <svg viewBox="0 0 100 100" className={big ? 'size-20 sm:size-28' : 'size-9'} aria-hidden="true">
        <path
          d="M50 4L59 30L84 16L72 42L97 50L72 58L84 84L59 70L50 96L41 70L16 84L28 58L3 50L28 42L16 16L41 30Z"
          fill="#ffd23f"
          stroke="#1a1a2e"
          strokeWidth="5"
          strokeLinejoin="round"
        />
        <circle cx="50" cy="50" r="13" fill="#ff6b6b" stroke="#1a1a2e" strokeWidth="5" />
      </svg>
      <span>
        Kaboom<span className="text-coral">!</span>
      </span>
    </span>
  )
}
