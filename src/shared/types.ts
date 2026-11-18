export type Lang = 'fr' | 'en'

/** ×0 (question for fun), ×1, or ×2 (double points). */
export type Mult = 0 | 1 | 2

/** QCM: 2 to 4 answers, one or several correct. */
export type ChoiceQ = { type: 'choice'; text: string; time: number; points: Mult; answers: { text: string; correct: boolean }[] }
/** Vrai/Faux: answer index 0 = true, 1 = false. */
export type TrueFalseQ = { type: 'tf'; text: string; time: number; points: Mult; correct: boolean }
export type Question = ChoiceQ | TrueFalseQ

export type Quiz = { id: string; title: string; description: string; lang: Lang; questions: Question[] }

/** Generated character: indexes into the parts drawn by the client (see AVATAR_PARTS). */
export type Avatar = { body: number; color: number; eyes: number; mouth: number; hat: number }

export type Phase = 'lobby' | 'question' | 'reveal' | 'board' | 'podium'

export type PublicPlayer = { id: string; name: string; avatar: Avatar; score: number; connected: boolean }

/** What everybody may see of the current question: never which answers are correct. */
export type QuestionView = {
  index: number
  total: number
  type: Question['type']
  text: string
  time: number
  points: Mult
  /** choice texts; empty for true/false */
  answers: string[]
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
  /** reveal phase: correct answer indexes and how many players picked each answer */
  reveal?: { correct: number[]; counts: number[] }
  /** board and podium phases */
  ranking?: Ranked[]
  now: number
}

export type PlayerResult = { correct: boolean; answered: boolean; points: number; streak: number }

export type PlayerView = {
  role: 'player'
  pin: string
  phase: Phase
  me: Ranked & { streak: number }
  players: number
  question?: QuestionView
  myAnswer?: number[]
  /** reveal phase */
  correct?: number[]
  result?: PlayerResult
  /** the player just ahead, from the board phase on */
  ahead?: { name: string; gap: number }
  now: number
}

export const LIMITS = { name: 16, players: 150, timeMin: 5, timeMax: 120 } as const
export const AVATAR_PARTS = { body: 6, color: 10, eyes: 6, mouth: 6, hat: 7 } as const
