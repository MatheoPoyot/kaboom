import { useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { useI18n } from '@/i18n'
import { call } from './socket'
import { store } from './store'

/** Creates a game for a quiz (demo or own) and opens the big screen. `busy` is the quiz being launched. */
export function useLaunch() {
  const { err } = useI18n()
  const nav = useNavigate()
  const [busy, setBusy] = useState('')
  async function launch(quizId: string) {
    setBusy(quizId)
    const r = await call('host:create', { quizId })
    setBusy('')
    if (r.error) return void toast.error(err(r.error))
    store(`kaboom:host:${r.pin}`, r.token)
    nav(`/host/${r.pin}`)
  }
  return { launch, busy }
}
