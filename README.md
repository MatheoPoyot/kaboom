# Kaboom!

Le quiz en direct gratuit : l'animateur projette les questions sur le grand écran, les joueurs répondent sur leur téléphone avec un code à 6 chiffres, un QR code ou un lien. Pour les classes, les soirées et les formations, jusqu'à une centaine de joueurs par partie.

Style « Pop Néo-brutal » (voir [design-system/kaboom/MASTER.md](design-system/kaboom/MASTER.md)), en français et en anglais.

## Ce qui marche

### Lot 5 : bibliothèque et modération
- **Partage** dans l'éditeur : privé, par lien (non listé) ou public, avec une matière et un niveau. Seuls les quiz complets apparaissent dans la bibliothèque.
- **Bibliothèque** (`/library`) : recherche sans accents ni majuscules, filtres matière / niveau / langue, tri « Populaires » (parties jouées + « j'aime ») ou « Récents ». Tout le monde peut lancer un quiz partagé, même sans compte.
- **Aperçu** (`/q/…`) : les questions, jamais les réponses (un élève ne peut pas tricher). « J'aime » et « Copier dans mes quiz » pour les animateurs connectés.
- **Signalement** sans compte (5 par heure et par adresse) : 3 adresses différentes masquent le quiz en attendant un modérateur.
- **Modération** (`/admin`) : quiz signalés ou masqués, masquer / remettre en ligne, ignorer les signalements, bannir l'auteur (plus de connexion, ses quiz partagés disparaissent). Donner le rôle : `DATABASE_URL=… npm run admin -- adresse@exemple.fr` (`--remove` pour le retirer).

### Lot 4 : équipes, télécommande, réactions
- **Équipes** (2 à 6, noms rigolos) : réparties au hasard et équilibrées (bouton « Mélanger »), ou choisies par les joueurs sur leur téléphone. Ceux qui n'ont pas choisi et les retardataires vont dans la plus petite équipe. L'animateur clique sur un joueur pour le changer d'équipe ou l'exclure. Score d'équipe = moyenne de ses membres (équitable si les tailles diffèrent), classement et podium des équipes.
- **Télécommande** : un QR à usage unique (2 minutes) ouvre `/remote/…` sur le téléphone de l'animateur : suivant/passer, pause, verrouiller, exclure, terminer. Le grand écran affiche les télécommandes connectées et peut les déconnecter (le jeton de l'animateur change).
- **Réactions** : 6 emojis envoyés depuis les téléphones flottent sur le grand écran (pas pendant les questions, une par seconde et par joueur au plus).

### Lot 3 : tous les types de questions
- **Réponse tapée** : jusqu'à 5 orthographes acceptées. Majuscules, accents, ponctuation, « le/la/the » et une faute de frappe (mots de 5 lettres et plus, jamais dans un nombre) ne comptent pas. Le grand écran montre la bonne réponse et les autres réponses les plus fréquentes (filtrées).
- **Curseur / estimation** : un nombre entier entre un minimum et un maximum, avec une marge. Dans la marge, de 100 % des points (pile) à 50 % (au bord). Le grand écran place chaque estimation sur une ligne.
- **Remettre dans l'ordre** : 3 à 6 éléments, mélangés pour tous (jamais déjà dans le bon ordre), à échanger en les touchant deux par deux ou avec les flèches. Des points pour chaque élément bien placé, la série seulement pour un ordre parfait.
- **Sondage** et **nuage de mots** : pas de bonne réponse ni de points, la série n'est pas cassée. Le nuage regroupe les mêmes mots et écarte les gros mots.
- **Éditeur** : 7 types au choix, changer de type garde le texte et les réponses quand elles ont du sens.
- **Import** : colonne « Type » facultative, le modèle montre un exemple de chaque type.
- **Démo « Tous les types de questions »** en français et en anglais.

### Lot 2 : comptes et éditeur
- **Comptes animateurs** : inscription avec lien d'activation par e-mail, connexion, mot de passe oublié, changement de mot de passe (les autres appareils sont déconnectés), suppression du compte et de ses quiz. Les joueurs n'ont jamais de compte.
- **Sécurité** (reprise de Seconde Classe) : argon2id, sessions dont seule l'empreinte est gardée, liens à usage unique, même réponse que l'adresse soit inscrite ou non, essais limités, requêtes d'autres sites refusées (API et sockets).
- **Mes quiz** : créer, modifier, dupliquer, supprimer, lancer.
- **Éditeur** : il ressemble au grand écran, enregistre tout seul, signale ce qui manque avant de pouvoir lancer (question vide, pas de bonne réponse…). QCM de 2 à 4 réponses ou Vrai/Faux, temps de 5 à 120 s, points ×0/×1/×2, questions déplaçables au bouton.
- **Import** : coller des lignes depuis Excel ou Google Sheets, ou un fichier CSV, avec un modèle à télécharger et les erreurs ligne par ligne.
- **Parties sauvegardées** : une partie en cours survit à un redémarrage du serveur, puis elle est effacée à la fin.

### Lot 1 : première partie jouable

- **Grand écran** : lobby avec code, QR code et avatars qui arrivent, question avec 3 s de lecture puis chrono, révélation (histogramme des réponses), classement animé, podium 3e → 2e → 1er avec roulement de tambour et confettis.
- **Animateur** : pause, passer une question, verrouiller le lobby, exclure un joueur, rejouer avec les mêmes joueurs, terminer. Raccourcis clavier : `Espace` suivant, `P` pause, `M` son, `F` plein écran, `L` verrouiller (une télécommande de présentation marche aussi).
- **Joueurs** : pseudo (bouton « au hasard », filtre anti-gros mots), avatar personnalisable, réponses avec symbole + texte, résultat, série en cours, rang et écart avec le joueur devant.
- **Questions** : QCM (une ou plusieurs bonnes réponses) et Vrai/Faux, points ×0, ×1 ou ×2 (autres types au lot 3). Chaque question peut avoir une image, et chaque réponse d'un QCM aussi (avec ou sans texte).
- **Score** : de 500 à 1000 points selon la vitesse, +100 par bonne réponse d'affilée (jusqu'à +500).
- **Robuste** : un joueur qui perd le réseau retrouve sa place et ses points, les retardataires entrent à 0 point, la question se ferme d'elle-même quand tout le monde a répondu.
- **Son** : bruitages et musiques originales générés par le navigateur (aucun fichier audio), sur le grand écran seulement.
- 3 quiz de démo en français et en anglais : on joue sans compte.

Rien n'est gardé après une partie. Les bonnes réponses n'arrivent jamais dans un navigateur avant d'être révélées.

## Stack

Node 24 exécute le TypeScript directement (pas de build serveur) : Express 5 + Socket.IO. Client : React 19, Vite, Tailwind v4, shadcn/ui (Radix), polices Fredoka et Nunito hébergées avec l'app.

```
src/shared/   score, types, pseudos (filtre + générateur), quiz (nettoyage, problèmes), import CSV, démos
src/server/   game.ts = moteur de partie pur, index.ts = salles temps réel, auth.ts, quizzes.ts, mail.ts, snapshots.ts
migrations/   schéma PostgreSQL (fichiers numérotés, joués dans l'ordre)
src/client/   écrans (accueil, choix du quiz, grand écran, joueur), sons, traductions FR/EN
test/         node --test
scripts/      test de charge
```

## Développement

```bash
npm install
```

Une base PostgreSQL et un faux serveur d'e-mails (Mailpit) pour le développement, avec Docker :

```bash
docker run -d --name kaboom-pg -e POSTGRES_PASSWORD=dev -e POSTGRES_DB=kaboom -p 127.0.0.1:5433:5432 postgres:17-alpine
```

```bash
docker run -d --name kaboom-mail -p 127.0.0.1:1225:1025 -p 127.0.0.1:8225:8025 axllent/mailpit
```

Puis :

```bash
DATABASE_URL=postgres://postgres:dev@localhost:5433/kaboom SMTP_URL=smtp://127.0.0.1:1225 npm run dev
```

Le serveur écoute sur le port 3100, Vite sur http://localhost:5173, et les e-mails envoyés arrivent dans Mailpit sur http://localhost:8225. Les migrations se jouent toutes seules en développement. Sans `DATABASE_URL`, seuls les quiz de démo marchent (pas de comptes) ; sans `SMTP_URL`, les liens des e-mails s'affichent dans la console. Pour jouer sur ton PC : le grand écran dans une fenêtre, chaque joueur dans une fenêtre de navigation privée. Depuis un téléphone sur le même Wi-Fi : http://IP-DU-PC:5173.

Tests, types et build (les tests des comptes ont besoin d'une base vide, qu'ils effacent à chaque fois) :

```bash
docker exec kaboom-pg psql -U postgres -c "CREATE DATABASE kaboom_test"
```

```bash
TEST_DATABASE_URL=postgres://postgres:dev@localhost:5433/kaboom_test npm test
```

```bash
npm run typecheck
```

```bash
npm run build
```

Test de charge (100 joueurs simulés, serveur lancé avec `npm run build && npm start`) :

```bash
npm run load
```

## Mise en ligne

Tout est dans [deploy/README.md](deploy/README.md) : DNS, base et rôles PostgreSQL, secrets, premier envoi, Nginx + HTTPS, e-mails (Postfix + DKIM), rôle de modérateur. Ensuite, chaque mise à jour se fait depuis le PC :

```bash
deploy/deploy.sh
```

Le script teste et compile sur le PC (le VPS n'a qu'1 Go de RAM), envoie les fichiers, installe les dépendances de production, joue les migrations avec le rôle propriétaire et redémarre l'app avec PM2 sans perdre les parties en cours.

## Feuille de route

1. Première partie jouable
2. Comptes animateurs et éditeur de quiz, import CSV
3. Réponse tapée, curseur, remettre dans l'ordre, sondage, nuage de mots
4. Équipes, télécommande sur téléphone, réactions emoji
5. Bibliothèque publique et modération
6. Mise en ligne sur kaboom.matheopoyot.fr (fichiers prêts, voir ci-dessus)
