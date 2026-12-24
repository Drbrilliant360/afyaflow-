/**
 * The animated exercise guide: names and plain-language descriptions of every movement clip.
 * This file is small and free of 3D code, so any page can read it without loading the renderer.
 */
import type { Bi } from '../lib/i18n'

export const CLIP_IDS = [
  'shoulder-roll', 'side-reach', 'hip-circles', 'breathe', 'knee-extension', 'heel-raise', 'walk', 'sit-to-stand', 'wall-pushup',
  'ankle-circles', 'squat', 'squat-dumbbell', 'bridge', 'calf-stretch', 'neck-stretch', 'overhead-reach', 'knee-to-chest', 'stand',
  // Not exercises: a greeting when a session preview opens, and a cheer when a session is saved.
  'wave', 'cheer',
] as const
export type ClipId = (typeof CLIP_IDS)[number]

/** How fast the movement plays: 1 is the pace of a real demonstration. The choice is kept in the store's prefs. */
export const GUIDE_TEMPO = { slow: 0.7, normal: 1, fast: 1.3 } as const
export type GuideSpeed = keyof typeof GUIDE_TEMPO

/** `name` is the short label; `shows` is read out as the description of the picture. */
export const CLIP_INFO: Record<ClipId, { name: Bi; shows: Bi }> = {
  'shoulder-roll': { name: { en: 'Shoulder rolls', sw: 'Kuzungusha mabega' }, shows: { en: 'A standing figure slowly rolls both shoulders up, back and down.', sw: 'Umbo lililosimama linazungusha mabega yote polepole juu, nyuma na chini.' } },
  'side-reach': { name: { en: 'Standing side reach', sw: 'Kunyoosha upande ukiwa umesimama' }, shows: { en: 'A standing figure reaches one arm overhead and leans gently to the side, then changes sides. Both feet stay flat.', sw: 'Umbo lililosimama linanyoosha mkono mmoja juu na kuinama taratibu upande, kisha linabadili upande. Miguu yote inabaki sakafuni.' } },
  'hip-circles': { name: { en: 'Hip circles', sw: 'Mizunguko ya nyonga' }, shows: { en: 'A standing figure with hands on hips draws slow circles with the hips, one way and then the other.', sw: 'Umbo lililosimama, mikono kiunoni, linachora mizunguko ya polepole kwa nyonga, upande mmoja kisha mwingine.' } },
  breathe: { name: { en: 'Finish and breathe', sw: 'Maliza na upumue' }, shows: { en: 'A standing figure lifts both arms out and up while breathing in, and lowers them while breathing out.', sw: 'Umbo lililosimama linainua mikono yote pembeni na juu likivuta pumzi, na kuishusha likitoa pumzi.' } },
  'knee-extension': { name: { en: 'Seated knee extension', sw: 'Kunyoosha goti ukiwa umeketi' }, shows: { en: 'A figure seated on a chair straightens one knee, holds for two seconds and lowers it, then repeats with the other leg.', sw: 'Umbo lililoketi kitini linanyoosha goti moja, linashikilia sekunde mbili na kulishusha, kisha linarudia kwa mguu mwingine.' } },
  'heel-raise': { name: { en: 'Supported heel raise', sw: 'Kuinua visigino ukijishikiza' }, shows: { en: 'A figure holding the back of a chair rises onto the toes, pauses, and lowers the heels slowly.', sw: 'Umbo lililoshika mgongo wa kiti linainuka kwa vidole, linatulia, kisha linashusha visigino polepole.' } },
  walk: { name: { en: 'Short walk', sw: 'Matembezi mafupi' }, shows: { en: 'A figure walks on the spot at an easy pace with the arms swinging.', sw: 'Umbo linatembea palepale kwa mwendo wa kawaida huku mikono ikibembea.' } },
  'sit-to-stand': { name: { en: 'Sit to stand', sw: 'Kuketi na kusimama' }, shows: { en: 'A figure seated on a chair leans forward, stands up tall, and sits back down with control.', sw: 'Umbo lililoketi kitini linainama mbele, linasimama wima, kisha linaketi tena taratibu.' } },
  'wall-pushup': { name: { en: 'Wall push-up', sw: 'Pushapu za ukutani' }, shows: { en: 'A figure with both hands on a wall bends the elbows to bring the chest toward the wall, then presses back.', sw: 'Umbo lenye mikono yote ukutani linakunja viwiko kusogeza kifua ukutani, kisha linajisukuma kurudi.' } },
  'ankle-circles': { name: { en: 'Ankle circles', sw: 'Mizunguko ya kifundo cha mguu' }, shows: { en: 'A figure seated on a chair lifts one foot and circles the ankle slowly, then changes legs.', sw: 'Umbo lililoketi kitini linainua mguu mmoja na kuzungusha kifundo polepole, kisha linabadili mguu.' } },
  squat: { name: { en: 'Bodyweight squat', sw: 'Kuchuchumaa bila uzito' }, shows: { en: 'A standing figure bends the hips and knees to sit back, arms reaching forward, then stands up.', sw: 'Umbo lililosimama linakunja nyonga na magoti kama linaketi, mikono mbele, kisha linasimama.' } },
  'squat-dumbbell': { name: { en: 'Dumbbell squat', sw: 'Kuchuchumaa na dumbbells' }, shows: { en: 'A figure holding a dumbbell in each hand at the sides squats down and stands up.', sw: 'Umbo lililoshika dumbbell kila mkono pembeni linachuchumaa kisha linasimama.' } },
  bridge: { name: { en: 'Bridge', sw: 'Daraja' }, shows: { en: 'A figure lying on the back with knees bent lifts the hips off the mat, holds, and lowers them.', sw: 'Umbo lililolala chali, magoti yamekunjwa, linainua nyonga kutoka kwenye mkeka, linashikilia, kisha linazishusha.' } },
  'calf-stretch': { name: { en: 'Calf stretch', sw: 'Kunyoosha misuli ya ugoko' }, shows: { en: 'A figure with hands on a wall steps one leg back, keeps that heel down and leans in, then changes legs.', sw: 'Umbo lenye mikono ukutani linarudisha mguu mmoja nyuma, kisigino kikiwa chini, na kuinama mbele, kisha linabadili mguu.' } },
  'neck-stretch': { name: { en: 'Neck stretch', sw: 'Kunyoosha shingo' }, shows: { en: 'A seated figure tilts the head gently toward one shoulder, holds, and repeats on the other side.', sw: 'Umbo lililoketi linainamisha kichwa taratibu kuelekea bega moja, linashikilia, na kurudia upande mwingine.' } },
  'overhead-reach': { name: { en: 'Overhead reach', sw: 'Kunyoosha mikono juu' }, shows: { en: 'A standing figure raises both arms forward and overhead, holds, and lowers them.', sw: 'Umbo lililosimama linainua mikono yote mbele hadi juu ya kichwa, linashikilia, kisha linaishusha.' } },
  'knee-to-chest': { name: { en: 'Knee to chest', sw: 'Goti kifuani' }, shows: { en: 'A figure lying on the back draws one knee toward the chest with both hands, holds, and changes legs.', sw: 'Umbo lililolala chali linavuta goti moja kuelekea kifuani kwa mikono yote, linashikilia, kisha linabadili mguu.' } },
  stand: { name: { en: 'Stand and breathe', sw: 'Simama na upumue' }, shows: { en: 'A figure stands tall and breathes slowly.', sw: 'Umbo limesimama wima na linapumua polepole.' } },
  wave: { name: { en: 'Hello', sw: 'Karibu' }, shows: { en: 'A standing figure lifts one hand and waves hello.', sw: 'Umbo lililosimama linainua mkono mmoja na kupunga kusalimia.' } },
  cheer: { name: { en: 'Well done', sw: 'Hongera' }, shows: { en: 'A standing figure lifts both arms overhead to celebrate, then lowers them.', sw: 'Umbo lililosimama linainua mikono yote juu kushangilia, kisha linaishusha.' } },
}

// Matched in order against the exercise name a clinician or routine uses.
const BY_NAME: [RegExp, ClipId][] = [
  [/knee ext/, 'knee-extension'], [/heel raise|calf raise/, 'heel-raise'], [/sit to stand|sit-to-stand|chair stand/, 'sit-to-stand'],
  [/shoulder roll/, 'shoulder-roll'], [/wall (press|push)/, 'wall-pushup'], [/ankle circle/, 'ankle-circles'], [/side reach|side bend/, 'side-reach'],
  [/hip circle/, 'hip-circles'], [/dumbbell squat|squat with dumbbell/, 'squat-dumbbell'], [/squat/, 'squat'], [/bridge/, 'bridge'],
  [/calf stretch/, 'calf-stretch'], [/neck/, 'neck-stretch'], [/overhead reach|desk stretch/, 'overhead-reach'], [/knee to chest/, 'knee-to-chest'],
  [/walk|march/, 'walk'], [/breath/, 'breathe'], [/stand tall|posture/, 'stand'],
]
/** The clip for a named exercise, or null when there is no animation for it. */
export const clipForExercise = (name: string): ClipId | null => {
  const n = name.toLowerCase()
  return BY_NAME.find(([re]) => re.test(n))?.[1] ?? null
}

let gl: boolean | null = null
/** Whether this browser can draw the 3D guide. Checked once. */
export function webglAvailable(): boolean {
  if (gl !== null) return gl
  try {
    const c = document.createElement('canvas'), probe = c.getContext('webgl2') ?? c.getContext('webgl')
    gl = !!probe
    // The probe is not needed again: its context is handed straight back rather than left to be collected.
    probe?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch { gl = false }
  return gl
}
