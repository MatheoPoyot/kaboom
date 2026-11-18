import { X } from 'lucide-react'
import { Dialog as D } from 'radix-ui'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Néo-brutal dialog (focus trap, Escape, labelled by its title). */
export function Dialog(p: { open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: string; close: string; children: ReactNode; className?: string }) {
  return (
    <D.Root open={p.open} onOpenChange={p.onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-ink/40 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <D.Content
          className={cn(
            'neo fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 flex-col gap-3 overflow-y-auto bg-card p-5 shadow-neo-lg data-[state=open]:animate-in data-[state=open]:zoom-in-95 sm:p-6',
            p.className,
          )}
        >
          <div className="flex items-start justify-between gap-3">
            <D.Title className="font-display text-2xl font-bold">{p.title}</D.Title>
            <D.Close className="grid size-10 shrink-0 place-items-center rounded-lg hover:bg-ink/5" aria-label={p.close}>
              <X className="size-6" />
            </D.Close>
          </div>
          {p.description ? <D.Description className="text-muted-ink">{p.description}</D.Description> : <D.Description className="sr-only">{p.title}</D.Description>}
          {p.children}
        </D.Content>
      </D.Portal>
    </D.Root>
  )
}
