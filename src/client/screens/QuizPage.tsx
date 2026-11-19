import { Copy, Flag, Heart, Loader2, Pencil, Play } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import type { Level, Subject, Visibility } from '@shared/quiz.ts'
import type { QuestionType } from '@shared/types.ts'
import { Message } from '@/components/Message'
import { TopBar } from '@/components/TopBar'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { useI18n } from '@/i18n'
import { api, useMe } from '@/lib/api'
import { useLaunch } from '@/lib/launch'
import { SUBJECT_ICONS, subjectBg } from '@/lib/meta'
import { cn } from '@/lib/utils'
import { Loading } from './Auth'
import { TYPE_ICONS } from './Editor'

type Preview = {
  id: string
  title: string
  description: string
  subject: Subject
  level: Level
  visibility: Visibility
  author: string
  plays: number
  likes: number
  liked: boolean
  mine: boolean
  questions: { type: QuestionType; text: string }[]
}
const REASONS = ['inappropriate', 'wrong', 'spam', 'other'] as const

/** A shared quiz (public or by link): the questions without their answers, launch, like, copy, report. */
export function QuizPage() {
  const { id = '' } = useParams()
  const { t, d, err } = useI18n()
  const me = useMe()
  const nav = useNavigate()
  const { launch, busy } = useLaunch()
  const [q, setQ] = useState<Preview | null>(null)
  const [missing, setMissing] = useState('')
  const [reporting, setReporting] = useState(false)
  const [reason, setReason] = useState<(typeof REASONS)[number]>('inappropriate')
  const [details, setDetails] = useState('')

  useEffect(() => {
    api<Preview>('GET', `/api/library/${id}`).then((r) => (r.error ? setMissing(r.error) : setQ(r.data)))
  }, [id, me])
  if (missing) return <Message title={err(missing)} />
  if (!q) return <Loading />
  const Icon = SUBJECT_ICONS[q.subject]

  async function like() {
    const r = await api<{ liked: boolean; likes: number }>('POST', `/api/library/${id}/like`)
    if (r.error) return void toast.error(err(r.error))
    setQ((x) => x && { ...x, ...r.data })
  }
  async function copy() {
    const r = await api<{ id: string }>('POST', `/api/library/${id}/duplicate`)
    if (r.error) return void toast.error(err(r.error))
    toast.success(t('library.copiedQuiz'))
    nav(`/quizzes/${r.data.id}`)
  }
  async function report(e: React.FormEvent) {
    e.preventDefault()
    const r = await api('POST', `/api/library/${id}/report`, { reason, details })
    if (r.error) return void toast.error(err(r.error))
    setReporting(false)
    setDetails('')
    toast.success(t('library.reported'))
  }

  return (
    <div className="min-h-dvh">
      <TopBar account />
      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 pt-4 pb-12">
        <section className="neo overflow-hidden bg-card shadow-neo-lg">
          <div className={cn('flex items-center gap-3 border-b-3 border-ink p-4', subjectBg(q.subject))}>
            <Icon className="size-10" aria-hidden="true" />
            <span className="font-display text-lg font-bold">{d.meta.subjects[q.subject]}</span>
            {q.level !== 'all' && <span className="neo ml-auto bg-card px-2 py-0.5 text-sm font-bold shadow-neo-sm">{d.meta.levels[q.level]}</span>}
          </div>
          <div className="flex flex-col gap-2 p-5">
            <h1 className="text-4xl font-bold break-words">{q.title}</h1>
            <p className="font-bold text-muted-ink">
              {t('library.by', { name: q.author })} · {t('pick.questions', { n: q.questions.length })} · {t('library.plays', { n: q.plays })} · {t('library.likes', { n: q.likes })}
            </p>
            {q.description && <p className="text-lg">{q.description}</p>}
            <div className="mt-3 flex flex-wrap gap-3">
              <Button size="lg" onClick={() => launch(q.id)} disabled={!!busy}>
                {busy ? <Loader2 className="animate-spin" /> : <Play />} {t('pick.launch')}
              </Button>
              {q.mine ? (
                <Button asChild variant="secondary" size="lg">
                  <Link to={`/quizzes/${q.id}`}>
                    <Pencil /> {t('library.edit')}
                  </Link>
                </Button>
              ) : me ? (
                <>
                  <Button variant="secondary" size="lg" onClick={copy}>
                    <Copy /> {t('library.copy')}
                  </Button>
                  <Button variant={q.liked ? 'danger' : 'secondary'} size="lg" onClick={like} aria-pressed={q.liked}>
                    <Heart className={cn(q.liked && 'fill-current')} /> {q.liked ? t('library.unlike') : t('library.like')}
                  </Button>
                </>
              ) : (
                <Link to={`/login?next=/q/${q.id}`} className="self-center font-bold underline underline-offset-4">
                  {t('library.loginToCopy')}
                </Link>
              )}
              {!q.mine && (
                <Button variant="ghost" className="ml-auto" onClick={() => setReporting(true)}>
                  <Flag /> {t('library.report')}
                </Button>
              )}
            </div>
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-2xl font-bold">{t('library.questionsTitle')}</h2>
          <p className="font-bold text-muted-ink">{t('library.noAnswers')}</p>
          <ol className="flex flex-col gap-2">
            {q.questions.map((x, i) => {
              const TypeIcon = TYPE_ICONS[x.type]
              return (
                <li key={i} className="neo flex items-center gap-3 bg-card p-3 shadow-neo-sm">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-ink font-display font-bold text-card">{i + 1}</span>
                  <TypeIcon className="size-5 shrink-0" aria-label={d.editor.types[x.type]} />
                  <span className="min-w-0 flex-1 font-bold break-words">{x.text}</span>
                </li>
              )
            })}
          </ol>
        </section>
      </main>

      <Dialog open={reporting} onOpenChange={setReporting} title={t('library.reportTitle')} description={t('library.reportText')} close={t('imp.cancel')} className="max-w-md">
        <form onSubmit={report} className="flex flex-col gap-3">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 font-display text-lg font-semibold">{t('library.reason')}</legend>
            {REASONS.map((r) => (
              <label key={r} className="flex items-center gap-2 font-bold">
                <input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} className="size-5 accent-coral" />
                {d.library.reasons[r]}
              </label>
            ))}
          </fieldset>
          <label className="flex flex-col gap-1 font-display font-semibold">
            {t('library.details')}
            <textarea value={details} onChange={(e) => setDetails(e.target.value)} maxLength={500} rows={3} className="rounded-lg border-2 border-ink bg-bg p-2 font-sans font-normal" />
          </label>
          <Button type="submit" variant="danger" className="self-end">
            <Flag /> {t('library.send')}
          </Button>
        </form>
      </Dialog>
    </div>
  )
}
