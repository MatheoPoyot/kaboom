import { useCallback, useSyncExternalStore } from 'react'
import type { Lang } from '@shared/types.ts'
import { load, store } from '@/lib/store'
import { en } from './en'
import { fr, type Dict } from './fr'

const DICTS: Record<Lang, Dict> = { fr, en }
const KEY = 'kaboom:lang'

let lang: Lang = load<Lang>(KEY, typeof navigator !== 'undefined' && !navigator.language?.toLowerCase().startsWith('fr') ? 'en' : 'fr')
const subs = new Set<() => void>()
if (typeof document !== 'undefined') document.documentElement.lang = lang

export function setLang(l: Lang) {
  lang = l
  store(KEY, l)
  document.documentElement.lang = l
  subs.forEach((f) => f())
}
export const getLang = () => lang
export const useLang = () =>
  useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => lang,
  )

type Vars = Record<string, string | number>
const get = (d: unknown, path: string) => path.split('.').reduce<any>((o, k) => o?.[k], d)

/** French: 0 and 1 are singular; English: only 1. Uses `key_one` / `key_other` when they exist. */
export function translate(l: Lang, key: string, vars?: Vars): string {
  let k = key
  if (typeof vars?.n === 'number') {
    const one = l === 'fr' ? vars.n <= 1 : vars.n === 1
    if (get(DICTS[l], `${key}_${one ? 'one' : 'other'}`) !== undefined) k = `${key}_${one ? 'one' : 'other'}`
  }
  const v = get(DICTS[l], k)
  return typeof v === 'string' ? v.replace(/\{(\w+)\}/g, (_, x) => String(vars?.[x] ?? '')) : key
}

/** 1er, 2e / 1st, 2nd, 3rd, 11th, 22nd. */
export function ordinal(n: number, l: Lang): string {
  if (l === 'fr') return n === 1 ? '1er' : `${n}e`
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'
  return `${n}${s}`
}

export function useI18n() {
  const l = useLang()
  const t = useCallback((key: string, vars?: Vars) => translate(l, key, vars), [l])
  /** Error keys from the server: `err.<key>`, unknown ones fall back to a generic message. */
  const err = useCallback((key: unknown) => translate(l, typeof key === 'string' && get(DICTS[l].err, key) ? `err.${key}` : 'err.server'), [l])
  return { t, err, lang: l, d: DICTS[l], ord: (n: number) => ordinal(n, l) }
}
