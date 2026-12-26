import { Check, Heart, Moon, Star, X, Zap, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useI18n } from '@/i18n'
import { cn } from '@/lib/utils'

/** Kaboom's own answer identity: symbol + colour + position, never colour alone. */
export const ANSWER_STYLES: { icon: LucideIcon; bg: string; name: string }[] = [
  { icon: Star, bg: 'bg-coral', name: '★' },
  { icon: Heart, bg: 'bg-yellow', name: '♥' },
  { icon: Zap, bg: 'bg-turquoise', name: '⚡' },
  { icon: Moon, bg: 'bg-violet', name: '☾' },
]
/** Order items get their own colours: they move around, so they are told apart by text, colour is a bonus. */
export const ORDER_COLORS = ['bg-coral', 'bg-yellow', 'bg-turquoise', 'bg-violet', 'bg-good', 'bg-pink']

const TF_STYLES = [
  { icon: Check, bg: 'bg-good', name: '✓' },
  { icon: X, bg: 'bg-coral', name: '✗' },
]
export const styleOf = (tf: boolean, i: number) => (tf ? TF_STYLES : ANSWER_STYLES)[i]

export function AnswerSymbol({ tf, i, className }: { tf: boolean; i: number; className?: string }) {
  const { icon: Icon } = styleOf(tf, i)
  return (
    <span className={cn('grid size-11 shrink-0 place-items-center rounded-full border-3 border-ink bg-card', className)} aria-hidden="true">
      <Icon className="size-[55%]" fill={tf ? 'none' : 'currentColor'} strokeWidth={tf ? 4 : 2.5} />
    </span>
  )
}

type State = 'idle' | 'selected' | 'correct' | 'wrong'

export const imageUrl = (id: string) => `/api/images/${id}`
/** The picture of a question. */
export function QuestionImage({ id, className }: { id: string; className?: string }) {
  const { t } = useI18n()
  return <img src={imageUrl(id)} alt={t('game.questionImage')} className={cn('rounded-neo border-3 border-ink bg-card object-contain', className)} />
}
/** Loads the pictures during the reading time, so that they are there when the answers open. */
export const Preload = ({ images }: { images?: (string | undefined)[] }) => images?.map((id, i) => id && <img key={i} src={imageUrl(id)} alt="" hidden />)

/** An answer tile: a button on phones (`as="button"`), a plain block on the big screen. With `image`, the picture fills the tile and the text goes below. */
export function AnswerTile({
  tf,
  i,
  image,
  children,
  state = 'idle',
  as = 'div',
  className,
  ...rest
}: { tf: boolean; i: number; image?: string; children: ReactNode; state?: State; as?: 'div' | 'button' } & Omit<React.ComponentProps<'button'>, 'children' | 'ref'>) {
  const { t } = useI18n()
  const cls = cn(
    'neo relative flex min-h-16 w-full items-center gap-3 p-3 text-left font-display font-semibold text-ink transition-[opacity,translate,box-shadow,scale] duration-200',
    styleOf(tf, i).bg,
    as === 'button' && 'active:translate-x-1 active:translate-y-1 active:shadow-none disabled:cursor-default',
    state === 'selected' && 'translate-x-1 translate-y-1 shadow-none ring-4 ring-ink ring-offset-2 ring-offset-bg',
    state === 'wrong' && 'opacity-35',
    state === 'correct' && 'scale-[1.02] shadow-neo-lg',
    image && 'flex-col items-stretch gap-2 text-center',
    className,
  )
  const inner = (
    <>
      <AnswerSymbol tf={tf} i={i} className={cn('max-sm:size-9 lg:size-14', image && 'absolute top-1.5 left-1.5 z-1')} />
      {image && (
        <span className="relative min-h-28 flex-1 overflow-hidden rounded-lg border-3 border-ink bg-card">
          <img src={imageUrl(image)} alt={children ? '' : t('game.image', { n: i + 1 })} className="absolute inset-0 size-full object-contain" />
        </span>
      )}
      {(children || !image) && <span className={cn('min-w-0 break-words', !image && 'flex-1')}>{children}</span>}
      {state === 'correct' && (
        <span className={cn('grid size-9 shrink-0 place-items-center rounded-full border-3 border-ink bg-good', image && 'absolute top-1.5 right-1.5 z-1')} aria-hidden="true">
          <Check className="size-5" strokeWidth={4} />
        </span>
      )}
    </>
  )
  return as === 'button' ? (
    <button {...rest} className={cls}>
      {inner}
    </button>
  ) : (
    <div className={cls} style={rest.style}>
      {inner}
    </div>
  )
}
