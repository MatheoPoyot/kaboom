import { Ban, Eye, EyeOff, Loader2, ShieldCheck, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { imageUrl } from '@/components/Answer'
import { Message } from '@/components/Message'
import { TopBar } from '@/components/TopBar'
import { Button } from '@/components/ui/button'
import { Confirm } from '@/components/ui/confirm'
import { useI18n } from '@/i18n'
import { api } from '@/lib/api'
import { Loading, useRequireMe } from './Auth'

type Item = {
  id: string
  title: string
  visibility: string
  hidden_at: string | null
  author: string
  authorEmail: string
  bannedAt: string | null
  /** pictures of the questions and answers: the moderator judges them without playing the quiz */
  images: string[]
  reports: { reason: 'inappropriate' | 'wrong' | 'spam' | 'other'; details: string; at: string }[]
}

/** Moderators: reported or hidden quizzes, newest reports first. */
export function Admin() {
  const me = useRequireMe()
  const { t, d, err, lang } = useI18n()
  const [items, setItems] = useState<Item[] | null>(null)
  const [ban, setBan] = useState<Item | null>(null)
  const load = useCallback(async () => {
    const r = await api<Item[]>('GET', '/api/admin')
    if (r.error) toast.error(err(r.error))
    else setItems(r.data)
  }, [err])
  useEffect(() => {
    if (me?.admin) void load()
  }, [me, load])
  if (!me) return <Loading />
  if (!me.admin) return <Message title={err('notAdmin')} />

  const act = async (path: string, body?: object) => {
    const r = await api('POST', `/api/admin/quizzes/${path}`, body)
    if (r.error) toast.error(err(r.error))
    await load()
  }
  const date = (iso: string) => new Date(iso).toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' })

  return (
    <div className="min-h-dvh">
      <TopBar account />
      <main className="mx-auto flex max-w-4xl flex-col gap-6 px-4 pt-4 pb-12">
        <h1 className="flex items-center gap-3 text-4xl font-bold">
          <ShieldCheck className="size-10" aria-hidden="true" /> {t('admin.title')}
        </h1>
        {!items ? (
          <Loader2 className="mx-auto mt-10 size-10 animate-spin" aria-label="…" />
        ) : !items.length ? (
          <p className="neo bg-good p-6 text-center font-display text-2xl font-bold" role="status">
            {t('admin.empty')}
          </p>
        ) : (
          <ul className="flex flex-col gap-4">
            {items.map((q) => (
              <li key={q.id} className="neo flex flex-col gap-3 bg-card p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="mr-auto text-2xl font-bold break-words">{q.title}</h2>
                  {q.hidden_at && <span className="neo bg-coral px-2 py-0.5 text-sm font-bold shadow-neo-sm">{t('admin.hidden')}</span>}
                  {q.bannedAt && <span className="neo bg-ink px-2 py-0.5 text-sm font-bold text-card shadow-neo-sm">{t('admin.banned')}</span>}
                  <span className="neo bg-card px-2 py-0.5 text-sm font-bold shadow-neo-sm">{d.meta.visibility[q.visibility as 'public']}</span>
                </div>
                <p className="font-bold text-muted-ink">
                  {t('admin.author')} : {q.author} ({q.authorEmail})
                </p>
                {q.images.length > 0 && (
                  <ul className="flex max-h-64 flex-wrap gap-2 overflow-y-auto" tabIndex={0} aria-label={t('admin.images')}>
                    {q.images.map((id, i) => (
                      <li key={i}>
                        <img src={imageUrl(id)} alt={t('game.image', { n: i + 1 })} loading="lazy" className="size-24 rounded-lg border-2 border-ink bg-card object-contain" />
                      </li>
                    ))}
                  </ul>
                )}
                {q.reports.length > 0 && (
                  <details open className="rounded-lg border-2 border-ink bg-coral/15 p-3">
                    <summary className="cursor-pointer font-bold">{t('admin.reports', { n: q.reports.length })}</summary>
                    <ul className="mt-2 flex flex-col gap-1">
                      {q.reports.map((r, i) => (
                        <li key={i}>
                          <span className="font-bold">{d.library.reasons[r.reason]}</span> · {date(r.at)}
                          {r.details && <span className="block text-muted-ink">« {r.details} »</span>}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                <div className="flex flex-wrap gap-2">
                  {!q.hidden_at && (
                    <Button asChild variant="secondary" size="sm">
                      <Link to={`/q/${q.id}`}>
                        <Eye /> {t('admin.see')}
                      </Link>
                    </Button>
                  )}
                  <Button variant={q.hidden_at ? 'good' : 'danger'} size="sm" onClick={() => act(`${q.id}/hide`, { hidden: !q.hidden_at })}>
                    {q.hidden_at ? <Eye /> : <EyeOff />} {q.hidden_at ? t('admin.restore') : t('admin.hide')}
                  </Button>
                  {q.reports.length > 0 && (
                    <Button variant="secondary" size="sm" onClick={() => act(`${q.id}/dismiss`)}>
                      <X /> {t('admin.dismiss')}
                    </Button>
                  )}
                  {!q.bannedAt && (
                    <Button variant="ghost" size="sm" onClick={() => setBan(q)}>
                      <Ban /> {t('admin.ban')}
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
      <Confirm
        open={!!ban}
        onOpenChange={(o) => !o && setBan(null)}
        title={t('admin.banTitle', { name: ban?.author ?? '' })}
        text={t('admin.banText')}
        confirm={t('admin.ban')}
        cancel={t('lobby.cancel')}
        onConfirm={() => ban && act(`${ban.id}/ban`)}
      />
    </div>
  )
}
