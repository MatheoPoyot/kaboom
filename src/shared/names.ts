import { AVATAR_PARTS, LIMITS, type Avatar, type Lang } from './types.ts'

/** Trimmed, single spaces, no control or invisible characters, at most LIMITS.name characters. */
export function cleanName(x: unknown): string {
  if (typeof x !== 'string') return ''
  const s = x.normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/gu, ' ').trim()
  return [...s].slice(0, LIMITS.name).join('').trim()
}

/** Lowercase, no accents, leetspeak undone, repeated letters collapsed: "F.u.u.c.k" and "fuck" compare equal. */
export function fold(s: string): string {
  const leet: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's', '!': 'i', '€': 'e' }
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[013457@$!€]/g, (c) => leet[c])
    .replace(/[^a-z\s]/g, ' ')
    .replace(/(.)\1+/g, '$1')
}

// Matched as whole words only: short words hide inside innocent ones ("con" in "Conan", "pute" in "dispute").
// Folding collapses double letters, so a word is left out when its folded form is innocent (boob → bob, retard in French).
const WORDS = `con cul bite pute pd fdp ntm nique niquer zizi chier merde viol pede tapette salaud batard abruti debile
  chatte negre nigga nigger sex sexy cock dick cunt shit tits porn rape fag twat cum anal penis nazi hitler`
// Matched anywhere, even glued to other letters: long enough never to appear by accident.
const PARTS = `connard conasse salope putain encul couille foutre branl petasse poufiasse bougnoul youpin
  violeur pedoph fuck bitch asshole bastard slut whore faggot wanker motherf pussy vagin`
const words = new Set(WORDS.split(/\s+/).map(fold))
const parts = PARTS.split(/\s+/).map(fold)

export function isRude(name: string): boolean {
  const f = fold(name)
  const glued = f.replace(/\s/g, '').replace(/(.)\1+/g, '$1')
  return f.split(/\s+/).some((w) => words.has(w)) || words.has(glued) || parts.some((p) => glued.includes(p))
}

const NAMES: Record<Lang, { a: string[]; n: string[]; nounFirst: boolean }> = {
  fr: {
    n: `Pingouin Brocoli Panda Raton Hibou Lama Yéti Cactus Biscuit Dragon Koala Hérisson Castor Narval Poulpe Radis Navet
      Bison Gecko Toucan Manchot Wapiti Mammouth Robot Zèbre Chou Morse Cornichon`.split(/\s+/),
    a: `Turbo Furtif Cosmique Joyeux Têtu Rapide Sauvage Royal Masqué Volant Rigolo Magique Timide Géant Mini Épique Malin
      Pressé Dansant Zen Ninja Pirate Funky Disco Grognon Moelleux`.split(/\s+/),
    nounFirst: true,
  },
  en: {
    n: `Penguin Broccoli Panda Raccoon Owl Llama Yeti Cactus Cookie Dragon Koala Hedgehog Beaver Narwhal Octopus Radish
      Bison Gecko Toucan Walrus Mammoth Robot Zebra Muffin Pickle Waffle`.split(/\s+/),
    a: `Turbo Sneaky Cosmic Jolly Stubborn Speedy Wild Royal Masked Flying Silly Magic Shy Giant Tiny Epic Clever Dancing
      Zen Ninja Pirate Funky Disco Grumpy Fluffy`.split(/\s+/),
    nounFirst: false,
  },
}

const pick = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)]

/** "Pingouin Turbo", "Sneaky Pickle": always fits in LIMITS.name. */
export function randomName(lang: Lang): string {
  const l = NAMES[lang]
  for (;;) {
    const [n, a] = [pick(l.n), pick(l.a)]
    const s = l.nounFirst ? `${n} ${a}` : `${a} ${n}`
    if ([...s].length <= LIMITS.name) return s
  }
}

const int = (n: number) => Math.floor(Math.random() * n)
export const randomAvatar = (): Avatar => ({
  body: int(AVATAR_PARTS.body),
  color: int(AVATAR_PARTS.color),
  eyes: int(AVATAR_PARTS.eyes),
  mouth: int(AVATAR_PARTS.mouth),
  hat: int(AVATAR_PARTS.hat),
})

/** An avatar sent by a client: every part must be an integer in range, otherwise a random one. */
export function cleanAvatar(x: unknown): Avatar {
  const o = (typeof x === 'object' && x ? x : {}) as Record<string, unknown>
  const ok = (Object.keys(AVATAR_PARTS) as (keyof Avatar)[]).every((k) => Number.isInteger(o[k]) && (o[k] as number) >= 0 && (o[k] as number) < AVATAR_PARTS[k])
  return ok ? { body: o.body, color: o.color, eyes: o.eyes, mouth: o.mouth, hat: o.hat } as Avatar : randomAvatar()
}
