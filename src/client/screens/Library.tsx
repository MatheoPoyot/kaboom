import { Eye, Heart, Loader2, Play, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { LEVELS, SUBJECTS, type Level, type Subject } from '@shared/quiz.ts'
import type { Lang } from '@shared/types.ts'
import { Avatar } from '@/components/Avatar'
import { TopBar } from '@/components/TopBar'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useI18n } from '@/i18n'
import { api } from '@/lib/api'
import { useLaunch } from '@/lib/launch'
import { SUBJECT_ICONS, subjectBg } from '@/lib/meta'
import { cn } from '@/lib/utils'

export type Card = { id: string; title: string; description: string; lang: Lang; subject: Subject; level: Level; plays: number; count: number; author: string; likes: number; liked: boolean }

export function QuizCard({ q, i, launch, busy }: { q: Card; i: number; launch: (id: string) => void; busy: string }) {
  const { t, d } = useI18n()
  const Icon = SUBJECT_ICONS[q.subject]
  return (
    <li className="neo flex animate-rise flex-col overflow-hidden bg-card" style={{ animationDelay: `${(i % 24) * 40}ms` }}>
      <div className={cn('relative flex h-20 items-center justify-center border-b-3 border-ink', subjectBg(q.subject))}>
        <Icon className="size-10" aria-hidden="true" />
        <span className="neo absolute top-2 left-2 bg-card px-2 py-0.5 text-xs font-bold shadow-neo-sm">{d.meta.subjects[q.subject]}</span>
        {q.level !== 'all' && <span className="neo absolute top-2 right-2 bg-card px-2 py-0.5 text-xs font-bold shadow-neo-sm">{d.meta.levels[q.level]}</span>}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-4">
        <h2 className="text-xl font-bold break-words">
          <Link to={`/q/${q.id}`} className="hover:underline">
            {q.title}
          </Link>
        </h2>
        <p className="text-sm font-bold text-muted-ink">{t('library.by', { name: q.author })}</p>
        {q.description && <p className="line-clamp-2 text-muted-ink">{q.description}</p>}
        <p className="mt-1 flex flex-wrap items-center gap-x-3 text-sm font-bold">
          <span>{t('pick.questions', { n: q.count })}</span>
          <span>{t('library.plays', { n: q.plays })}</span>
          <span className="flex items-center gap-1">
            <Heart className={cn('size-4', q.liked && 'fill-coral text-coral')} aria-hidden="true" /> {t('library.likes', { n: q.likes })}
          </span>
        </p>
        <div className="mt-auto flex gap-2 pt-3">
          <Button className="flex-1" onClick={() => launch(q.id)} disabled={!!busy}>
            {busy === q.id ? <Loader2 className="animate-spin" /> : <Play />} {t('pick.launch')}
          </Button>
          <Button asChild variant="secondary" className="flex-1">
            <Link to={`/q/${q.id}`}>
              <Eye /> {t('library.preview')}
            </Link>
          </Button>
        </div>
      </div>
    </li>
  )
}

export function Library() {
  const { t, d, lang } = useI18n()
  const { launch, busy } = useLaunch()
  const [f, setF] = useState({ q: '', subject: '', level: 'all', lang: lang as string, sort: 'popular' })
  const [list, setList] = useState<Card[] | null>(null)
  const [more, setMore] = useState(false)
  const [page, setPage] = useState(0)

  // Typing waits 300 ms before searching; a newer search replaces an older one that answers late.
  useEffect(() => {
    let live = true
    const id = setTimeout(async () => {
      const qs = new URLSearchParams({ ...f, page: String(page) })
      const r = await api<{ quizzes: Card[]; more: boolean }>('GET', `/api/library?${qs}`)
      if (!live || r.error) return
      setList((xs) => (page ? [...(xs ?? []), ...r.data.quizzes] : r.data.quizzes))
      setMore(r.data.more)
    }, 300)
    return () => {
      live = false
      clearTimeout(id)
    }
  }, [f, page])
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setPage(0)
    setF({ ...f, [k]: e.target.value })
  }

  return (
    <div className="min-h-dvh">
      <TopBar account />
      <main className="mx-auto max-w-6xl px-4 pb-12 sm:px-6">
        <h1 className="mt-4 text-4xl font-bold sm:text-5xl">{t('library.title')}</h1>
        <p className="mt-2 max-w-2xl text-lg text-muted-ink">{t('library.subtitle')}</p>

        <form role="search" className="mt-6 flex flex-wrap items-end gap-3" onSubmit={(e) => e.preventDefault()}>
          <label className="relative min-w-60 flex-1">
            <span className="sr-only">{t('library.search')}</span>
            <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2" aria-hidden="true" />
            <Input type="search" value={f.q} onChange={set('q')} placeholder={t('library.search')} className="pl-12" maxLength={80} />
          </label>
          <Select aria-label={d.meta.subject} value={f.subject} onChange={set('subject')} className="h-14 max-sm:flex-1">
            <option value="">{t('library.anySubject')}</option>
            {SUBJECTS.map((s) => (
              <option key={s} value={s}>
                {d.meta.subjects[s]}
              </option>
            ))}
          </Select>
          <Select aria-label={d.meta.level} value={f.level} onChange={set('level')} className="h-14 max-sm:flex-1">
            {LEVELS.map((l) => (
              <option key={l} value={l}>
                {d.meta.levels[l]}
              </option>
            ))}
          </Select>
          <Select aria-label={d.lang.label} value={f.lang} onChange={set('lang')} className="h-14 max-sm:flex-1">
            <option value="">{t('library.anyLang')}</option>
            <option value="fr">Français</option>
            <option value="en">English</option>
          </Select>
          <div role="radiogroup" aria-label={t('library.sort')} className="flex h-14 items-center gap-1 rounded-neo border-3 border-ink bg-card p-1">
            {(['popular', 'recent'] as const).map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={f.sort === s}
                onClick={() => {
                  setPage(0)
                  setF({ ...f, sort: s })
                }}
                className={cn('h-full rounded-[9px] px-3 font-display font-semibold', f.sort === s ? 'bg-turquoise shadow-[inset_0_0_0_2px_var(--ink)]' : 'hover:bg-ink/5')}
              >
                {t(`library.${s}`)}
              </button>
            ))}
          </div>
        </form>

        {!list ? (
          <Loader2 className="mx-auto mt-16 size-10 animate-spin" aria-label="…" />
        ) : !list.length ? (
          <div className="neo mt-8 flex flex-col items-center gap-4 bg-card p-8 text-center" role="status">
            <div className="flex gap-3" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <Avatar key={i} a={{ body: i + 1, color: i * 2 + 2, eyes: 4 - i, mouth: i + 3, hat: i }} className="size-16 animate-wobble" />
              ))}
            </div>
            <p className="max-w-md text-lg font-bold">{t('library.empty')}</p>
          </div>
        ) : (
          <>
            <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-live="polite">
              {list.map((q, i) => (
                <QuizCard key={q.id} q={q} i={i} launch={launch} busy={busy} />
              ))}
            </ul>
            {more && (
              <div className="mt-8 flex justify-center">
                <Button variant="secondary" size="lg" onClick={() => setPage(page + 1)}>
                  {t('library.more')}
                </Button>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  )
}
