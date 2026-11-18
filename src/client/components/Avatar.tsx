import type { Avatar as A } from '@shared/types.ts'
import { cn } from '@/lib/utils'

export const AVATAR_COLORS = ['#ff6b6b', '#ffd23f', '#3dd6c6', '#b69cff', '#4ade80', '#ff8fc7', '#ffa552', '#6ec6ff', '#c6f26b', '#ffc6a5']
const INK = '#1a1a2e'
const S = { stroke: INK, strokeWidth: 4, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const }

const BODIES = [
  <circle cx="50" cy="57" r="34" />,
  <rect x="17" y="23" width="66" height="68" rx="20" />,
  <path d="M50 21C75 21 86 50 84 66C82 84 68 92 50 92C32 92 18 84 16 66C14 50 25 21 50 21Z" />,
  <path d="M18 57C18 35 32 23 50 23C68 23 82 35 82 57V89L71 82L61 89L50 82L39 89L29 82L18 89Z" />,
  <path d="M22 41C26 23 52 19 66 25C84 32 88 55 82 71C76 89 52 95 36 87C18 78 18 57 22 41Z" />,
  <path d="M50 19C58 31 84 53 84 71C84 85 70 92 50 92C30 92 16 85 16 71C16 53 42 31 50 19Z" />,
]

const EYES = [
  <g fill={INK}><circle cx="38" cy="50" r="5" /><circle cx="62" cy="50" r="5" /></g>,
  <g><circle cx="38" cy="49" r="9" fill="#fff" {...S} strokeWidth={3} /><circle cx="62" cy="49" r="9" fill="#fff" {...S} strokeWidth={3} /><circle cx="40" cy="51" r="4" fill={INK} /><circle cx="64" cy="51" r="4" fill={INK} /></g>,
  <g fill="none" {...S}><path d="M31 52Q38 43 45 52" /><path d="M55 52Q62 43 69 52" /></g>,
  <g fill="none" {...S}><path d="M31 50H45" /><path d="M55 50H69" /></g>,
  <g><circle cx="50" cy="47" r="12" fill="#fff" {...S} strokeWidth={3} /><circle cx="52" cy="49" r="5" fill={INK} /></g>,
  <g fill={INK}><rect x="27" y="43" width="20" height="12" rx="4" /><rect x="53" y="43" width="20" height="12" rx="4" /><path d="M47 47H53" {...S} strokeWidth={3} /></g>,
]

const MOUTHS = [
  <path d="M39 66Q50 77 61 66" fill="none" {...S} />,
  <path d="M38 64Q50 84 62 64Z" fill={INK} {...S} strokeWidth={3} />,
  <g><path d="M39 66Q50 76 61 66" fill="none" {...S} /><path d="M46 71Q50 81 54 71" fill="#ff8fc7" {...S} strokeWidth={2.5} /></g>,
  <circle cx="50" cy="69" r="5" fill={INK} />,
  <g><rect x="38" y="63" width="24" height="11" rx="5" fill="#fff" {...S} strokeWidth={3} /><path d="M44 63V74M50 63V74M56 63V74" {...S} strokeWidth={2} /></g>,
  <path d="M36 68Q39.5 64 43 68T50 68T57 68T64 68" fill="none" {...S} strokeWidth={3} />,
]

const HATS = [
  null,
  <g><path d="M40 27L50 3L60 27Z" fill="#b69cff" {...S} strokeWidth={3} /><circle cx="50" cy="4" r="4" fill="#ffd23f" {...S} strokeWidth={2.5} /></g>,
  <path d="M33 27V10L42 18L50 5L58 18L67 10V27Z" fill="#ffd23f" {...S} strokeWidth={3} />,
  <g fill="#6ec6ff" {...S} strokeWidth={3}><path d="M31 27C31 11 69 11 69 27Z" /><path d="M64 23H84V28H64Z" /></g>,
  <g><path d="M50 23V8" fill="none" {...S} strokeWidth={3} /><circle cx="50" cy="7" r="5" fill="#ff6b6b" {...S} strokeWidth={2.5} /></g>,
  <g fill="#ff8fc7" {...S} strokeWidth={3}><path d="M50 21L35 12V30Z" /><path d="M50 21L65 12V30Z" /><circle cx="50" cy="21" r="4" /></g>,
  <g fill="#4ade80" {...S} strokeWidth={3}><path d="M50 24C50 15 53 8 60 4C62 13 58 20 50 24Z" /><path d="M50 24C48 16 42 11 35 11C37 19 43 23 50 24Z" /></g>,
]

/** A player's character, drawn from 5 parts. Decorative: the name next to it carries the meaning. */
export function Avatar({ a, className }: { a: A; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={cn('size-12 shrink-0 overflow-visible', className)} aria-hidden="true">
      <g fill={AVATAR_COLORS[a.color] ?? AVATAR_COLORS[0]} {...S}>{BODIES[a.body] ?? BODIES[0]}</g>
      <circle cx="30" cy="62" r="5" fill="#ff8fc7" opacity="0.45" />
      <circle cx="70" cy="62" r="5" fill="#ff8fc7" opacity="0.45" />
      {EYES[a.eyes]}
      {MOUTHS[a.mouth]}
      {HATS[a.hat]}
    </svg>
  )
}
