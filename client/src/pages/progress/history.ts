import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Bi } from '../../lib/i18n'

/** Earlier weeks are illustrative; only the current week is backed by recorded sessions. */
export const PAST_WEEKS: { range: string; done: number; planned: number }[] = [
  { range: '30 Nov – 6 Dec', done: 2, planned: 3 },
  { range: '7 – 13 Dec', done: 3, planned: 3 },
  { range: '14 – 20 Dec', done: 2, planned: 3 },
]
export const THIS_WEEK_RANGE = '21 – 27 Dec'
export const pastSessions = PAST_WEEKS.reduce((n, w) => n + w.done, 0)

export const MILESTONES: { id: string; title: Bi; date: string }[] = [
  { id: 'first-week', title: { en: 'First week back', sw: 'Wiki ya kwanza ya kurudi' }, date: '06 Dec 2026' },
  { id: 'three-mornings', title: { en: 'Three mornings at home', sw: 'Asubuhi tatu nyumbani' }, date: '13 Dec 2026' },
  { id: 'three-weeks', title: { en: 'Three weeks in a row', sw: 'Wiki tatu mfululizo' }, date: '20 Dec 2026' },
]

interface RecapPrefs { hideName: boolean; shared: string[]; setRecap: (p: Partial<Pick<RecapPrefs, 'hideName' | 'shared'>>) => void }
export const useRecap = create<RecapPrefs>()(
  persist((set) => ({ hideName: true, shared: ['sessions', 'first-week'], setRecap: (p) => set(p) }), { name: 'afyaflow-recap-v1' }),
)
