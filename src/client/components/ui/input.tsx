import * as React from 'react'
import { cn } from '@/lib/utils'

export function Input({ className, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      className={cn(
        'h-14 w-full min-w-0 rounded-neo border-3 border-ink bg-card px-4 text-lg font-bold text-ink shadow-neo-sm outline-none placeholder:font-normal placeholder:text-muted-ink',
        'focus-visible:shadow-neo aria-invalid:bg-coral/15',
        className,
      )}
      {...props}
    />
  )
}
