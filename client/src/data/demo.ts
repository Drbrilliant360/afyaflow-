/**
 * Fictional prototype data. One user, one food basket, one day across every screen.
 * Asha M. (general wellness) and Neema K. (assigned care) are separate records and never merge.
 * All prices are illustrative; nothing here asserts a real partnership or medical outcome.
 */
import type { Bi } from '../lib/i18n'
import { PHOTOS } from '../lib/photos'
import type { ClipId } from '../guide/catalog'

export const DEMO_NOW = { iso: '2026-12-24T06:20:00+03:00', date: '2026-12-24', time: '06:20', tz: 'EAT' }
export const DEMO_DATE_LABEL: Bi = { en: 'Thursday, 24 December 2026', sw: 'Alhamisi, 24 Desemba 2026' }
export const DEMO_DATE_SHORT: Bi = { en: 'Thu, 24 Dec 2026', sw: 'Alh, 24 Des 2026' }

// Generated stand-ins, kept where no free photo shows the right thing: the ugali meal and the clinic
// exercise library. Replace before release; <Photo> falls back to a neutral tile if a URL stops resolving.
const G = 'https://lh3.googleusercontent.com/aida/'
export const IMG = {
  mobility: PHOTOS.sideReach,
  gym: PHOTOS.kettlebell,
  desk: PHOTOS.armsUp,
  evening: PHOTOS.legStretch,
  riceBeans: PHOTOS.beansBowl,
  ugali: G + 'ALJJyrCK1zWlBrxL5Y6-GziniMfkyG7KX9oNdz_9cls0w2W8WjSGyBM0xLwzqe6cEc8fP58F_AigYbb07FCwyHo1C0KsE6hGRUZsNytdNoA644dOTRYyP1bQaC6_6DVTXUg-qRH9cnOyqon_TveUy24to4JNxjqZlaW0WBoZr5pALBynmE-rF87SpxKzKGn6JLdElKNblFE-_lBVC2NQjPKkUdKGXmvKToR5DDkzAFnfh6UaWJxuqUSR1YwifqzUvQ',
  libStanding: G + 'ALJJyrB3q_fbP_zJIxcSYw-YFcA6zSItB9rB0ccfCrn4s6fi6ucHTD06PE7x0wlAD0420yEHKeZva8tXYjH8y9ZXKvmMOMj848m1bdcE8ups31c4ig_15y4QsP2qAu9zWbPynAJPA2KAc_bfTXoqxnEpQ57hLcfYvZRFupf2vRZZxDZvWu-s6K-EVDM1-MeVJK8y91O-NwEVhzQfMH_Kvhhq_VgeBhfaiXfetcG-oH2Exh7IMk8h-xA7p2tLvPFj4k3VyyqCWSE4JA',
  libGym: G + 'ALJJyrCVvh9u_J9IRFe0W8uG71FA4-Ws7WLfx5CL3W20Jwa1yV16ny4Yt64fTq_FoWjeZ9Ulbdc_L7AvUnp6EDwkc_viliNwmQaaXdXH_f1_QqDCq1JcZCRVNCENGtUn50OStYtoRg8jLVqa6em2cCxaYu-cW9YAQtMbNQiTdFJQE6_Jdjsahy2AtdP2tlJH6vqv81rT4u9zKF0EgmI6xJY0uebnQnvFJbY88U1-GQoM225okioz5irTmg',
  libDesk: G + 'ALJJyrAvzcb5OtAYD0Rth7zuWmJoqwkTblVFhWmvIyqquT22aYGbU85bjGtLq9Yq5jNbQN2s3SvzIM6Ijf9sQvji1I8ngzkfi0_y49ENYMMJhv0lO_Jh52vRGJI_ahm8QRTARI4LikRLuejmMLjoI-WuhevRaF8VMbPCZerIRtgYkHNz_6-j0ExeIuHcQcVYRzQ2Oepcvs4d4OvAld928qxL6dwAsW7HVtpKtCypNmd6uxF5X3Y142-kGMkVJV2r',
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
  chapters: { title: Bi; cue: Bi; share: number; clip: ClipId }[]
}

// Each chapter names the animated guide clip that shows it.
const finish: Routine['chapters'][number] = { title: { en: 'Finish and breathe', sw: 'Maliza na upumue' }, cue: { en: 'Stand tall. Three slow breaths before you go.', sw: 'Simama wima. Pumua polepole mara tatu kabla ya kuondoka.' }, share: 0.2, clip: 'breathe' }
const sideReach: Routine['chapters'][number] = { title: { en: 'Standing side reach', sw: 'Kunyoosha upande ukiwa umesimama' }, cue: { en: 'Reach one arm overhead and lean gently. Keep both feet flat.', sw: 'Nyoosha mkono mmoja juu na uiname taratibu. Miguu yote ibaki sakafuni.' }, share: 0.3, clip: 'side-reach' }
const mobilityChapters: Routine['chapters'] = [
  { title: { en: 'Warm-up', sw: 'Kupasha mwili' }, cue: { en: 'Roll your shoulders slowly and breathe out as they drop.', sw: 'Zungusha mabega polepole, toa pumzi yanaposhuka.' }, share: 0.2, clip: 'shoulder-roll' },
  sideReach,
  { title: { en: 'Hip circles', sw: 'Mizunguko ya nyonga' }, cue: { en: 'Hands on hips. Draw slow circles, five each way.', sw: 'Mikono kiunoni. Chora mizunguko ya polepole, mitano kila upande.' }, share: 0.3, clip: 'hip-circles' },
  finish,
]
const gymChapters: Routine['chapters'] = [
  { title: { en: 'Warm-up march', sw: 'Kupasha mwili kwa kutembea' }, cue: { en: 'Walk on the spot at an easy pace and let your arms swing.', sw: 'Tembea palepale kwa mwendo wa kawaida huku mikono ikibembea.' }, share: 0.15, clip: 'walk' },
  { title: { en: 'Bodyweight squat', sw: 'Kuchuchumaa bila uzito' }, cue: { en: 'Sit back as if to a chair, arms forward. Stand up slowly.', sw: 'Rudi nyuma kama unaketi kitini, mikono mbele. Simama polepole.' }, share: 0.2, clip: 'squat' },
  { title: { en: 'Dumbbell squat', sw: 'Kuchuchumaa na dumbbells' }, cue: { en: 'Hold a light dumbbell at each side. Same slow squat, chest up.', sw: 'Shika dumbbell nyepesi kila upande. Chuchumaa polepole vilevile, kifua juu.' }, share: 0.2, clip: 'squat-dumbbell' },
  { title: { en: 'Wall push-up', sw: 'Pushapu za ukutani' }, cue: { en: 'Hands on the wall at shoulder height. Bend your elbows, then press away.', sw: 'Mikono ukutani usawa wa mabega. Kunja viwiko, kisha jisukume.' }, share: 0.15, clip: 'wall-pushup' },
  { title: { en: 'Bridge', sw: 'Daraja' }, cue: { en: 'Lie on your back, knees bent. Lift your hips, hold, lower slowly.', sw: 'Lala chali, magoti yamekunjwa. Inua nyonga, shikilia, shusha polepole.' }, share: 0.15, clip: 'bridge' },
  { ...finish, share: 0.15 },
]
const deskChapters: Routine['chapters'] = [
  { title: { en: 'Neck stretch', sw: 'Kunyoosha shingo' }, cue: { en: 'Sit tall. Let one ear drift toward your shoulder, hold, then change sides.', sw: 'Keti wima. Inamisha sikio moja kuelekea begani, shikilia, kisha badili upande.' }, share: 0.2, clip: 'neck-stretch' },
  { title: { en: 'Shoulder rolls', sw: 'Kuzungusha mabega' }, cue: { en: 'Roll your shoulders up, back and down. Keep it slow.', sw: 'Zungusha mabega juu, nyuma na chini. Fanya polepole.' }, share: 0.2, clip: 'shoulder-roll' },
  { title: { en: 'Overhead reach', sw: 'Kunyoosha mikono juu' }, cue: { en: 'Raise both arms overhead as you breathe in. Lower as you breathe out.', sw: 'Inua mikono yote juu ukivuta pumzi. Ishushe ukitoa pumzi.' }, share: 0.2, clip: 'overhead-reach' },
  { title: { en: 'Sit to stand', sw: 'Kuketi na kusimama' }, cue: { en: 'Lean forward, stand up tall, and sit back down with control.', sw: 'Inama mbele, simama wima, kisha keti tena taratibu.' }, share: 0.2, clip: 'sit-to-stand' },
  finish,
]
const eveningChapters: Routine['chapters'] = [
  { title: { en: 'Calf stretch', sw: 'Kunyoosha misuli ya ugoko' }, cue: { en: 'Hands on a wall. Step one leg back, heel down, and lean in. Change legs.', sw: 'Mikono ukutani. Rudisha mguu mmoja nyuma, kisigino chini, uiname mbele. Badili mguu.' }, share: 0.2, clip: 'calf-stretch' },
  { ...sideReach, share: 0.2 },
  { title: { en: 'Knee to chest', sw: 'Goti kifuani' }, cue: { en: 'Lie on your back. Draw one knee toward your chest, hold, then change legs.', sw: 'Lala chali. Vuta goti moja kuelekea kifuani, shikilia, kisha badili mguu.' }, share: 0.25, clip: 'knee-to-chest' },
  { title: { en: 'Bridge', sw: 'Daraja' }, cue: { en: 'Knees bent, feet flat. Lift your hips, hold, lower slowly.', sw: 'Magoti yamekunjwa, miguu sakafuni. Inua nyonga, shikilia, shusha polepole.' }, share: 0.2, clip: 'bridge' },
  { ...finish, share: 0.15 },
]

export const ROUTINES: Routine[] = [
  { id: 'morning-mobility', title: { en: 'Morning mobility', sw: 'Mazoezi mepesi ya asubuhi' }, minutes: 15, place: 'Home', equipment: { en: 'No equipment', sw: 'Bila vifaa' }, format: 'video', experience: 'Beginner', image: IMG.mobility, alt: 'Woman in teal activewear reaching sideways in a bright room with tall windows', chapters: mobilityChapters },
  { id: 'first-day-gym', title: { en: 'First day at the gym', sw: 'Siku ya kwanza gym' }, minutes: 25, place: 'Gym', equipment: { en: 'Dumbbells', sw: 'Dumbbells' }, format: 'video', experience: 'Beginner', image: IMG.gym, alt: 'Woman holding a kettlebell in a wide squat', chapters: gymChapters },
  { id: 'desk-break', title: { en: 'Desk break', sw: 'Mapumziko ya mezani' }, minutes: 10, place: 'Office', equipment: { en: 'No equipment', sw: 'Bila vifaa' }, format: 'illustrated', experience: 'Beginner', image: IMG.desk, alt: 'Woman stretching both arms overhead beside a brick wall', chapters: deskChapters },
  { id: 'evening-stretch', title: { en: 'Evening stretch', sw: 'Kunyoosha mwili jioni' }, minutes: 12, place: 'Home', equipment: { en: 'No equipment', sw: 'Bila vifaa' }, format: 'video', experience: 'Some experience', image: IMG.evening, alt: 'Person lying on a patterned rug stretching one leg upwards', chapters: eveningChapters },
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
    alt: 'Bowl of stewed beans, cooked greens and grains',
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
