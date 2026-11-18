# Kaboom : design system « Pop Néo-brutal »

> Source de vérité du style. Si `design-system/kaboom/pages/<page>.md` existe, ses règles priment pour cette page.
> Généré avec UI/UX Pro Max (catégorie « Trivia & Quiz Game », style Neubrutalism / Vibrant & Block-based, motion 7/10), puis adapté aux choix de l'utilisateur (2026-11-18).

## Principes
- **Affiche de jeu** : aplats saturés, contours noirs épais, ombres dures décalées, aucun dégradé ni flou.
- **Lisible au vidéoprojecteur** : texte foncé sur couleurs vives (contraste ≥ 5.6:1 partout), questions ≥ 48 px sur le grand écran.
- **Fun mais jamais confus** : une action principale par écran, retour immédiat à chaque toucher, couleur jamais seule porteuse de sens (symbole + position + texte).

## Couleurs (tokens CSS dans `src/client/index.css`)

| Rôle | Hex | Contraste avec l'encre |
|---|---|---|
| `--bg` fond crème | `#FFF6E5` | 15.9 |
| `--ink` texte, contours, ombres | `#1A1A2E` | — |
| `--card` | `#FFFFFF` | 17.1 |
| `--muted-ink` texte secondaire | `#5B5870` | 6.4 sur crème |
| `--yellow` action principale | `#FFD23F` | 11.8 |
| `--coral` | `#FF6B6B` | 6.2 |
| `--turquoise` | `#3DD6C6` | 9.5 |
| `--violet` | `#B69CFF` | 7.5 |
| `--good` bonne réponse | `#4ADE80` | 9.8 |
| `--bad` mauvaise réponse | `#FF5C5C` | 5.6 |

### Réponses (identité propre à Kaboom)
| # | Symbole | Couleur | Icône lucide |
|---|---|---|---|
| 0 | ★ étoile | corail | `Star` |
| 1 | ♥ cœur | jaune | `Heart` |
| 2 | ⚡ éclair | turquoise | `Zap` |
| 3 | ☾ lune | violet | `Moon` |
Vrai/Faux : `Check` sur vert / `X` sur corail.

## Typographie (auto-hébergée via @fontsource, pas de Google Fonts)
- **Titres, chiffres, boutons** : Fredoka 600/700, à chasse un peu resserrée (`tracking-tight`).
- **Texte** : Nunito 400/700/800, base 16 px, interligne 1.5.
- Grand écran : question `clamp(2rem, 4.5vw, 4.5rem)`, réponses `clamp(1.25rem, 2.4vw, 2.5rem)`, PIN `clamp(3rem, 9vw, 8rem)`.

## Forme
- Contour `3px solid var(--ink)` (2 px sur les petits éléments).
- Ombre dure `4px 4px 0 var(--ink)` (`6px` pour les éléments héros) ; rayon `14px` (léger arrondi, plus amical que l'angle vif).
- Bouton pressé : `translate(4px, 4px)` + ombre `0 0` → il « s'enfonce » (80 ms). Survol : `translate(-1px,-1px)` + ombre `5px`.
- Focus : anneau `outline: 3px solid var(--ink); outline-offset: 3px` + fond inchangé, toujours visible.

## Mouvement
- Durées : 150 ms (micro), 250 ms (entrée), 400 ms (classement). Sortie plus rapide que l'entrée.
- Courbe rebond : `cubic-bezier(.34,1.56,.64,1)` (≈ back.out(1.4)) pour les entrées ; `ease-out` ailleurs.
- Entrées en cascade (avatars du lobby, réponses) : 60 ms d'écart.
- Classement : FLIP (Web Animations API), chiffres qui montent.
- `prefers-reduced-motion: reduce` → pas de rebond, pas de confettis, transitions en fondu court.

## Composants
- `Button` variantes : `primary` (jaune), `secondary` (blanc), `danger` (corail), `ghost` (sans ombre) ; tailles `md` (h-12), `lg` (h-14), `xl` (h-20, grand écran). Cible ≥ 44 px.
- `Card` : blanc, contour + ombre.
- `Input` : blanc, contour 3 px, h-14, texte 20 px pour le PIN (clavier numérique `inputmode="numeric"`).
- `AnswerTile` : couleur de la réponse + symbole dans une pastille blanche + texte ; états `idle / selected / correct / wrong / dimmed`.
- `Avatar` : SVG généré (corps, couleur, yeux, bouche, accessoire), contour encre.

## Accessibilité
- Cibles tactiles ≥ 44 px, 8 px d'écart minimum.
- `aria-live="polite"` pour le résultat d'une réponse, le rang, le compteur de réponses.
- Jamais d'information portée par la couleur seule : symbole + texte + position.
- Tous les raccourcis clavier du grand écran ont un bouton visible équivalent.
- Emojis uniquement pour les réactions des joueurs, jamais comme icônes d'interface (icônes = lucide SVG).

## À éviter
Dégradés, flous, glassmorphism, ombres douces, gris sur gris, texte blanc sur couleur vive, couleurs ou formes reprises de Kahoot (triangle/losange/rond/carré rouge-bleu-jaune-vert).
