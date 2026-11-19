import { Loader2, LogOut, Trash2, UserRound } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { TopBar } from '@/components/TopBar'
import { Button } from '@/components/ui/button'
import { Confirm } from '@/components/ui/confirm'
import { Field, PasswordInput } from '@/components/ui/field'
import { useI18n } from '@/i18n'
import { api, setMe } from '@/lib/api'
import { Loading, useRequireMe } from './Auth'

export function Account() {
  const { t, err } = useI18n()
  const me = useRequireMe()
  const nav = useNavigate()
  const [pw, setPw] = useState({ current: '', next: '' })
  const [pwError, setPwError] = useState<{ field: 'current' | 'next'; msg: string } | null>(null)
  const [del, setDel] = useState('')
  const [delError, setDelError] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState('')
  if (!me) return <Loading />

  async function changePassword(e: React.FormEvent) {
    e.preventDefault()
    setBusy('pw')
    const r = await api('POST', '/api/auth/password', pw)
    setBusy('')
    if (r.error) return setPwError({ field: r.error === 'badPassword' ? 'next' : 'current', msg: err(r.error) })
    setPw({ current: '', next: '' })
    toast.success(t('account.passwordChanged'))
  }

  async function deleteAccount() {
    setBusy('del')
    const r = await api('POST', '/api/auth/delete', { password: del })
    setBusy('')
    if (r.error) return setDelError(err(r.error))
    setMe(null)
    toast.success(t('account.deleted'))
    nav('/', { replace: true })
  }

  return (
    <div className="min-h-dvh">
      <TopBar account />
      <main className="mx-auto flex max-w-xl flex-col gap-6 px-4 pt-4 pb-12">
        <h1 className="text-4xl font-bold">{t('account.title')}</h1>

        <section className="neo flex flex-wrap items-center gap-4 bg-violet p-5">
          <UserRound className="size-12" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-2xl font-bold">{me.name}</p>
            <p className="truncate">{me.email}</p>
          </div>
          <Button
            variant="secondary"
            onClick={async () => {
              await api('POST', '/api/auth/logout')
              setMe(null)
              nav('/', { replace: true })
            }}
          >
            <LogOut /> {t('account.logout')}
          </Button>
        </section>

        <form onSubmit={changePassword} className="neo flex flex-col gap-4 bg-card p-5" noValidate>
          <h2 className="text-2xl font-bold">{t('account.passwordTitle')}</h2>
          <Field label={t('account.current')} error={pwError?.field === 'current' ? pwError.msg : undefined}>
            {(a) => <PasswordInput {...a} value={pw.current} onChange={(e) => (setPw({ ...pw, current: e.target.value }), setPwError(null))} autoComplete="current-password" />}
          </Field>
          <Field label={t('auth.newPassword')} hint={t('auth.passwordHint')} error={pwError?.field === 'next' ? pwError.msg : undefined}>
            {(a) => <PasswordInput {...a} value={pw.next} onChange={(e) => (setPw({ ...pw, next: e.target.value }), setPwError(null))} autoComplete="new-password" maxLength={200} />}
          </Field>
          <Button type="submit" className="self-start" disabled={busy === 'pw' || !pw.current || !pw.next}>
            {busy === 'pw' && <Loader2 className="animate-spin" />} {t('auth.save')}
          </Button>
        </form>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            setConfirm(true)
          }}
          className="neo flex flex-col gap-4 bg-card p-5"
          noValidate
        >
          <h2 className="text-2xl font-bold">{t('account.deleteTitle')}</h2>
          <p className="text-muted-ink">{t('account.deleteText')}</p>
          <Field label={t('auth.password')} error={delError || undefined}>
            {(a) => <PasswordInput {...a} value={del} onChange={(e) => (setDel(e.target.value), setDelError(''))} autoComplete="current-password" />}
          </Field>
          <Button type="submit" variant="danger" className="self-start" disabled={!del || busy === 'del'}>
            <Trash2 /> {t('account.delete')}
          </Button>
        </form>
      </main>
      <Confirm open={confirm} onOpenChange={setConfirm} title={t('account.deleteConfirm')} text={t('account.deleteText')} confirm={t('account.delete')} cancel={t('lobby.cancel')} onConfirm={deleteAccount} />
    </div>
  )
}
