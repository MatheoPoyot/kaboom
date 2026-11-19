// E-mails. In production, handed to the VPS's Postfix (SMTP_URL=smtp://127.0.0.1:25?ignoreTLS=true), which signs (DKIM) and delivers.
// Without SMTP_URL (development, tests): kept in memory in `sent` and summed up in the console. Locally, Mailpit:
// SMTP_URL=smtp://127.0.0.1:1225 (inbox at http://localhost:8225).
import nodemailer from 'nodemailer'
import type { Lang } from '../shared/types.ts'

export const SITE_URL = (process.env.SITE_URL ?? `http://localhost:${process.env.PORT ?? 3100}`).replace(/\/+$/, '')
// The example domain of deploy/, left as is, would send activation and password links to somebody else's site.
if (process.env.SMTP_URL && SITE_URL.includes('example')) throw new Error('SITE_URL : mettez l’adresse du site.')
const FROM = process.env.MAIL_FROM ?? 'Kaboom <ne-pas-repondre@localhost>'
const transport = nodemailer.createTransport(process.env.SMTP_URL || { jsonTransport: true })
export const sent: { to: string; subject: string; text: string; html: string }[] = []

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ESC[c])

type Mail = { subject: string; title: string; lines: string[]; button?: { text: string; link: string }; end?: string[] }

const FOOT: Record<Lang, { fallback: string; tagline: string }> = {
  fr: { fallback: 'Si le bouton ne marche pas, copie ce lien dans ton navigateur :', tagline: 'Kaboom! Le quiz en direct gratuit.' },
  en: { fallback: 'If the button does not work, paste this link in your browser:', tagline: 'Kaboom! The free live quiz.' },
}

/** Text + simple HTML in Kaboom's colours (inline styles, as mail clients require). Everything passed here is escaped. */
function render(m: Mail, lang: Lang) {
  const f = FOOT[lang]
  const p = (t: string, style = '') => `<p style="margin:0 0 14px;font-size:16px;line-height:1.5;${style}">${esc(t)}</p>`
  const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;padding:0;background:#fff6e5;color:#1a1a2e;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff6e5"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:3px solid #1a1a2e;border-radius:14px"><tr><td style="padding:28px">
<p style="margin:0 0 18px;font-size:24px;font-weight:bold">Kaboom<span style="color:#ff6b6b">!</span></p>
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3">${esc(m.title)}</h1>
${m.lines.map((t) => p(t)).join('\n')}
${m.button ? `<p style="margin:24px 0 8px"><a href="${esc(m.button.link)}" style="display:inline-block;background:#ffd23f;color:#1a1a2e;text-decoration:none;font-weight:bold;font-size:17px;padding:13px 24px;border:3px solid #1a1a2e;border-radius:14px">${esc(m.button.text)}</a></p>
<p style="margin:0 0 14px;font-size:13px;color:#5b5870">${esc(f.fallback)} ${esc(m.button.link)}</p>` : ''}
${(m.end ?? []).map((t) => p(t, 'color:#5b5870;font-size:14px')).join('\n')}
</td></tr></table>
<p style="margin:16px 0 0;font-size:12px;color:#5b5870">${esc(f.tagline)}</p>
</td></tr></table></body></html>`
  const text = [m.title, '', ...m.lines.flatMap((t) => [t, '']), ...(m.button ? [`${m.button.text} : ${m.button.link}`, ''] : []), ...(m.end ?? []).flatMap((t) => [t, '']), '--', f.tagline].join('\n')
  return { html, text }
}

async function send(to: string, m: Mail, lang: Lang) {
  const { html, text } = render(m, lang)
  if (!process.env.SMTP_URL) {
    sent.push({ to, subject: m.subject, text, html })
    if (sent.length > 100) sent.shift()
    if (process.env.NODE_ENV !== 'test') console.log(`[mail] → ${to} : ${m.subject}${m.button ? `\n        ${m.button.link}` : ''}`)
    return
  }
  // A mail that cannot leave must not break the page: the answer is the same anyway, the error is logged.
  await transport.sendMail({ from: FROM, to, subject: m.subject, text, html }).catch((e) => console.error('[mail]', e.message))
}

const T = {
  fr: {
    verify: (name: string, link: string): Mail => ({
      subject: 'Active ton compte Kaboom',
      title: `Bienvenue ${name} !`,
      lines: ['Il ne reste qu’une étape : ouvre ce lien pour activer ton compte et créer tes quiz. Il est valable 48 heures.'],
      button: { text: 'Activer mon compte', link },
      end: ['Tu n’as pas créé de compte ? Ignore cet e-mail : sans clic, aucun compte n’est activé.'],
    }),
    known: (name: string): Mail => ({
      subject: 'Ton adresse est déjà inscrite sur Kaboom',
      title: `Bonjour ${name},`,
      lines: ['Quelqu’un, peut-être toi, a voulu créer un compte Kaboom avec cette adresse. Elle en a déjà un : aucun nouveau compte n’a été créé.'],
      button: { text: 'Me connecter', link: `${SITE_URL}/login` },
      end: [`Mot de passe oublié ? Choisis-en un nouveau : ${SITE_URL}/forgot`, 'Ce n’était pas toi ? Tu peux ignorer cet e-mail.'],
    }),
    reset: (name: string, link: string): Mail => ({
      subject: 'Choisir un nouveau mot de passe',
      title: `Bonjour ${name},`,
      lines: ['Tu as demandé à choisir un nouveau mot de passe pour Kaboom. Ce lien est valable une heure.'],
      button: { text: 'Choisir un nouveau mot de passe', link },
      end: ['Tu n’as rien demandé ? Ignore cet e-mail : ton mot de passe ne change pas.'],
    }),
    changed: (name: string): Mail => ({
      subject: 'Ton mot de passe a été changé',
      title: `Bonjour ${name},`,
      lines: ['Le mot de passe de ton compte Kaboom vient d’être changé, et tes autres appareils ont été déconnectés.'],
      end: [`Ce n’était pas toi ? Choisis tout de suite un nouveau mot de passe : ${SITE_URL}/forgot`],
    }),
  },
  en: {
    verify: (name: string, link: string): Mail => ({
      subject: 'Activate your Kaboom account',
      title: `Welcome ${name}!`,
      lines: ['One last step: open this link to activate your account and create your quizzes. It is valid for 48 hours.'],
      button: { text: 'Activate my account', link },
      end: ['You did not sign up? Ignore this e-mail: without a click, no account is activated.'],
    }),
    known: (name: string): Mail => ({
      subject: 'Your address already has a Kaboom account',
      title: `Hello ${name},`,
      lines: ['Someone, maybe you, tried to create a Kaboom account with this address. It already has one: no new account was created.'],
      button: { text: 'Log in', link: `${SITE_URL}/login` },
      end: [`Forgot your password? Choose a new one: ${SITE_URL}/forgot`, 'Not you? You can ignore this e-mail.'],
    }),
    reset: (name: string, link: string): Mail => ({
      subject: 'Choose a new password',
      title: `Hello ${name},`,
      lines: ['You asked to choose a new Kaboom password. This link is valid for one hour.'],
      button: { text: 'Choose a new password', link },
      end: ['You did not ask for anything? Ignore this e-mail: your password does not change.'],
    }),
    changed: (name: string): Mail => ({
      subject: 'Your password was changed',
      title: `Hello ${name},`,
      lines: ['The password of your Kaboom account was just changed, and your other devices were logged out.'],
      end: [`Not you? Choose a new password right away: ${SITE_URL}/forgot`],
    }),
  },
}

export const mail = {
  verify: (to: string, lang: Lang, name: string, token: string) => send(to, T[lang].verify(name, `${SITE_URL}/verify?token=${token}`), lang),
  known: (to: string, lang: Lang, name: string) => send(to, T[lang].known(name), lang),
  reset: (to: string, lang: Lang, name: string, token: string) => send(to, T[lang].reset(name, `${SITE_URL}/reset?token=${token}`), lang),
  changed: (to: string, lang: Lang, name: string) => send(to, T[lang].changed(name), lang),
}
