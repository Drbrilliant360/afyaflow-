/** The guide's figure: a joint hierarchy with a clothed character hung on it. About 7.5 heads tall. */
import { Group, Object3D, type Mesh, type Vector3 } from 'three'
import { dress } from './character/body'
import { Shape } from './character/build'
import { Kit, TONE } from './character/kit'

/**
 * Body measurements in metres. The figure stands on y = 0 and faces +z; its left side is +x.
 * `ball` is how far the ball of the foot lies in front of the ankle, `toe` how high the toe joint sits off the floor.
 */
export const DIM = {
  ankle: 0.075, ball: 0.135, toe: 0.02, shin: 0.415, thigh: 0.43, hipX: 0.095, hipDrop: 0.04, pelvisY: 0.96,
  spine: 0.09, chest: 0.15, shoulderY: 0.19, shoulderX: 0.185, clavicle: 0.03, upper: 0.28, fore: 0.25, neckY: 0.24, head: 0.075,
} as const

/** Half-widths of the ribcage at rest: across, up and front to back. */
export const RIBS = [0.15, 0.178, 0.104] as const

export const JOINTS = ['pelvis', 'spine', 'chest', 'neck', 'head', 'shL', 'shR', 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'legL', 'legR', 'shinL', 'shinR', 'footL', 'footR', 'toeL', 'toeR'] as const
export type Joint = (typeof JOINTS)[number]

export type Mood = 'calm' | 'smile' | 'effort'
export interface Face {
  /**
   * Moves the face on by `dt` seconds: blinks, turns the eyes toward `gaze` (a point in the world) and eases
   * the brows and mouth toward `mood`. `still` holds a quiet, friendly face with no movement of its own.
   */
  update: (dt: number, o: { gaze?: Vector3 | null; mood?: Mood; still?: boolean }) => void
}

export interface Rig {
  root: Group
  joints: Record<Joint, Object3D>
  /** Scaled a little on each breath. */
  ribs: Mesh
  face: Face
  dispose: () => void
}

export function buildRig(): Rig {
  const node = (parent: Object3D, x: number, y: number, z = 0) => { const o = new Object3D(); o.position.set(x, y, z); parent.add(o); return o }

  const root = new Group()
  const pelvis = node(root, 0, DIM.pelvisY)
  const spine = node(pelvis, 0, DIM.spine)
  const chest = node(spine, 0, DIM.chest)
  const neck = node(chest, 0, DIM.neckY)
  const head = node(neck, 0, DIM.head)

  const joints = { pelvis, spine, chest, neck, head } as Record<Joint, Object3D>
  for (const side of ['L', 'R'] as const) {
    const s = side === 'L' ? 1 : -1
    // The shoulder girdle rides on the collarbone joint, so a shrug or a shoulder roll shows.
    const sh = node(chest, s * DIM.clavicle, DIM.shoulderY)
    const arm = node(sh, s * (DIM.shoulderX - DIM.clavicle), 0)
    const fore = node(arm, 0, -DIM.upper)
    const hand = node(fore, 0, -DIM.fore)
    const leg = node(pelvis, s * DIM.hipX, -DIM.hipDrop)
    const shin = node(leg, 0, -DIM.thigh)
    const foot = node(shin, 0, -DIM.shin)
    // The toes have their own joint, so they stay flat on the floor when the heel lifts.
    const toe = node(foot, 0, DIM.toe - DIM.ankle, DIM.ball)
    Object.assign(joints, { [`sh${side}`]: sh, [`arm${side}`]: arm, [`fore${side}`]: fore, [`hand${side}`]: hand, [`leg${side}`]: leg, [`shin${side}`]: shin, [`foot${side}`]: foot, [`toe${side}`]: toe })
  }

  const kit = new Kit()
  const { ribs } = dress(joints, kit, DIM, RIBS)
  kit.mesh(head, kit.geometry(new Shape().ball(0, 0.105, 0.008, 0.09, 0.115, 0.1, TONE.skin)), kit.skin)
  return { root, joints, ribs, face: { update: () => {} }, dispose: () => kit.dispose() }
}
