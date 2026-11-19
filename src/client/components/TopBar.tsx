import { BookOpen, LibraryBig, LogIn, ShieldCheck, UserRound } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { setLang, useI18n } from '@/i18n'
import { useMe } from '@/lib/api'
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

const chip = 'neo flex h-10 items-center gap-1.5 bg-card px-3 font-display text-sm font-semibold shadow-neo-sm active:translate-0.5 active:shadow-none'

/** Host-side pages: "Log in", or "My quizzes" + account once logged in. */
function AccountLinks() {
  const { t } = useI18n()
  const me = useMe()
  const library = (
    <Link to="/library" className={chip} title={t('nav.library')}>
      <BookOpen className="size-4" aria-hidden="true" /> <span className="max-md:sr-only">{t('nav.library')}</span>
    </Link>
  )
  if (me === undefined) return null
  if (!me)
    return (
      <>
        {library}
        <Link to="/login" className={chip} title={t('nav.login')}>
          <LogIn className="size-4" aria-hidden="true" /> <span className="whitespace-nowrap max-sm:sr-only">{t('nav.login')}</span>
        </Link>
      </>
    )
  return (
    <>
      {library}
      {me.admin && (
        <Link to="/admin" className={chip} title={t('nav.admin')}>
          <ShieldCheck className="size-4" aria-hidden="true" /> <span className="max-md:sr-only">{t('nav.admin')}</span>
        </Link>
      )}
      <Link to="/quizzes" className={cn(chip, 'bg-yellow')}>
        <LibraryBig className="size-4" /> <span className="max-sm:sr-only">{t('nav.myQuizzes')}</span>
      </Link>
      <Link to="/account" className={chip} title={t('nav.account')}>
        <UserRound className="size-4" aria-hidden="true" />
        <span className="sr-only">{t('nav.account')} : </span>
        <span className="max-w-24 truncate max-sm:sr-only">{me.name}</span>
      </Link>
    </>
  )
}

export function TopBar({ children, home = true, account = false }: { children?: ReactNode; home?: boolean; account?: boolean }) {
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
        {account && <AccountLinks />}
        <LangSwitch />
      </div>
    </header>
  )
}
