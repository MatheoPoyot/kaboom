import { ArrowRight, KeyRound, Loader2, MailCheck, PartyPopper } from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { TopBar } from '@/components/TopBar'
import { Button } from '@/components/ui/button'
import { Field, PasswordInput } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useI18n } from '@/i18n'
import { api, setMe, useMe, type Me } from '@/lib/api'
import { cn } from '@/lib/utils'

/** Only an internal path, never "//elsewhere". */
const safe = (x: string | null) => (x && /^\/(?![/\\])/.test(x) ? x : null)

export function Card({ title, icon, children }: { title: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar />
      <main className="mx-auto w-full max-w-md flex-1 px-4 pt-4 pb-10">
        <div className="neo flex animate-rise flex-col gap-4 bg-card p-5 shadow-neo-lg sm:p-6">
          {icon}
          <h1 className="text-3xl font-bold">{title}</h1>
          {children}
        </div>
      </main>
    </div>
  )
}

const Spinner = () => <Loader2 className="mx-auto mt-[40vh] size-12 animate-spin" aria-label="…" />

/** Pages for logged-in hosts: logged-out visitors go to the login page and come back afterwards. */
export function useRequireMe(): Me | null {
  const me = useMe()
  const nav = useNavigate()
  const loc = useLocation()
  useEffect(() => {
    if (me === null) nav(`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`, { replace: true })
  }, [me, nav, loc])
  return me ?? null
}
export const Loading = Spinner

function Inbox({ email, password, onBack }: { email: string; password: string; onBack: () => void }) {
  const { t, err } = useI18n()
  const [busy, setBusy] = useState(false)
  return (
    <Card title={t('auth.inboxTitle')} icon={<MailCheck className="size-14" />}>
      <p className="text-lg" role="status">
        {t('auth.inboxText', { email })}
      </p>
      <Button
        variant="secondary"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          const r = await api('POST', '/api/auth/resend', { email, password })
          setBusy(false)
          if (r.error) toast.error(err(r.error))
          else toast.success(t('auth.resent'))
        }}
      >
        {busy && <Loader2 className="animate-spin" />} {t('auth.resend')}
      </Button>
      <button type="button" onClick={onBack} className="self-start font-bold underline underline-offset-4">
        {t('auth.backLogin')}
      </button>
    </Card>
  )
}

const FIELD: Record<string, 'name' | 'email' | 'password'> = { nameEmpty: 'name', badEmail: 'email', badPassword: 'password' }

export function Login() {
  const { t, err, lang } = useI18n()
  const [params] = useSearchParams()
  const nav = useNavigate()
  const me = useMe()
  const next = safe(params.get('next')) ?? '/quizzes'
  const [mode, setMode] = useState<'login' | 'signup'>(params.get('mode') === 'signup' ? 'signup' : 'login')
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState<{ field?: string; msg: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [inbox, setInbox] = useState('')

  if (me) return <Navigate to={next} replace />
  if (inbox) return <Inbox email={inbox} password={form.password} onBack={() => (setInbox(''), setMode('login'))} />

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [k]: e.target.value })
    setError(null)
  }
  const fieldError = (k: string) => (error?.field === k ? error.msg : undefined)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const r =
      mode === 'signup'
        ? await api('POST', '/api/auth/signup', { ...form, lang })
        : await api<{ user: Me }>('POST', '/api/auth/login', { email: form.email, password: form.password, lang })
    setBusy(false)
    if (r.error === 'notVerified' || (mode === 'signup' && !r.error)) return setInbox(form.email.trim())
    if (r.error) return setError({ field: FIELD[r.error], msg: err(r.error) })
    setMe(r.data.user)
    nav(next, { replace: true })
  }

  const tab = (m: typeof mode, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={mode === m}
      onClick={() => (setMode(m), setError(null))}
      className={cn('h-12 flex-1 rounded-[10px] font-display text-lg font-semibold transition-colors', mode === m ? 'bg-yellow shadow-[inset_0_0_0_3px_var(--ink)]' : 'hover:bg-ink/5')}
    >
      {label}
    </button>
  )

  return (
    <Card title={mode === 'login' ? t('auth.loginTitle') : t('auth.signupTitle')}>
      <div role="tablist" className="flex gap-1 rounded-neo border-3 border-ink bg-bg p-1">
        {tab('login', t('auth.loginTab'))}
        {tab('signup', t('auth.signupTab'))}
      </div>
      {mode === 'signup' && (
        <p className="text-muted-ink">
          {t('auth.signupWhy')}{' '}
          <Link to="/legal" className="font-bold underline underline-offset-4">
            {t('app.legal')}
          </Link>
        </p>
      )}
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {mode === 'signup' && (
          <Field label={t('auth.name')} error={fieldError('name')}>
            {(a) => <Input {...a} value={form.name} onChange={set('name')} maxLength={40} autoComplete="given-name" />}
          </Field>
        )}
        <Field label={t('auth.email')} error={fieldError('email')}>
          {(a) => <Input {...a} type="email" value={form.email} onChange={set('email')} autoComplete="email" inputMode="email" />}
        </Field>
        <Field label={t('auth.password')} hint={mode === 'signup' ? t('auth.passwordHint') : undefined} error={fieldError('password')}>
          {(a) => (
            <PasswordInput {...a} value={form.password} onChange={set('password')} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} maxLength={200} />
          )}
        </Field>
        {error && !error.field && (
          <p role="alert" className="rounded-lg border-2 border-ink bg-coral/25 px-3 py-2 font-bold">
            {error.msg}
          </p>
        )}
        <Button type="submit" size="lg" disabled={busy}>
          {busy ? <Loader2 className="animate-spin" /> : null} {mode === 'login' ? t('auth.login') : t('auth.signup')} <ArrowRight />
        </Button>
        {mode === 'login' && (
          <Link to="/forgot" className="self-start font-bold underline underline-offset-4">
            {t('auth.forgot')}
          </Link>
        )}
      </form>
    </Card>
  )
}

/** The e-mailed link lands here: a button, so that mail clients opening links by themselves activate nothing. */
export function Verify() {
  const { t, err } = useI18n()
  const [params] = useSearchParams()
  const nav = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function go() {
    setBusy(true)
    const r = await api<{ user: Me }>('POST', '/api/auth/verify', { token: params.get('token') })
    setBusy(false)
    if (r.error) return setError(err(r.error))
    setMe(r.data.user)
    toast.success(t('auth.welcome', { name: r.data.user.name }))
    nav('/quizzes', { replace: true })
  }
  return (
    <Card title={t('auth.verifyTitle')} icon={<PartyPopper className="size-14" />}>
      <p className="text-lg">{t('auth.verifyText')}</p>
      {error ? (
        <>
          <p role="alert" className="rounded-lg border-2 border-ink bg-coral/25 px-3 py-2 font-bold">
            {error}
          </p>
          <Button asChild variant="secondary">
            <Link to="/login">{t('auth.backLogin')}</Link>
          </Button>
        </>
      ) : (
        <Button size="lg" onClick={go} disabled={busy}>
          {busy && <Loader2 className="animate-spin" />} {t('auth.verify')}
        </Button>
      )}
    </Card>
  )
}

export function Forgot() {
  const { t, err } = useI18n()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  return (
    <Card title={t('auth.forgotTitle')} icon={<KeyRound className="size-14" />}>
      {sent ? (
        <p role="status" className="text-lg">
          {t('auth.forgotSent', { email })}
        </p>
      ) : (
        <form
          className="flex flex-col gap-4"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            const r = await api('POST', '/api/auth/forgot', { email })
            setBusy(false)
            if (r.error) toast.error(err(r.error))
            else setSent(true)
          }}
        >
          <p className="text-muted-ink">{t('auth.forgotText')}</p>
          <Field label={t('auth.email')}>{(a) => <Input {...a} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />}</Field>
          <Button type="submit" size="lg" disabled={busy || !email.trim()}>
            {busy && <Loader2 className="animate-spin" />} {t('auth.send')}
          </Button>
        </form>
      )}
      <Link to="/login" className="self-start font-bold underline underline-offset-4">
        {t('auth.backLogin')}
      </Link>
    </Card>
  )
}

export function Reset() {
  const { t, err } = useI18n()
  const [params] = useSearchParams()
  const nav = useNavigate()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<{ field?: boolean; msg: string } | null>(null)
  const [busy, setBusy] = useState(false)
  return (
    <Card title={t('auth.resetTitle')} icon={<KeyRound className="size-14" />}>
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          const r = await api<{ user: Me }>('POST', '/api/auth/reset', { token: params.get('token'), password })
          setBusy(false)
          if (r.error) return setError({ field: r.error === 'badPassword', msg: err(r.error) })
          setMe(r.data.user)
          toast.success(t('auth.changed'))
          nav('/quizzes', { replace: true })
        }}
      >
        <Field label={t('auth.newPassword')} hint={t('auth.passwordHint')} error={error?.field ? error.msg : undefined}>
          {(a) => <PasswordInput {...a} value={password} onChange={(e) => (setPassword(e.target.value), setError(null))} autoComplete="new-password" maxLength={200} />}
        </Field>
        {error && !error.field && (
          <p role="alert" className="rounded-lg border-2 border-ink bg-coral/25 px-3 py-2 font-bold">
            {error.msg} <Link to="/forgot" className="underline underline-offset-4">{t('auth.forgot')}</Link>
          </p>
        )}
        <Button type="submit" size="lg" disabled={busy}>
          {busy && <Loader2 className="animate-spin" />} {t('auth.save')}
        </Button>
      </form>
    </Card>
  )
}
