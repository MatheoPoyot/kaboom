import type { ChoiceQ, CloudQ, Mult, OrderQ, PollQ, Quiz, SliderQ, TrueFalseQ, TypeQ } from './types.ts'

/** Answers prefixed with "*" are correct. */
const c = (text: string, time: number, answers: string[], points: Mult = 1): ChoiceQ => ({
  type: 'choice',
  text,
  time,
  points,
  answers: answers.map((a) => ({ text: a.replace(/^\*/, ''), correct: a.startsWith('*') })),
})
const tf = (text: string, correct: boolean, time = 15, points: Mult = 1): TrueFalseQ => ({ type: 'tf', text, time, points, correct })
const typed = (text: string, accepted: string[], time = 30): TypeQ => ({ type: 'type', text, time, points: 1, accepted })
const slider = (text: string, min: number, max: number, answer: number, tolerance: number, unit = '', time = 30): SliderQ => ({ type: 'slider', text, time, points: 1, min, max, answer, tolerance, unit })
const order = (text: string, items: string[], time = 30): OrderQ => ({ type: 'order', text, time, points: 1, items })
const poll = (text: string, options: string[], time = 20): PollQ => ({ type: 'poll', text, time, points: 0, options })
const cloud = (text: string, time = 30): CloudQ => ({ type: 'cloud', text, time, points: 0 })

/** Built-in quizzes: playable without an account. */
export const DEMOS: Quiz[] = [
  {
    id: 'general-fr',
    lang: 'fr',
    title: 'Culture G express',
    description: '8 questions pour chauffer la salle',
    questions: [
      c('Quelle est la capitale de l’Australie ?', 20, ['Sydney', '*Canberra', 'Melbourne', 'Perth']),
      tf('La Grande Muraille de Chine est visible à l’œil nu depuis la Lune.', false),
      c('Combien de côtés a un hexagone ?', 10, ['5', '*6', '7', '8']),
      c('Lesquels sont des mammifères ?', 30, ['*Dauphin', 'Requin', '*Chauve-souris', 'Manchot']),
      c('Qui a peint La Joconde ?', 20, ['Michel-Ange', 'Raphaël', '*Léonard de Vinci', 'Botticelli']),
      tf('Le cœur d’une crevette se trouve dans sa tête.', true),
      c('Quel est le plus long fleuve de France ?', 20, ['La Seine', 'Le Rhône', 'La Garonne', '*La Loire']),
      c('En quelle année l’Homme a-t-il marché sur la Lune pour la première fois ?', 20, ['1965', '*1969', '1972', '1959'], 2),
    ],
  },
  {
    id: 'general-en',
    lang: 'en',
    title: 'Quick general knowledge',
    description: '8 questions to warm up the room',
    questions: [
      c('What is the capital of Australia?', 20, ['Sydney', '*Canberra', 'Melbourne', 'Perth']),
      tf('The Great Wall of China is visible to the naked eye from the Moon.', false),
      c('How many sides does a hexagon have?', 10, ['5', '*6', '7', '8']),
      c('Which of these are mammals?', 30, ['*Dolphin', 'Shark', '*Bat', 'Penguin']),
      c('Who painted the Mona Lisa?', 20, ['Michelangelo', 'Raphael', '*Leonardo da Vinci', 'Botticelli']),
      tf('A shrimp’s heart is located in its head.', true),
      c('What is the longest river in France?', 20, ['The Seine', 'The Rhône', 'The Garonne', '*The Loire']),
      c('In what year did humans first walk on the Moon?', 20, ['1965', '*1969', '1972', '1959'], 2),
    ],
  },
  {
    id: 'science-fr',
    lang: 'fr',
    title: 'Sciences & espace',
    description: 'Planètes, atomes et corps humain',
    questions: [
      c('Quelle planète est surnommée « la planète rouge » ?', 15, ['Vénus', '*Mars', 'Jupiter', 'Saturne']),
      tf('Le Soleil est une étoile.', true, 10),
      c('Quel gaz les plantes absorbent-elles pour la photosynthèse ?', 20, ['Oxygène', 'Azote', '*Dioxyde de carbone', 'Hélium']),
      c('Quelle est la formule chimique de l’eau ?', 10, ['*H₂O', 'CO₂', 'O₂', 'NaCl']),
      c('Lesquelles sont des planètes gazeuses ?', 30, ['*Jupiter', 'Mars', '*Saturne', 'Mercure']),
      tf('La lumière du Soleil met environ 8 minutes pour arriver sur Terre.', true),
      c('Combien d’os compte le squelette d’un adulte ?', 20, ['106', '*206', '306', '406']),
      c('Quel est l’élément chimique le plus abondant dans l’Univers ?', 20, ['Hélium', 'Oxygène', '*Hydrogène', 'Carbone'], 2),
    ],
  },
  {
    id: 'science-en',
    lang: 'en',
    title: 'Science & space',
    description: 'Planets, atoms and the human body',
    questions: [
      c('Which planet is nicknamed “the Red Planet”?', 15, ['Venus', '*Mars', 'Jupiter', 'Saturn']),
      tf('The Sun is a star.', true, 10),
      c('Which gas do plants take in for photosynthesis?', 20, ['Oxygen', 'Nitrogen', '*Carbon dioxide', 'Helium']),
      c('What is the chemical formula of water?', 10, ['*H₂O', 'CO₂', 'O₂', 'NaCl']),
      c('Which of these are gas giants?', 30, ['*Jupiter', 'Mars', '*Saturn', 'Mercury']),
      tf('Sunlight takes about 8 minutes to reach the Earth.', true),
      c('How many bones are in the adult human skeleton?', 20, ['106', '*206', '306', '406']),
      c('What is the most abundant chemical element in the Universe?', 20, ['Helium', 'Oxygen', '*Hydrogen', 'Carbon'], 2),
    ],
  },
  {
    id: 'animals-fr',
    lang: 'fr',
    title: 'Animaux étonnants',
    description: 'Parfait pour les plus jeunes',
    questions: [
      c('Quel est le plus grand animal du monde ?', 15, ['Éléphant d’Afrique', '*Baleine bleue', 'Girafe', 'Requin-baleine']),
      tf('Les pieuvres ont trois cœurs.', true),
      c('Combien de pattes a une araignée ?', 10, ['6', '*8', '10', '12']),
      c('Quel est l’animal terrestre le plus rapide ?', 15, ['Lion', '*Guépard', 'Antilope', 'Cheval']),
      tf('Le koala est un ours.', false),
      c('Lesquels pondent des œufs ?', 30, ['*Ornithorynque', 'Kangourou', '*Poule', '*Tortue']),
      c('De quelle couleur est la peau d’un ours polaire, sous ses poils ?', 20, ['Blanche', 'Rose', '*Noire', 'Grise']),
      tf('Les flamants roses sont roses dès leur naissance.', false, 15, 2),
    ],
  },
  {
    id: 'animals-en',
    lang: 'en',
    title: 'Amazing animals',
    description: 'Perfect for younger players',
    questions: [
      c('What is the largest animal in the world?', 15, ['African elephant', '*Blue whale', 'Giraffe', 'Whale shark']),
      tf('Octopuses have three hearts.', true),
      c('How many legs does a spider have?', 10, ['6', '*8', '10', '12']),
      c('What is the fastest land animal?', 15, ['Lion', '*Cheetah', 'Antelope', 'Horse']),
      tf('The koala is a bear.', false),
      c('Which of these lay eggs?', 30, ['*Platypus', 'Kangaroo', '*Chicken', '*Turtle']),
      c('What colour is a polar bear’s skin, under its fur?', 20, ['White', 'Pink', '*Black', 'Grey']),
      tf('Flamingos are pink from the day they hatch.', false, 15, 2),
    ],
  },
]

DEMOS.push(
  {
    id: 'tour-fr',
    lang: 'fr',
    title: 'Tous les types de questions',
    description: 'QCM, vrai/faux, réponse tapée, curseur, ordre, sondage et nuage de mots',
    questions: [
      poll('Pour commencer : ton dessert préféré ?', ['Glace', 'Crêpe', 'Tarte', 'Mousse au chocolat']),
      c('Quelle est la capitale de l’Australie ?', 20, ['Sydney', '*Canberra', 'Melbourne', 'Perth']),
      tf('Les pieuvres ont trois cœurs.', true),
      typed('Quelle est la capitale du Japon ?', ['Tokyo', 'Tokio']),
      slider('En quelle année la tour Eiffel a-t-elle été inaugurée ?', 1800, 2000, 1889, 10),
      order('Range ces planètes de la plus proche à la plus éloignée du Soleil.', ['Mercure', 'Vénus', 'Terre', 'Mars']),
      order('Du plus ancien au plus récent :', ['Révolution française', 'Première Guerre mondiale', 'Premiers pas sur la Lune', 'Invention du Web']),
      cloud('Un mot pour décrire ce quiz ?'),
    ],
  },
  {
    id: 'tour-en',
    lang: 'en',
    title: 'Every question type',
    description: 'Multiple choice, true/false, typed answer, slider, order, poll and word cloud',
    questions: [
      poll('To start: your favourite dessert?', ['Ice cream', 'Pancakes', 'Pie', 'Chocolate mousse']),
      c('What is the capital of Australia?', 20, ['Sydney', '*Canberra', 'Melbourne', 'Perth']),
      tf('Octopuses have three hearts.', true),
      typed('What is the capital of Japan?', ['Tokyo', 'Tokio']),
      slider('In what year was the Eiffel Tower inaugurated?', 1800, 2000, 1889, 10),
      order('Sort these planets from closest to farthest from the Sun.', ['Mercury', 'Venus', 'Earth', 'Mars']),
      order('From oldest to most recent:', ['French Revolution', 'First World War', 'First steps on the Moon', 'Invention of the Web']),
      cloud('One word to describe this quiz?'),
    ],
  },
)

export const findDemo = (id: unknown) => DEMOS.find((q) => q.id === id)
