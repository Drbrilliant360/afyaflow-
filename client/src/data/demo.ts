/**
 * Fictional prototype data. One user, one food basket, one day across every screen.
 * Asha M. (general wellness) and Neema K. (assigned care) are separate records and never merge.
 * All prices are illustrative; nothing here asserts a real partnership or medical outcome.
 */
import type { Bi } from '../lib/i18n'

export const DEMO_NOW = { iso: '2026-12-24T06:20:00+03:00', date: '2026-12-24', time: '06:20', tz: 'EAT' }
export const DEMO_DATE_LABEL: Bi = { en: 'Thursday, 24 December 2026', sw: 'Alhamisi, 24 Desemba 2026' }
export const DEMO_DATE_SHORT: Bi = { en: 'Thu, 24 Dec 2026', sw: 'Alh, 24 Des 2026' }

// Stitch-generated photography. Replace with licensed Tanzanian photography before release;
// <Photo> falls back to a neutral tile if a URL stops resolving.
const G = 'https://lh3.googleusercontent.com/aida/'
export const IMG = {
  mobility: G + 'ALJJyrB3q_fbP_zJIxcSYw-YFcA6zSItB9rB0ccfCrn4s6fi6ucHTD06PE7x0wlAD0420yEHKeZva8tXYjH8y9ZXKvmMOMj848m1bdcE8ups31c4ig_15y4QsP2qAu9zWbPynAJPA2KAc_bfTXoqxnEpQ57hLcfYvZRFupf2vRZZxDZvWu-s6K-EVDM1-MeVJK8y91O-NwEVhzQfMH_Kvhhq_VgeBhfaiXfetcG-oH2Exh7IMk8h-xA7p2tLvPFj4k3VyyqCWSE4JA',
  gym: G + 'ALJJyrCVvh9u_J9IRFe0W8uG71FA4-Ws7WLfx5CL3W20Jwa1yV16ny4Yt64fTq_FoWjeZ9Ulbdc_L7AvUnp6EDwkc_viliNwmQaaXdXH_f1_QqDCq1JcZCRVNCENGtUn50OStYtoRg8jLVqa6em2cCxaYu-cW9YAQtMbNQiTdFJQE6_Jdjsahy2AtdP2tlJH6vqv81rT4u9zKF0EgmI6xJY0uebnQnvFJbY88U1-GQoM225okioz5irTmg',
  desk: G + 'ALJJyrAvzcb5OtAYD0Rth7zuWmJoqwkTblVFhWmvIyqquT22aYGbU85bjGtLq9Yq5jNbQN2s3SvzIM6Ijf9sQvji1I8ngzkfi0_y49ENYMMJhv0lO_Jh52vRGJI_ahm8QRTARI4LikRLuejmMLjoI-WuhevRaF8VMbPCZerIRtgYkHNz_6-j0ExeIuHcQcVYRzQ2Oepcvs4d4OvAld928qxL6dwAsW7HVtpKtCypNmd6uxF5X3Y142-kGMkVJV2r',
  riceBeans: G + 'ALJJyrAejIfaIi13KF7INNJRS-OETF27yr3SFRatHYQlJFXvmbw9wGvlIMz3YrZETul0LC8CybmzSbAIr3c7HLyI8ZsxpgIxF9IOlvRblo9QpN-Pa2BuF4apL-YgkwmIupvp3D_iJWv1radu2MYwsPN_5zMgN60Bg8iAum9SBrjLzqO0TQGwmZiiWiKQOpGnqod_5lQl0_ksrCUGcK6xu1OqY56ibzp7DiqDFN7WbnOs9geebMDxaDP5H7E9ELZHmA',
  ugali: G + 'ALJJyrCK1zWlBrxL5Y6-GziniMfkyG7KX9oNdz_9cls0w2W8WjSGyBM0xLwzqe6cEc8fP58F_AigYbb07FCwyHo1C0KsE6hGRUZsNytdNoA644dOTRYyP1bQaC6_6DVTXUg-qRH9cnOyqon_TveUy24to4JNxjqZlaW0WBoZr5pALBynmE-rF87SpxKzKGn6JLdElKNblFE-_lBVC2NQjPKkUdKGXmvKToR5DDkzAFnfh6UaWJxuqUSR1YwifqzUvQ',
}

export type Place = 'Home' | 'Gym' | 'Outdoors' | 'Office'
export const PLACE_LABEL: Record<Place, Bi> = {
  Home: { en: 'Home', sw: 'Nyumbani' },
  Gym: { en: 'Gym', sw: 'Gym' },
  Outdoors: { en: 'Outdoors', sw: 'Nje' },
  Office: { en: 'Office', sw: 'Ofisini' },
}

export interface Routine {
  id: string
  title: Bi
  minutes: number
  place: Place
  equipment: Bi
  format: 'video' | 'illustrated'
  experience: 'Beginner' | 'Some experience'
  image: string
  alt: string
  /** Chapters for the full-length routine; the player scales these to the chosen duration. */
  chapters: { title: Bi; cue: Bi; share: number }[]
}

const mobilityChapters: Routine['chapters'] = [
  { title: { en: 'Warm-up', sw: 'Kupasha mwili' }, cue: { en: 'Roll your shoulders slowly and breathe out as they drop.', sw: 'Zungusha mabega polepole, toa pumzi yanaposhuka.' }, share: 0.2 },
  { title: { en: 'Standing side reach', sw: 'Kunyoosha upande ukiwa umesimama' }, cue: { en: 'Reach one arm overhead and lean gently. Keep both feet flat.', sw: 'Nyoosha mkono mmoja juu na uiname taratibu. Miguu yote ibaki sakafuni.' }, share: 0.3 },
  { title: { en: 'Hip circles', sw: 'Mizunguko ya nyonga' }, cue: { en: 'Hands on hips. Draw slow circles, five each way.', sw: 'Mikono kiunoni. Chora mizunguko ya polepole, mitano kila upande.' }, share: 0.3 },
  { title: { en: 'Finish and breathe', sw: 'Maliza na upumue' }, cue: { en: 'Stand tall. Three slow breaths before you go.', sw: 'Simama wima. Pumua polepole mara tatu kabla ya kuondoka.' }, share: 0.2 },
]

export const ROUTINES: Routine[] = [
  { id: 'morning-mobility', title: { en: 'Morning mobility', sw: 'Mazoezi mepesi ya asubuhi' }, minutes: 15, place: 'Home', equipment: { en: 'No equipment', sw: 'Bila vifaa' }, format: 'video', experience: 'Beginner', image: IMG.mobility, alt: 'Instructor demonstrating a gentle standing morning mobility stretch in a sunlit living room', chapters: mobilityChapters },
  { id: 'first-day-gym', title: { en: 'First day at the gym', sw: 'Siku ya kwanza gym' }, minutes: 25, place: 'Gym', equipment: { en: 'Dumbbells', sw: 'Dumbbells' }, format: 'video', experience: 'Beginner', image: IMG.gym, alt: 'Adult learning a dumbbell movement in a neighbourhood gym', chapters: mobilityChapters },
  { id: 'desk-break', title: { en: 'Desk break', sw: 'Mapumziko ya mezani' }, minutes: 10, place: 'Office', equipment: { en: 'No equipment', sw: 'Bila vifaa' }, format: 'illustrated', experience: 'Beginner', image: IMG.desk, alt: 'Office worker doing a gentle standing shoulder stretch beside a desk', chapters: mobilityChapters },
  { id: 'evening-stretch', title: { en: 'Evening stretch', sw: 'Kunyoosha mwili jioni' }, minutes: 12, place: 'Home', equipment: { en: 'No equipment', sw: 'Bila vifaa' }, format: 'video', experience: 'Some experience', image: IMG.mobility, alt: 'Evening floor and standing stretch routine at home', chapters: mobilityChapters },
]
export const routineById = (id?: string) => ROUTINES.find((r) => r.id === id) ?? ROUTINES[0]

export interface Ingredient {
  id: string
  name: Bi
  qty: string
  group: 'Vegetables' | 'Protein' | 'Pantry'
  /** null = price unknown -> total is unverified */
  price: number | null
  atHome: boolean
}
export interface Recipe {
  id: string
  title: Bi
  minutes: number
  method: Bi
  image: string
  alt: string
  ingredients: Ingredient[]
  steps: Bi[]
  allergens: Bi
}

export const RECIPES: Recipe[] = [
  {
    id: 'rice-beans-mchicha',
    title: { en: 'Rice, beans and mchicha', sw: 'Wali, maharage na mchicha' },
    minutes: 30,
    method: { en: '1 pot', sw: 'Sufuria 1' },
    image: IMG.riceBeans,
    alt: 'Steamed rice, stewed kidney beans and sautéed mchicha greens on a wooden table',
    allergens: { en: 'No common allergens listed. Check your own restrictions.', sw: 'Hakuna vizio vya kawaida vilivyoorodheshwa. Angalia vikwazo vyako.' },
    ingredients: [
      { id: 'rice', name: { en: 'Rice', sw: 'Mchele' }, qty: '1 cup', group: 'Pantry', price: 0, atHome: true },
      { id: 'beans', name: { en: 'Cooked beans', sw: 'Maharage yaliyopikwa' }, qty: '1 cup', group: 'Protein', price: 1600, atHome: false },
      { id: 'mchicha', name: { en: 'Mchicha', sw: 'Mchicha' }, qty: '1 bunch', group: 'Vegetables', price: 800, atHome: false },
      { id: 'tomato-onion', name: { en: 'Tomato and onion', sw: 'Nyanya na kitunguu' }, qty: '2 + 1', group: 'Vegetables', price: 600, atHome: false },
      { id: 'oil', name: { en: 'Oil', sw: 'Mafuta' }, qty: '1 tbsp', group: 'Pantry', price: 0, atHome: true },
    ],
    steps: [
      { en: 'Rinse the rice and cook it in a covered pot until the water is absorbed.', sw: 'Osha mchele kisha upike kwenye sufuria iliyofunikwa hadi maji yakauke.' },
      { en: 'Soften the onion and tomato in oil, then add the cooked beans and simmer.', sw: 'Kaanga kitunguu na nyanya kwenye mafuta, ongeza maharage yaliyopikwa na uache yachemke.' },
      { en: 'Wash and chop the mchicha. Cook briefly until just wilted.', sw: 'Osha na katakata mchicha. Pika kwa muda mfupi hadi ulainike.' },
      { en: 'Serve the rice with beans and greens.', sw: 'Pakua wali pamoja na maharage na mboga.' },
    ],
  },
  {
    id: 'ugali-dagaa-sukuma',
    title: { en: 'Ugali, dagaa and sukuma wiki', sw: 'Ugali, dagaa na sukuma wiki' },
    minutes: 25,
    method: { en: '1 burner', sw: 'Jiko 1' },
    image: IMG.ugali,
    alt: 'Warm ugali with sautéed sukuma wiki greens and dagaa fish',
    allergens: { en: 'Contains fish.', sw: 'Ina samaki.' },
    ingredients: [
      { id: 'maize-flour', name: { en: 'Maize flour', sw: 'Unga wa mahindi' }, qty: '1 cup', group: 'Pantry', price: null, atHome: false },
      { id: 'dagaa', name: { en: 'Dagaa', sw: 'Dagaa' }, qty: '1 handful', group: 'Protein', price: null, atHome: false },
      { id: 'sukuma', name: { en: 'Sukuma wiki', sw: 'Sukuma wiki' }, qty: '1 bunch', group: 'Vegetables', price: 700, atHome: false },
      { id: 'tomato-onion', name: { en: 'Tomato and onion', sw: 'Nyanya na kitunguu' }, qty: '2 + 1', group: 'Vegetables', price: 600, atHome: false },
    ],
    steps: [
      { en: 'Fry the dagaa with onion and tomato.', sw: 'Kaanga dagaa pamoja na kitunguu na nyanya.' },
      { en: 'Stir maize flour into boiling water until firm.', sw: 'Songa unga kwenye maji yanayochemka hadi ugali ushikane.' },
      { en: 'Cook the sukuma wiki briefly and serve together.', sw: 'Pika sukuma wiki kwa muda mfupi kisha pakua pamoja.' },
    ],
  },
]
export const recipeById = (id?: string) => RECIPES.find((r) => r.id === id) ?? RECIPES[0]

/** Reviewed swaps for mchicha (E03). `conflict` disables the option with a reason. */
export const SWAPS: Record<string, { id: string; name: Bi; qty: string; price: number | null; availability: Bi; conflict?: Bi }[]> = {
  mchicha: [
    { id: 'sukuma', name: { en: 'Sukuma wiki', sw: 'Sukuma wiki' }, qty: '1 bunch', price: 700, availability: { en: 'Usually available nearby', sw: 'Hupatikana karibu mara nyingi' } },
    { id: 'matembele', name: { en: 'Matembele', sw: 'Matembele' }, qty: '1 bunch', price: null, availability: { en: 'Ask your vendor', sw: 'Muulize muuzaji wako' } },
    { id: 'spinach', name: { en: 'Spinach', sw: 'Spinachi' }, qty: '1 bunch', price: 1200, availability: { en: 'Larger markets', sw: 'Masoko makubwa' } },
  ],
}

export const WEEK_DAYS = [
  { d: 'M', date: 21, full: { en: 'Monday 21 December', sw: 'Jumatatu 21 Desemba' } },
  { d: 'T', date: 22, full: { en: 'Tuesday 22 December', sw: 'Jumanne 22 Desemba' } },
  { d: 'W', date: 23, full: { en: 'Wednesday 23 December', sw: 'Jumatano 23 Desemba' } },
  { d: 'T', date: 24, full: { en: 'Thursday 24 December', sw: 'Alhamisi 24 Desemba' } },
  { d: 'F', date: 25, full: { en: 'Friday 25 December', sw: 'Ijumaa 25 Desemba' } },
  { d: 'S', date: 26, full: { en: 'Saturday 26 December', sw: 'Jumamosi 26 Desemba' } },
  { d: 'S', date: 27, full: { en: 'Sunday 27 December', sw: 'Jumapili 27 Desemba' } },
] as const

export const CLINIC = {
  name: 'Demo clinic',
  hours: { en: 'Mon–Fri, 08:00–16:00 EAT', sw: 'Jumatatu–Ijumaa, 08:00–16:00 EAT' } as Bi,
  physio: 'Demo physiotherapist',
}
