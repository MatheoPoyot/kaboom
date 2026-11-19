import { AlertTriangle, ArrowDown, ArrowLeft, ArrowUp, Check, CheckCircle2, CloudOff, Copy, FileSpreadsheet, ListChecks, Loader2, Play, Plus, ToggleLeft, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { cleanQuiz, newChoice, newTrueFalse, problems, QUIZ_LIMITS, TIMES, type Problem } from '@shared/quiz.ts'
import type { ChoiceQ, Mult, Question, Quiz } from '@shared/types.ts'
import { AnswerSymbol, styleOf } from '@/components/Answer'
import { Message } from '@/components/Message'
import { TopBar } from '@/components/TopBar'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/field'
import { useI18n } from '@/i18n'
import { api } from '@/lib/api'
import { useLaunch } from '@/lib/launch'
import { cn } from '@/lib/utils'
import { Loading, useRequireMe } from './Auth'
import { ImportDialog } from './ImportDialog'

type Draft = Omit<Quiz, 'id'>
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
  const { t, err } = useI18n()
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
  const remove = () => setQuestions(quiz.questions.length > 1 ? quiz.questions.filter((_, j) => j !== i) : [newChoice()], Math.max(0, i - 1))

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
          <h2 className="font-display text-xl font-bold">
            {t('editor.questions')} <span className="text-muted-ink">({quiz.questions.length})</span>
          </h2>
          <ol className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2 lg:mx-0 lg:max-h-[60vh] lg:flex-col lg:overflow-x-visible lg:overflow-y-auto lg:px-0 lg:pr-2">
            {quiz.questions.map((x, j) => {
              const bad = probs.some((p) => p.q === j)
              const Icon = x.type === 'tf' ? ToggleLeft : ListChecks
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
                    <Icon className="size-5 shrink-0" aria-label={x.type === 'tf' ? t('editor.tf') : t('editor.choice')} />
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
            <Button variant="secondary" size="sm" className="flex-1" onClick={() => insert(newChoice(), quiz.questions.length)} disabled={full}>
              <Plus /> {t('editor.addChoice')}
            </Button>
            <Button variant="secondary" size="sm" className="flex-1" onClick={() => insert(newTrueFalse(), quiz.questions.length)} disabled={full}>
              <Plus /> {t('editor.addTf')}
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
  const setType = (type: Question['type']) => {
    if (type === q.type) return
    const base = { text: q.text, time: q.time, points: q.points }
    if (type === 'tf') return onChange({ type: 'tf', ...base, correct: q.type === 'choice' ? q.answers[0]?.correct !== false : true })
    const yes = (q as { correct: boolean }).correct
    onChange({ type: 'choice', ...base, answers: [{ text: t('game.true'), correct: yes }, { text: t('game.false'), correct: !yes }] })
  }
  const setAnswers = (answers: ChoiceQ['answers']) => q.type === 'choice' && onChange({ ...q, answers })
  const iconBtn = 'size-10 shadow-neo-sm'

  return (
    <section className="flex min-w-0 flex-col gap-4" aria-labelledby="q-heading">
      <div className="flex flex-wrap items-end gap-3">
        <h2 id="q-heading" className="mr-auto text-3xl font-bold">
          {t('editor.question', { n: i + 1 })}
        </h2>
        <div role="radiogroup" aria-label={t('editor.type')} className="flex gap-1 rounded-neo border-3 border-ink bg-card p-1">
          {(['choice', 'tf'] as const).map((type) => (
            <button
              key={type}
              type="button"
              role="radio"
              aria-checked={q.type === type}
              onClick={() => setType(type)}
              className={cn('h-9 rounded-[9px] px-3 font-display font-semibold', q.type === type ? 'bg-turquoise shadow-[inset_0_0_0_2px_var(--ink)]' : 'hover:bg-ink/5')}
            >
              {t(`editor.${type}`)}
            </button>
          ))}
        </div>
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
        <label className="flex flex-col font-display text-sm font-semibold">
          {t('editor.points')}
          <Select value={q.points} onChange={(e) => onChange({ ...q, points: Number(e.target.value) as Mult })} className="h-10">
            {d.editor.pointsOptions.map((label, p) => (
              <option key={p} value={p}>
                {label}
              </option>
            ))}
          </Select>
        </label>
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
        <p className="text-right text-sm text-muted-ink" aria-hidden="true">
          {q.text.length}/{QUIZ_LIMITS.question}
        </p>
      </div>

      {q.type === 'choice' ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {q.answers.map((a, n) => {
            const empty = probs.some((p) => p.a === n)
            return (
              <div key={n} className={cn('neo flex min-w-0 items-center gap-2 p-3', styleOf(false, n).bg, empty && 'border-dashed')}>
                <AnswerSymbol tf={false} i={n} className="max-sm:size-9" />
                <label htmlFor={`answer-${n}`} className="sr-only">
                  {t('editor.answer', { n: n + 1 })}
                </label>
                <input
                  id={`answer-${n}`}
                  value={a.text}
                  maxLength={QUIZ_LIMITS.answer}
                  placeholder={t('editor.answerPlaceholder', { n: n + 1 })}
                  aria-invalid={empty || undefined}
                  onChange={(e) => setAnswers(q.answers.map((x, k) => (k === n ? { ...x, text: e.target.value } : x)))}
                  className="h-12 min-w-0 flex-1 rounded-lg border-2 border-ink bg-card/90 px-3 font-display text-lg font-semibold outline-none placeholder:font-normal placeholder:text-muted-ink focus-visible:bg-card"
                />
                <button
                  type="button"
                  aria-pressed={a.correct}
                  aria-label={t('editor.markCorrect', { n: n + 1 })}
                  title={t('editor.correct')}
                  onClick={() => setAnswers(q.answers.map((x, k) => (k === n ? { ...x, correct: !x.correct } : x)))}
                  className={cn('grid size-11 shrink-0 place-items-center rounded-full border-3 border-ink transition-colors', a.correct ? 'bg-good' : 'bg-card hover:bg-good/40')}
                >
                  <Check className={cn('size-6', !a.correct && 'opacity-25')} strokeWidth={4} />
                </button>
                {q.answers.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setAnswers(q.answers.filter((_, k) => k !== n))}
                    aria-label={t('editor.removeAnswer', { n: n + 1 })}
                    title={t('editor.removeAnswer', { n: n + 1 })}
                    className="grid size-9 shrink-0 place-items-center rounded-lg hover:bg-ink/10"
                  >
                    <X className="size-5" />
                  </button>
                )}
              </div>
            )
          })}
          {q.answers.length < QUIZ_LIMITS.answers && (
            <button
              type="button"
              onClick={() => setAnswers([...q.answers, { text: '', correct: false }])}
              className="flex min-h-[4.5rem] items-center justify-center gap-2 rounded-neo border-3 border-dashed border-ink font-display text-lg font-semibold hover:bg-ink/5"
            >
              <Plus className="size-5" /> {t('editor.addAnswer')}
            </button>
          )}
        </div>
      ) : (
        <div role="radiogroup" aria-label={t('editor.tfLabel')} className="grid gap-4 sm:grid-cols-2">
          <p className="font-display text-lg font-semibold sm:col-span-2">{t('editor.tfLabel')}</p>
          {[true, false].map((v, n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={(q as { correct: boolean }).correct === v}
              onClick={() => onChange({ ...q, correct: v } as Question)}
              className={cn(
                'neo flex min-h-20 items-center gap-3 p-3 text-left font-display text-2xl font-semibold transition-[opacity,box-shadow]',
                styleOf(true, n).bg,
                (q as { correct: boolean }).correct === v ? 'shadow-neo-lg ring-4 ring-ink ring-offset-2 ring-offset-bg' : 'opacity-50 hover:opacity-80',
              )}
            >
              <AnswerSymbol tf i={n} />
              <span className="flex-1">{v ? t('game.true') : t('game.false')}</span>
              {(q as { correct: boolean }).correct === v && <CheckCircle2 className="size-8" aria-hidden="true" />}
            </button>
          ))}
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
