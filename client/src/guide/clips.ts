/**
 * Movement clips. Each one is a loop of keyframes: joint rotations in degrees, a pelvis offset in
 * metres, and optional hand or foot targets that keep a limb planted (solved in pose.ts).
 *
 * Conventions for a left limb (the right side is the mirror image):
 *   sh    y > 0 draws the shoulder back, z > 0 lifts it toward the ear
 *   arm   x < 0 lifts it forward, z > 0 lifts it out to the side
 *   fore  x < 0 bends the elbow        shin  x > 0 bends the knee
 *   leg   x < 0 lifts the thigh forward, z > 0 moves it out to the side
 *   foot  x > 0 points the toes down   toe   x < 0 bends the toes up
 *   pelvis, spine, chest, neck, head: x > 0 bows forward, z < 0 leans to the figure's left, y > 0 turns left
 *
 * Timing: at normal tempo a clip runs at the pace of a real, unhurried demonstration. A hold or pause that
 * the on-screen cue or a clinician's text names lasts as long here as it says; guideClips.test.ts holds them there.
 */
import type { Bi } from '../lib/i18n'
import type { ClipId } from './catalog'
import { DIM, RIBS, type Joint } from './rig'

export type V3 = [number, number, number]
export type Limb = 'footL' | 'footR' | 'handL' | 'handR'
export type Ease = 'inOut' | 'linear' | 'in' | 'out'
export interface Target {
  /** Where the ankle or wrist goes. */
  p: V3
  /** Read `p` in world space (default) or relative to a joint that moves. */
  space?: 'world' | 'pelvis'
  /** Direction the knee or elbow points. */
  pole?: V3
  /** Feet only: toes-down angle and turn-out, in degrees. The toes stay flat while the heel is up. */
  pitch?: number
  yaw?: number
  /** Hands only: the way the fingers point and the way the palm faces. The hand then keeps that grip whatever the arm does. */
  fingers?: V3
  palm?: V3
}
export type Pose = Partial<Record<Joint, V3>> & { pos?: V3; breath?: number; ik?: Partial<Record<Limb, Target>> }
interface Key { t: number; pose: Pose; ease?: Ease }
/** A named part of the movement, from `at` seconds until the next one starts. `side` is the limb doing it, where the clip changes sides. */
export interface Phase { at: number; name: Bi; side?: 'L' | 'R' }
export type PropKind = 'chair' | 'wall' | 'mat' | 'dumbbells'
export interface Clip {
  id: ClipId
  /** Seconds for one loop at normal tempo. */
  duration: number
  /** Every key starts from this pose and changes only what it names. */
  base: Pose
  /** The first key is at t = 0. The loop closes back onto it. */
  keys: Key[]
  /** What the scrubber calls each part of the loop: the first starts at 0. Left out where the movement is one continuous cycle. */
  phases?: Phase[]
  props?: { kind: PropKind; z?: number }[]
  /** Default camera angle in degrees round the figure: 0 is face on, 90 is the figure's left side. */
  azimuth: number
  /** The moment shown when the clip is not playing. */
  poster: number
}

/** Sizes of the props the clips are written against, in metres: mat thickness, seat height, top of the chair back. The stage builds them to match. */
export const MAT = 0.014, SEAT = 0.432, CHAIR_BACK = 0.92

// ---- helpers ---------------------------------------------------------------
const rad = (d: number) => (d * Math.PI) / 180, deg = (r: number) => (r * 180) / Math.PI
const sin = (d: number) => Math.sin(rad(d)), cos = (d: number) => Math.cos(rad(d))
const SIDE: Record<string, string> = { L: 'R', R: 'L' }
const flip = (k: string) => k.replace(/[LR]$/, (s) => SIDE[s])
const across = (v: V3 | undefined): V3 | undefined => v && [-v[0], v[1], v[2]]
const mirrorTarget = (t: Target): Target => ({ ...t, p: across(t.p)!, pole: across(t.pole), fingers: across(t.fingers), palm: across(t.palm), yaw: t.yaw === undefined ? undefined : -t.yaw })

/** The same pose with left and right exchanged. */
function mirror(pose: Pose): Pose {
  const out: Pose = {}
  for (const [k, v] of Object.entries(pose)) {
    if (k === 'pos') out.pos = across(v as V3)
    else if (k === 'breath') out.breath = v as number
    else if (k === 'ik') out.ik = Object.fromEntries(Object.entries(v as NonNullable<Pose['ik']>).map(([limb, t]) => [flip(limb), mirrorTarget(t)]))
    else out[flip(k) as Joint] = [(v as V3)[0], -(v as V3)[1], -(v as V3)[2]]
  }
  return out
}
/** Both sides at once, written for the left. */
const both = (name: 'sh' | 'arm' | 'fore' | 'hand' | 'leg' | 'shin' | 'foot', v: V3): Pose => ({ [`${name}L`]: v, [`${name}R`]: [v[0], -v[1], -v[2]] })
const feet = (x: number, z = 0, yaw = 0, pole?: V3, y: number = DIM.ankle): NonNullable<Pose['ik']> => ({ footL: { p: [x, y, z], yaw, pole }, footR: mirrorTarget({ p: [x, y, z], yaw, pole }) })
const hands = (t: Target): NonNullable<Pose['ik']> => ({ handL: t, handR: mirrorTarget(t) })
/** One side, then the mirror image, as one loop of twice the length. */
const alternate = (half: Key[], length: number): Key[] => [...half, ...half.map((k) => ({ ...k, t: k.t + length, pose: mirror(k.pose) }))]
/** `n` evenly spaced keys of a continuous motion, from `from` up to (not including) `to`. */
const sample = (from: number, to: number, n: number, fn: (u: number) => Pose): Key[] =>
  Array.from({ length: n }, (_, i) => ({ t: from + ((to - from) * i) / n, pose: fn(i / n), ease: 'linear' as const }))
const smooth = (u: number) => 0.5 - 0.5 * Math.cos(Math.PI * u)
/** Names for the parts of a movement, as the scrubber shows them. */
const PART = {
  rise: { en: 'Rise', sw: 'Inuka' }, hold: { en: 'Hold', sw: 'Shikilia' }, pause: { en: 'Pause', sw: 'Tulia' }, lower: { en: 'Lower', sw: 'Shusha' }, lift: { en: 'Lift', sw: 'Inua' },
  reach: { en: 'Reach', sw: 'Nyoosha' }, back: { en: 'Return', sw: 'Rudi' }, straighten: { en: 'Straighten', sw: 'Nyoosha' }, circle: { en: 'Circle', sw: 'Zungusha' },
  lean: { en: 'Lean', sw: 'Inama' }, stand: { en: 'Stand', sw: 'Simama' }, sit: { en: 'Sit', sw: 'Keti' }, squat: { en: 'Squat', sw: 'Chuchumaa' }, bend: { en: 'Bend', sw: 'Kunja' }, press: { en: 'Press', sw: 'Sukuma' },
  stepBack: { en: 'Step back', sw: 'Rudi nyuma' }, stepIn: { en: 'Step in', sw: 'Rudi mbele' }, tilt: { en: 'Tilt', sw: 'Inamisha' }, draw: { en: 'Draw in', sw: 'Vuta' },
  breatheIn: { en: 'Breathe in', sw: 'Vuta pumzi' }, breatheOut: { en: 'Breathe out', sw: 'Toa pumzi' },
  up: { en: 'Up', sw: 'Juu' }, backward: { en: 'Back', sw: 'Nyuma' }, down: { en: 'Down', sw: 'Chini' }, forward: { en: 'Forward', sw: 'Mbele' },
  oneWay: { en: 'One way', sw: 'Upande mmoja' }, otherWay: { en: 'Other way', sw: 'Upande mwingine' },
} satisfies Record<string, Bi>
/** The parts of one side, then the same parts for the other side, `length` seconds later. */
const eachSide = (first: 'L' | 'R', length: number, parts: [number, Bi][]): Phase[] =>
  [first, SIDE[first] as 'L' | 'R'].flatMap((side, i) => parts.map(([at, name]) => ({ at: at + i * length, name, side })))
/** A steady pace that builds up over the first `ramp` of the way and eases off over the last. */
const cruise = (u: number, ramp: number) => {
  const pace = 1 / (1 - ramp), eased = (x: number) => pace * (x / 2 - (ramp / (2 * Math.PI)) * Math.sin((Math.PI * x) / ramp))
  return u < ramp ? eased(u) : u > 1 - ramp ? 1 - eased(1 - u) : pace * (u - ramp / 2)
}

// Standing at ease. The pelvis sits a millimetre low, so the knees are soft and both feet reach the floor.
const REST: Pose = { pos: [0, -0.001, 0], ...both('arm', [0, 0, 7]), ...both('fore', [-8, 0, 0]) }
const STANCE = feet(0.11, 0, 6)

// Seated on the chair: the thighs rest on the seat and slope a little, so both feet are flat on the floor.
const SIT_Y = SEAT + 0.084 + DIM.hipDrop - DIM.pelvisY, SIT_HIP = 90 - deg(Math.asin((SEAT + 0.084 - DIM.ankle - DIM.shin) / DIM.thigh))
// Palms down on the thighs.
const ON_THIGHS = hands({ p: [0.122, 0.612, 0.17], pole: [1, -0.2, -1], fingers: [-0.06, -0.19, 0.98], palm: [0, -1, 0] })
const SEATED: Pose = { pos: [0, SIT_Y, 0], ...both('leg', [-SIT_HIP, 0, 4]), ...both('shin', [SIT_HIP, 0, 0]), ik: ON_THIGHS }

// Lying on the back on the mat, head toward -z. `LIE` is the height of the line through hips and shoulders.
const LIE = MAT + RIBS[2], TORSO = DIM.spine + DIM.chest + DIM.shoulderY
// Palms down on the mat beside the hips.
const ON_MAT = hands({ p: [0.265, MAT + 0.034, 0.05], pole: [1, 0.3, 0], fingers: [0.05, -0.13, 0.99], palm: [0, -1, 0] })

// ---- clips -----------------------------------------------------------------
// Forward, up toward the ears, back, and down. The arms hang from the shoulders and do not swing.
const roll = (u: number): Pose => {
  // The turn slows a little at the top and at the bottom, where the movement is easiest to read.
  const a = 360 * (u + (0.4 * Math.sin(4 * Math.PI * u)) / (4 * Math.PI)), up = 14 + 18 * sin(a), back = -22 * cos(a)
  return {
    ...both('sh', [0, back, up]), ...both('arm', [0, 0, 7 - 0.88 * up]), ...both('fore', [-8 - 0.35 * Math.max(0, up), 0, 0]),
    // The chest opens as the shoulders draw back; the breath goes out as they drop.
    chest: [-0.14 * back, 0, 0], neck: [0.08 * back, 0, 0], breath: 0.5 + 0.5 * sin(a - 15),
  }
}
const shoulderRoll: Clip = {
  id: 'shoulder-roll', duration: 3.2, azimuth: 30, poster: 0.8,
  base: { ...REST, ik: STANCE },
  keys: sample(0, 3.2, 40, roll),
  phases: [{ at: 0, name: PART.up }, { at: 0.8, name: PART.backward }, { at: 1.6, name: PART.down }, { at: 2.4, name: PART.forward }],
}

const reach: Pose = {
  pos: [-0.035, -0.005, 0], pelvis: [0, 0, -3], spine: [0, 0, -9], chest: [0, 0, -11], neck: [0, 0, -5],
  armR: [0, 0, -175], foreR: [-12, 0, 0], shR: [0, 0, -12], armL: [0, 0, 30], breath: 0.6,
}
const sideReach: Clip = {
  id: 'side-reach', duration: 11.8, azimuth: 0, poster: 3,
  base: { ...REST, ik: feet(0.13, 0, 6) },
  // The arm travels a long way, so each way takes close to two seconds: any quicker and the hand would whip.
  keys: alternate([{ t: 0, pose: {} }, { t: 0.3, pose: {} }, { t: 2.2, pose: reach }, { t: 3.8, pose: { ...reach, breath: 0.2 } }, { t: 5.7, pose: {} }], 5.9),
  phases: eachSide('R', 5.9, [[0, PART.reach], [2.2, PART.hold], [3.8, PART.back]]),
}

// The hands rest on the hip bones and ride with them.
const ON_HIPS = hands({ p: [0.187, 0.066, 0.002], space: 'pelvis', pole: [1, 0.1, -0.7], fingers: [-0.5, -0.35, 0.8], palm: [-0.71, -0.4, -0.58] })
const hipPose = (a: number): Pose => ({
  pos: [0.08 * cos(a), -0.015, 0.065 * sin(a)],
  pelvis: [-3.5 * sin(a), 0, 4.5 * cos(a)], spine: [-5 * sin(a), 0, 6 * cos(a)], chest: [-1.5 * sin(a), 0, 1.5 * cos(a)],
})
const hipCircles: Clip = {
  id: 'hip-circles', duration: 9.2, azimuth: 26, poster: 0,
  base: { ik: { ...feet(0.15, 0, 8), ...ON_HIPS } },
  // Two circles one way at an even pace, about 1.9 s a circle, then two the other way.
  keys: [...sample(0, 4.6, 44, (u) => hipPose(720 * cruise(u, 0.18))), ...sample(4.6, 9.2, 44, (u) => hipPose(-720 * cruise(u, 0.18)))],
  phases: [{ at: 0, name: PART.oneWay }, { at: 4.6, name: PART.otherWay }],
}

const armsUp: Pose = { ...both('arm', [0, 0, 152]), ...both('fore', [-18, 0, 0]), ...both('sh', [0, 0, 8]), breath: 1, spine: [-2, 0, 0], chest: [-3, 0, 0], head: [-5, 0, 0] }
// A calm breath, not a movement to hurry: four seconds in as the arms rise, six out as they come down.
const breathe: Clip = {
  id: 'breathe', duration: 10, azimuth: 26, poster: 4,
  base: { ...REST, ik: STANCE, breath: 0 },
  keys: [{ t: 0, pose: {} }, { t: 4, pose: armsUp }],
  phases: [{ at: 0, name: PART.breatheIn }, { at: 4, name: PART.breatheOut }],
}

// The thigh stays on the seat; only the knee straightens.
const kneeOut: Pose = { shinL: [8, 0, 0], footL: [-10, 0, 0] }
const kneeExtension: Clip = {
  id: 'knee-extension', duration: 11.2, azimuth: 60, poster: 2.6, props: [{ kind: 'chair' }],
  base: SEATED,
  // "Hold two seconds": the knee stays straight from 1.6 s to 3.7 s.
  keys: alternate([{ t: 0, pose: {} }, { t: 0.2, pose: {} }, { t: 1.6, pose: kneeOut }, { t: 3.7, pose: kneeOut }, { t: 5.3, pose: {} }], 5.6),
  phases: eachSide('L', 5.6, [[0, PART.straighten], [1.6, PART.hold], [3.7, PART.lower]]),
}

// The foot turns about the toe joint, which stays where it is: the ankle rises and moves forward as the heel lifts.
const onToes = (pitch: number, x: number, z = 0): Target => ({
  p: [x, DIM.toe + (DIM.ankle - DIM.toe) * cos(pitch) + DIM.ball * sin(pitch), z + DIM.ball * (1 - cos(pitch)) + (DIM.ankle - DIM.toe) * sin(pitch)], pitch,
})
/**
 * A foot taking one step from `z0` to `z1` as `s` runs from 0 to 1. The heel peels off first, the foot
 * lifts before it travels, and the toes come down first, `land` degrees ahead of the heel.
 */
const PEEL = 28
const stepping = (s: number, x: number, z0: number, z1: number, lift: number, land: number): Target => {
  if (s < 0.2) return onToes(PEEL * smooth(s / 0.2), x, z0)
  if (s > 0.85) return onToes(land, x, z1)
  const u = (s - 0.2) / 0.65, up = Math.sin(Math.PI * u), t = onToes(PEEL + (land - PEEL) * u - 8 * up, x, z0 + (z1 - z0) * smooth(u))
  return { ...t, p: [t.p[0], t.p[1] + lift * up ** 0.6, t.p[2]] }
}
// Both heels up together. The body rises with the ankles and stays over the balls of the feet.
const rise = (pitch: number): Pose => {
  const foot = onToes(pitch, 0.1)
  return { pos: [0, foot.p[1] - DIM.ankle - 0.001, foot.p[2] + 0.001 * pitch], ik: { footL: foot, footR: mirrorTarget(foot) } }
}
const HEELS_UP = 30
const heelRaise: Clip = {
  id: 'heel-raise', duration: 5, azimuth: 72, poster: 1.9, props: [{ kind: 'chair', z: 0.48 }],
  // Both hands rest on top of the chair back and stay there.
  base: { ...rise(0), ik: { ...rise(0).ik, ...hands({ p: [0.15, CHAIR_BACK + 0.043, 0.207], pole: [1, -0.6, -1], fingers: [0, -0.25, 0.97], palm: [0, -1, 0] }) } },
  keys: [
    // Up in a second, a pause on the toes, then down over two: lowering is the slow part.
    { t: 0, pose: {} }, ...sample(0.3, 1.3, 10, (u) => rise(HEELS_UP * smooth(u))),
    { t: 1.3, pose: rise(HEELS_UP), ease: 'linear' }, ...sample(2.5, 4.5, 16, (u) => rise(HEELS_UP * (1 - smooth(u)))), { t: 4.5, pose: {}, ease: 'linear' },
  ],
  phases: [{ at: 0, name: PART.rise }, { at: 1.3, name: PART.pause }, { at: 2.5, name: PART.lower }],
}

// Walking on the spot at 100 steps a minute: each foot steps up and comes back down on the same place, and the heel follows the toes.
const step = (phase: number, x: number): Target => {
  const f = phase - Math.floor(phase)
  if (f < 0.5) return stepping(f / 0.5, x, 0, 0, 0.085, 14)
  return onToes(14 * (1 - smooth(Math.min(1, (f - 0.5) / 0.12))), x)
}
const walk: Clip = {
  id: 'walk', duration: 1.2, azimuth: 58, poster: 0.36,
  base: {},
  keys: sample(0, 1.2, 48, (u) => {
    // `swing` is 1 when the left foot is highest, -1 when the right foot is.
    const swing = sin(360 * (u - 0.06))
    return {
      // The weight moves over the standing foot, and the body rides a little higher on it.
      pos: [-0.02 * swing, -0.0065 + 0.003 * cos(720 * (u - 0.31)), 0.012], pelvis: [0, -3 * swing, -1.5 * swing], spine: [0, 0, 1.5 * swing], chest: [0, 5 * swing, 0],
      ik: { footL: step(u, 0.095), footR: mirrorTarget(step(u + 0.5, 0.095)) },
      armL: [14 * swing + 2, 0, 7], foreL: [-20 + 8 * swing, 0, 0], armR: [-14 * swing + 2, 0, -7], foreR: [-20 - 8 * swing, 0, 0],
    }
  }),
}

// The feet stay planted a little behind the knees, ready to take the weight.
const FOOT_Z = 0.4, sitFeet = feet(0.125, FOOT_Z, 5, [0.1, 0.4, 1])
const atSides = (z: number): NonNullable<Pose['ik']> => hands({ p: [0.25, 0.866, z + 0.035], pole: [0.5, -0.3, -1], fingers: [0, -1, 0.06], palm: [-1, 0, 0] })
const onKnees = hands({ p: [0.128, 0.598, 0.275], pole: [1, -0.2, -1], fingers: [-0.06, -0.2, 0.98], palm: [0, -1, 0] })
const hover: Pose = { pos: [0, SIT_Y + 0.11, 0.17], pelvis: [40, 0, 0], spine: [8, 0, 0], neck: [-24, 0, 0], ik: hands({ p: [0.19, 0.66, 0.5], pole: [0.45, -0.5, -1], fingers: [0, -0.75, 0.66], palm: [-1, 0, 0] }) }
const upright: Pose = { pos: [0, -0.001, FOOT_Z - 0.01], ik: atSides(FOOT_Z - 0.01) }
const sitToStand: Clip = {
  id: 'sit-to-stand', duration: 6.7, azimuth: 60, poster: 3.2, props: [{ kind: 'chair' }],
  base: { pos: [0, SIT_Y, 0], ik: { ...sitFeet, ...ON_THIGHS } },
  keys: [
    { t: 0, pose: {} }, { t: 0.4, pose: {} },
    // Nose over toes, then the hips leave the seat.
    { t: 1.2, pose: { pelvis: [30, 0, 0], spine: [8, 0, 0], neck: [-18, 0, 0], ik: onKnees } },
    { t: 1.75, pose: hover, ease: 'in' },
    { t: 2.8, pose: upright, ease: 'out' }, { t: 3.7, pose: upright },
    // Hips back and down, touching the seat before the weight goes onto it.
    { t: 4.8, pose: hover, ease: 'in' },
    { t: 5.45, pose: { pelvis: [28, 0, 0], spine: [8, 0, 0], neck: [-16, 0, 0], ik: onKnees }, ease: 'out' },
    { t: 6.3, pose: {} },
  ],
  phases: [{ at: 0, name: PART.lean }, { at: 1.2, name: PART.rise }, { at: 2.8, name: PART.stand }, { at: 3.7, name: PART.sit }],
}

// Both hands flat on a wall an arm's length away. The body stays in one line and tips forward about the ankles.
const WALL_Z = 0.65
const onWall = (y: number, x = 0.22): NonNullable<Pose['ik']> => hands({ p: [x, y, WALL_Z - 0.034], pole: [0.75, -1, -0.25], fingers: [-0.1, 1, 0.13], palm: [0, 0, 1] })
const lean = (by: number): Pose => {
  const r = DIM.pelvisY - DIM.ankle
  return { pos: [0, r * (cos(by) - 1) - 0.001, r * sin(by)], pelvis: [by, 0, 0], neck: [-by * 0.55, 0, 0] }
}
const wallPushup: Clip = {
  id: 'wall-pushup', duration: 4.2, azimuth: 104, poster: 2, props: [{ kind: 'wall', z: WALL_Z }],
  base: { ...lean(5), ik: { ...feet(0.11), ...onWall(1.3) } },
  keys: [{ t: 0, pose: {} }, { t: 0.3, pose: {} }, { t: 1.8, pose: { ...lean(14), breath: 0.6 } }, { t: 2.2, pose: { ...lean(14), breath: 0.6 } }, { t: 3.7, pose: {} }],
  phases: [{ at: 0, name: PART.bend }, { at: 2, name: PART.press }],
}

// The thigh stays on the seat; the knee straightens enough to lift the foot, and the ankle draws two unhurried circles.
const circle = (u: number): Pose => ({ shinL: [50, 0, 0], footL: [8 + 20 * sin(360 * u), 17 * cos(360 * u), 0] })
const ankleCircles: Clip = {
  id: 'ankle-circles', duration: 10.6, azimuth: 50, poster: 2.2, props: [{ kind: 'chair' }],
  base: SEATED,
  keys: alternate([{ t: 0, pose: {} }, { t: 0.9, pose: circle(0) }, ...sample(0.9, 4.3, 30, (u) => circle(u * 2)).slice(1), { t: 4.3, pose: circle(0), ease: 'linear' }, { t: 5.1, pose: {} }], 5.3),
  phases: eachSide('L', 5.3, [[0, PART.lift], [0.9, PART.circle], [4.3, PART.lower]]),
}

const squatFeet = feet(0.17, 0, 12, [0.3, 0, 1])
const sitBack: Pose = { pos: [0, -0.25, -0.16], pelvis: [27, 0, 0], spine: [7, 0, 0], neck: [-22, 0, 0], breath: 0.7 }
const armsForward: Pose = { ...both('arm', [-118, 0, 4]), ...both('fore', [-10, 0, 0]) }
const SQUAT_PARTS: Phase[] = [{ at: 0, name: PART.squat }, { at: 2.2, name: PART.stand }]
const squat: Clip = {
  id: 'squat', duration: 4.4, azimuth: 50, poster: 2.2,
  base: { ...REST, pos: [0, -0.006, 0], ik: squatFeet },
  keys: [{ t: 0, pose: {} }, { t: 0.3, pose: {} }, { t: 2, pose: { ...sitBack, ...armsForward } }, { t: 2.4, pose: { ...sitBack, ...armsForward } }, { t: 3.9, pose: {} }],
  phases: SQUAT_PARTS,
}
const carry: Pose = { ...both('arm', [0, 0, 11]), ...both('fore', [-6, 0, 0]) }
const squatDumbbell: Clip = {
  id: 'squat-dumbbell', duration: 4.4, azimuth: 50, poster: 2.2, props: [{ kind: 'dumbbells' }],
  base: { ...carry, pos: [0, -0.006, 0], ik: squatFeet },
  keys: [{ t: 0, pose: {} }, { t: 0.3, pose: {} }, { t: 2, pose: { ...sitBack, ...both('arm', [-34, 0, 17]) } }, { t: 2.4, pose: { ...sitBack, ...both('arm', [-34, 0, 17]) } }, { t: 3.9, pose: {} }],
  phases: SQUAT_PARTS,
}

// As the hips lift, the back peels off the mat and the weight rolls onto the shoulders, which settle lower.
const shoulderLine = (tip: number) => MAT + Math.max(0.07, 0.058 + (DIM.neckY - DIM.shoulderY) * sin(tip), Math.hypot(RIBS[1] * sin(tip), RIBS[2] * cos(tip)) - (DIM.shoulderY - 0.062) * sin(tip))
const HEELS = 0.47, TRUNK_TO_KNEE = TORSO + DIM.hipDrop + DIM.thigh
// The lift at which the knees, held up by the shins, lie on the line from the shoulders through the hips.
const kneeToAnkle = (tip: number) => Math.hypot(TRUNK_TO_KNEE * cos(tip) - TORSO - HEELS, shoulderLine(tip) + TRUNK_TO_KNEE * sin(tip) - MAT - DIM.ankle)
let BRIDGE = 15
while (kneeToAnkle(BRIDGE) < DIM.shin && BRIDGE < 40) BRIDGE += 0.05
const lifted = (tip: number): Pose => {
  const y = shoulderLine(tip), neckY = y - (DIM.neckY - DIM.shoulderY) * sin(tip)
  // The chin tucks as the chest rises, so the back of the head stays on the mat.
  const nod = tip + deg(Math.asin((MAT + 0.093 - neckY) / 0.18))
  return { pos: [0, y + TORSO * sin(tip) - DIM.pelvisY, TORSO * (cos(tip) - 1)], pelvis: [-90 - tip, 0, 0], neck: [nod, 0, 0] }
}
const bridge: Clip = {
  id: 'bridge', duration: 6.3, azimuth: 80, poster: 2.8, props: [{ kind: 'mat' }],
  base: { ...lifted(0), ik: { ...feet(0.11, HEELS, 0, [0, 1, 0.2], MAT + DIM.ankle), ...ON_MAT } },
  keys: [
    // "Lift your hips, hold, lower slowly": the hold is two seconds, and the way down is slower than the way up.
    { t: 0, pose: {} }, ...sample(0.3, 1.8, 14, (u) => lifted(BRIDGE * smooth(u))),
    { t: 1.8, pose: lifted(BRIDGE), ease: 'linear' }, ...sample(3.8, 5.8, 18, (u) => lifted(BRIDGE * (1 - smooth(u)))), { t: 5.8, pose: {}, ease: 'linear' },
  ],
  phases: [{ at: 0, name: PART.lift }, { at: 1.8, name: PART.hold }, { at: 3.8, name: PART.lower }],
}

// One leg steps back and takes the stretch: knee straight, heel down, hips pressing toward the wall.
const NEAR = 0.2, BACK = -0.365
const braced = onWall(1.28, 0.2)
const mixed = (a: V3, b: V3, u: number): V3 => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]
// The right foot steps back and lands on its toes, while the weight rides on the left leg.
const stepBack = (s: number): Pose => {
  const u = smooth(s), over = 0.02 * Math.sin(Math.PI * s)
  return {
    pos: mixed([over, -0.004, NEAR - 0.01], [over, -0.04, 0.05], u), pelvis: [3 + 7 * u, 0, 0], neck: [-5 * u, 0, 0],
    ik: { footR: mirrorTarget(stepping(s, 0.1, NEAR, BACK, 0.05, 32)) },
  }
}
// Then the heel comes down as the hips settle back and press in.
const settle = (u: number): Pose => ({
  pos: mixed([0, -0.04, 0.05], [0, -0.069, -0.024], u), pelvis: [10 + 7 * u, 0, 0], neck: [-5 - 5 * u, 0, 0],
  ik: { footR: mirrorTarget(onToes(32 * (1 - u), 0.1, BACK)) },
})
const calfStretch: Clip = {
  id: 'calf-stretch', duration: 15.2, azimuth: 104, poster: 3.9, props: [{ kind: 'wall', z: WALL_Z }],
  base: { pos: [0, -0.004, NEAR - 0.01], pelvis: [3, 0, 0], ik: { ...feet(0.1, NEAR), ...braced } },
  // A stretch is held, not bounced: the step back and the step in are brisk, and the three seconds between them are still.
  keys: alternate([
    { t: 0, pose: {} }, ...sample(0.3, 1.5, 18, stepBack), ...sample(1.5, 2.4, 6, (u) => settle(smooth(u))),
    { t: 2.4, pose: settle(1), ease: 'linear' }, ...sample(5.4, 6.2, 5, (u) => settle(1 - smooth(u))),
    ...sample(6.2, 7.4, 16, (s) => stepBack(1 - s)), { t: 7.4, pose: {}, ease: 'linear' },
  ], 7.6),
  phases: eachSide('R', 7.6, [[0, PART.stepBack], [2.4, PART.hold], [5.4, PART.stepIn]]),
}

const tilt: Pose = { neck: [0, 0, -15], head: [0, 0, -17], shR: [0, 0, 4] }
const neckStretch: Clip = {
  id: 'neck-stretch', duration: 10.4, azimuth: 0, poster: 2.8, props: [{ kind: 'chair' }],
  base: SEATED,
  // The head drifts over rather than drops, and the hold keeps its length.
  keys: alternate([{ t: 0, pose: {} }, { t: 0.3, pose: {} }, { t: 1.6, pose: tilt }, { t: 4, pose: tilt }, { t: 5, pose: {} }], 5.2),
  phases: eachSide('L', 5.2, [[0, PART.tilt], [1.6, PART.hold], [4, PART.back]]),
}

const overhead: Pose = { ...both('arm', [-172, 0, 6]), ...both('fore', [-8, 0, 0]), ...both('sh', [0, 0, 10]), chest: [-3, 0, 0], head: [-6, 0, 0], breath: 1 }
const overheadReach: Clip = {
  id: 'overhead-reach', duration: 6.8, azimuth: 40, poster: 3.3,
  base: { ...REST, ik: STANCE, breath: 0 },
  keys: [{ t: 0, pose: {} }, { t: 0.3, pose: {} }, { t: 2.3, pose: overhead }, { t: 4.3, pose: overhead }, { t: 6.4, pose: {} }],
  phases: [{ at: 0, name: PART.reach }, { at: 2.3, name: PART.hold }, { at: 4.3, name: PART.lower }],
}

// The straight leg rests on the mat; the other knee is drawn in and held just below the kneecap.
const hug: Pose = {
  pos: [0, LIE - DIM.pelvisY + 0.006, 0], pelvis: [-94, 0, 0], spine: [4, 0, 0], legR: [6.2, 0, -2], legL: [-125, 0, -5], shinL: [128, 0, 0], footL: [6, 0, 0], ...both('sh', [0, -20, 0]),
  ik: {
    handL: { p: [0.124, 0.534, -0.233], pole: [1, -0.2, 0.4], fingers: [-0.2, -0.12, 0.97], palm: [-0.6, -0.8, 0] },
    handR: { p: [0, 0.534, -0.233], pole: [-1, -0.2, 0.4], fingers: [0.2, -0.12, 0.97], palm: [0.6, -0.8, 0] },
  },
}
// The knee arrives first; then the hands close on the shin from either side.
const apart: Pose = {
  ...hug,
  ik: {
    handL: { p: [0.2, 0.576, -0.215], pole: [1, -0.2, 0.4], fingers: [-0.2, -0.12, 0.97], palm: [-0.6, -0.8, 0] },
    handR: { p: [-0.085, 0.576, -0.215], pole: [-1, -0.2, 0.4], fingers: [0.2, -0.12, 0.97], palm: [0.6, -0.8, 0] },
  },
}
// On the way, the hands lift clear of the hips.
const reaching: Pose = {
  pos: [0, LIE - DIM.pelvisY + 0.003, 0], pelvis: [-92, 0, 0], spine: [2, 0, 0], legR: [4.2, 0, -2], legL: [-66, 0, -2], shinL: [98, 0, 0], footL: [10, 0, 0], ...both('sh', [0, -10, 0]),
  ik: {
    handL: { p: [0.29, 0.36, -0.1], pole: [1, 0, 0.4], fingers: [-0.2, 0.1, 0.97], palm: [-0.3, -0.95, 0] },
    handR: { p: [-0.24, 0.38, -0.1], pole: [-1, 0, 0.4], fingers: [0.2, 0.1, 0.97], palm: [0.3, -0.95, 0] },
  },
}
const kneeToChest: Clip = {
  id: 'knee-to-chest', duration: 13.2, azimuth: 70, poster: 3.4, props: [{ kind: 'mat' }],
  base: { pos: [0, LIE - DIM.pelvisY, 0], pelvis: [-90, 0, 0], neck: [-4, 0, 0], ...both('leg', [2.2, 0, 2]), ...both('foot', [16, 0, 0]), ik: ON_MAT },
  keys: alternate([
    { t: 0, pose: {} }, { t: 0.3, pose: {} }, { t: 1.15, pose: reaching, ease: 'in' }, { t: 1.85, pose: apart, ease: 'out' }, { t: 2.2, pose: hug },
    { t: 4.7, pose: hug }, { t: 5, pose: apart }, { t: 5.6, pose: reaching, ease: 'in' }, { t: 6.4, pose: {}, ease: 'out' },
  ], 6.6),
  phases: eachSide('L', 6.6, [[0, PART.draw], [2.2, PART.hold], [4.7, PART.lower]]),
}

const stand: Clip = {
  id: 'stand', duration: 7, azimuth: 28, poster: 0,
  base: { ...REST, ik: STANCE, breath: 0 },
  keys: [{ t: 0, pose: {} }, { t: 3, pose: { breath: 1, chest: [-2, 0, 0], ...both('sh', [0, 0, 3]) } }, { t: 3.5, pose: { breath: 1, chest: [-2, 0, 0], ...both('sh', [0, 0, 3]) } }, { t: 6.8, pose: {} }],
  phases: [{ at: 0, name: PART.breatheIn }, { at: 3.25, name: PART.breatheOut }],
}

// ---- not exercises: a greeting and a cheer ----------------------------------
// The right hand comes up beside the head and waves from the elbow, twice each way, and goes back to the side.
const ELBOW: V3 = [-0.4, 1.34, 0.07], SIDE_R: Target = { p: [-0.25, 0.866, 0.035], pole: [-0.5, -0.3, -1], fingers: [0, -1, 0.06], palm: [1, 0, 0] }
const waving = (lean: number): Target => ({
  p: [ELBOW[0] + DIM.fore * sin(lean), ELBOW[1] + DIM.fore * cos(lean), ELBOW[2] + 0.03], pole: [-1, -0.9, 0.1], fingers: [sin(lean), cos(lean), 0.05], palm: [0, 0.05, 1],
})
// Half way up the hand is level with the elbow, fingers out to the side: without this the fingers would flip over as they pass through.
const lifting: Target = { p: [-0.46, 1.16, 0.1], pole: [-1, -0.5, -0.2], fingers: [-1, 0.25, 0.1], palm: [0.25, -0.3, 0.9] }
const greeting = (lean: number): Pose => ({ head: [0, 0, 4], neck: [0, 0, 2], chest: [0, 0, 1.5], ik: { handR: waving(lean) } })
const WAVE = 20
const wave: Clip = {
  id: 'wave', duration: 3.6, azimuth: 14, poster: 1.5,
  base: { ...REST, ik: { ...STANCE, handR: SIDE_R } },
  keys: [
    { t: 0, pose: {} }, { t: 0.15, pose: {} },
    { t: 0.55, pose: { head: [0, 0, 2], ik: { handR: lifting } }, ease: 'in' }, { t: 0.95, pose: greeting(-WAVE), ease: 'out' },
    ...sample(0.95, 2.55, 20, (u) => greeting(-WAVE * cos(720 * u))).slice(1), { t: 2.55, pose: greeting(-WAVE), ease: 'linear' },
    { t: 2.95, pose: { head: [0, 0, 2], ik: { handR: lifting } }, ease: 'in' }, { t: 3.4, pose: {}, ease: 'out' },
  ],
  phases: [{ at: 0, name: PART.lift }, { at: 0.95, name: { en: 'Wave', sw: 'Punga' } }, { at: 2.55, name: PART.lower }],
}

// Both arms sweep out and up into a wide V, the heels lift twice, and the arms come down again.
// `up` runs from 0, arms at the sides, to 1; `heels` is how far the heels are off the floor, in degrees.
const cheering = (up: number, heels: number): Pose => ({
  ...rise(heels), ...both('arm', [0, 0, 7 + 141 * up]), ...both('fore', [-8 - 8 * up, 0, 0]), ...both('sh', [0, 0, 9 * up]),
  spine: [-2 * up, 0, 0], chest: [-4 * up, 0, 0], head: [-7 * up, 0, 0], breath: up,
})
const cheer: Clip = {
  id: 'cheer', duration: 4.6, azimuth: 16, poster: 1.9,
  base: { ...REST, ...rise(0), breath: 0 },
  keys: [
    { t: 0, pose: {} }, ...sample(0.2, 1.55, 16, (u) => cheering(smooth(u), 11 * smooth(u))),
    ...sample(1.55, 1.9, 4, (u) => cheering(1, 11 - 9 * smooth(u))), ...sample(1.9, 2.25, 4, (u) => cheering(1, 2 + 9 * smooth(u))),
    ...sample(2.25, 2.6, 4, (u) => cheering(1, 11 - 9 * smooth(u))), ...sample(2.6, 2.95, 4, (u) => cheering(1, 2 + 7 * smooth(u))),
    ...sample(2.95, 4.3, 16, (u) => cheering(1 - smooth(u), 9 * (1 - smooth(u)))), { t: 4.3, pose: {}, ease: 'linear' },
  ],
}

export const CLIPS: Record<ClipId, Clip> = {
  'shoulder-roll': shoulderRoll, 'side-reach': sideReach, 'hip-circles': hipCircles, breathe, 'knee-extension': kneeExtension, 'heel-raise': heelRaise, walk,
  'sit-to-stand': sitToStand, 'wall-pushup': wallPushup, 'ankle-circles': ankleCircles, squat, 'squat-dumbbell': squatDumbbell, bridge,
  'calf-stretch': calfStretch, 'neck-stretch': neckStretch, 'overhead-reach': overheadReach, 'knee-to-chest': kneeToChest, stand, wave, cheer,
}
