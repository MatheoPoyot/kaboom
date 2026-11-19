import { Copy, FileSpreadsheet, Loader2, Pencil, Play, Plus, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { ANSWER_STYLES, AnswerSymbol } from '@/components/Answer'
import { Avatar } from '@/components/Avatar'
import { TopBar } from '@/components/TopBar'
import { Button } from '@/components/ui/button'
import { Confirm } from '@/components/ui/confirm'
import { useI18n } from '@/i18n'
import { api } from '@/lib/api'
import { useLaunch } from '@/lib/launch'
import { cn } from '@/lib/utils'
import { Loading, useRequireMe } from './Auth'

type Item = { id: string; title: string; lang: 'fr' | 'en'; count: number; playable: boolean; visibility: 'private' | 'link' | 'public'; updatedAt: string }

export function MyQuizzes() {
  const me = useRequireMe()
  const { t, d, err, lang } = useI18n()
  const nav = useNavigate()
  const { launch, busy } = useLaunch()
  const [items, setItems] = useState<Item[] | null>(null)
  const [del, setDel] = useState<Item | null>(null)
  const [creating, setCreating] = useState(false)

  const load = useCallback(async () => {
    const r = await api<Item[]>('GET', '/api/quizzes')
    if (r.error) toast.error(err(r.error))
    else setItems(r.data)
  }, [err])
  useEffect(() => {
    if (me) void load()
  }, [me, load])
  if (!me) return <Loading />

  async function create(importing: boolean) {
    setCreating(true)
    const r = await api<{ id: string }>('POST', '/api/quizzes', { lang })
    setCreating(false)
    if (r.error) return void toast.error(err(r.error))
    nav(`/quizzes/${r.data.id}${importing ? '?import=1' : ''}`)
  }
  async function duplicate(id: string) {
    const r = await api('POST', `/api/quizzes/${id}/duplicate`)
    if (r.error) toast.error(err(r.error))
    else void load()
  }
  async function remove(q: Item) {
    const r = await api('DELETE', `/api/quizzes/${q.id}`)
    if (r.error) toast.error(err(r.error))
    else setItems((xs) => xs?.filter((x) => x.id !== q.id) ?? null)
  }
  const date = (iso: string) => new Date(iso).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'long' })

  return (
    <div className="min-h-dvh">
      <TopBar account />
      <main className="mx-auto max-w-5xl px-4 pb-12 sm:px-6">
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <h1 className="mr-auto text-4xl font-bold sm:text-5xl">{t('quizzes.title')}</h1>
          <Button variant="secondary" onClick={() => create(true)} disabled={creating}>
            <FileSpreadsheet /> {t('quizzes.importNew')}
          </Button>
          <Button onClick={() => create(false)} disabled={creating}>
            {creating ? <Loader2 className="animate-spin" /> : <Plus />} {t('quizzes.new')}
          </Button>
        </div>

        {!items ? (
          <Loader2 className="mx-auto mt-16 size-10 animate-spin" aria-label="…" />
        ) : !items.length ? (
          <div className="neo mt-8 flex flex-col items-center gap-4 bg-card p-8 text-center">
            <div className="flex gap-3" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <Avatar key={i} a={{ body: i + 2, color: i * 3 + 1, eyes: i, mouth: i + 1, hat: i + 2 }} className="size-20 animate-wobble" />
              ))}
            </div>
            <h2 className="text-3xl font-bold">{t('quizzes.empty')}</h2>
            <p className="max-w-md text-lg text-muted-ink">{t('quizzes.emptyText')}</p>
            <Button size="lg" onClick={() => create(false)} disabled={creating}>
              <Plus /> {t('quizzes.new')}
            </Button>
          </div>
        ) : (
          <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((q, i) => (
              <li key={q.id} className="neo flex animate-rise flex-col overflow-hidden bg-card" style={{ animationDelay: `${i * 50}ms` }}>
                <div className={cn('relative flex h-20 items-center justify-center border-b-3 border-ink', ANSWER_STYLES[i % 4].bg)}>
                  <AnswerSymbol tf={false} i={i % 4} className="size-12" />
                  <span className="neo absolute top-2 left-2 bg-card px-2 py-0.5 text-sm font-bold shadow-neo-sm">{d.meta.visibility[q.visibility]}</span>
                  <span className={cn('neo absolute top-2 right-2 px-2 py-0.5 text-sm font-bold shadow-neo-sm', q.playable ? 'bg-good' : 'bg-card')}>
                    {q.playable ? t('quizzes.ready') : t('quizzes.incomplete')}
                  </span>
                </div>
                <div className="flex flex-1 flex-col gap-1 p-4">
                  <h2 className={cn('text-xl font-bold break-words', !q.title && 'text-muted-ink italic')}>{q.title || t('quizzes.untitled')}</h2>
                  <p className="text-sm font-bold text-muted-ink">
                    {t('pick.questions', { n: q.count })} · {t('quizzes.updated', { date: date(q.updatedAt) })}
                  </p>
                  <div className="mt-auto flex flex-wrap gap-2 pt-3">
                    <Button onClick={() => launch(q.id)} disabled={!q.playable || !!busy} className="flex-1">
                      {busy === q.id ? <Loader2 className="animate-spin" /> : <Play />} {t('pick.launch')}
                    </Button>
                    <Button asChild variant="secondary" className="flex-1">
                      <Link to={`/quizzes/${q.id}`}>
                        <Pencil /> {t('quizzes.edit')}
                      </Link>
                    </Button>
                    <Button variant="secondary" size="icon" onClick={() => duplicate(q.id)} aria-label={t('quizzes.duplicate')} title={t('quizzes.duplicate')}>
                      <Copy />
                    </Button>
                    <Button variant="secondary" size="icon" onClick={() => setDel(q)} aria-label={t('quizzes.delete')} title={t('quizzes.delete')}>
                      <Trash2 />
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
      <Confirm
        open={!!del}
        onOpenChange={(o) => !o && setDel(null)}
        title={t('quizzes.deleteTitle', { title: del?.title || t('quizzes.untitled') })}
        text={t('quizzes.deleteText')}
        confirm={t('quizzes.delete')}
        cancel={t('lobby.cancel')}
        onConfirm={() => del && remove(del)}
      />
    </div>
  )
}
