import type { ReactNode } from 'react'
import { TopBar } from '@/components/TopBar'
import { useI18n } from '@/i18n'

// Éditeur, contact et hébergeur : un champ vide s'affiche surligné « à compléter ».
const PUBLISHER = 'Mathéo Poyot'
const CONTACT = 'matpoy2729@gmail.com'
const HOST = 'PulseHeberg SAS, 9 boulevard de Strasbourg, 83000 Toulon, France'

/** Highlighted until the owner fills it in. */
const Todo = ({ value, children }: { value: string; children: ReactNode }) => (value ? <>{value}</> : <mark className="rounded bg-yellow px-1 font-bold">{children}</mark>)

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="neo flex flex-col gap-3 bg-card p-5 leading-relaxed [&_li]:ml-5 [&_li]:list-disc">
    <h2 className="text-2xl font-bold">{title}</h2>
    {children}
  </section>
)

/** Legal notice and privacy policy: what the app actually keeps, and for how long. */
export function Legal() {
  const { lang } = useI18n()
  const fr = lang === 'fr'
  const contact = CONTACT ? <a href={`mailto:${CONTACT}`} className="font-bold underline underline-offset-4">{CONTACT}</a> : <Todo value={CONTACT}>{fr ? 'à compléter : adresse e-mail de contact' : 'to fill in: contact e-mail'}</Todo>
  return (
    <div className="min-h-dvh">
      <TopBar account />
      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 pt-4 pb-12">
        <h1 className="text-4xl font-bold">{fr ? 'Mentions légales et confidentialité' : 'Legal notice and privacy'}</h1>
        {fr ? (
          <>
            <Section title="Mentions légales">
              <p>
                Éditeur : <Todo value={PUBLISHER}>à compléter : nom et prénom</Todo>, à titre personnel. Contact : {contact}.
              </p>
              <p>
                Hébergement : <Todo value={HOST}>à compléter : raison sociale et adresse de l’hébergeur (voir ses mentions légales)</Todo>.
              </p>
              <p>Kaboom est un projet gratuit, sans publicité.</p>
            </Section>
            <Section title="Ce que Kaboom garde, et combien de temps">
              <ul className="flex flex-col gap-2">
                <li><strong>Joueurs</strong> : pas de compte. Le pseudo, l’avatar et les réponses ne servent que pendant la partie et sont effacés à sa fin (au plus tard 3 heures après la dernière activité).</li>
                <li><strong>Animateurs</strong> : adresse e-mail, prénom ou pseudo, mot de passe (haché, jamais lisible, même par nous), langue, et les quiz créés avec leurs images. Le prénom ou pseudo apparaît sur les quiz rendus publics. Tout est gardé tant que le compte existe ; « Mon compte » permet de tout supprimer immédiatement (sauf ce qu’un autre animateur a copié d’un quiz partagé dans les siens). Un compte jamais activé est effacé au bout de 30 jours.</li>
                <li><strong>Cookie</strong> : un seul, nécessaire pour rester connecté. Aucun traceur, aucune mesure d’audience, aucun script ni police chargé depuis un autre site.</li>
                <li><strong>Adresses IP</strong> : utilisées en mémoire, de quelques minutes à une heure, pour limiter les abus ; celle d’un signalement est gardée jusqu’à son traitement, puis effacée ; les journaux techniques du serveur sont conservés 14 jours.</li>
                <li><strong>Sauvegardes</strong> : une copie des comptes et des quiz est faite chaque nuit et effacée au bout d’environ deux semaines ; un compte supprimé en disparaît donc dans ce délai.</li>
                <li><strong>E-mails</strong> : seulement ceux du compte (activation, mot de passe), jamais de publicité.</li>
              </ul>
              <p>Ces données servent à fournir le service (comptes, parties) et à le protéger (sécurité, modération). Elles ne sont ni vendues ni partagées.</p>
            </Section>
            <Section title="Tes droits">
              <p>
                Tu peux demander l’accès, la correction, l’effacement ou une copie de tes données en écrivant à {contact}. Tu peux aussi saisir la CNIL (cnil.fr).
              </p>
            </Section>
          </>
        ) : (
          <>
            <Section title="Legal notice">
              <p>
                Publisher: <Todo value={PUBLISHER}>to fill in: full name</Todo>, as a private individual. Contact: {contact}.
              </p>
              <p>
                Hosting: <Todo value={HOST}>to fill in: the host’s company name and address (see its legal notice)</Todo>.
              </p>
              <p>Kaboom is a free project, without ads.</p>
            </Section>
            <Section title="What Kaboom keeps, and for how long">
              <ul className="flex flex-col gap-2">
                <li><strong>Players</strong>: no account. Nickname, avatar and answers only serve during the game and are erased when it ends (at the latest 3 hours after the last activity).</li>
                <li><strong>Hosts</strong>: e-mail address, first name or nickname, password (hashed, never readable, even by us), language, and the quizzes they create with their pictures. The name shows on quizzes made public. Everything is kept while the account exists; “My account” deletes it all at once (except what another host copied from a shared quiz into their own). An account never activated is erased after 30 days.</li>
                <li><strong>Cookie</strong>: just one, needed to stay logged in. No trackers, no analytics, no script or font loaded from another site.</li>
                <li><strong>IP addresses</strong>: used in memory, from a few minutes to an hour, to limit abuse; a report’s address is kept until it is handled, then erased; the web server’s technical logs are kept 14 days.</li>
                <li><strong>Backups</strong>: accounts and quizzes are copied every night, and each copy is erased after about two weeks; a deleted account is gone from them within that time.</li>
                <li><strong>E-mails</strong>: only account e-mails (activation, password), never advertising.</li>
              </ul>
              <p>This data serves to run the service (accounts, games) and protect it (security, moderation). It is never sold or shared.</p>
            </Section>
            <Section title="Your rights">
              <p>
                You can ask to access, correct, erase or get a copy of your data by writing to {contact}. You can also complain to the CNIL (cnil.fr).
              </p>
            </Section>
          </>
        )}
      </main>
    </div>
  )
}
