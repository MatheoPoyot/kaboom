export type Lang = 'fr' | 'en'

/** ×0 (question for fun), ×1, or ×2 (double points). */
export type Mult = 0 | 1 | 2

/** `image`: id of an uploaded picture; the text may then be empty. */
export type ChoiceAnswer = { text: string; correct: boolean; image?: string }
/** QCM: 2 to 4 answers, one or several correct. */
export type ChoiceQ = { type: 'choice'; text: string; time: number; points: Mult; answers: ChoiceAnswer[] }
/** Vrai/Faux: answer index 0 = true, 1 = false. */
export type TrueFalseQ = { type: 'tf'; text: string; time: number; points: Mult; correct: boolean }
/** Réponse tapée: 1 to 5 accepted spellings (case, accents, articles and one typo do not count). */
export type TypeQ = { type: 'type'; text: string; time: number; points: Mult; accepted: string[] }
/** Curseur: guess a whole number between min and max; within ±tolerance scores (closer = more). */
export type SliderQ = { type: 'slider'; text: string; time: number; points: Mult; min: number; max: number; answer: number; tolerance: number; unit: string }
/** Remettre dans l'ordre: 3 to 6 items, written in the right order (players get them shuffled). */
export type OrderQ = { type: 'order'; text: string; time: number; points: Mult; items: string[] }
/** Sondage: 2 to 4 options, no right answer, no points. */
export type PollQ = { type: 'poll'; text: string; time: number; points: 0; options: string[] }
/** Nuage de mots: each player sends a word, the most frequent ones grow. No points. */
export type CloudQ = { type: 'cloud'; text: string; time: number; points: 0 }
/** `image`: id of an uploaded picture, shown with the text of the question. */
export type Question = (ChoiceQ | TrueFalseQ | TypeQ | SliderQ | OrderQ | PollQ | CloudQ) & { image?: string }
export type QuestionType = Question['type']

/** What a phone sends: indexes (choice, true/false, poll, order), a number (slider) or a text (typed, cloud). */
export type Answer = number[] | number | string

export type Quiz = { id: string; title: string; description: string; lang: Lang; questions: Question[] }

/** Generated character: indexes into the parts drawn by the client (see AVATAR_PARTS). */
export type Avatar = { body: number; color: number; eyes: number; mouth: number; hat: number }

export type Phase = 'lobby' | 'question' | 'reveal' | 'board' | 'podium'

/** `team`: index of the player's team in team mode (undefined: no team yet, or solo game). */
export type PublicPlayer = { id: string; name: string; avatar: Avatar; score: number; connected: boolean; team?: number }

/** Team mode: `count` teams, filled at random (balanced) or picked by the players. `offset` varies the funny names. */
export type Teams = { mode: 'random' | 'choose'; count: number; offset: number }
/** A team's score is the average of its members' scores: fair between teams of different sizes. */
export type TeamRank = { id: number; size: number; score: number; prevScore: number; rank: number; prevRank?: number }
export const TEAM_LIMITS = { min: 2, max: 6 } as const

/** Reactions players send to the big screen (content, not interface icons). */
export const REACTIONS = ['👏', '😂', '😮', '😍', '🔥', '🎉'] as const

/** What everybody may see of the current question: never which answers are correct. */
export type QuestionView = {
  index: number
  total: number
  type: Question['type']
  text: string
  /** picture id */
  image?: string
  time: number
  points: Mult
  /** choice answers, poll options, or order items in the shuffled order everybody sees; empty otherwise */
  answers: string[]
  /** picture ids, same order as `answers`; only when at least one answer has a picture */
  images?: (string | undefined)[]
  /** slider only */
  min?: number
  max?: number
  unit?: string
  /** several answers must be ticked, then validated */
  multi: boolean
  /** server timestamps (ms): answers are accepted between opensAt and endsAt */
  opensAt: number
  endsAt: number
  /** set while the game is paused: ms that were left on the clock */
  pausedLeft?: number
}

export type Ranked = PublicPlayer & { rank: number; prevRank?: number; prevScore?: number }

export type HostView = {
  role: 'host'
  pin: string
  phase: Phase
  quizTitle: string
  total: number
  locked: boolean
  players: PublicPlayer[]
  question?: QuestionView
  answered: number
  /** reveal phase */
  reveal?: Reveal
  /** board and podium phases */
  ranking?: Ranked[]
  teams: Teams | null
  /** board and podium phases, team mode */
  teamRanking?: TeamRank[]
  /** phones currently connected as remote controls */
  remotes: number
  now: number
}

/** The answer, shown at the reveal. The host's version also carries what the room answered. */
export type Solution =
  | { kind: 'choice'; correct: number[] } // choice, true/false, poll (no correct answer)
  | { kind: 'type'; accepted: string }
  | { kind: 'slider'; answer: number; tolerance: number; unit: string }
  | { kind: 'order'; items: string[] }
  | { kind: 'cloud' }

export type Reveal =
  | { kind: 'choice'; correct: number[]; counts: number[] }
  | { kind: 'type'; accepted: string; right: number; answered: number; others: { text: string; count: number }[] }
  | { kind: 'slider'; answer: number; tolerance: number; unit: string; min: number; max: number; guesses: number[] }
  | { kind: 'order'; items: string[]; perfect: number; answered: number }
  | { kind: 'cloud'; words: { text: string; count: number }[] }

/** `graded` is false for polls and word clouds. `right`/`of`: well-placed items of an order question. */
export type PlayerResult = { correct: boolean; answered: boolean; points: number; streak: number; graded: boolean; right?: number; of?: number }

export type PlayerView = {
  role: 'player'
  pin: string
  phase: Phase
  me: Ranked & { streak: number }
  players: number
  question?: QuestionView
  myAnswer?: Answer
  /** reveal phase */
  solution?: Solution
  result?: PlayerResult
  /** the player just ahead, from the board phase on */
  ahead?: { name: string; gap: number }
  teams: Teams | null
  /** board and podium phases, team mode: how my team is doing */
  myTeam?: TeamRank & { of: number }
  now: number
}

export const LIMITS = { name: 16, players: 150, timeMin: 5, timeMax: 120 } as const
export const AVATAR_PARTS = { body: 6, color: 10, eyes: 6, mouth: 6, hat: 7 } as const
