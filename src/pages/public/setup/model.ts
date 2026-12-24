import { useMemo, useSyncExternalStore } from 'react'
import { useStore, type State } from '../../../store'
import type { Bi } from '../../../lib/i18n'
import type { Place } from '../../../data/demo'

export type Tri = 'yes' | 'no' | 'unsure'
export type GoalId = 'gym' | 'home' | 'budget' | 'childbirth' | 'recovery' | 'routine'
export type Period = State['food']['budget']['period']

export interface Answers {
  adult: boolean
  terms: boolean
  goals: GoalId[]
  priority: GoalId | null
  ageBand: string
  region: string
  regionMode: 'search' | 'manual' | 'none'
  activity: string
  restrictions: Tri | null
  restrictionsApply: string
  treatment: Tri | null
  treatmentWhen: string
  childbirth: Tri | null
  childbirthWhen: string
  symptoms: Tri | null
  symptomList: string[]
  safetyChoice: 'general' | 'review' | null
  days: number[]
  start: string
  minutes: number
  facility: Place
  equipment: string[]
  experience: 'Beginner' | 'Some experience'
  guidance: 'video' | 'illustrated'
  household: number
  period: Period
  amount: number
  cooking: string
  pantry: string[]
  nearby: string[]
  allergies: string[]
  allergyUnsure: boolean
  foodPrefs: string[]
  prescribed: Tri | null
}

export const TOTAL = 7
export const NO_EQUIPMENT = 'No equipment'

export const GOALS: { id: GoalId; label: Bi }[] = [
  { id: 'gym', label: { en: 'Start at the gym', sw: 'Anza gym' } },
  { id: 'home', label: { en: 'Move at home', sw: 'Mazoezi nyumbani' } },
  { id: 'budget', label: { en: 'Eat within my budget', sw: 'Kula ndani ya bajeti yangu' } },
  { id: 'childbirth', label: { en: 'Return after childbirth', sw: 'Kurejea baada ya kujifungua' } },
  { id: 'recovery', label: { en: 'Follow a recovery plan', sw: 'Fuata mpango wa urejeshaji' } },
  { id: 'routine', label: { en: 'Build a routine', sw: 'Jenga ratiba ya kudumu' } },
]
export const goalLabel = (id: GoalId) => GOALS.find((g) => g.id === id)!.label

export const DAYS: { short: Bi; full: Bi }[] = [
  { short: { en: 'Mon', sw: 'Jtt' }, full: { en: 'Monday', sw: 'Jumatatu' } },
  { short: { en: 'Tue', sw: 'Jnn' }, full: { en: 'Tuesday', sw: 'Jumanne' } },
  { short: { en: 'Wed', sw: 'Jtn' }, full: { en: 'Wednesday', sw: 'Jumatano' } },
  { short: { en: 'Thu', sw: 'Alh' }, full: { en: 'Thursday', sw: 'Alhamisi' } },
  { short: { en: 'Fri', sw: 'Iju' }, full: { en: 'Friday', sw: 'Ijumaa' } },
  { short: { en: 'Sat', sw: 'Jms' }, full: { en: 'Saturday', sw: 'Jumamosi' } },
  { short: { en: 'Sun', sw: 'Jpl' }, full: { en: 'Sunday', sw: 'Jumapili' } },
]

/** Answers live in the store's `onboarding` bag so Back, reload and "Save and exit" all keep them. */
export function useAnswers(): [Answers, (p: Partial<Answers>) => void] {
  const raw = useStore((s) => s.onboarding)
  const today = useStore((s) => s.today)
  const budget = useStore((s) => s.food.budget)
  const pantry = useStore((s) => s.food.pantry)
  const guidance = useStore((s) => s.prefs.guidance)
  const setOnboarding = useStore((s) => s.setOnboarding)
  const answers = useMemo<Answers>(() => ({
    adult: false, terms: false,
    goals: [], priority: null,
    ageBand: '', region: '', regionMode: 'search', activity: '',
    restrictions: null, restrictionsApply: '', treatment: null, treatmentWhen: '', childbirth: null, childbirthWhen: '', symptoms: null, symptomList: [], safetyChoice: null,
    days: [0, 2, 3], start: today.start, minutes: today.minutes, facility: today.place, equipment: [NO_EQUIPMENT], experience: 'Beginner', guidance,
    household: budget.people, period: budget.period, amount: budget.amount, cooking: '', pantry, nearby: [], allergies: [], allergyUnsure: false, foodPrefs: [], prescribed: null,
    ...(raw as Partial<Answers>),
  }), [raw, today.start, today.minutes, today.place, budget.people, budget.period, budget.amount, pantry, guidance])
  return [answers, setOnboarding as (p: Partial<Answers>) => void]
}

const MOVE_GOALS: GoalId[] = ['gym', 'home', 'childbirth', 'recovery', 'routine']
/** A step is skipped only when the chosen goals make it irrelevant; it stays reachable from the summary. */
export function relevant(step: number, a: Answers) {
  if (a.goals.length === 0) return true
  if (step === 5) return a.goals.some((g) => MOVE_GOALS.includes(g))
  if (step === 6) return a.goals.includes('budget')
  return true
}
export const safetyAnswered = (a: Answers) => [a.restrictions, a.treatment, a.childbirth, a.symptoms].every((v) => v !== null)
/** Any "Yes" or "Unsure" withholds the affected personalised suggestions. */
export const withheld = (a: Answers) => [a.restrictions, a.treatment, a.childbirth, a.symptoms].some((v) => v === 'yes' || v === 'unsure')
export const foodPending = (a: Answers) => a.allergyUnsure || a.prescribed === 'unsure' || a.prescribed === 'yes'

export function groupCount(step: number, a: Answers) {
  if (step === 3) return 3
  if (step === 4) return withheld(a) ? 5 : 4
  if (step === 5 || step === 6) return 3
  return 1
}

type Reason = Bi | null
/** Why Continue is unavailable for one question group, or null when it may proceed. */
export function blocked(step: number, group: number, a: Answers): Reason {
  if (step === 1) {
    if (!a.adult) return { en: 'Confirm that you are 18 or older to continue.', sw: 'Thibitisha kuwa una miaka 18 au zaidi ili kuendelea.' }
    if (!a.terms) return { en: 'Agree to the service terms to continue.', sw: 'Kubali masharti ya huduma ili kuendelea.' }
  }
  if (step === 2) {
    if (a.goals.length === 0) return { en: 'Choose at least one goal.', sw: 'Chagua angalau lengo moja.' }
    if (a.goals.length > 1 && (!a.priority || !a.goals.includes(a.priority))) return { en: 'Pick which goal comes first.', sw: 'Chagua lengo la kwanza.' }
  }
  if (step === 3 && group === 0 && !a.ageBand) return { en: 'Choose your age band.', sw: 'Chagua kundi lako la umri.' }
  if (step === 4) {
    const keys = [a.restrictions, a.treatment, a.childbirth, a.symptoms]
    if (group < 4 && keys[group] === null) return { en: 'Choose Yes, No or Unsure.', sw: 'Chagua Ndiyo, Hapana au Sina uhakika.' }
    if (group === 4 && withheld(a) && !a.safetyChoice) return { en: 'Choose how you would like to continue.', sw: 'Chagua jinsi ungependa kuendelea.' }
  }
  if (step === 5 && group === 0) {
    if (a.days.length === 0) return { en: 'Choose at least one day.', sw: 'Chagua angalau siku moja.' }
    if (!/^\d{2}:\d{2}$/.test(a.start)) return { en: 'Enter a start time.', sw: 'Weka muda wa kuanza.' }
  }
  if (step === 6 && group === 0 && !(a.amount > 0)) return { en: 'Enter a budget amount in TZS.', sw: 'Weka kiasi cha bajeti kwa TZS.' }
  return null
}
export function stepBlocked(step: number, a: Answers): Reason {
  for (let g = 0; g < groupCount(step, a); g++) { const r = blocked(step, g, a); if (r) return r }
  return null
}

const mq = typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)') : null
/** True from the `rail` breakpoint up, where every question group of a step is shown together. */
export function useDesktop() {
  return useSyncExternalStore(
    (cb) => { mq?.addEventListener('change', cb); return () => mq?.removeEventListener('change', cb) },
    () => mq?.matches ?? true,
  )
}
