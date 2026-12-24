/** Turns a clip's keyframes into a pose at any moment and puts the mannequin in it. */
import { Euler, MathUtils, Matrix4, Quaternion, Vector3 } from 'three'
import type { Clip, Ease, Limb, Pose, Target, V3 } from './clips'
import { DIM, JOINTS, RIBS, type Joint, type Rig } from './rig'

interface Aim { p: Vector3; pole: Vector3; pitch: number; yaw: number; fingers: Vector3 | null; palm: Vector3 | null; space: 'world' | 'pelvis' }
interface Frame { t: number; ease: Ease; q: Quaternion[]; pos: Vector3; breath: number; ik: (Aim | null)[] }
export interface Compiled { duration: number; frames: Frame[] }

const LIMBS: Limb[] = ['footL', 'footR', 'handL', 'handR']
const CHAIN: Record<Limb, { upper: Joint; lower: Joint; end: Joint; toe?: Joint; a: number; b: number; hinge: 1 | -1; pole: V3 }> = {
  footL: { upper: 'legL', lower: 'shinL', end: 'footL', toe: 'toeL', a: DIM.thigh, b: DIM.shin, hinge: 1, pole: [0, 0, 1] },
  footR: { upper: 'legR', lower: 'shinR', end: 'footR', toe: 'toeR', a: DIM.thigh, b: DIM.shin, hinge: 1, pole: [0, 0, 1] },
  handL: { upper: 'armL', lower: 'foreL', end: 'handL', a: DIM.upper, b: DIM.fore, hinge: -1, pole: [0.5, -0.3, -1] },
  handR: { upper: 'armR', lower: 'foreR', end: 'handR', a: DIM.upper, b: DIM.fore, hinge: -1, pole: [-0.5, -0.3, -1] },
}
const EASE: Record<Ease, (u: number) => number> = {
  linear: (u) => u,
  inOut: (u) => 0.5 - 0.5 * Math.cos(Math.PI * u),
  in: (u) => 1 - Math.cos((Math.PI * u) / 2),
  out: (u) => Math.sin((Math.PI * u) / 2),
}
const euler = new Euler()
const quat = (v: V3 | undefined) => (v ? new Quaternion().setFromEuler(euler.set(MathUtils.degToRad(v[0]), MathUtils.degToRad(v[1]), MathUtils.degToRad(v[2]), 'XYZ')) : new Quaternion())
const aim = (limb: Limb, t: Target | undefined): Aim | null =>
  t ? {
    p: new Vector3(...t.p), pole: new Vector3(...(t.pole ?? CHAIN[limb].pole)), pitch: t.pitch ?? 0, yaw: t.yaw ?? 0,
    fingers: t.fingers ? new Vector3(...t.fingers) : null, palm: t.palm ? new Vector3(...t.palm) : null, space: t.space ?? 'world',
  } : null

const mix = (a: number, b: number, u: number) => a + (b - a) * u
const mix3 = (a: V3 | undefined, b: V3 | undefined, u: number): V3 => { const x = a ?? [0, 0, 0], y = b ?? [0, 0, 0]; return [mix(x[0], y[0], u), mix(x[1], y[1], u), mix(x[2], y[2], u)] }
/** A pose part of the way between two keys, angle by angle. Used to steer long swings the way they were written. */
function between(a: Pose, b: Pose, u: number): Pose {
  const out: Pose = { pos: mix3(a.pos, b.pos, u), breath: mix(a.breath ?? 0, b.breath ?? 0, u), ik: {} }
  for (const j of JOINTS) out[j] = mix3(a[j], b[j], u)
  for (const l of LIMBS) {
    const x = a.ik?.[l], y = b.ik?.[l]
    if (!x || !y) continue
    out.ik![l] = {
      space: y.space, p: mix3(x.p, y.p, u), pole: mix3(x.pole ?? CHAIN[l].pole, y.pole ?? CHAIN[l].pole, u), pitch: mix(x.pitch ?? 0, y.pitch ?? 0, u), yaw: mix(x.yaw ?? 0, y.yaw ?? 0, u),
      ...(x.fingers && y.fingers && x.palm && y.palm ? { fingers: mix3(x.fingers, y.fingers, u), palm: mix3(x.palm, y.palm, u) } : {}),
    }
  }
  return out
}
const STEPS = 12

export function compile(clip: Clip): Compiled {
  const full = (over: Pose): Pose => ({ ...clip.base, ...over, ik: { ...clip.base.ik, ...over.ik } })
  const frame = (t: number, ease: Ease, pose: Pose): Frame =>
    ({ t, ease, q: JOINTS.map((j) => quat(pose[j])), pos: new Vector3(...(pose.pos ?? [0, 0, 0])), breath: pose.breath ?? 0, ik: LIMBS.map((l) => aim(l, pose.ik?.[l])) })
  // Close the loop on the first key, so the end and the start are the same pose.
  const keys = [...clip.keys, { ...clip.keys[0], t: clip.duration }].map((k) => ({ t: k.t, ease: k.ease ?? 'inOut', pose: full(k.pose) }))
  const frames: Frame[] = [frame(0, 'linear', keys[0].pose)]
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1], b = keys[i]
    // The shortest turn between two keys is not always the one meant (an arm lifted overhead could
    // swing behind the back). Where a joint turns far, the swing is cut into short steps along its written angles.
    const far = JOINTS.some((j) => quat(a.pose[j]).angleTo(quat(b.pose[j])) > MathUtils.degToRad(80))
    if (far) for (let k = 1; k < STEPS; k++) frames.push(frame(mix(a.t, b.t, k / STEPS), 'linear', between(a.pose, b.pose, EASE[b.ease](k / STEPS))))
    frames.push(frame(b.t, far ? 'linear' : b.ease, b.pose))
  }
  return { duration: clip.duration, frames }
}

const A = new Vector3(), T = new Vector3(), K = new Vector3(), dir = new Vector3(), side = new Vector3(), hinge = new Vector3()
const x = new Vector3(), y = new Vector3(), z = new Vector3(), m = new Matrix4(), world = new Quaternion(), parent = new Quaternion(), upperWorld = new Quaternion(), lowerWorld = new Quaternion()
const p = new Vector3(), pole = new Vector3(), fingers = new Vector3(), palm = new Vector3(), q = new Quaternion()
const X = new Vector3(1, 0, 0)

/**
 * Points a two-bone limb at a target: the usual triangle solution, with the knee or elbow toward `pole`.
 * A foot then keeps its own angle to the floor, and a hand its own grip, whatever the limb does.
 */
function solve(rig: Rig, limb: Limb, target: Vector3, toward: Vector3, pitch: number, yaw: number, grip: boolean) {
  const c = CHAIN[limb], upper = rig.joints[c.upper], lower = rig.joints[c.lower], end = rig.joints[c.end]
  upper.getWorldPosition(A)
  dir.copy(target).sub(A)
  const reach = MathUtils.clamp(dir.length(), Math.abs(c.a - c.b) + 0.01, (c.a + c.b) * 0.9995)
  dir.normalize()
  side.copy(toward).addScaledVector(dir, -toward.dot(dir))
  if (side.lengthSq() < 1e-6) side.set(0, 0, 1).addScaledVector(dir, -dir.z)
  side.normalize()
  const bend = Math.acos(MathUtils.clamp((c.a * c.a + reach * reach - c.b * c.b) / (2 * c.a * reach), -1, 1))
  K.copy(A).addScaledVector(dir, c.a * Math.cos(bend)).addScaledVector(side, c.a * Math.sin(bend))
  T.copy(A).addScaledVector(dir, reach)
  hinge.crossVectors(side, dir).normalize().multiplyScalar(c.hinge)

  // Each bone hangs down its own -y, so +y points back up the bone.
  y.copy(A).sub(K).normalize(); z.crossVectors(hinge, y)
  upperWorld.setFromRotationMatrix(m.makeBasis(hinge, y, z))
  upper.parent!.getWorldQuaternion(parent)
  upper.quaternion.copy(parent.invert()).multiply(upperWorld)

  y.copy(K).sub(T).normalize(); z.crossVectors(hinge, y)
  lowerWorld.setFromRotationMatrix(m.makeBasis(hinge, y, z))
  lower.quaternion.copy(upperWorld.invert()).multiply(lowerWorld)

  if (c.toe) {
    world.setFromEuler(euler.set(MathUtils.degToRad(pitch), MathUtils.degToRad(yaw), 0, 'YXZ'))
    end.quaternion.copy(lowerWorld.invert()).multiply(world)
    // With the heel up, the foot bends at the ball and the toes stay flat on the floor.
    rig.joints[c.toe].quaternion.setFromAxisAngle(X, -MathUtils.degToRad(MathUtils.clamp(pitch, 0, 70)))
  } else if (grip) {
    // The hand hangs down its own -y, flat across its own x. Hanging at the side, each palm faces the body.
    y.copy(fingers).normalize().negate()
    x.copy(palm).addScaledVector(y, -palm.dot(y)).normalize()
    if (limb === 'handL') x.negate()
    z.crossVectors(x, y)
    world.setFromRotationMatrix(m.makeBasis(x, y, z))
    end.quaternion.copy(lowerWorld.invert()).multiply(world)
  }
}

/** Poses the rig at `time` seconds into the loop. */
export function applyPose(rig: Rig, clip: Compiled, time: number) {
  const f = clip.frames
  const t = ((time % clip.duration) + clip.duration) % clip.duration
  let i = 0
  while (i < f.length - 2 && f[i + 1].t <= t) i++
  const a = f[i], b = f[i + 1]
  const u = EASE[b.ease](b.t > a.t ? MathUtils.clamp((t - a.t) / (b.t - a.t), 0, 1) : 0)

  JOINTS.forEach((j, k) => rig.joints[j].quaternion.slerpQuaternions(a.q[k], b.q[k], u))
  rig.joints.pelvis.position.set(0, DIM.pelvisY, 0).add(p.lerpVectors(a.pos, b.pos, u))
  const breath = MathUtils.lerp(a.breath, b.breath, u)
  // Breathing in widens the ribs a little and lifts the front of the chest.
  rig.ribs.scale.set(RIBS[0] * (1 + 0.035 * breath), RIBS[1] * (1 + 0.015 * breath), RIBS[2] * (1 + 0.13 * breath))
  rig.ribs.position.z = 0.012 * breath

  rig.root.updateMatrixWorld(true)
  LIMBS.forEach((limb, k) => {
    const from = a.ik[k], to = b.ik[k]
    if (!from || !to) return
    p.lerpVectors(from.p, to.p, u); pole.lerpVectors(from.pole, to.pole, u)
    const grip = !!(from.fingers && to.fingers && from.palm && to.palm)
    if (grip) { fingers.lerpVectors(from.fingers!, to.fingers!, u); palm.lerpVectors(from.palm!, to.palm!, u) }
    if (to.space === 'pelvis') {
      rig.joints.pelvis.localToWorld(p); rig.joints.pelvis.getWorldQuaternion(q)
      pole.applyQuaternion(q); fingers.applyQuaternion(q); palm.applyQuaternion(q)
    }
    solve(rig, limb, p, pole, MathUtils.lerp(from.pitch, to.pitch, u), MathUtils.lerp(from.yaw, to.yaw, u), grip)
  })
  rig.root.updateMatrixWorld(true)
}
