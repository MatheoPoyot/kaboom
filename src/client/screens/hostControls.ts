import { ArrowRight, Play, RotateCcw, SkipForward, Trophy } from 'lucide-react'
import { toast } from 'sonner'
import type { HostView } from '@shared/types.ts'
import { useI18n } from '@/i18n'
import { call } from '@/lib/socket'

/** Sends a host action; a refusal shows up as a toast. */
export function useAct() {
  const { err } = useI18n()
  return async (ev: string, p?: object) => {
    const r = await call(ev, p)
    if (r.error) toast.error(err(r.error))
    return r
  }
}

/** The one big "next" button, the same on the big screen and on the remote control. */
export function useMain(v: HostView) {
  const { t } = useI18n()
  const q = v.question
  const last = !!q && q.index === q.total - 1
  return {
    lobby: { label: t('lobby.start'), Icon: Play, ev: 'host:next', off: !v.players.length },
    question: { label: t('game.skip'), Icon: SkipForward, ev: 'host:next', off: false },
    reveal: { label: last ? t('game.podium') : t('game.board'), Icon: last ? Trophy : ArrowRight, ev: 'host:next', off: false },
    board: { label: t('game.next'), Icon: ArrowRight, ev: 'host:next', off: false },
    podium: { label: t('game.replay'), Icon: RotateCcw, ev: 'host:replay', off: false },
  }[v.phase]
}
