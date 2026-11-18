import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { setLang, useI18n } from '@/i18n'
import { cn } from '@/lib/utils'
import { Logo } from './Logo'

export function LangSwitch({ className }: { className?: string }) {
  const { t, lang } = useI18n()
  return (
    <button
      type="button"
      onClick={() => setLang(lang === 'fr' ? 'en' : 'fr')}
      className={cn('neo h-10 bg-card px-3 font-display text-sm font-semibold shadow-neo-sm active:translate-0.5 active:shadow-none', className)}
    >
      {t('lang.code')}
      <span className="sr-only" lang={lang === 'fr' ? 'en' : 'fr'}>
        {' '}
        ({t('lang.switchTo')})
      </span>
    </button>
  )
}

export function TopBar({ children, home = true }: { children?: ReactNode; home?: boolean }) {
  return (
    <header className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
      {home ? (
        <Link to="/" className="rounded-lg" aria-label="Kaboom">
          <Logo />
        </Link>
      ) : (
        <span /> // the home page shows the big logo instead
      )}
      <div className="flex items-center gap-2">
        {children}
        <LangSwitch />
      </div>
    </header>
  )
}
