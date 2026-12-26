import { ArrowDown, ArrowRight, ArrowUp, Check, Dices, Flame, Loader2, Minus, PartyPopper, Pause, Plus, Send, Sparkles, Trophy, Users, UserX, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { toast } from 'sonner'
import { cleanName, isRude, randomAvatar, randomName } from '@shared/names.ts'
import { AVATAR_PARTS, LIMITS, type Answer, type Avatar as AvatarT, type PlayerView, type QuestionView, type Solution } from '@shared/types.ts'
import { AnswerTile, ORDER_COLORS, Preload, QuestionImage } from '@/components/Answer'
import { Avatar } from '@/components/Avatar'
import { Message } from '@/components/Message'
import { ReactionBar } from '@/components/Reactions'
import { TopBar } from '@/components/TopBar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useI18n } from '@/i18n'
import { boom, pop } from '@/lib/confetti'
import { useCountUp, useFlip, useNow, useWakeLock } from '@/lib/hooks'
import { call, useRoom } from '@/lib/socket'
import { load, store } from '@/lib/store'
import { teamBg, teamName } from '@/lib/teams'
import { cn } from '@/lib/utils'

type Profile = { name: string; avatar: AvatarT }
const PROFILE = 'kaboom:profile'

export function Join() {
  const { pin = '' } = useParams()
  const { t, err } = useI18n()
  const tokKey = `kaboom:tok:${pin}`
  const [stage, setStage] = useState<'wait' | 'profile' | 'in'>('wait')
  const [error, setError] = useState('')
  const { view, online, ended } = useRoom<PlayerView>(async () => {
    const r = await call('join', { pin, token: load<string | undefined>(tokKey, undefined) })
    if (r.error) return setError(r.error)
    if (r.needName) return setStage('profile')
    store(tokKey, r.token)
    setStage('in')
  })
  useWakeLock()
  useEffect(() => {
    if (ended) store(tokKey, undefined)
  }, [ended, tokKey])

  if (ended === 'kicked') return <Message title={t('play.kicked')} icon={<UserX className="size-14" />} />
  if (ended === 'ended') return <Message title={t('play.ended')} icon={<Trophy className="size-14" />} />
  if (error) return <Message title={err(error)} />
  if (stage === 'profile')
    return (
      <ProfileForm
        pin={pin}
        onJoined={(token) => {
          store(tokKey, token)
          setStage('in')
        }}
      />
    )
  if (stage === 'wait' || !view) return <Loader2 className="mx-auto mt-[40vh] size-12 animate-spin" aria-label="…" />
  return <PlayerGame v={view} online={online} />
}

function ProfileForm({ pin, onJoined }: { pin: string; onJoined: (token: string) => void }) {
  const { t, err, lang } = useI18n()
  const [saved] = useState(() => load<Profile | null>(PROFILE, null))
  const [name, setName] = useState(saved?.name ?? '')
  const [avatar, setAvatar] = useState<AvatarT>(() => saved?.avatar ?? randomAvatar())
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const cycle = (k: keyof AvatarT) => setAvatar((a) => ({ ...a, [k]: (a[k] + 1) % AVATAR_PARTS[k] }))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const n = cleanName(name)
    if (!n) return setError(err('nameEmpty'))
    if (isRude(n)) return setError(err('nameRude'))
    setBusy(true)
    const r = await call('join', { pin, name: n, avatar })
    setBusy(false)
    if (r.error) return setError(err(r.error))
    store(PROFILE, { name: n, avatar })
    onJoined(r.token)
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar />
      <main className="mx-auto w-full max-w-md flex-1 px-4 pb-8">
        <form onSubmit={submit} className="neo flex animate-rise flex-col gap-5 bg-card p-5 shadow-neo-lg" noValidate>
          <h1 className="text-3xl font-bold">{t('play.profileTitle')}</h1>
          <fieldset className="flex flex-col items-center gap-3">
            <legend className="sr-only">{t('play.avatar')}</legend>
            <Avatar a={avatar} className="size-36 animate-wobble" />
            <div className="flex flex-wrap justify-center gap-2">
              {(Object.keys(AVATAR_PARTS) as (keyof AvatarT)[]).map((k) => (
                <Button key={k} type="button" variant="secondary" size="sm" onClick={() => cycle(k)}>
                  {t(`play.parts.${k}`)}
                </Button>
              ))}
              <Button type="button" variant="violet" size="sm" onClick={() => setAvatar(randomAvatar())}>
                <Dices /> {t('play.shuffle')}
              </Button>
            </div>
          </fieldset>
          <div>
            <label htmlFor="name" className="font-display text-xl font-semibold">
              {t('play.name')}
            </label>
            <div className="mt-1 flex gap-2">
              <Input
                id="name"
                value={name}
                maxLength={LIMITS.name}
                autoComplete="nickname"
                enterKeyHint="go"
                aria-invalid={!!error}
                aria-describedby={error ? 'name-error' : undefined}
                onChange={(e) => {
                  setName(e.target.value)
                  setError('')
                }}
              />
              <Button
                type="button"
                variant="turquoise"
                size="icon"
                className="size-14"
                onClick={() => {
                  setName(randomName(lang))
                  setError('')
                }}
                aria-label={t('play.randomName')}
                title={t('play.randomName')}
              >
                <Dices />
              </Button>
            </div>
            {error && (
              <p id="name-error" role="alert" className="mt-2 rounded-lg border-2 border-ink bg-coral/25 px-3 py-2 font-bold">
                {error}
              </p>
            )}
          </div>
          <Button type="submit" size="xl" disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : null} {t('play.join')} <ArrowRight />
          </Button>
        </form>
      </main>
    </div>
  )
}

function PlayerGame({ v, online }: { v: PlayerView; online: boolean }) {
  const { t } = useI18n()
  const q = v.question
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center gap-2 border-b-3 border-ink bg-card px-3 py-2">
        <Avatar a={v.me.avatar} className="size-10" />
        <span className="min-w-0 flex-1 truncate font-display text-lg font-semibold">{v.me.name}</span>
        {v.teams && v.me.team !== undefined && <TeamChip v={v} />}
        {q && v.phase !== 'podium' && (
          <span className="font-display font-bold">
            {q.index + 1}/{q.total}
          </span>
        )}
        <span className="neo bg-yellow px-3 py-1 font-display font-bold tabular-nums shadow-neo-sm">
          <span className="sr-only">{t('play.score')} : </span>
          {v.me.score}
        </span>
      </header>
      {!online && (
        <p role="status" className="bg-coral px-4 py-2 text-center font-bold">
          {t('err.offline')}
        </p>
      )}
      <main className="flex flex-1 flex-col p-4">
        {v.phase === 'lobby' && <Waiting v={v} />}
        {v.phase === 'question' && <Answering v={v} key={q!.index} />}
        {v.phase === 'reveal' && <Result v={v} />}
        {v.phase === 'board' && <Standing v={v} />}
        {v.phase === 'podium' && <Final v={v} />}
        {v.phase !== 'question' && <ReactionBar />}
      </main>
    </div>
  )
}

function TeamChip({ v }: { v: PlayerView }) {
  const { t, d } = useI18n()
  return (
    <span className={cn('neo max-w-32 truncate px-2 py-0.5 text-sm font-bold shadow-neo-sm', teamBg(v.me.team!))} title={t('teams.yours')}>
      <span className="sr-only">{t('teams.yours')} : </span>
      {teamName(v.me.team!, v.teams, d.teams.names)}
    </span>
  )
}

function Waiting({ v }: { v: PlayerView }) {
  const { t, d } = useI18n()
  const choosing = v.teams?.mode === 'choose'
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <Avatar a={v.me.avatar} className={cn('animate-wobble', choosing ? 'size-24' : 'size-40')} />
      <h1 className="text-4xl font-bold">{t('play.inGame')}</h1>
      {choosing ? (
        <div role="radiogroup" aria-label={t('teams.pick')} className="flex w-full max-w-sm flex-col gap-2">
          <p className="font-display text-xl font-semibold">{t('teams.pick')}</p>
          {Array.from({ length: v.teams!.count }, (_, id) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={v.me.team === id}
              onClick={() => void call('team', { team: id })}
              className={cn(
                'neo flex min-h-14 items-center gap-3 px-3 text-left font-display text-lg font-semibold transition-[translate,box-shadow]',
                teamBg(id),
                v.me.team === id && 'translate-x-1 translate-y-1 shadow-none ring-4 ring-ink ring-offset-2 ring-offset-bg',
              )}
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-full border-3 border-ink bg-card">{v.me.team === id ? <Check className="size-5" strokeWidth={4} /> : <Users className="size-5" />}</span>
              {teamName(id, v.teams, d.teams.names)}
            </button>
          ))}
        </div>
      ) : v.teams && v.me.team !== undefined ? (
        <p className={cn('neo px-4 py-2 font-display text-2xl font-bold', teamBg(v.me.team))}>
          {t('teams.yours')} : {teamName(v.me.team, v.teams, d.teams.names)}
        </p>
      ) : (
        <p className="text-xl font-bold text-muted-ink">{t('play.lookUp')}</p>
      )}
      <p className="neo bg-card px-4 py-1 font-display font-semibold shadow-neo-sm" aria-live="polite">
        {t('lobby.players', { n: v.players })}
      </p>
    </div>
  )
}

function useLabels(q: QuestionView) {
  const { t } = useI18n()
  return q.type === 'tf' ? [t('game.true'), t('game.false')] : q.answers
}

/** A phone's own answer, whatever the type: tiles, text, number or the order it chose. */
function MyAnswer({ q, a }: { q: QuestionView; a: Answer }) {
  const labels = useLabels(q)
  if (typeof a === 'string') return <p className="neo max-w-full animate-pop bg-card px-5 py-3 font-display text-3xl font-bold break-words">{a}</p>
  if (typeof a === 'number')
    return (
      <p className="neo animate-pop bg-card px-5 py-3 font-display text-5xl font-bold tabular-nums">
        {a} {q.unit}
      </p>
    )
  if (q.type === 'order') return <OrderList items={a.map((pos) => labels[pos])} colors={a} />
  return (
    <div className="flex w-full max-w-sm flex-col gap-2">
      {a.map((i) => (
        <AnswerTile key={i} tf={q.type === 'tf'} i={i} image={q.images?.[i]} className="animate-pop text-xl">
          {labels[i]}
        </AnswerTile>
      ))}
    </div>
  )
}

function OrderList({ items, colors }: { items: string[]; colors?: number[] }) {
  return (
    <ol className="flex w-full max-w-sm flex-col gap-2 text-left">
      {items.map((item, k) => (
        <li key={k} className={cn('neo flex items-center gap-3 px-3 py-2 font-display text-lg font-semibold', ORDER_COLORS[(colors?.[k] ?? k) % ORDER_COLORS.length])}>
          <span className="grid size-8 shrink-0 place-items-center rounded-full border-3 border-ink bg-card font-bold">{k + 1}</span>
          {item}
        </li>
      ))}
    </ol>
  )
}

function TextAnswer({ max, placeholder, disabled, onSend }: { max: number; placeholder: string; disabled: boolean; onSend: (a: string) => void }) {
  const { t } = useI18n()
  const [v, setV] = useState('')
  return (
    <form
      className="flex flex-1 flex-col justify-center gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (v.trim()) onSend(v.trim())
      }}
    >
      <label htmlFor="typed" className="sr-only">
        {placeholder}
      </label>
      <Input id="typed" autoFocus value={v} maxLength={max} onChange={(e) => setV(e.target.value)} placeholder={placeholder} enterKeyHint="send" autoComplete="off" className="h-16 text-center text-2xl" />
      <Button type="submit" size="xl" disabled={disabled || !v.trim()}>
        <Send /> {t('play.send')}
      </Button>
    </form>
  )
}

function SliderAnswer({ q, disabled, onSend }: { q: QuestionView; disabled: boolean; onSend: (a: number) => void }) {
  const { t } = useI18n()
  const [min, max] = [q.min ?? 0, q.max ?? 100]
  const [raw, setRaw] = useState(String(Math.round((min + max) / 2)))
  const n = Math.min(max, Math.max(min, Math.round(Number(raw) || 0)))
  const set = (x: number) => setRaw(String(Math.min(max, Math.max(min, x))))
  return (
    <div className="flex flex-1 flex-col justify-center gap-4">
      <label htmlFor="guess" className="text-center font-display text-xl font-semibold">
        {t('play.guess')} {q.unit && `(${q.unit})`}
      </label>
      <div className="flex items-center gap-3">
        <Button variant="secondary" size="icon" className="size-14" onClick={() => set(n - 1)} aria-label={t('play.less')}>
          <Minus />
        </Button>
        <Input
          id="guess"
          inputMode="numeric"
          value={raw}
          onChange={(e) => setRaw(e.target.value.replace(/[^\d-]/g, '').slice(0, 11))}
          onBlur={() => set(n)}
          className="h-20 min-w-0 flex-1 text-center font-display text-5xl tabular-nums"
        />
        <Button variant="secondary" size="icon" className="size-14" onClick={() => set(n + 1)} aria-label={t('play.more')}>
          <Plus />
        </Button>
      </div>
      <input type="range" min={min} max={max} value={n} onChange={(e) => setRaw(e.target.value)} aria-label={t('play.guess')} className="h-10 w-full accent-coral" />
      <div className="flex justify-between font-display text-lg font-bold tabular-nums" aria-hidden="true">
        <span>{min}</span>
        <span>{max}</span>
      </div>
      <Button size="xl" disabled={disabled} onClick={() => onSend(n)}>
        <Check /> {t('play.validate')}
      </Button>
    </div>
  )
}

/** Tap two items to swap them (or use the arrows): no dragging needed. */
function OrderAnswer({ labels, disabled, onSend }: { labels: string[]; disabled: boolean; onSend: (a: number[]) => void }) {
  const { t } = useI18n()
  const [order, setOrder] = useState(() => labels.map((_, i) => i))
  const [sel, setSel] = useState<number | null>(null)
  const ref = useFlip<HTMLOListElement>(order.join())
  const swap = (a: number, b: number) => {
    const next = [...order]
    ;[next[a], next[b]] = [next[b], next[a]]
    setOrder(next)
    navigator.vibrate?.(10)
  }
  const tap = (k: number) => {
    if (sel !== null && sel !== k) swap(sel, k)
    setSel(sel === null ? k : null)
  }
  const arrow = 'grid size-9 place-items-center rounded-lg border-2 border-ink bg-card disabled:opacity-30'
  return (
    <div className="flex flex-1 flex-col gap-3">
      <p className="text-center text-sm font-bold text-muted-ink">{t('play.orderHint')}</p>
      <ol ref={ref} className="flex flex-1 flex-col justify-center gap-2">
        {order.map((pos, k) => (
          <li key={pos} data-flip={pos} className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => tap(k)}
              aria-pressed={sel === k}
              disabled={disabled}
              className={cn(
                'neo flex min-h-14 min-w-0 flex-1 items-center gap-3 px-3 py-2 text-left font-display text-lg font-semibold transition-[translate,box-shadow]',
                ORDER_COLORS[pos % ORDER_COLORS.length],
                sel === k && 'translate-x-1 translate-y-1 shadow-none ring-4 ring-ink ring-offset-2 ring-offset-bg',
              )}
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-full border-3 border-ink bg-card font-bold">{k + 1}</span>
              <span className="min-w-0 break-words">{labels[pos]}</span>
            </button>
            <div className="flex flex-col gap-1">
              <button type="button" className={arrow} disabled={disabled || k === 0} onClick={() => swap(k, k - 1)} aria-label={t('play.moveUp', { item: labels[pos] })}>
                <ArrowUp className="size-5" />
              </button>
              <button type="button" className={arrow} disabled={disabled || k === order.length - 1} onClick={() => swap(k, k + 1)} aria-label={t('play.moveDown', { item: labels[pos] })}>
                <ArrowDown className="size-5" />
              </button>
            </div>
          </li>
        ))}
      </ol>
      <Button size="xl" disabled={disabled} onClick={() => onSend(order)}>
        <Check /> {t('play.validate')}
      </Button>
    </div>
  )
}

function Answering({ v }: { v: PlayerView }) {
  const { t, err, d } = useI18n()
  const q = v.question!
  const tf = q.type === 'tf'
  const labels = useLabels(q)
  const now = useNow(true, 200)
  const paused = q.pausedLeft !== undefined
  const at = paused ? q.endsAt - q.pausedLeft! : now
  const open = at >= q.opensAt
  const over = at >= q.endsAt
  const [sent, setSent] = useState<Answer | undefined>()
  const [picked, setPicked] = useState<number[]>([])
  const [line] = useState(() => d.play.suspense[Math.floor(Math.random() * d.play.suspense.length)])
  const mine = v.myAnswer ?? sent

  async function send(a: Answer) {
    setSent(a)
    navigator.vibrate?.(15)
    const r = await call('answer', { q: q.index, picked: a })
    if (r.error && r.error !== 'already') {
      setSent(undefined)
      toast.error(err(r.error))
    }
  }

  if (mine !== undefined)
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center" role="status">
        <h1 className="text-4xl font-bold">{t('play.sent')}</h1>
        <MyAnswer q={q} a={mine} />
        <p className="animate-pulse font-display text-2xl font-semibold text-muted-ink">{line}</p>
      </div>
    )

  if (!open)
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
        <p className="font-display text-xl font-semibold text-muted-ink">{t('game.question', { i: q.index + 1, n: q.total })}</p>
        <h1 className="text-3xl leading-tight font-bold">{q.text}</h1>
        {q.image && <QuestionImage id={q.image} className="max-h-[35dvh] max-w-full" />}
        <Preload images={q.images} />
        <p className="font-display text-2xl font-semibold">{t('play.getReady')}</p>
        <div className="neo h-5 w-full max-w-xs overflow-hidden bg-card p-0 shadow-neo-sm">
          <div className="h-full bg-turquoise transition-[width] duration-200 ease-linear" style={{ width: `${Math.min(100, ((q.opensAt - at) / 3000) * 100)}%` }} />
        </div>
      </div>
    )

  const left = Math.max(0, q.endsAt - at)
  const off = over || paused
  return (
    <div className="relative flex flex-1 flex-col gap-3">
      <div className="neo h-4 overflow-hidden bg-card shadow-neo-sm" role="timer" aria-label={`${Math.ceil(left / 1000)} ${t('game.seconds')}`}>
        <div className={cn('h-full transition-[width] duration-200 ease-linear', left <= 5000 ? 'bg-coral' : 'bg-turquoise')} style={{ width: `${(left / (q.time * 1000)) * 100}%` }} />
      </div>
      <h1 className="text-center font-display text-xl leading-snug font-semibold">{q.text}</h1>
      {/* small: already seen large, and every answer must fit under it */}
      {q.image && <QuestionImage id={q.image} className={cn('mx-auto max-w-full', q.images || labels.length < 3 ? 'max-h-[18dvh]' : 'max-h-[12dvh]')} />}
      {q.type === 'type' || q.type === 'cloud' ? (
        <TextAnswer max={q.type === 'cloud' ? 30 : 80} placeholder={q.type === 'cloud' ? t('play.wordPlaceholder') : t('play.typePlaceholder')} disabled={off} onSend={send} />
      ) : q.type === 'slider' ? (
        <SliderAnswer q={q} disabled={off} onSend={send} />
      ) : q.type === 'order' ? (
        <OrderAnswer labels={labels} disabled={off} onSend={send} />
      ) : (
        <>
          {q.multi && <p className="text-center font-bold text-muted-ink">{t('play.pickSeveral')}</p>}
          <div className={cn('grid flex-1 gap-3', q.images ? 'auto-rows-fr grid-cols-2' : labels.length > 2 ? 'auto-rows-fr sm:grid-cols-2' : 'grid-rows-2')}>
            {labels.map((a, i) => (
              <AnswerTile
                key={i}
                as="button"
                type="button"
                tf={tf}
                i={i}
                image={q.images?.[i]}
                disabled={off}
                state={picked.includes(i) ? 'selected' : 'idle'}
                aria-pressed={q.multi ? picked.includes(i) : undefined}
                onClick={() => (q.multi ? setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i])) : send([i]))}
                className="h-full animate-rise text-xl"
                style={{ animationDelay: `${i * 50}ms` }}
              >
                {a}
              </AnswerTile>
            ))}
          </div>
          {q.multi && (
            <Button size="xl" disabled={!picked.length || off} onClick={() => send(picked)}>
              <Check /> {t('play.validate')}
            </Button>
          )}
        </>
      )}
      {paused && (
        <div className="absolute inset-0 grid place-items-center bg-bg/80" role="status">
          <span className="neo flex items-center gap-2 bg-yellow px-6 py-3 font-display text-3xl font-bold">
            <Pause className="size-8" /> {t('game.paused')}
          </span>
        </div>
      )}
    </div>
  )
}

/** The right answer, under a missed or partial result. */
function SolutionView({ q, s }: { q: QuestionView; s: Solution }) {
  const { t } = useI18n()
  const labels = useLabels(q)
  if (s.kind === 'cloud' || (s.kind === 'choice' && !s.correct.length)) return null
  return (
    <div className="flex w-full max-w-sm flex-col items-center gap-2">
      <p className="font-display text-xl font-semibold">{t('play.theAnswer')}</p>
      {s.kind === 'choice' &&
        s.correct.map((i) => (
          <AnswerTile key={i} tf={q.type === 'tf'} i={i} image={q.images?.[i]} className="text-lg">
            {labels[i]}
          </AnswerTile>
        ))}
      {s.kind === 'type' && <p className="neo w-full bg-good px-4 py-2 font-display text-2xl font-bold break-words">{s.accepted}</p>}
      {s.kind === 'slider' && (
        <p className="neo bg-good px-4 py-2 font-display text-3xl font-bold tabular-nums">
          {s.answer} {s.unit} {s.tolerance > 0 && <span className="text-xl">± {s.tolerance}</span>}
        </p>
      )}
      {s.kind === 'order' && <OrderList items={s.items} />}
    </div>
  )
}

function Result({ v }: { v: PlayerView }) {
  const { t, ord } = useI18n()
  const r = v.result
  const q = v.question!
  const graded = r?.graded ?? (q.type !== 'poll' && q.type !== 'cloud')
  const mood = !graded ? 'neutral' : r?.correct ? 'good' : (r?.points ?? 0) > 0 ? 'partial' : 'bad'
  const points = useCountUp(r?.points ?? 0)
  useEffect(() => {
    navigator.vibrate?.(mood === 'good' ? 80 : mood === 'bad' ? [60, 80, 60] : 30)
    if (mood === 'good' && (r?.streak ?? 0) >= 3) pop()
  }, [mood, r?.streak])

  const Icon = { good: Check, partial: Sparkles, bad: X, neutral: PartyPopper }[mood]
  const title = !r?.answered ? t('play.none') : { good: t('play.right'), partial: t('play.almost'), bad: t('play.wrong'), neutral: t('play.thanks') }[mood]
  const guess = typeof v.myAnswer === 'number' ? v.myAnswer : undefined
  return (
    <div className={cn('neo flex flex-1 animate-pop flex-col items-center justify-center gap-4 p-6 text-center', { good: 'bg-good', partial: 'bg-yellow', bad: 'bg-coral', neutral: 'bg-violet' }[mood])} role="status">
      <span className="grid size-24 place-items-center rounded-full border-3 border-ink bg-card">
        <Icon className="size-14" strokeWidth={mood === 'neutral' || mood === 'partial' ? 2.5 : 4} />
      </span>
      <h1 className="text-5xl font-bold">{title}</h1>
      {graded && (r?.points ?? 0) > 0 && <p className="font-display text-6xl font-bold tabular-nums">+{points}</p>}
      {r?.of !== undefined && r.answered && <p className="font-display text-2xl font-semibold">{t('play.placed', { right: r.right ?? 0, of: r.of })}</p>}
      {guess !== undefined && v.solution?.kind === 'slider' && (
        <p className="font-display text-xl font-semibold">
          {t('play.yourGuess', { n: guess })} · {t('play.gap', { n: Math.abs(guess - v.solution.answer) })}
        </p>
      )}
      {mood === 'good' && r!.streak >= 2 && (
        <p className="neo flex items-center gap-2 bg-yellow px-4 py-1 font-display text-2xl font-bold shadow-neo-sm">
          <Flame className="size-7" /> {t('play.streak', { n: r!.streak })}
        </p>
      )}
      {graded && mood !== 'good' && v.solution && <SolutionView q={q} s={v.solution} />}
      <p className="font-display text-2xl font-semibold">{t('play.rank', { rank: ord(v.me.rank) })}</p>
    </div>
  )
}

function Standing({ v }: { v: PlayerView }) {
  const { t, ord } = useI18n()
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center" role="status">
      <Avatar a={v.me.avatar} className="size-32 animate-wobble" />
      <h1 className="text-5xl font-bold">{t('play.rank', { rank: ord(v.me.rank) })}</h1>
      <p className="neo bg-card px-4 py-2 text-xl font-bold shadow-neo-sm">
        {v.ahead ? t('play.behind', { gap: v.ahead.gap, name: v.ahead.name }) : t('play.leading')}
      </p>
      {v.myTeam && (
        <p className={cn('neo px-4 py-2 text-xl font-bold', teamBg(v.myTeam.id))}>{t('teams.rank', { rank: ord(v.myTeam.rank), n: v.myTeam.of })}</p>
      )}
    </div>
  )
}

function Final({ v }: { v: PlayerView }) {
  const { t, ord } = useI18n()
  const [shown, setShown] = useState(false)
  // in team mode, the team's result comes first
  const top = v.myTeam ? v.myTeam.rank === 1 : v.me.rank <= 3
  // Same timing as the podium on the big screen: phones must not spoil the suspense.
  useEffect(() => {
    const id = setTimeout(() => {
      setShown(true)
      if (top) boom()
    }, 5600)
    return () => clearTimeout(id)
  }, [top])

  if (!shown)
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <Avatar a={v.me.avatar} className="size-32 animate-wobble" />
        <p className="font-display text-3xl font-bold">{t('play.lookUp')}</p>
      </div>
    )
  return (
    <div className={cn('neo flex flex-1 animate-pop flex-col items-center justify-center gap-4 p-6 text-center', top ? 'bg-yellow' : 'bg-card')} role="status">
      {top && <Trophy className="size-20" />}
      <Avatar a={v.me.avatar} className="size-28" />
      {v.myTeam && (
        <p className={cn('neo px-4 py-2 font-display text-2xl font-bold', v.myTeam.rank === 1 ? 'bg-card' : teamBg(v.myTeam.id))}>
          {v.myTeam.rank === 1 ? t('teams.winner') : t('teams.rank', { rank: ord(v.myTeam.rank), n: v.myTeam.of })}
        </p>
      )}
      <h1 className="text-4xl font-bold">{v.me.rank === 1 ? t('play.winner') : t('play.final', { rank: ord(v.me.rank), n: v.players })}</h1>
      <p className="font-display text-3xl font-bold tabular-nums">
        {v.me.score} {t('game.pts')}
      </p>
      <p className="text-xl font-bold">{t('play.bravo')}</p>
    </div>
  )
}
