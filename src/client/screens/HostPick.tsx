import { Loader2, Play } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import type { Lang } from '@shared/types.ts'
import { ANSWER_STYLES, AnswerSymbol } from '@/components/Answer'
import { TopBar } from '@/components/TopBar'
import { Button } from '@/components/ui/button'
import { useI18n } from '@/i18n'
import { call } from '@/lib/socket'
import { store } from '@/lib/store'
import { cn } from '@/lib/utils'

type Demo = { id: string; title: string; description: string; lang: Lang; count: number }

export function HostPick() {
  const { t, err, lang } = useI18n()
  const nav = useNavigate()
  const [demos, setDemos] = useState<Demo[] | null>(null)
  const [busy, setBusy] = useState('')

  // Only titles come from the server: the answers never reach a browser before they are revealed.
  useEffect(() => {
    fetch('/api/demos')
      .then((r) => r.json())
      .then(setDemos, () => setDemos([]))
  }, [])

  async function launch(id: string) {
    setBusy(id)
    const r = await call('host:create', { quizId: id })
    setBusy('')
    if (r.error) return void toast.error(err(r.error))
    store(`kaboom:host:${r.pin}`, r.token)
    nav(`/host/${r.pin}`)
  }

  const card = (d: Demo, i: number) => {
    const s = ANSWER_STYLES[i % 4]
    return (
      <li key={d.id} className="neo flex animate-rise flex-col overflow-hidden bg-card" style={{ animationDelay: `${i * 60}ms` }}>
        <div className={cn('flex h-20 items-center justify-center border-b-3 border-ink', s.bg)}>
          <AnswerSymbol tf={false} i={i % 4} className="size-12" />
        </div>
        <div className="flex flex-1 flex-col gap-1 p-4">
          <h3 className="text-xl font-bold">{d.title}</h3>
          <p className="text-muted-ink">{d.description}</p>
          <p className="text-sm font-bold">{t('pick.questions', { n: d.count })}</p>
          <Button className="mt-3" onClick={() => launch(d.id)} disabled={!!busy}>
            {busy === d.id ? <Loader2 className="animate-spin" /> : <Play />} {t('pick.launch')}
          </Button>
        </div>
      </li>
    )
  }

  const mine = demos?.filter((d) => d.lang === lang) ?? []
  const others = demos?.filter((d) => d.lang !== lang) ?? []
  return (
    <div className="min-h-dvh">
      <TopBar />
      <main className="mx-auto max-w-5xl px-4 pb-12 sm:px-6">
        <h1 className="mt-4 text-4xl font-bold sm:text-5xl">{t('pick.title')}</h1>
        <p className="mt-2 max-w-2xl text-lg text-muted-ink">{t('pick.subtitle')}</p>
        {!demos ? (
          <Loader2 className="mx-auto mt-16 size-10 animate-spin" aria-label="…" />
        ) : (
          <>
            <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{mine.map(card)}</ul>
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
