import { BookOpen, Loader2, Pencil, Play, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import type { Lang } from '@shared/types.ts'
import { ANSWER_STYLES, AnswerSymbol } from '@/components/Answer'
import { TopBar } from '@/components/TopBar'
import { Button } from '@/components/ui/button'
import { useI18n } from '@/i18n'
import { api, useMe } from '@/lib/api'
import { useLaunch } from '@/lib/launch'
import { cn } from '@/lib/utils'

type Demo = { id: string; title: string; description: string; lang: Lang; count: number }
type Mine = { id: string; title: string; count: number; playable: boolean }

export function HostPick() {
  const { t, lang } = useI18n()
  const me = useMe()
  const { launch, busy } = useLaunch()
  const [demos, setDemos] = useState<Demo[] | null>(null)
  const [mine, setMine] = useState<Mine[]>([])

  // Only titles come from the server: the answers never reach a browser before they are revealed.
  useEffect(() => {
    fetch('/api/demos')
      .then((r) => r.json())
      .then(setDemos, () => setDemos([]))
  }, [])

  useEffect(() => {
    if (me) api<Mine[]>('GET', '/api/quizzes').then((r) => !r.error && setMine(r.data.filter((q) => q.playable)))
  }, [me])

  const card = (d: Pick<Demo, 'id' | 'title' | 'count'> & { description?: string }, i: number) => {
    const s = ANSWER_STYLES[i % 4]
    return (
      <li key={d.id} className="neo flex animate-rise flex-col overflow-hidden bg-card" style={{ animationDelay: `${i * 60}ms` }}>
        <div className={cn('flex h-20 items-center justify-center border-b-3 border-ink', s.bg)}>
          <AnswerSymbol tf={false} i={i % 4} className="size-12" />
        </div>
        <div className="flex flex-1 flex-col gap-1 p-4">
          <h3 className="text-xl font-bold">{d.title}</h3>
          {d.description && <p className="text-muted-ink">{d.description}</p>}
          <p className="text-sm font-bold">{t('pick.questions', { n: d.count })}</p>
          <Button className="mt-3" onClick={() => launch(d.id)} disabled={!!busy}>
            {busy === d.id ? <Loader2 className="animate-spin" /> : <Play />} {t('pick.launch')}
          </Button>
        </div>
      </li>
    )
  }

  const local = demos?.filter((d) => d.lang === lang) ?? []
  const others = demos?.filter((d) => d.lang !== lang) ?? []
  return (
    <div className="min-h-dvh">
      <TopBar account />
      <main className="mx-auto max-w-5xl px-4 pb-12 sm:px-6">
        <h1 className="mt-4 text-4xl font-bold sm:text-5xl">{t('pick.title')}</h1>
        <p className="mt-2 max-w-2xl text-lg text-muted-ink">{t('pick.subtitle')}</p>
        {!demos ? (
          <Loader2 className="mx-auto mt-16 size-10 animate-spin" aria-label="…" />
        ) : (
          <>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <h2 className="mr-auto text-2xl font-bold">{t('nav.myQuizzes')}</h2>
              <Button asChild variant="secondary" size="sm">
                {me ? (
                  <Link to="/quizzes">
                    <Pencil /> {t('quizzes.edit')}
                  </Link>
                ) : (
                  <Link to="/login?mode=signup&next=/quizzes">
                    <Plus /> {t('quizzes.new')}
                  </Link>
                )}
              </Button>
            </div>
            {mine.length > 0 && <ul className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{mine.map((q, i) => card(q, i + 2))}</ul>}
            <div className="mt-12 flex flex-wrap items-center gap-3">
              <h2 className="mr-auto text-2xl font-bold">{t('quizzes.demos')}</h2>
              <Button asChild variant="violet" size="sm">
                <Link to="/library">
                  <BookOpen /> {t('library.browse')}
                </Link>
              </Button>
            </div>
            <ul className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{local.map(card)}</ul>
            {others.length > 0 && (
              <>
                <h2 className="mt-12 text-2xl font-bold" lang={lang === 'fr' ? 'en' : 'fr'}>
                  {t('pick.other')}
                </h2>
                <ul className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{others.map((d, i) => card(d, i + 1))}</ul>
              </>
            )}
          </>
        )}
      </main>
    </div>
  )
}
