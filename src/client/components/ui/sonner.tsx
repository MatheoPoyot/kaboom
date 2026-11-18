import { Toaster as Sonner, type ToasterProps } from 'sonner'

export const Toaster = (props: ToasterProps) => (
  <Sonner
    theme="light"
    toastOptions={{ className: '!rounded-neo !border-3 !border-ink !shadow-neo !font-bold !text-base !text-ink' }}
    {...props}
  />
)
