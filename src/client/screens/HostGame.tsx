import { ArrowDownUp, ArrowRight, Check, Cloud, Expand, Keyboard, Loader2, Lock, LockOpen, Pause, Play, Power, RotateCcw, SkipForward, SlidersHorizontal, Trophy, Users, Volume2, VolumeX, type LucideIcon } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import type { HostView, PublicPlayer, QuestionView, Ranked, Reveal } from '@shared/types.ts'
import { AnswerSymbol, AnswerTile, ORDER_COLORS, styleOf } from '@/components/Answer'
import { Avatar } from '@/components/Avatar'
import { Logo } from '@/components/Logo'
import { Message } from '@/components/Message'
import { Timer } from '@/components/Timer'
import { LangSwitch } from '@/components/TopBar'
import { Button } from '@/components/ui/button'
import { Confirm } from '@/components/ui/confirm'
import { useI18n } from '@/i18n'
import { boom } from '@/lib/confetti'
import { useCountUp, useFlip, useNow, useWakeLock } from '@/lib/hooks'
import { call, useRoom } from '@/lib/socket'
import { playMusic, setMuted, sfx, stopMusic, useMuted } from '@/lib/sound'
import { load, store } from '@/lib/store'
import { cn } from '@/lib/utils'
import { formatPin } from './Home'

export function HostGame() {
  const { pin = '' } = useParams()
  const { t, err } = useI18n()
  const nav = useNavigate()
  const [error, setError] = useState('')
  const { view, online, ended } = useRoom<HostView>(async () => {
    const r = await call('host:join', { pin, token: load<string>(`kaboom:host:${pin}`, '') })
    if (r.error) setError(r.error)
  })
  useWakeLock()
  useEffect(() => stopMusic, [])
  useEffect(() => {
    if (!ended) return
    store(`kaboom:host:${pin}`, undefined)
    nav('/host')
  }, [ended, pin, nav])

  if (error) return <Message title={err(error)} />
  if (!view) return <Loader2 className="mx-auto mt-[40vh] size-12 animate-spin" aria-label={t('game.ready')} />
  return <Stage v={view} online={online} />
}

function useAct() {
  const { err } = useI18n()
  return async (ev: string, p?: object) => {
    const r = await call(ev, p)
    if (r.error) toast.error(err(r.error))
  }
}

const fullscreen = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})

function Stage({ v, online }: { v: HostView; online: boolean }) {
  const { t } = useI18n()
  const act = useAct()
  const muted = useMuted()
  const [kickee, setKickee] = useState<PublicPlayer | null>(null)
  const [ending, setEnding] = useState(false)
  const q = v.question
  const paused = q?.pausedLeft !== undefined
  const last = !!q && q.index === q.total - 1

  const main = {
    lobby: { label: t('lobby.start'), Icon: Play, ev: 'host:next', off: !v.players.length },
    question: { label: t('game.skip'), Icon: SkipForward, ev: 'host:next', off: false },
    reveal: { label: last ? t('game.podium') : t('game.board'), Icon: last ? Trophy : ArrowRight, ev: 'host:next', off: false },
    board: { label: t('game.next'), Icon: ArrowRight, ev: 'host:next', off: false },
    podium: { label: t('game.replay'), Icon: RotateCcw, ev: 'host:replay', off: false },
  }[v.phase]

  // Music follows the phase; the question and podium screens add their own effects.
  useEffect(() => {
    if (v.phase === 'lobby' || v.phase === 'board') playMusic('lobby')
    else stopMusic()
    if (v.phase === 'reveal') sfx.reveal()
  }, [v.phase])

  const count = useRef(v.players.length)
  useEffect(() => {
    if (v.phase === 'lobby' && v.players.length > count.current) sfx.pop()
    count.current = v.players.length
  }, [v.players.length, v.phase])

  // Keyboard: the projector's laptop is often driven from a distance (presenter clicker = Space/arrows).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('[role=alertdialog]')) return
      const el = e.target as HTMLElement
      if (el.closest('input, textarea')) return
      const k = e.key.toLowerCase()
      if (k === ' ' || k === 'enter' || k === 'arrowright' || k === 'pagedown') {
        if (el.closest('button, a') && (k === ' ' || k === 'enter')) return // the focused button handles it
        e.preventDefault()
        if (!main.off) void act(main.ev)
      } else if (k === 'p' && v.phase === 'question') void act('host:pause')
      else if (k === 'm') setMuted(!muted)
      else if (k === 'f') void fullscreen()
      else if (k === 'l' && v.phase === 'lobby') void act('host:lock')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [main.ev, main.off, v.phase, muted, act])

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <header className="flex items-center gap-3 px-4 py-3 sm:px-6">
        <Logo />
        <h1 className="truncate font-display text-lg font-semibold text-muted-ink max-md:sr-only">{v.quizTitle}</h1>
        <div className="ml-auto flex items-center gap-2">
          {v.phase !== 'lobby' && (
            <span className="neo hidden bg-card px-3 py-1.5 font-display font-bold shadow-neo-sm sm:inline">PIN {formatPin(v.pin)}</span>
          )}
          {q && v.phase !== 'podium' && (
            <span className="neo bg-yellow px-3 py-1.5 font-display font-bold shadow-neo-sm">
              {q.index + 1}/{q.total}
            </span>
          )}
          <span className="neo flex items-center gap-1.5 bg-card px-3 py-1.5 font-display font-bold shadow-neo-sm" aria-label={t('lobby.players', { n: v.players.length })}>
            <Users className="size-5" aria-hidden="true" /> {v.players.length}
          </span>
          <Button variant="secondary" size="icon" className="size-10 shadow-neo-sm" onClick={() => setMuted(!muted)} aria-label={muted ? t('game.unmute') : t('game.mute')} title={muted ? t('game.unmute') : t('game.mute')}>
            {muted ? <VolumeX /> : <Volume2 />}
          </Button>
          <Button variant="secondary" size="icon" className="size-10 shadow-neo-sm" onClick={fullscreen} aria-label={t('game.fullscreen')} title={t('game.fullscreen')}>
            <Expand />
          </Button>
          <LangSwitch />
        </div>
      </header>
      {!online && (
        <p role="status" className="bg-coral px-4 py-2 text-center font-bold">
          {t('err.offline')}
        </p>
      )}

      <main className="relative min-h-0 flex-1 px-4 pt-2 pb-4 sm:px-8">
        {v.phase === 'lobby' && <Lobby v={v} onKick={setKickee} />}
        {v.phase === 'question' && <QuestionStage v={v} key={q!.index} />}
        {v.phase === 'reveal' && <Reveal v={v} />}
        {v.phase === 'board' && <Board ranking={v.ranking!} key={q!.index} />}
        {v.phase === 'podium' && <Podium ranking={v.ranking!} />}
        {paused && (
          <div className="absolute inset-0 grid place-items-center bg-bg/70" role="status">
            <span className="neo flex animate-pop items-center gap-3 bg-yellow px-8 py-4 font-display text-5xl font-bold shadow-neo-lg">
              <Pause className="size-12" /> {t('game.paused')}
            </span>
          </div>
        )}
      </main>

      <footer className="flex flex-wrap items-center gap-3 border-t-3 border-ink bg-card px-4 py-3 sm:px-6">
        <Button variant="ghost" onClick={() => setEnding(true)}>
          <Power /> {t('game.end')}
        </Button>
        {v.phase === 'lobby' && (
          <Button variant="secondary" onClick={() => act('host:lock')} aria-pressed={v.locked}>
            {v.locked ? <LockOpen /> : <Lock />} {v.locked ? t('lobby.unlock') : t('lobby.lock')}
          </Button>
        )}
        {v.phase === 'question' && (
          <Button variant="secondary" onClick={() => act('host:pause')}>
            {paused ? <Play /> : <Pause />} {paused ? t('game.resume') : t('game.pause')}
          </Button>
        )}
        <p className="ml-auto hidden text-sm font-bold text-muted-ink xl:block">{t('game.shortcuts')}</p>
        <Button size="lg" className="max-xl:ml-auto" onClick={() => act(main.ev)} disabled={main.off}>
          <main.Icon /> {main.label}
        </Button>
      </footer>

      <Confirm
        open={!!kickee}
        onOpenChange={(o) => !o && setKickee(null)}
        title={t('lobby.kickTitle', { name: kickee?.name ?? '' })}
        text={t('lobby.kickText')}
        confirm={t('lobby.kick')}
        cancel={t('lobby.cancel')}
        onConfirm={() => kickee && act('host:kick', { pid: kickee.id })}
      />
      <Confirm open={ending} onOpenChange={setEnding} title={t('game.end')} text={t('game.endConfirm')} confirm={t('game.end')} cancel={t('lobby.cancel')} onConfirm={() => act('host:end')} />
    </div>
  )
}

function Lobby({ v, onKick }: { v: HostView; onKick: (p: PublicPlayer) => void }) {
  const { t } = useI18n()
  const url = `${location.origin}/j/${v.pin}`
  return (
    <div className="grid h-full gap-6 lg:grid-cols-[minmax(0,30rem)_1fr]">
      <section className="neo flex flex-col items-center justify-center gap-2 bg-card p-6 text-center shadow-neo-lg">
        <p className="text-xl font-bold">
          {t('lobby.joinAt')} <strong className="font-display text-3xl">{location.host}</strong>
        </p>
        <p className="text-xl font-bold">{t('lobby.withPin')}</p>
        <p className="font-display text-[clamp(3rem,5vw,6rem)] leading-none font-bold tracking-wider whitespace-nowrap tabular-nums">{formatPin(v.pin)}</p>
        <div className="mt-3 flex items-center gap-4">
          <div className="neo bg-white p-2 shadow-neo-sm">
            <QRCodeSVG value={url} size={170} marginSize={1} title={url} />
          </div>
          <span className="max-w-32 text-left font-display text-lg font-semibold text-muted-ink">{t('lobby.scan')}</span>
        </div>
      </section>

      <section className="flex min-h-0 flex-col">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-4xl font-bold" aria-live="polite">
            {t('lobby.players', { n: v.players.length })}
          </h2>
          {v.locked && (
            <span className="neo flex items-center gap-1.5 bg-coral px-3 py-1 font-bold shadow-neo-sm">
              <Lock className="size-4" /> {t('lobby.locked')}
            </span>
          )}
        </div>
        {v.players.length > 0 ? (
          <>
            <p className="font-bold text-muted-ink">{t('lobby.kickHint')}</p>
            <ul className="mt-4 flex min-h-0 flex-1 flex-wrap content-start gap-3 overflow-y-auto p-1 pb-3">
              {v.players.map((p) => (
                <li key={p.id} className="animate-pop">
                  <button
                    type="button"
                    onClick={() => onKick(p)}
                    title={t('lobby.kickTitle', { name: p.name })}
                    className={cn(
                      'neo flex items-center gap-2 bg-card py-1.5 pr-4 pl-2 font-display text-xl font-semibold transition-colors hover:bg-coral/25',
                      !p.connected && 'opacity-50',
                    )}
                  >
                    <Avatar a={p.avatar} className="size-11" /> {p.name}
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
            <div className="flex gap-4" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <Avatar key={i} a={{ body: i * 2, color: i * 3, eyes: i + 1, mouth: i * 2, hat: i * 2 + 1 }} className="size-20 animate-wobble" />
              ))}
            </div>
            <p className="font-display text-3xl font-semibold text-muted-ink">{t('lobby.waiting')}</p>
          </div>
        )}
      </section>
    </div>
  )
}

function Badges({ q }: { q: QuestionView }) {
  const { t } = useI18n()
  const badge = 'neo inline-block px-3 py-0.5 font-display font-bold shadow-neo-sm'
  const kind = q.type === 'poll' ? t('game.poll') : q.type === 'cloud' ? t('game.cloud') : null
  if (q.points === 1 && !q.multi && !kind) return null
  return (
    <div className="mb-2 flex flex-wrap justify-center gap-2">
      {kind && <span className={cn(badge, 'bg-violet')}>{kind}</span>}
      {!kind && q.points === 2 && <span className={cn(badge, 'bg-yellow')}>×2 {t('game.double')}</span>}
      {!kind && q.points === 0 && <span className={cn(badge, 'bg-turquoise')}>{t('game.noPoints')}</span>}
      {q.multi && <span className={cn(badge, 'bg-violet')}>{t('game.multi')}</span>}
    </div>
  )
}

function useLabels(q: QuestionView) {
  const { t } = useI18n()
  return q.type === 'tf' ? [t('game.true'), t('game.false')] : q.answers
}

/** "Answer on your phone": what the big screen shows for typed answers, sliders and word clouds. */
function Prompt({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 animate-rise flex-col items-center justify-center gap-4 text-center">
      <span className="neo grid size-28 place-items-center bg-yellow shadow-neo-lg">
        <Icon className="size-16" aria-hidden="true" />
      </span>
      {children}
    </div>
  )
}

function QuestionBody({ q }: { q: QuestionView }) {
  const { t } = useI18n()
  const labels = useLabels(q)
  if (q.type === 'type') return <Prompt icon={Keyboard}><p className="font-display text-4xl font-bold">{t('game.typeHint')}</p></Prompt>
  if (q.type === 'cloud') return <Prompt icon={Cloud}><p className="font-display text-4xl font-bold">{t('game.cloudHint')}</p></Prompt>
  if (q.type === 'slider')
    return (
      <Prompt icon={SlidersHorizontal}>
        <p className="font-display text-4xl font-bold">{t('game.sliderHint')}</p>
        <p className="neo flex items-center gap-4 bg-card px-6 py-3 font-display text-3xl font-bold tabular-nums">
          {q.min} <span className="h-2 w-40 rounded-full bg-ink" aria-hidden="true" /> {q.max} {q.unit}
        </p>
      </Prompt>
    )
  if (q.type === 'order')
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4">
        <p className="flex items-center gap-2 font-display text-3xl font-bold">
          <ArrowDownUp className="size-8" aria-hidden="true" /> {t('game.orderHint')}
        </p>
        <ul className="flex flex-wrap justify-center gap-3">
          {q.answers.map((a, i) => (
            <li key={i} className={cn('neo animate-pop px-5 py-3 font-display text-[clamp(1.2rem,2.2vw,2.2rem)] font-semibold', ORDER_COLORS[i % ORDER_COLORS.length])} style={{ animationDelay: `${i * 80}ms` }}>
              {a}
            </li>
          ))}
        </ul>
      </div>
    )
  return (
    <div className={cn('grid min-h-0 flex-1 gap-4', labels.length > 2 ? 'grid-cols-2 grid-rows-2' : 'grid-cols-2')}>
      {labels.map((a, i) => (
        <AnswerTile key={i} tf={q.type === 'tf'} i={i} className="h-full animate-rise text-[clamp(1.25rem,2.4vw,2.5rem)] leading-tight" style={{ animationDelay: `${i * 60}ms` }}>
          {a}
        </AnswerTile>
      ))}
    </div>
  )
}

function QuestionStage({ v }: { v: HostView }) {
  const { t } = useI18n()
  const q = v.question!
  const now = useNow(true)
  const paused = q.pausedLeft !== undefined
  const at = paused ? q.endsAt - q.pausedLeft! : now
  const open = at >= q.opensAt
  const left = Math.max(0, q.endsAt - at)
  const s = Math.ceil(left / 1000)

  useEffect(() => {
    if (open) sfx.go()
  }, [open])
  useEffect(() => {
    if (open && !paused) playMusic('think')
    else stopMusic()
  }, [open, paused])
  useEffect(() => {
    if (open && !paused && s > 0 && s <= 5) sfx.tick(true)
  }, [s, open, paused])

  return (
    <div className="flex h-full flex-col gap-4">
      <div className="neo animate-pop bg-card px-6 py-5 text-center shadow-neo-lg">
        <Badges q={q} />
        <h2 className="text-[clamp(1.75rem,3.8vw,4rem)] leading-tight font-bold">{q.text}</h2>
      </div>
      <div className="flex items-center justify-between gap-4">
        {open ? <Timer left={left} total={q.time} label={t('game.seconds')} className="size-28" /> : <div className="size-28" />}
        <div className="neo bg-card px-5 py-2 text-center shadow-neo-sm" aria-live="polite">
          <div className="font-display text-5xl font-bold tabular-nums">{v.answered}</div>
          <div className="font-bold">{t('game.answered', { n: v.answered })}</div>
        </div>
      </div>
      {open ? (
        <QuestionBody q={q} />
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-4">
          <p className="font-display text-6xl font-bold">{t('game.ready')}</p>
          <span className="font-display text-8xl font-bold tabular-nums animate-pop" key={Math.ceil((q.opensAt - at) / 1000)}>
            {Math.max(1, Math.ceil((q.opensAt - at) / 1000))}
          </span>
        </div>
      )}
    </div>
  )
}

function ChoiceReveal({ q, r }: { q: QuestionView; r: Extract<Reveal, { kind: 'choice' }> }) {
  const { t } = useI18n()
  const tf = q.type === 'tf'
  const labels = useLabels(q)
  const max = Math.max(1, ...r.counts)
  // a poll has no right answer: nothing is dimmed
  const dim = (i: number) => r.correct.length > 0 && !r.correct.includes(i)
  return (
    <>
      <div className="flex min-h-0 flex-1 items-stretch justify-center gap-[3vw] px-4">
        {r.counts.map((c, i) => (
          <div key={i} className="flex w-[min(9rem,18vw)] flex-col items-center gap-2">
            <span className="font-display text-4xl font-bold tabular-nums">{c}</span>
            <div className="flex w-full flex-1 items-end">
              <div className={cn('neo w-full origin-bottom animate-grow', styleOf(tf, i).bg, dim(i) && 'opacity-35')} style={{ height: `${(c / max) * 100}%`, minHeight: 14, animationDelay: `${i * 90}ms` }} />
            </div>
            <AnswerSymbol tf={tf} i={i} className={cn(dim(i) && 'opacity-35')} />
          </div>
        ))}
      </div>
      <ul className="grid gap-3 sm:grid-cols-2" aria-label={t('game.correct')}>
        {labels.map((a, i) => (
          <li key={i}>
            <AnswerTile tf={tf} i={i} state={r.correct.includes(i) ? 'correct' : dim(i) ? 'wrong' : 'idle'} className="text-[clamp(1.1rem,1.8vw,1.9rem)]">
              {a}
              {r.correct.includes(i) && <span className="sr-only"> ({t('game.correct')})</span>}
            </AnswerTile>
          </li>
        ))}
      </ul>
    </>
  )
}

/** The range, the margin that scores, every guess as a dot, and the answer. */
function SliderReveal({ r }: { r: Extract<Reveal, { kind: 'slider' }> }) {
  const span = r.max - r.min || 1
  const pos = (x: number) => Math.min(100, Math.max(0, ((x - r.min) / span) * 100))
  const stacks = new Map<number, number>()
  const dots = r.guesses.map((g) => {
    const key = Math.round(pos(g))
    const h = stacks.get(key) ?? 0
    stacks.set(key, h + 1)
    return { left: pos(g), h, ok: Math.abs(g - r.answer) <= r.tolerance }
  })
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 px-10">
      <p className="neo animate-pop bg-good px-8 py-3 font-display text-6xl font-bold tabular-nums shadow-neo-lg">
        {r.answer} {r.unit}
        {r.tolerance > 0 && <span className="ml-3 text-3xl">± {r.tolerance}</span>}
      </p>
      <div className="relative h-56 w-full">
        <div className="absolute inset-x-0 bottom-10 h-3 rounded-full border-3 border-ink bg-card" />
        <div className="absolute bottom-7 h-9 border-x-3 border-ink bg-good/60" style={{ left: `${pos(r.answer - r.tolerance)}%`, width: `${pos(r.answer + r.tolerance) - pos(r.answer - r.tolerance)}%` }} />
        {dots.map((d, i) => (
          <span
            key={i}
            className={cn('absolute size-5 -translate-x-1/2 animate-pop rounded-full border-2 border-ink', d.ok ? 'bg-good' : 'bg-coral')}
            style={{ left: `${d.left}%`, bottom: `${3.5 + Math.min(d.h, 7) * 1.1}rem`, animationDelay: `${i * 20}ms` }}
            aria-hidden="true"
          />
        ))}
        <div className="absolute top-0 bottom-6 w-1.5 -translate-x-1/2 bg-ink" style={{ left: `${pos(r.answer)}%` }} />
        <span className="absolute bottom-0 left-0 font-display text-2xl font-bold tabular-nums">{r.min}</span>
        <span className="absolute right-0 bottom-0 font-display text-2xl font-bold tabular-nums">{r.max}</span>
      </div>
    </div>
  )
}

/** Biggest words in the middle, the others around, alternately left and right. */
function WordCloud({ words }: { words: { text: string; count: number }[] }) {
  const { t } = useI18n()
  if (!words.length) return <p className="flex flex-1 items-center justify-center font-display text-4xl font-semibold text-muted-ink">{t('game.noWords')}</p>
  const max = words[0].count
  const placed: typeof words = []
  words.forEach((w, i) => (i % 2 ? placed.push(w) : placed.unshift(w)))
  return (
    <ul className="flex min-h-0 flex-1 flex-wrap content-center items-center justify-center gap-x-6 gap-y-2 overflow-hidden px-6">
      {placed.map((w, i) => (
        <li
          key={w.text}
          className={cn('animate-pop font-display leading-tight font-bold', ['text-ink', 'text-[#c2185b]', 'text-[#1b6f66]', 'text-[#5b3cc4]'][i % 4])}
          style={{ fontSize: `${1.3 + 3.7 * (w.count / max)}rem`, rotate: `${i % 3 === 0 ? -3 : i % 3 === 1 ? 2 : 0}deg`, animationDelay: `${i * 40}ms` }}
        >
          {w.text}
          <span className="sr-only"> ({w.count})</span>
        </li>
      ))}
    </ul>
  )
}

function Reveal({ v }: { v: HostView }) {
  const { t } = useI18n()
  const q = v.question!
  const r = v.reveal!
  return (
    <div className="flex h-full flex-col gap-4">
      <div className="neo bg-card px-6 py-4 text-center">
        <h2 className="text-[clamp(1.4rem,2.8vw,2.8rem)] leading-tight font-bold">{q.text}</h2>
      </div>
      {r.kind === 'choice' && <ChoiceReveal q={q} r={r} />}
      {r.kind === 'slider' && <SliderReveal r={r} />}
      {r.kind === 'cloud' && <WordCloud words={r.words} />}
      {r.kind === 'type' && (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5 text-center">
          <p className="neo flex animate-pop items-center gap-4 bg-good px-10 py-5 font-display text-6xl font-bold shadow-neo-lg">
            <Check className="size-14" strokeWidth={4} aria-hidden="true" /> {r.accepted}
          </p>
          <p className="font-display text-3xl font-semibold">{t('game.rightCount', { n: r.right, of: r.answered })}</p>
          {r.others.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-3">
              <span className="font-bold text-muted-ink">{t('game.others')} :</span>
              {r.others.map((o) => (
                <span key={o.text} className="neo bg-card px-3 py-1 font-display text-2xl font-semibold shadow-neo-sm">
                  {o.text} <span className="text-muted-ink">×{o.count}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
      {r.kind === 'order' && (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4">
          <p className="font-display text-2xl font-semibold text-muted-ink">{t('game.correctOrder')}</p>
          <ol className="flex w-full max-w-3xl flex-col gap-2">
            {r.items.map((item, i) => (
              <li key={i} className={cn('neo flex animate-rise items-center gap-4 px-4 py-2 font-display text-[clamp(1.2rem,2.2vw,2.2rem)] font-semibold', ORDER_COLORS[i % ORDER_COLORS.length])} style={{ animationDelay: `${i * 120}ms` }}>
                <span className="grid size-11 shrink-0 place-items-center rounded-full border-3 border-ink bg-card font-bold">{i + 1}</span>
                {item}
              </li>
            ))}
          </ol>
          <p className="font-display text-3xl font-semibold">{t('game.perfect', { n: r.perfect })}</p>
        </div>
      )}
    </div>
  )
}

const RANK_BG = ['bg-yellow', 'bg-turquoise', 'bg-violet']

function BoardRow({ p, settled }: { p: Ranked; settled: boolean }) {
  const { t } = useI18n()
  const from = p.prevScore ?? 0
  const score = useCountUp(settled ? p.score : from, from)
  return (
    <li data-flip={p.id} className={cn('neo flex items-center gap-4 px-4 py-2.5 transition-colors duration-500', settled ? (RANK_BG[p.rank - 1] ?? 'bg-card') : 'bg-card')}>
      <span className="grid size-12 shrink-0 place-items-center rounded-full border-3 border-ink bg-card font-display text-2xl font-bold">{settled ? p.rank : (p.prevRank ?? '–')}</span>
      <Avatar a={p.avatar} className="size-14" />
      <span className="min-w-0 flex-1 truncate font-display text-3xl font-semibold">{p.name}</span>
      <span className="font-display text-3xl font-bold tabular-nums">
        {score} <span className="text-lg">{t('game.pts')}</span>
      </span>
    </li>
  )
}

function Board({ ranking }: { ranking: Ranked[] }) {
  const { t } = useI18n()
  const top = ranking.slice(0, 5)
  const [settled, setSettled] = useState(false)
  useEffect(() => {
    const id = setTimeout(() => setSettled(true), 900)
    return () => clearTimeout(id)
  }, [])
  // Rows start in the previous order, then slide to the new one while the scores climb.
  const order = settled ? top : [...top].sort((a, b) => (b.prevScore ?? 0) - (a.prevScore ?? 0))
  const ref = useFlip<HTMLOListElement>(settled)
  return (
    <div className="mx-auto flex h-full w-full max-w-4xl flex-col justify-center gap-5">
      <h2 className="text-center text-5xl font-bold">{t('game.board')}</h2>
      <ol ref={ref} className="flex flex-col gap-3">
        {order.map((p) => (
          <BoardRow key={p.id} p={p} settled={settled} />
        ))}
      </ol>
    </div>
  )
}

function Podium({ ranking }: { ranking: Ranked[] }) {
  const { t } = useI18n()
  const [stage, setStage] = useState(0)
  useEffect(() => {
    const n = Math.min(3, ranking.length)
    // 3rd, then 2nd with a drumroll, then the winner with a fanfare.
    const steps: [number, () => void][] = [
      [1200, () => n >= 3 && sfx.pop()],
      [3000, () => {
        if (n >= 2) sfx.pop()
        sfx.drumroll(2.5)
      }],
      [5600, () => {
        sfx.fanfare()
        boom()
      }],
    ]
    const ids = steps.map(([ms, fx], i) =>
      setTimeout(() => {
        setStage(i + 1)
        fx()
      }, ms),
    )
    return () => ids.forEach(clearTimeout)
  }, [ranking.length])

  // Visual order on stage: 2nd, 1st, 3rd.
  const places = [1, 0, 2]
  const height = ['h-[52%]', 'h-[38%]', 'h-[26%]']
  const color = ['bg-yellow', 'bg-turquoise', 'bg-coral']
  return (
    <div className="flex h-full flex-col">
      <h2 className="text-center text-5xl font-bold">{t('game.podium')}</h2>
      <div className="flex min-h-0 flex-1 items-end justify-center gap-4 px-4">
        {places.map((i) => {
          const p = ranking[i]
          const shown = stage >= 3 - i
          return (
            <div key={i} className="flex h-full w-[min(16rem,28vw)] flex-col items-center justify-end">
              {p && shown && (
                <div className="mb-3 flex animate-pop flex-col items-center text-center" aria-live="polite">
                  <Avatar a={p.avatar} className={cn(i === 0 ? 'size-32' : 'size-24', i === 0 && 'animate-wobble')} />
                  <span className="max-w-full truncate font-display text-3xl font-bold">{p.name}</span>
                  <span className="font-display text-xl font-semibold">
                    {p.score} {t('game.pts')}
                  </span>
                </div>
              )}
              <div className={cn('neo flex w-full origin-bottom animate-grow items-start justify-center rounded-b-none border-b-0 pt-4 shadow-neo-lg', height[i], color[i])}>
                <span className="font-display text-7xl font-bold">{i + 1}</span>
              </div>
            </div>
          )
        })}
      </div>
      {stage >= 3 && ranking.length > 3 && (
        <ol className="mt-4 flex animate-rise flex-wrap justify-center gap-2" start={4}>
          {ranking.slice(3, 10).map((p) => (
            <li key={p.id} className="neo flex items-center gap-2 bg-card py-1 pr-3 pl-1 font-display font-semibold shadow-neo-sm">
              <span className="grid size-8 place-items-center rounded-full bg-ink font-bold text-card">{p.rank}</span>
              <Avatar a={p.avatar} className="size-8" /> {p.name} · {p.score}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
