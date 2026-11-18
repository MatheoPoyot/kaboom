import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { Slot } from 'radix-ui'
import { cn } from '@/lib/utils'

/** Néo-brutal button: hard shadow that "sinks" when pressed. */
export const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-neo border-3 border-ink font-display font-semibold text-ink text-center text-balance shadow-neo select-none ' +
    'transition-[translate,box-shadow,background-color] duration-150 ease-out hover:-translate-x-px hover:-translate-y-px hover:shadow-neo-hover ' +
    'active:translate-x-1 active:translate-y-1 active:shadow-none active:duration-75 disabled:pointer-events-none disabled:opacity-50 ' +
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        primary: 'bg-yellow',
        secondary: 'bg-card',
        danger: 'bg-coral',
        good: 'bg-good',
        violet: 'bg-violet',
        turquoise: 'bg-turquoise',
        ghost: 'border-transparent bg-transparent shadow-none hover:translate-0 hover:bg-ink/5 hover:shadow-none active:translate-0',
      },
      size: {
        sm: 'h-10 px-3 text-base',
        md: 'h-12 px-5 text-lg',
        lg: 'h-14 px-6 text-xl',
        xl: 'min-h-16 px-8 py-2 text-2xl [&_svg:not([class*=size-])]:size-7',
        icon: 'size-12',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
)

export function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : 'button'
  return <Comp className={cn(buttonVariants({ variant, size, className }))} {...props} />
}
