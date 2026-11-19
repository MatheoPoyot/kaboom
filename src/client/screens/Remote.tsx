import { Loader2, Lock, LockOpen, Pause, Play, Power, Smartphone, UserX } from 'lucide-react'
import { useState } from 'react'
import { useParams } from 'react-router'
import type { HostView, PublicPlayer } from '@shared/types.ts'
import { Avatar } from '@/components/Avatar'
import { Logo } from '@/components/Logo'
import { Message } from '@/components/Message'
import { Button } from '@/components/ui/button'
import { Confirm } from '@/components/ui/confirm'
import { useI18n } from '@/i18n'
import { useWakeLock } from '@/lib/hooks'
import { call, useRoom } from '@/lib/socket'
import { load, store } from '@/lib/store'
import { cn } from '@/lib/utils'
import { formatPin } from './Home'
import { useAct, useMain } from './hostControls'

/**
 * The host's phone as a remote: the QR carries a one-time code in the URL fragment (never sent to the server
 * in a request line), traded for the host token, which then serves for reconnections.
 */
export function Remote() {
  const { pin = '' } = useParams()
  const { t, err } = useI18n()
  const key = `kaboom:host:${pin}`
  const [error, setError] = useState('')
  const { view, online, ended } = useRoom<HostView>(async () => {
    const code = location.hash.slice(1)
    const r = code ? await call('host:join', { pin, code }) : await call('host:join', { pin, token: load<string>(key, ''), remote: true })
    if (r.error) return setError(r.error)
    if (r.token) {
      store(key, r.token)
      history.replaceState(null, '', location.pathname) // the code is spent: reloads use the token
    }
  })
  useWakeLock()
  if (ended === 'kicked') return <Message title={t('remote.cut')} icon={<Smartphone className="size-14" />} />
  if (ended === 'ended') return <Message title={t('play.ended')} />
  if (error) return <Message title={err(error)} />
  if (!view) return <Loader2 className="mx-auto mt-[40vh] size-12 animate-spin" aria-label="…" />
  return <RemotePad v={view} online={online} />
}

function RemotePad({ v, online }: { v: HostView; online: boolean }) {
  const { t } = useI18n()
  const act = useAct()
  const main = useMain(v)
  const [ending, setEnding] = useState(false)
  const [kick, setKick] = useState<PublicPlayer | null>(null)
  const q = v.question
  const paused = q?.pausedLeft !== undefined
  return (
    <div className="flex min-h-dvh flex-col gap-4 p-4">
      <header className="flex items-center gap-2">
        <Logo />
        <span className="ml-auto neo bg-card px-3 py-1 font-display font-bold shadow-neo-sm">PIN {formatPin(v.pin)}</span>
      </header>
      {!online && (
        <p role="status" className="rounded-lg bg-coral px-4 py-2 text-center font-bold">
          {t('err.offline')}
        </p>
      )}
      <main className="flex flex-col gap-4">
        <h1 className="flex items-center gap-2 text-3xl font-bold">
          <Smartphone className="size-8" aria-hidden="true" /> {t('remote.heading')}
        </h1>
        <section className="neo flex flex-col gap-1 bg-card p-4" aria-live="polite">
          <p className="font-display text-2xl font-bold">{t(`remote.phases.${v.phase}`)}</p>
          {q && v.phase !== 'podium' && <p className="font-bold">{t('game.question', { i: q.index + 1, n: q.total })}</p>}
          {q && v.phase !== 'lobby' && <p className="line-clamp-3 text-muted-ink">{q.text}</p>}
          {v.phase === 'question' && <p className="font-display text-xl font-semibold">{t('remote.answered', { n: v.answered, of: v.players.length })}</p>}
          {v.phase === 'lobby' && <p className="font-display text-xl font-semibold">{t('lobby.players', { n: v.players.length })}</p>}
        </section>

        <Button size="xl" className="min-h-24 text-3xl" onClick={() => act(main.ev)} disabled={main.off}>
          <main.Icon className="size-8" /> {main.label}
        </Button>
        <div className="grid grid-cols-2 gap-3">
          {v.phase === 'question' && (
            <Button variant="secondary" size="lg" onClick={() => act('host:pause')}>
              {paused ? <Play /> : <Pause />} {paused ? t('game.resume') : t('game.pause')}
            </Button>
          )}
          {v.phase === 'lobby' && (
            <Button variant="secondary" size="lg" onClick={() => act('host:lock')} aria-pressed={v.locked}>
              {v.locked ? <LockOpen /> : <Lock />} {v.locked ? t('lobby.unlock') : t('lobby.lock')}
            </Button>
          )}
          <Button variant="secondary" size="lg" className="col-start-2" onClick={() => setEnding(true)}>
            <Power /> {t('game.end')}
          </Button>
        </div>

        {v.players.length > 0 && (
          <section className="flex flex-col gap-2">
            <h2 className="font-display text-xl font-bold">{t('lobby.players', { n: v.players.length })}</h2>
            <ul className="flex flex-col gap-2">
              {v.players.map((p) => (
                <li key={p.id} className={cn('neo flex items-center gap-2 bg-card p-2 shadow-neo-sm', !p.connected && 'opacity-50')}>
                  <Avatar a={p.avatar} className="size-9" />
                  <span className="min-w-0 flex-1 truncate font-display font-semibold">{p.name}</span>
                  <span className="font-display font-bold tabular-nums">{p.score}</span>
                  <button type="button" onClick={() => setKick(p)} className="grid size-10 place-items-center rounded-lg hover:bg-coral/30" aria-label={t('lobby.kickTitle', { name: p.name })}>
                    <UserX className="size-5" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

      </main>
      <Confirm
        open={!!kick}
        onOpenChange={(o) => !o && setKick(null)}
        title={t('lobby.kickTitle', { name: kick?.name ?? '' })}
        text={t('lobby.kickText')}
        confirm={t('lobby.kick')}
        cancel={t('lobby.cancel')}
        onConfirm={() => kick && act('host:kick', { pid: kick.id })}
      />
      <Confirm open={ending} onOpenChange={setEnding} title={t('game.end')} text={t('game.endConfirm')} confirm={t('game.end')} cancel={t('lobby.cancel')} onConfirm={() => act('host:end')} />
    </div>
  )
}
