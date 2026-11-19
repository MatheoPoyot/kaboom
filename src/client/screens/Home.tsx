import { ArrowRight, BookOpen, Presentation } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ANSWER_STYLES, AnswerSymbol } from '@/components/Answer'
import { Logo } from '@/components/Logo'
import { TopBar } from '@/components/TopBar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useI18n } from '@/i18n'
import { cn } from '@/lib/utils'

export const formatPin = (pin: string) => (pin.length > 3 ? `${pin.slice(0, 3)} ${pin.slice(3)}` : pin)

/** Floating answer symbols around the page: pure decoration. */
function Decor() {
  const spots = ['top-28 left-[6%] -rotate-12', 'top-40 right-[7%] rotate-6', 'bottom-24 left-[10%] rotate-12', 'bottom-32 right-[12%] -rotate-6']
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 hidden lg:block">
      {ANSWER_STYLES.map((s, i) => (
        <div key={i} className={cn('absolute', spots[i])}>
          <div className={cn('neo grid size-24 place-items-center animate-wobble', s.bg)} style={{ animationDelay: `${i * -0.6}s` }}>
            <AnswerSymbol tf={false} i={i} className="size-14" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function Home() {
  const { t } = useI18n()
  const nav = useNavigate()
  const [pin, setPin] = useState('')
  const valid = /^\d{6}$/.test(pin)

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar home={false} account />
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center gap-8 px-4 py-6 sm:gap-10">
        <div className="text-center">
          <h1 className="sr-only">Kaboom</h1>
          <Logo big className="animate-pop" />
          <p className="mt-3 text-xl font-extrabold text-muted-ink sm:text-2xl">{t('app.tagline')}</p>
        </div>

        <div className="grid w-full gap-6 md:grid-cols-[1.25fr_1fr]">
          <form
            className="neo bg-card p-5 shadow-neo-lg sm:p-6"
            onSubmit={(e) => {
              e.preventDefault()
              if (valid) nav(`/j/${pin}`)
            }}
          >
            <label htmlFor="pin" className="font-display text-2xl font-bold">
              {t('home.pinLabel')}
            </label>
            <p id="pin-hint" className="text-muted-ink">
              {t('home.pinHint')}
            </p>
            <Input
              id="pin"
              inputMode="numeric"
              autoComplete="off"
              enterKeyHint="go"
              aria-describedby="pin-hint"
              placeholder="000 000"
              value={formatPin(pin)}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="mt-4 h-20 text-center font-display text-5xl tracking-[0.15em] placeholder:font-semibold placeholder:text-ink/20"
            />
            <Button type="submit" size="xl" className="mt-4 w-full" disabled={!valid}>
              {t('home.join')} <ArrowRight />
            </Button>
          </form>

          <section className="neo flex flex-col justify-between gap-5 bg-violet p-5 sm:p-6">
            <div>
              <h2 className="text-2xl font-bold">{t('home.hostTitle')}</h2>
              <p className="mt-1 text-lg">{t('home.hostText')}</p>
            </div>
            <div className="flex flex-col gap-3">
              <Button asChild variant="secondary" size="lg">
                <Link to="/host">
                  <Presentation /> {t('home.host')}
                </Link>
              </Button>
              <Link to="/library" className="flex items-center justify-center gap-2 font-display font-semibold underline underline-offset-4">
                <BookOpen className="size-5" aria-hidden="true" /> {t('library.browse')}
              </Link>
            </div>
          </section>
        </div>
        <p className="text-center font-bold text-muted-ink">
          {t('app.free')}{' '}
          <Link to="/legal" className="underline underline-offset-4">
            {t('app.legal')}
          </Link>
        </p>
      </main>
      <Decor />
    </div>
  )
}
