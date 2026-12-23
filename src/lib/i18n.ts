import { useCallback } from 'react'
import { useStore } from '../store'

export type Lang = 'en' | 'sw'
export type Bi = { en: string; sw?: string }

/**
 * Inline bilingual strings: `const t = useT(); t('Save changes', 'Hifadhi mabadiliko')`.
 * Kiswahili is optional per call and falls back to English. All Kiswahili copy is an
 * initial translation that still needs fluent-speaker review before release.
 */
export function useT() {
  const lang = useStore((s) => s.lang)
  return useCallback(
    (en: string, sw?: string) => (lang === 'sw' && sw ? sw : en),
    [lang],
  )
}
export const pick = (lang: Lang, b: Bi) => (lang === 'sw' && b.sw ? b.sw : b.en)

/** Approved glossary (spec S04). Use these so the terms stay consistent. */
export const L = {
  today: { en: 'Today', sw: 'Leo' },
  move: { en: 'Move', sw: 'Mazoezi' },
  eat: { en: 'Eat', sw: 'Lishe' },
  ask: { en: 'Ask', sw: 'Uliza' },
  progress: { en: 'Progress', sw: 'Maendeleo' },
  calendar: { en: 'Calendar', sw: 'Ratiba' },
  recovery: { en: 'Recovery', sw: 'Urejeshaji wa afya' },
  saved: { en: 'Saved', sw: 'Vilivyohifadhiwa' },
  settings: { en: 'Settings', sw: 'Mipangilio' },
  reminders: { en: 'Reminders', sw: 'Vikumbusho' },
  morningMobility: { en: 'Morning mobility', sw: 'Mazoezi mepesi ya asubuhi' },
  startSession: { en: 'Start session', sw: 'Anza mazoezi' },
  changeTime: { en: 'Change time', sw: 'Badili muda' },
  pause: { en: 'Pause', sw: 'Sitisha' },
  resume: { en: 'Continue', sw: 'Endelea' },
  stop: { en: 'Stop', sw: 'Maliza' },
  checkIngredients: { en: 'Check ingredients', sw: 'Angalia viungo' },
  shoppingList: { en: 'Shopping list', sw: 'Orodha ya manunuzi' },
  saveChanges: { en: 'Save changes', sw: 'Hifadhi mabadiliko' },
  cancel: { en: 'Cancel', sw: 'Ghairi' },
  noEquipment: { en: 'No equipment', sw: 'Bila vifaa' },
  atHome: { en: 'At home', sw: 'Nyumbani' },
  whyThisPlan: { en: 'Why this plan?', sw: 'Kwa nini ratiba hii?' },
  back: { en: 'Back', sw: 'Rudi' },
  continue: { en: 'Continue', sw: 'Endelea' },
  done: { en: 'Done', sw: 'Imekamilika' },
  upNext: { en: 'Up next', sw: 'Inayofuata' },
  scheduled: { en: 'Scheduled', sw: 'Imepangwa' },
  min: { en: 'min', sw: 'dak' },
} satisfies Record<string, Bi>

export function useL() {
  const lang = useStore((s) => s.lang)
  return useCallback((k: keyof typeof L) => pick(lang, L[k]), [lang])
}

export const tzs = (n: number) => `TZS ${Math.round(n).toLocaleString('en-US')}`
