import {
  AlertTriangle,
  ArrowDown,
  ArrowDownUp,
  ArrowLeft,
  ArrowUp,
  ChartColumn,
  Check,
  CheckCircle2,
  Cloud,
  CloudOff,
  Copy,
  FileSpreadsheet,
  Globe,
  ImagePlus,
  Link2,
  Lock,
  Share2,
  Keyboard,
  ListChecks,
  Loader2,
  Play,
  Plus,
  SlidersHorizontal,
  ToggleLeft,
  Trash2,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { cleanQuestion, cleanQuiz, LEVELS, newQuestion, problems, QUIZ_LIMITS, SUBJECTS, TIMES, TYPES, VISIBILITIES, type Draft, type Problem } from '@shared/quiz.ts'
import type { Mult, Question, QuestionType } from '@shared/types.ts'
import { AnswerSymbol, imageUrl, ORDER_COLORS, QuestionImage, styleOf } from '@/components/Answer'
import { Message } from '@/components/Message'
import { TopBar } from '@/components/TopBar'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/field'
import { useI18n } from '@/i18n'
import { api } from '@/lib/api'
import { toJpeg } from '@/lib/image'
import { useLaunch } from '@/lib/launch'
import { cn } from '@/lib/utils'
import { Loading, useRequireMe } from './Auth'
import { ImportDialog } from './ImportDialog'

type Status = 'saved' | 'saving' | 'error'

/** Autosave: the last change is sent 700 ms after typing stops, and on leaving the page. */
function useAutosave(id: string) {
  const [status, setStatus] = useState<Status>('saved')
  const pending = useRef<Draft | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const flush = useCallback(
    async (keepalive = false) => {
      clearTimeout(timer.current)
      const q = pending.current
      if (!q) return true
      pending.current = null
      const r = await api('PUT', `/api/quizzes/${id}`, q, keepalive)
      if (pending.current) return true // a newer change is on its way
      if (r.error) pending.current = q // kept for the next try
      setStatus(r.error ? 'error' : 'saved')
      return !r.error
    },
    [id],
  )
  const schedule = (q: Draft) => {
    pending.current = q
    setStatus('saving')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void flush(), 700)
  }
  useEffect(() => {
    const leave = () => void flush(true)
    window.addEventListener('pagehide', leave)
    return () => {
      window.removeEventListener('pagehide', leave)
      leave()
    }
  }, [flush])
  return { status, schedule, flush }
}

export function Editor() {
  const me = useRequireMe()
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const { t, d, err } = useI18n()
  const { launch, busy } = useLaunch()
  const [quiz, setQuiz] = useState<Draft | null>(null)
  const [missing, setMissing] = useState('')
  const [sel, setSel] = useState(0)
  const { status, schedule, flush } = useAutosave(id)
  const titleRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!me) return
    api('GET', `/api/quizzes/${id}`).then((r) => (r.error ? setMissing(r.error) : setQuiz(cleanQuiz(r.data))))
  }, [me, id])

  if (missing) return <Message title={err(missing)} />
  if (!me || !quiz) return <Loading />

  const probs = problems(quiz)
  const q = quiz.questions[Math.min(sel, quiz.questions.length - 1)]
  const i = quiz.questions.indexOf(q)
  const change = (next: Draft) => {
    setQuiz(next)
    schedule(next)
  }
  const setQuestions = (questions: Question[], select = sel) => {
    change({ ...quiz, questions })
    setSel(select)
  }
  const setQ = (nq: Question) => setQuestions(quiz.questions.map((x, j) => (j === i ? nq : x)))
  const full = quiz.questions.length >= QUIZ_LIMITS.questions
  const insert = (nq: Question, at = i + 1) => {
    if (full) return void toast.error(t('editor.limit', { n: QUIZ_LIMITS.questions }))
    setQuestions([...quiz.questions.slice(0, at), nq, ...quiz.questions.slice(at)], at)
  }
  const move = (d: -1 | 1) => {
    const qs = [...quiz.questions]
    ;[qs[i], qs[i + d]] = [qs[i + d], qs[i]]
    setQuestions(qs, i + d)
  }
  const remove = () => setQuestions(quiz.questions.length > 1 ? quiz.questions.filter((_, j) => j !== i) : [newQuestion()], Math.max(0, i - 1))

  // A new quiz holds one empty question: an import replaces it instead of coming after it.
  const blank = quiz.questions.length === 1 && !quiz.questions[0].text.trim()
  const room = QUIZ_LIMITS.questions - (blank ? 0 : quiz.questions.length)
  const importing = params.get('import') === '1'
  const setImporting = (o: boolean) => setParams(o ? { import: '1' } : {}, { replace: true })

  function goToProblem(p: Problem) {
    if (p.q === undefined) return titleRef.current?.focus()
    setSel(p.q)
    requestAnimationFrame(() => document.getElementById(p.a === undefined ? 'q-text' : `answer-${p.a}`)?.focus())
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar account />
      <main className="flex flex-1 flex-col">
      <h1 className="sr-only">{quiz.title || t('quizzes.untitled')}</h1>
      <div className="sticky top-0 z-20 border-y-3 border-ink bg-card px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3">
          <Button asChild variant="ghost" size="sm">
            <Link to="/quizzes">
              <ArrowLeft /> <span className="max-sm:sr-only">{t('editor.back')}</span>
            </Link>
          </Button>
          <label htmlFor="quiz-title" className="sr-only">
            {t('editor.titleLabel')}
          </label>
          <input
            id="quiz-title"
            ref={titleRef}
            value={quiz.title}
            maxLength={QUIZ_LIMITS.title}
            placeholder={t('editor.titlePlaceholder')}
            onChange={(e) => change({ ...quiz, title: e.target.value })}
            aria-invalid={!quiz.title.trim() || undefined}
            className="h-12 min-w-0 flex-1 rounded-neo border-3 max-sm:order-last max-sm:basis-full border-ink bg-bg px-3 font-display text-xl font-bold outline-none placeholder:text-muted-ink/70 focus-visible:shadow-neo-sm aria-invalid:border-dashed"
          />
          <SaveStatus status={status} retry={() => void flush()} />
          <Button variant="secondary" onClick={() => setImporting(true)} className="max-sm:ml-auto">
            <FileSpreadsheet /> <span className="max-md:sr-only">{t('editor.import')}</span>
          </Button>
          <Button
            disabled={probs.length > 0 || !!busy}
            onClick={async () => {
              if (await flush()) await launch(id)
            }}
          >
            {busy ? <Loader2 className="animate-spin" /> : <Play />} {t('editor.launch')}
          </Button>
        </div>
        {probs.length > 0 && (
          <div className="mx-auto mt-2 flex max-w-7xl">
            <button type="button" onClick={() => goToProblem(probs[0])} className="flex items-center gap-2 rounded-lg border-2 border-ink bg-coral/25 px-3 py-1 text-left font-bold hover:bg-coral/40">
              <AlertTriangle className="size-5 shrink-0" aria-hidden="true" />
              {t('editor.toFix', { n: probs.length })} : {t(`prob.${probs[0].key}`, { q: (probs[0].q ?? 0) + 1, a: (probs[0].a ?? 0) + 1 })}
            </button>
          </div>
        )}
      </div>

      <div className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <aside className="flex min-w-0 flex-col gap-4">
          <div className="neo flex flex-col gap-3 bg-card p-3">
            <label className="flex items-center justify-between gap-2 font-display font-semibold">
              {t('editor.quizLang')}
              <Select value={quiz.lang} onChange={(e) => change({ ...quiz, lang: e.target.value as Draft['lang'] })} className="h-10">
                <option value="fr">Français</option>
                <option value="en">English</option>
              </Select>
            </label>
            <label className="flex flex-col gap-1 font-display font-semibold">
              {t('editor.description')}
              <textarea
                value={quiz.description}
                maxLength={QUIZ_LIMITS.description}
                rows={2}
                onChange={(e) => change({ ...quiz, description: e.target.value })}
                className="resize-none rounded-lg border-2 border-ink bg-bg p-2 font-sans text-base font-normal outline-none focus-visible:shadow-neo-sm"
              />
            </label>
          </div>
          <div className="neo flex flex-col gap-3 bg-card p-3">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold">
              <Share2 className="size-5" aria-hidden="true" /> {t('meta.sharing')}
            </h2>
            <div role="radiogroup" aria-label={t('meta.sharing')} className="grid grid-cols-3 gap-1 rounded-neo border-2 border-ink bg-bg p-1">
              {VISIBILITIES.map((v) => {
                const Icon = { private: Lock, link: Link2, public: Globe }[v]
                return (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={quiz.visibility === v}
                    onClick={() => change({ ...quiz, visibility: v })}
                    className={cn('flex flex-col items-center gap-0.5 rounded-[9px] p-1.5 font-display text-sm font-semibold', quiz.visibility === v ? 'bg-turquoise shadow-[inset_0_0_0_2px_var(--ink)]' : 'hover:bg-ink/5')}
                  >
                    <Icon className="size-4" aria-hidden="true" /> {d.meta.visibility[v]}
                  </button>
                )
              })}
            </div>
            <p className="text-sm text-muted-ink">{d.meta.visibilityHint[quiz.visibility]}</p>
            {quiz.visibility === 'public' && probs.length > 0 && <p className="text-sm font-bold">{t('meta.notListed')}</p>}
            {quiz.visibility !== 'private' && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => navigator.clipboard.writeText(`${location.origin}/q/${id}`).then(() => toast.success(t('meta.copied')), () => toast.error(`${location.origin}/q/${id}`))}
              >
                <Link2 /> {t('meta.copyLink')}
              </Button>
            )}
            <label className="flex items-center justify-between gap-2 font-display font-semibold">
              {t('meta.subject')}
              <Select value={quiz.subject} onChange={(e) => change({ ...quiz, subject: e.target.value as Draft['subject'] })} className="h-10 max-w-40">
                {SUBJECTS.map((s) => (
                  <option key={s} value={s}>
                    {d.meta.subjects[s]}
                  </option>
                ))}
              </Select>
            </label>
            <label className="flex items-center justify-between gap-2 font-display font-semibold">
              {t('meta.level')}
              <Select value={quiz.level} onChange={(e) => change({ ...quiz, level: e.target.value as Draft['level'] })} className="h-10 max-w-40">
                {LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {d.meta.levels[l]}
                  </option>
                ))}
              </Select>
            </label>
          </div>
          <h2 className="font-display text-xl font-bold">
            {t('editor.questions')} <span className="text-muted-ink">({quiz.questions.length})</span>
          </h2>
          <ol className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2 lg:mx-0 lg:max-h-[60vh] lg:flex-col lg:overflow-x-visible lg:overflow-y-auto lg:px-0 lg:pr-2">
            {quiz.questions.map((x, j) => {
              const bad = probs.some((p) => p.q === j)
              const Icon = TYPE_ICONS[x.type]
              return (
                <li key={j} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => setSel(j)}
                    aria-current={j === i ? 'step' : undefined}
                    className={cn(
                      'neo flex w-full items-center gap-2 p-2 text-left shadow-neo-sm transition-colors lg:min-h-14',
                      j === i ? 'bg-yellow' : 'bg-card hover:bg-ink/5',
                    )}
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-ink font-display font-bold text-card">{j + 1}</span>
                    <Icon className="size-5 shrink-0" aria-label={t(`editor.types.${x.type}`)} />
                    <span className={cn('line-clamp-2 min-w-0 flex-1 text-sm font-bold max-lg:hidden', !x.text.trim() && 'text-muted-ink italic')}>
                      {x.text.trim() || t('editor.noText')}
                    </span>
                    {bad && <AlertTriangle className="size-5 shrink-0" aria-label={t('quizzes.incomplete')} />}
                  </button>
                </li>
              )
            })}
          </ol>
          <div className="flex gap-2">
            {/* a new question of the same type as the selected one: series of sliders, of QCM… */}
            <Button variant="secondary" size="sm" className="flex-1" onClick={() => insert(newQuestion(q.type), quiz.questions.length)} disabled={full}>
              <Plus /> {t('editor.addQuestion')}
            </Button>
          </div>
        </aside>

        <QuestionEditor
          key={i}
          q={q}
          i={i}
          total={quiz.questions.length}
          probs={probs.filter((p) => p.q === i)}
          onChange={setQ}
          onMove={move}
          onDuplicate={() => insert(structuredClone(q))}
          onDelete={remove}
        />
      </div>
      </main>

      <ImportDialog
        open={importing}
        onOpenChange={setImporting}
        room={room}
        onImport={(qs) => {
          setQuestions(blank ? qs : [...quiz.questions, ...qs], blank ? 0 : quiz.questions.length)
          toast.success(t('imp.added', { n: qs.length }))
        }}
      />
    </div>
  )
}

function SaveStatus({ status, retry }: { status: Status; retry: () => void }) {
  const { t } = useI18n()
  if (status === 'error')
    return (
      <button type="button" onClick={retry} role="status" className="flex items-center gap-1.5 rounded-lg border-2 border-ink bg-coral/25 px-2 py-1 text-sm font-bold">
        <CloudOff className="size-4" /> {t('editor.saveError')}
      </button>
    )
  return (
    <span role="status" className="flex items-center gap-1.5 text-sm font-bold text-muted-ink">
      {status === 'saving' ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
      <span className="max-sm:sr-only">{status === 'saving' ? t('editor.saving') : t('editor.saved')}</span>
    </span>
  )
}

export const TYPE_ICONS: Record<QuestionType, LucideIcon> = {
  choice: ListChecks,
  tf: ToggleLeft,
  type: Keyboard,
  slider: SlidersHorizontal,
  order: ArrowDownUp,
  poll: ChartColumn,
  cloud: Cloud,
}

/** Another type, keeping the text, time, points and whatever list of answers still makes sense. */
function convert(q: Question, type: QuestionType, yes: string, no: string): Question {
  const list = q.type === 'choice' ? q.answers.map((a) => a.text) : q.type === 'poll' ? q.options : q.type === 'order' ? q.items : q.type === 'tf' ? [yes, no] : []
  const answers =
    q.type === 'choice' ? q.answers : q.type === 'tf' ? [{ text: yes, correct: q.correct }, { text: no, correct: !q.correct }] : (list.length ? list : ['', '', '', '']).map((text) => ({ text, correct: false }))
  return cleanQuestion({
    type,
    text: q.text,
    image: q.image,
    time: q.time,
    points: q.type === 'poll' || q.type === 'cloud' ? 1 : q.points,
    answers,
    options: list,
    items: list,
    accepted: q.type === 'type' ? q.accepted : q.type === 'choice' ? q.answers.filter((a) => a.correct).map((a) => a.text) : [],
    correct: q.type === 'choice' ? q.answers.findIndex((a) => a.correct) !== 1 : true,
    min: 0,
    max: 100,
    answer: 50,
  })
}

const fieldCls = 'h-12 min-w-0 flex-1 rounded-lg border-2 border-ink bg-card/90 px-3 font-display text-lg font-semibold outline-none placeholder:font-normal placeholder:text-muted-ink focus-visible:bg-card'
const addCls = 'flex min-h-[4.5rem] items-center justify-center gap-2 rounded-neo border-3 border-dashed border-ink font-display text-lg font-semibold hover:bg-ink/5'
const smallBtn = 'grid size-9 shrink-0 place-items-center rounded-lg hover:bg-ink/10 disabled:opacity-30'

/** Picks a picture and sends it; `done` gets its id. The host may keep typing meanwhile: the latest `done` is called. */
function useUpload(done: (id: string) => void) {
  const { t, err } = useI18n()
  const file = useRef<HTMLInputElement>(null)
  const [sending, setSending] = useState(false)
  const latest = useRef<typeof done | null>(done)
  useEffect(() => {
    latest.current = done
    return () => void (latest.current = null)
  })
  async function upload(f: File) {
    setSending(true)
    const data = await toJpeg(f).catch(() => null)
    const r = data ? await api<{ id: string }>('POST', '/api/images', { data }) : { error: 'badImage', data: { id: '' } }
    setSending(false)
    if (r.error) return void toast.error(err(r.error))
    if (!latest.current) return void toast.error(t('editor.imageLost')) // another question was opened meanwhile
    latest.current(r.data.id)
  }
  const input = (
    <input
      ref={file}
      type="file"
      accept="image/*"
      hidden
      onChange={(e) => {
        const f = e.target.files?.[0]
        e.target.value = '' // the same file can be picked again
        if (f) void upload(f)
      }}
    />
  )
  return { sending, input, pick: () => file.current!.click() }
}

/** Coloured tiles (multiple choice answers or poll options), with the "correct" toggle when `correct` is given and pictures when `images` is. */
function Tiles(p: { texts: string[]; correct?: boolean[]; images?: (string | undefined)[]; probs: Problem[]; label: (n: number) => string; remove: (n: number) => string; add: string; onChange: (texts: string[], correct: boolean[], images: (string | undefined)[]) => void }) {
  const { t } = useI18n()
  const correct = p.correct ?? p.texts.map(() => false)
  const images = p.images ?? []
  const set = (texts: string[], c = correct, im = images) => p.onChange(texts, c, im)

  const [target, setTarget] = useState(0)
  const { sending, pick, input } = useUpload((id) => set(p.texts, correct, p.texts.map((_, k) => (k === target ? id : images[k]))))
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {p.images && input}
      {p.texts.map((text, n) => {
        const empty = p.probs.some((x) => x.a === n)
        const image = images[n]
        return (
          <div key={n} className={cn('neo flex min-w-0 flex-wrap items-center gap-2 p-3', styleOf(false, n).bg, empty && 'border-dashed')}>
            {image && (
              <div className="relative basis-full">
                <img src={imageUrl(image)} alt={t('game.image', { n: n + 1 })} className="h-40 w-full rounded-lg border-2 border-ink bg-card object-contain" />
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => set(p.texts, correct, p.texts.map((_, k) => (k === n ? undefined : images[k])))}
                  aria-label={t('editor.removeImage', { n: n + 1 })}
                  title={t('editor.removeImage', { n: n + 1 })}
                  className="absolute top-2 right-2 grid size-11 place-items-center rounded-full border-3 border-ink bg-card hover:bg-coral"
                >
                  <Trash2 className="size-5" />
                </button>
              </div>
            )}
            <AnswerSymbol tf={false} i={n} className="max-sm:size-9" />
            <label htmlFor={`answer-${n}`} className="sr-only">
              {p.label(n + 1)}
            </label>
            <input
              id={`answer-${n}`}
              value={text}
              maxLength={QUIZ_LIMITS.answer}
              placeholder={image ? t('editor.textOptional') : p.label(n + 1)}
              aria-invalid={empty || undefined}
              onChange={(e) => set(p.texts.map((x, k) => (k === n ? e.target.value : x)))}
              className={fieldCls}
            />
            {p.images && (
              <button
                type="button"
                disabled={sending}
                onClick={() => (setTarget(n), pick())}
                aria-label={t(image ? 'editor.changeImage' : 'editor.addImage', { n: n + 1 })}
                title={t(image ? 'editor.changeImage' : 'editor.addImage', { n: n + 1 })}
                className="grid size-11 shrink-0 place-items-center rounded-lg border-2 border-ink bg-card hover:bg-ink/10 disabled:opacity-60"
              >
                {sending && target === n ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
              </button>
            )}
            {p.correct && (
              <button
                type="button"
                aria-pressed={correct[n]}
                aria-label={t('editor.markCorrect', { n: n + 1 })}
                title={t('editor.correct')}
                onClick={() => set(p.texts, correct.map((c, k) => (k === n ? !c : c)))}
                className={cn('grid size-11 shrink-0 place-items-center rounded-full border-3 border-ink transition-colors', correct[n] ? 'bg-good' : 'bg-card hover:bg-good/40')}
              >
                <Check className={cn('size-6', !correct[n] && 'opacity-25')} strokeWidth={4} />
              </button>
            )}
            {p.texts.length > 2 && (
              <button
                type="button"
                disabled={sending}
                onClick={() => set(p.texts.filter((_, k) => k !== n), correct.filter((_, k) => k !== n), p.texts.map((_, k) => images[k]).filter((_, k) => k !== n))}
                aria-label={p.remove(n + 1)}
                title={p.remove(n + 1)}
                className={smallBtn}
              >
                <X className="size-5" />
              </button>
            )}
          </div>
        )
      })}
      {p.texts.length < QUIZ_LIMITS.answers && (
        <button type="button" onClick={() => set([...p.texts, ''], [...correct, false])} className={addCls}>
          <Plus className="size-5" /> {p.add}
        </button>
      )}
    </div>
  )
}

/** A plain list of short texts: accepted spellings, or items in their right order (with arrows). */
function TextList(p: { texts: string[]; min: number; max: number; ordered?: boolean; probs: Problem[]; label: (n: number) => string; remove: (n: number) => string; add: string; onChange: (texts: string[]) => void }) {
  const { t } = useI18n()
  const move = (n: number, d: number) => {
    const next = [...p.texts]
    ;[next[n], next[n + d]] = [next[n + d], next[n]]
    p.onChange(next)
  }
  return (
    <div className="flex flex-col gap-3">
      <ol className="flex flex-col gap-2">
        {p.texts.map((text, n) => {
          const empty = p.probs.some((x) => x.a === n)
          return (
            <li key={n} className={cn('neo flex min-w-0 items-center gap-2 bg-card p-2', p.ordered && ORDER_COLORS[n % ORDER_COLORS.length], empty && 'border-dashed')}>
              <span className="grid size-9 shrink-0 place-items-center rounded-full border-3 border-ink bg-card font-display font-bold">{n + 1}</span>
              <label htmlFor={`answer-${n}`} className="sr-only">
                {p.label(n + 1)}
              </label>
              <input
                id={`answer-${n}`}
                value={text}
                maxLength={QUIZ_LIMITS.answer}
                placeholder={p.label(n + 1)}
                aria-invalid={empty || undefined}
                onChange={(e) => p.onChange(p.texts.map((x, k) => (k === n ? e.target.value : x)))}
                className={fieldCls}
              />
              {p.ordered && (
                <>
                  <button type="button" className={smallBtn} disabled={n === 0} onClick={() => move(n, -1)} aria-label={t('play.moveUp', { item: text || String(n + 1) })}>
                    <ArrowUp className="size-5" />
                  </button>
                  <button type="button" className={smallBtn} disabled={n === p.texts.length - 1} onClick={() => move(n, 1)} aria-label={t('play.moveDown', { item: text || String(n + 1) })}>
                    <ArrowDown className="size-5" />
                  </button>
                </>
              )}
              {p.texts.length > p.min && (
                <button type="button" className={smallBtn} onClick={() => p.onChange(p.texts.filter((_, k) => k !== n))} aria-label={p.remove(n + 1)} title={p.remove(n + 1)}>
                  <X className="size-5" />
                </button>
              )}
            </li>
          )
        })}
      </ol>
      {p.texts.length < p.max && (
        <button type="button" onClick={() => p.onChange([...p.texts, ''])} className={cn(addCls, 'min-h-14')}>
          <Plus className="size-5" /> {p.add}
        </button>
      )}
    </div>
  )
}

function NumberField({ label, value, onChange, invalid }: { label: string; value: number; onChange: (n: number) => void; invalid?: boolean }) {
  const [raw, setRaw] = useState(String(value))
  useEffect(() => setRaw(String(value)), [value])
  return (
    <label className="flex flex-col gap-1 font-display font-semibold">
      {label}
      <input
        inputMode="numeric"
        value={raw}
        aria-invalid={invalid || undefined}
        onChange={(e) => {
          const v = e.target.value.replace(/[^\d-]/g, '').slice(0, 11)
          setRaw(v)
          if (/^-?\d+$/.test(v)) onChange(Number(v))
        }}
        onBlur={() => setRaw(String(value))}
        className="h-12 w-full rounded-lg border-3 border-ink bg-card px-3 text-center font-display text-2xl font-bold tabular-nums outline-none focus-visible:shadow-neo-sm aria-invalid:border-dashed"
      />
    </label>
  )
}

const Hint = ({ children }: { children: ReactNode }) => <p className="font-bold text-muted-ink">{children}</p>

function QuestionEditor({
  q,
  i,
  total,
  probs,
  onChange,
  onMove,
  onDuplicate,
  onDelete,
}: {
  q: Question
  i: number
  total: number
  probs: Problem[]
  onChange: (q: Question) => void
  onMove: (d: -1 | 1) => void
  onDuplicate: () => void
  onDelete: () => void
}) {
  const { t, d } = useI18n()
  const photo = useUpload((image) => onChange({ ...q, image }))
  const scored = q.type !== 'poll' && q.type !== 'cloud'
  const iconBtn = 'size-10 shadow-neo-sm'

  return (
    <section className="flex min-w-0 flex-col gap-4" aria-labelledby="q-heading">
      <div className="flex flex-wrap items-end gap-3">
        <h2 id="q-heading" className="mr-auto text-3xl font-bold">
          {t('editor.question', { n: i + 1 })}
        </h2>
        <label className="flex flex-col font-display text-sm font-semibold">
          {t('editor.time')}
          <Select value={q.time} onChange={(e) => onChange({ ...q, time: Number(e.target.value) })} className="h-10">
            {TIMES.map((s) => (
              <option key={s} value={s}>
                {t('editor.seconds', { n: s })}
              </option>
            ))}
          </Select>
        </label>
        {scored && (
          <label className="flex flex-col font-display text-sm font-semibold">
            {t('editor.points')}
            <Select value={q.points} onChange={(e) => onChange({ ...q, points: Number(e.target.value) as Mult } as Question)} className="h-10">
              {d.editor.pointsOptions.map((label, p) => (
                <option key={p} value={p}>
                  {label}
                </option>
              ))}
            </Select>
          </label>
        )}
        <div className="flex gap-2">
          <Button variant="secondary" size="icon" className={iconBtn} disabled={i === 0} onClick={() => onMove(-1)} aria-label={t('editor.moveUp')} title={t('editor.moveUp')}>
            <ArrowUp />
          </Button>
          <Button variant="secondary" size="icon" className={iconBtn} disabled={i === total - 1} onClick={() => onMove(1)} aria-label={t('editor.moveDown')} title={t('editor.moveDown')}>
            <ArrowDown />
          </Button>
          <Button variant="secondary" size="icon" className={iconBtn} onClick={onDuplicate} aria-label={t('editor.duplicate')} title={t('editor.duplicate')}>
            <Copy />
          </Button>
          <Button variant="secondary" size="icon" className={iconBtn} onClick={onDelete} aria-label={t('editor.delete')} title={t('editor.delete')}>
            <Trash2 />
          </Button>
        </div>
      </div>

      <div role="radiogroup" aria-label={t('editor.type')} className="flex flex-wrap gap-2">
        {TYPES.map((type) => {
          const Icon = TYPE_ICONS[type]
          return (
            <button
              key={type}
              type="button"
              role="radio"
              aria-checked={q.type === type}
              onClick={() => q.type !== type && onChange(convert(q, type, t('game.true'), t('game.false')))}
              className={cn(
                'flex h-10 items-center gap-1.5 rounded-neo border-2 border-ink px-3 font-display font-semibold transition-colors',
                q.type === type ? 'bg-turquoise shadow-neo-sm' : 'bg-card hover:bg-ink/5',
              )}
            >
              <Icon className="size-4" aria-hidden="true" /> {t(`editor.types.${type}`)}
            </button>
          )
        })}
      </div>

      <div className={cn('neo bg-card px-4 pt-4 pb-2 shadow-neo-lg', probs.some((p) => p.key === 'noText') && 'border-dashed')}>
        <label htmlFor="q-text" className="sr-only">
          {t('editor.questionLabel')}
        </label>
        <textarea
          id="q-text"
          value={q.text}
          maxLength={QUIZ_LIMITS.question}
          rows={2}
          placeholder={t('editor.questionPlaceholder')}
          onChange={(e) => onChange({ ...q, text: e.target.value })}
          aria-invalid={probs.some((p) => p.key === 'noText') || undefined}
          className="field-sizing-content min-h-24 w-full resize-none bg-transparent text-center font-display text-[clamp(1.5rem,3vw,2.5rem)] leading-tight font-bold outline-none placeholder:text-muted-ink/60"
        />
        {photo.input}
        {q.image && <QuestionImage id={q.image} className="mx-auto mb-3 h-56 max-w-full" />}
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" disabled={photo.sending} onClick={photo.pick}>
            {photo.sending ? <Loader2 className="animate-spin" /> : <ImagePlus />} {t(q.image ? 'editor.changeQImage' : 'editor.addQImage')}
          </Button>
          {q.image && (
            <Button variant="ghost" size="sm" disabled={photo.sending} onClick={() => onChange({ ...q, image: undefined })}>
              <Trash2 /> {t('editor.removeQImage')}
            </Button>
          )}
          <p className="ml-auto text-sm text-muted-ink" aria-hidden="true">
            {q.text.length}/{QUIZ_LIMITS.question}
          </p>
        </div>
      </div>

      {q.type === 'choice' && (
        <Tiles
          texts={q.answers.map((a) => a.text)}
          correct={q.answers.map((a) => a.correct)}
          images={q.answers.map((a) => a.image)}
          probs={probs}
          label={(n) => t('editor.answerPlaceholder', { n })}
          remove={(n) => t('editor.removeAnswer', { n })}
          add={t('editor.addAnswer')}
          onChange={(texts, correct, images) => onChange({ ...q, answers: texts.map((text, k) => ({ text, correct: correct[k], ...(images[k] && { image: images[k] }) })) })}
        />
      )}
      {q.type === 'poll' && (
        <>
          <Hint>{t('editor.pollHint')}</Hint>
          <Tiles texts={q.options} probs={probs} label={(n) => t('editor.option', { n })} remove={(n) => t('editor.removeOption', { n })} add={t('editor.addOption')} onChange={(options) => onChange({ ...q, options })} />
        </>
      )}
      {q.type === 'tf' && (
        <div role="radiogroup" aria-label={t('editor.tfLabel')} className="grid gap-4 sm:grid-cols-2">
          <p className="font-display text-lg font-semibold sm:col-span-2">{t('editor.tfLabel')}</p>
          {[true, false].map((v, n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={q.correct === v}
              onClick={() => onChange({ ...q, correct: v })}
              className={cn(
                'neo flex min-h-20 items-center gap-3 p-3 text-left font-display text-2xl font-semibold transition-[opacity,box-shadow]',
                styleOf(true, n).bg,
                q.correct === v ? 'shadow-neo-lg ring-4 ring-ink ring-offset-2 ring-offset-bg' : 'opacity-50 hover:opacity-80',
              )}
            >
              <AnswerSymbol tf i={n} />
              <span className="flex-1">{v ? t('game.true') : t('game.false')}</span>
              {q.correct === v && <CheckCircle2 className="size-8" aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
      {q.type === 'type' && (
        <>
          <h3 className="font-display text-xl font-bold">{t('editor.accepted')}</h3>
          <Hint>{t('editor.acceptedHint')}</Hint>
          <TextList
            texts={q.accepted}
            min={1}
            max={QUIZ_LIMITS.accepted}
            probs={probs.filter((p) => p.key === 'noAccepted').map(() => ({ a: 0, key: 'noAccepted' }))}
            label={(n) => t('editor.acceptedN', { n })}
            remove={(n) => t('editor.removeAccepted', { n })}
            add={t('editor.addAccepted')}
            onChange={(accepted) => onChange({ ...q, accepted })}
          />
        </>
      )}
      {q.type === 'order' && (
        <>
          <Hint>{t('editor.itemsHint')}</Hint>
          <TextList texts={q.items} min={3} max={QUIZ_LIMITS.items} ordered probs={probs} label={(n) => t('editor.item', { n })} remove={(n) => t('editor.removeItem', { n })} add={t('editor.addItem')} onChange={(items) => onChange({ ...q, items })} />
        </>
      )}
      {q.type === 'slider' && (
        <div className="neo flex flex-col gap-4 bg-card p-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <NumberField label={t('editor.min')} value={q.min} invalid={probs.some((p) => p.key === 'badRange')} onChange={(min) => onChange({ ...q, min })} />
            <NumberField label={t('editor.max')} value={q.max} invalid={probs.some((p) => p.key === 'badRange')} onChange={(max) => onChange({ ...q, max })} />
            <NumberField label={t('editor.sliderAnswer')} value={q.answer} invalid={probs.some((p) => p.key === 'answerOutOfRange')} onChange={(answer) => onChange({ ...q, answer })} />
            <NumberField label={t('editor.tolerance')} value={q.tolerance} onChange={(tolerance) => onChange({ ...q, tolerance: Math.max(0, tolerance) })} />
          </div>
          <label className="flex flex-col gap-1 font-display font-semibold sm:max-w-xs">
            {t('editor.unit')}
            <input value={q.unit} maxLength={QUIZ_LIMITS.unit} onChange={(e) => onChange({ ...q, unit: e.target.value })} className={cn(fieldCls, 'flex-none')} />
          </label>
          <Hint>{t('editor.toleranceHint')}</Hint>
          {q.max > q.min && (
            <div className="relative mx-2 h-10" aria-hidden="true">
              <div className="absolute inset-x-0 top-1/2 h-3 -translate-y-1/2 rounded-full border-2 border-ink bg-bg" />
              <div
                className="absolute top-1/2 h-7 -translate-y-1/2 border-x-2 border-ink bg-good/60"
                style={{
                  left: `${Math.max(0, ((q.answer - q.tolerance - q.min) / (q.max - q.min)) * 100)}%`,
                  right: `${Math.max(0, 100 - ((q.answer + q.tolerance - q.min) / (q.max - q.min)) * 100)}%`,
                }}
              />
              <div className="absolute top-0 bottom-0 w-1.5 -translate-x-1/2 bg-ink" style={{ left: `${Math.min(100, Math.max(0, ((q.answer - q.min) / (q.max - q.min)) * 100))}%` }} />
            </div>
          )}
        </div>
      )}
      {q.type === 'cloud' && (
        <div className="neo flex items-center gap-4 bg-violet p-4">
          <Cloud className="size-12 shrink-0" aria-hidden="true" />
          <p className="font-bold">{t('editor.cloudHint')}</p>
        </div>
      )}

      {probs.length > 0 && (
        <ul className="rounded-lg border-2 border-ink bg-coral/20 px-3 py-2 font-bold" aria-live="polite">
          {probs.map((p, k) => (
            <li key={k}>{t(`prob.${p.key}`, { q: i + 1, a: (p.a ?? 0) + 1 })}</li>
          ))}
        </ul>
      )}
    </section>
  )
}
