import { ArrowRight, Check, Dices, Flame, Loader2, Pause, Trophy, UserX, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { toast } from 'sonner'
import { cleanName, isRude, randomAvatar, randomName } from '@shared/names.ts'
import { AVATAR_PARTS, LIMITS, type Avatar as AvatarT, type PlayerView, type QuestionView } from '@shared/types.ts'
import { AnswerTile } from '@/components/Answer'
import { Avatar } from '@/components/Avatar'
import { Message } from '@/components/Message'
import { TopBar } from '@/components/TopBar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useI18n } from '@/i18n'
import { boom, pop } from '@/lib/confetti'
import { useCountUp, useNow, useWakeLock } from '@/lib/hooks'
import { call, useRoom } from '@/lib/socket'
import { load, store } from '@/lib/store'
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
      </main>
    </div>
  )
}

function Waiting({ v }: { v: PlayerView }) {
  const { t } = useI18n()
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <Avatar a={v.me.avatar} className="size-40 animate-wobble" />
      <h1 className="text-4xl font-bold">{t('play.inGame')}</h1>
      <p className="text-xl font-bold text-muted-ink">{t('play.lookUp')}</p>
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
  const [sent, setSent] = useState<number[] | undefined>()
  const [picked, setPicked] = useState<number[]>([])
  const [line] = useState(() => d.play.suspense[Math.floor(Math.random() * d.play.suspense.length)])
  const mine = v.myAnswer ?? sent

  async function send(list: number[]) {
    setSent(list)
    navigator.vibrate?.(15)
    const r = await call('answer', { q: q.index, picked: list })
    if (r.error && r.error !== 'already') {
      setSent(undefined)
      toast.error(err(r.error))
    }
  }

  if (mine)
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center" role="status">
        <h1 className="text-4xl font-bold">{t('play.sent')}</h1>
        <div className="flex w-full max-w-sm flex-col gap-2">
          {mine.map((i) => (
            <AnswerTile key={i} tf={tf} i={i} className="animate-pop text-xl">
              {labels[i]}
            </AnswerTile>
          ))}
        </div>
        <p className="animate-pulse font-display text-2xl font-semibold text-muted-ink">{line}</p>
      </div>
    )

  if (!open)
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
        <p className="font-display text-xl font-semibold text-muted-ink">{t('game.question', { i: q.index + 1, n: q.total })}</p>
        <h1 className="text-3xl leading-tight font-bold">{q.text}</h1>
        <p className="font-display text-2xl font-semibold">{t('play.getReady')}</p>
        <div className="neo h-5 w-full max-w-xs overflow-hidden bg-card p-0 shadow-neo-sm">
          <div className="h-full bg-turquoise transition-[width] duration-200 ease-linear" style={{ width: `${Math.min(100, ((q.opensAt - at) / 3000) * 100)}%` }} />
        </div>
      </div>
    )

  const left = Math.max(0, q.endsAt - at)
  return (
    <div className="relative flex flex-1 flex-col gap-3">
      <div className="neo h-4 overflow-hidden bg-card shadow-neo-sm" role="timer" aria-label={`${Math.ceil(left / 1000)} ${t('game.seconds')}`}>
        <div className={cn('h-full transition-[width] duration-200 ease-linear', left <= 5000 ? 'bg-coral' : 'bg-turquoise')} style={{ width: `${(left / (q.time * 1000)) * 100}%` }} />
      </div>
      <h1 className="text-center font-display text-xl leading-snug font-semibold">{q.text}</h1>
      {q.multi && <p className="text-center font-bold text-muted-ink">{t('play.pickSeveral')}</p>}
      <div className={cn('grid flex-1 gap-3', labels.length > 2 ? 'auto-rows-fr sm:grid-cols-2' : 'grid-rows-2')}>
        {labels.map((a, i) => (
          <AnswerTile
            key={i}
            as="button"
            type="button"
            tf={tf}
            i={i}
            disabled={over || paused}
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
        <Button size="xl" disabled={!picked.length || over || paused} onClick={() => send(picked)}>
          <Check /> {t('play.validate')}
        </Button>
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

function Result({ v }: { v: PlayerView }) {
  const { t, ord } = useI18n()
  const r = v.result
  const q = v.question!
  const labels = useLabels(q)
  const good = !!r?.correct
  const points = useCountUp(r?.points ?? 0)
  useEffect(() => {
    navigator.vibrate?.(good ? 80 : [60, 80, 60])
    if (good && (r?.streak ?? 0) >= 3) pop()
  }, [good, r?.streak])

  return (
    <div className={cn('neo flex flex-1 animate-pop flex-col items-center justify-center gap-4 p-6 text-center', good ? 'bg-good' : 'bg-coral')} role="status">
      <span className="grid size-24 place-items-center rounded-full border-3 border-ink bg-card">
        {good ? <Check className="size-14" strokeWidth={4} /> : <X className="size-14" strokeWidth={4} />}
      </span>
      <h1 className="text-5xl font-bold">{good ? t('play.right') : r?.answered ? t('play.wrong') : t('play.none')}</h1>
      {good && <p className="font-display text-6xl font-bold tabular-nums">+{points}</p>}
      {good && r!.streak >= 2 && (
        <p className="neo flex items-center gap-2 bg-yellow px-4 py-1 font-display text-2xl font-bold shadow-neo-sm">
          <Flame className="size-7" /> {t('play.streak', { n: r!.streak })}
        </p>
      )}
      {!good && v.correct && (
        <div className="flex w-full max-w-sm flex-col gap-2">
          <p className="font-display text-xl font-semibold">{t('play.theAnswer')}</p>
          {v.correct.map((i) => (
            <AnswerTile key={i} tf={q.type === 'tf'} i={i} className="text-lg">
              {labels[i]}
            </AnswerTile>
          ))}
        </div>
      )}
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
    </div>
  )
}

function Final({ v }: { v: PlayerView }) {
  const { t, ord } = useI18n()
  const [shown, setShown] = useState(false)
  const top = v.me.rank <= 3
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
      <h1 className="text-4xl font-bold">{v.me.rank === 1 ? t('play.winner') : t('play.final', { rank: ord(v.me.rank), n: v.players })}</h1>
      <p className="font-display text-3xl font-bold tabular-nums">
        {v.me.score} {t('game.pts')}
      </p>
      <p className="text-xl font-bold">{t('play.bravo')}</p>
    </div>
  )
}
