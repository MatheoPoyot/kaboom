import { AlertDialog as D } from 'radix-ui'
import { Button } from './button'

/** Néo-brutal confirmation box (accessible: focus trap, Escape, labelled). */
export function Confirm(p: { open: boolean; onOpenChange: (o: boolean) => void; title: string; text: string; confirm: string; cancel: string; onConfirm: () => void }) {
  return (
    <D.Root open={p.open} onOpenChange={p.onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-ink/40 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <D.Content className="neo fixed top-1/2 left-1/2 z-50 grid w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 gap-3 bg-card p-6 shadow-neo-lg data-[state=open]:animate-in data-[state=open]:zoom-in-90">
          <D.Title className="font-display text-2xl font-bold">{p.title}</D.Title>
          <D.Description className="text-muted-ink">{p.text}</D.Description>
          <div className="mt-2 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <D.Cancel asChild>
              <Button variant="secondary">{p.cancel}</Button>
            </D.Cancel>
            <D.Action asChild>
              <Button variant="danger" onClick={p.onConfirm}>
                {p.confirm}
              </Button>
            </D.Action>
          </div>
        </D.Content>
      </D.Portal>
    </D.Root>
  )
}
