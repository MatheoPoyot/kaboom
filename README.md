# Kaboom!

Le quiz en direct gratuit : l'animateur projette les questions sur le grand écran, les joueurs répondent sur leur téléphone avec un code à 6 chiffres, un QR code ou un lien. Pour les classes, les soirées et les formations, jusqu'à une centaine de joueurs par partie.

Style « Pop Néo-brutal » (voir [design-system/kaboom/MASTER.md](design-system/kaboom/MASTER.md)), en français et en anglais.

## Ce qui marche (lot 1)

- **Grand écran** : lobby avec code, QR code et avatars qui arrivent, question avec 3 s de lecture puis chrono, révélation (histogramme des réponses), classement animé, podium 3e → 2e → 1er avec roulement de tambour et confettis.
- **Animateur** : pause, passer une question, verrouiller le lobby, exclure un joueur, rejouer avec les mêmes joueurs, terminer. Raccourcis clavier : `Espace` suivant, `P` pause, `M` son, `F` plein écran, `L` verrouiller (une télécommande de présentation marche aussi).
- **Joueurs** : pseudo (bouton « au hasard », filtre anti-gros mots), avatar personnalisable, réponses avec symbole + texte, résultat, série en cours, rang et écart avec le joueur devant.
- **Questions** : QCM (une ou plusieurs bonnes réponses) et Vrai/Faux, points ×0, ×1 ou ×2.
- **Score** : de 500 à 1000 points selon la vitesse, +100 par bonne réponse d'affilée (jusqu'à +500).
- **Robuste** : un joueur qui perd le réseau retrouve sa place et ses points, les retardataires entrent à 0 point, la question se ferme d'elle-même quand tout le monde a répondu.
- **Son** : bruitages et musiques originales générés par le navigateur (aucun fichier audio), sur le grand écran seulement.
- 3 quiz de démo en français et en anglais : on joue sans compte.

Rien n'est gardé après une partie. Les bonnes réponses n'arrivent jamais dans un navigateur avant d'être révélées.

## Stack

Node 24 exécute le TypeScript directement (pas de build serveur) : Express 5 + Socket.IO. Client : React 19, Vite, Tailwind v4, shadcn/ui (Radix), polices Fredoka et Nunito hébergées avec l'app.

```
src/shared/   score, types, pseudos (filtre + générateur), quiz de démo
src/server/   game.ts = moteur de partie pur (testé sans réseau), index.ts = salles temps réel
src/client/   écrans (accueil, choix du quiz, grand écran, joueur), sons, traductions FR/EN
test/         node --test
scripts/      test de charge
```

## Développement

```bash
npm install
```

```bash
npm run dev
```

Le serveur écoute sur le port 3100, Vite sur http://localhost:5173. Pour jouer sur ton PC : le grand écran dans une fenêtre, chaque joueur dans une fenêtre de navigation privée. Depuis un téléphone sur le même Wi-Fi : http://IP-DU-PC:5173.

Tests, types et build :

```bash
npm test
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

## Feuille de route

1. Première partie jouable (ce lot)
2. Comptes animateurs (e-mail + mot de passe) et éditeur de quiz, import CSV
3. Réponse tapée, curseur, remettre dans l'ordre, sondage, nuage de mots
4. Équipes, télécommande sur téléphone, réactions emoji
5. Bibliothèque publique et modération
6. Mise en ligne sur kaboom.matheopoyot.fr
