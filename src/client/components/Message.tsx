import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { useI18n } from '@/i18n'
import { TopBar } from './TopBar'

/** Full-page message (error, game over, kicked) with a way back home. */
export function Message({ title, children, icon }: { title: string; children?: ReactNode; icon?: ReactNode }) {
  const { t } = useI18n()
  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar />
      <main className="flex flex-1 items-center justify-center px-4 py-8">
        <div className="neo flex w-full max-w-md animate-pop flex-col items-center gap-4 bg-card p-8 text-center shadow-neo-lg">
          {icon}
          <h1 className="text-2xl font-bold" role="status">
            {title}
          </h1>
          {children}
          <Button asChild variant="secondary" size="lg" className="w-full">
            <Link to="/">{t('play.home')}</Link>
          </Button>
        </div>
      </main>
    </div>
  )
}
