import { Eye, EyeOff } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import { useI18n } from '@/i18n'
import { cn } from '@/lib/utils'
import { Input } from './input'

/** Visible label, optional hint, error right under the field (announced, and linked with aria-describedby). */
export function Field({
  label,
  hint,
  error,
  className,
  children,
}: {
  label: string
  hint?: string
  error?: string
  className?: string
  children: (props: { id: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }) => ReactNode
}) {
  const id = useId()
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <label htmlFor={id} className="font-display text-lg font-semibold">
        {label}
      </label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': described })}
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-muted-ink">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="rounded-lg border-2 border-ink bg-coral/25 px-3 py-1.5 font-bold">
          {error}
        </p>
      )}
    </div>
  )
}

/** Password input with a show/hide toggle. */
export function PasswordInput(props: React.ComponentProps<'input'>) {
  const { t } = useI18n()
  const [shown, setShown] = useState(false)
  return (
    <div className="relative">
      <Input {...props} type={shown ? 'text' : 'password'} className="pr-14" />
      <button
        type="button"
        onClick={() => setShown(!shown)}
        className="absolute top-1/2 right-2 grid size-10 -translate-y-1/2 place-items-center rounded-lg hover:bg-ink/5"
        aria-label={shown ? t('auth.hide') : t('auth.show')}
        aria-pressed={shown}
      >
        {shown ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
      </button>
    </div>
  )
}

/** Native select (accessible everywhere), dressed in the néo-brutal style. */
export function Select({ className, ...props }: React.ComponentProps<'select'>) {
  return (
    <select
      className={cn('h-12 rounded-neo border-3 border-ink bg-card px-3 pr-8 font-display font-semibold shadow-neo-sm outline-none focus-visible:shadow-neo', className)}
      {...props}
    />
  )
}
