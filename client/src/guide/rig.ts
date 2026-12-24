/** The mannequin: a joint hierarchy with simple rounded shapes hung on it. About 7.5 heads tall. */
import { CylinderGeometry, Group, Mesh, MeshStandardMaterial, Object3D, SphereGeometry, type BufferGeometry, type Material } from 'three'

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

export interface Rig {
  root: Group
  joints: Record<Joint, Object3D>
  /** Scaled a little on each breath. */
  ribs: Mesh
  dispose: () => void
}

export function buildRig(): Rig {
  // One matte teal for the whole figure, a shade deeper at the joints so the way it bends stays readable.
  const body = new MeshStandardMaterial({ color: 0x2f7b7e, roughness: 0.78, metalness: 0 })
  const joint = new MeshStandardMaterial({ color: 0x276a6d, roughness: 0.78, metalness: 0 })
  const owned: (BufferGeometry | Material)[] = [body, joint]
  const ball = new SphereGeometry(1, 32, 20)
  owned.push(ball)

  const mesh = (g: BufferGeometry, m: Material) => { const o = new Mesh(g, m); o.castShadow = true; return o }
  const blob = (parent: Object3D, sx: number, sy: number, sz: number, y = 0, z = 0, m: Material = body) => {
    const o = mesh(ball, m); o.scale.set(sx, sy, sz); o.position.set(0, y, z); parent.add(o); return o
  }
  // A tapered segment hanging down from its joint. Left and right limbs share one geometry.
  const tubes = new Map<string, CylinderGeometry>()
  const tube = (parent: Object3D, top: number, bottom: number, length: number) => {
    const key = `${top}/${bottom}/${length}`
    let g = tubes.get(key)
    if (!g) { g = new CylinderGeometry(top, bottom, length, 24, 1, true); g.translate(0, -length / 2, 0); tubes.set(key, g); owned.push(g) }
    const o = mesh(g, body); parent.add(o); return o
  }
  const node = (parent: Object3D, x: number, y: number, z = 0) => { const o = new Object3D(); o.position.set(x, y, z); parent.add(o); return o }

  const root = new Group()
  const pelvis = node(root, 0, DIM.pelvisY)
  const spine = node(pelvis, 0, DIM.spine)
  const chest = node(spine, 0, DIM.chest)
  const neck = node(chest, 0, DIM.neckY)
  const head = node(neck, 0, DIM.head)

  blob(pelvis, 0.16, 0.12, 0.108, -0.014)
  blob(spine, 0.132, 0.16, 0.094, 0.045)
  const ribs = blob(chest, RIBS[0], RIBS[1], RIBS[2], 0.062)
  tube(neck, 0.047, 0.054, 0.13).position.y = 0.09
  blob(head, 0.09, 0.115, 0.1, 0.105, 0.008)

  const joints = { pelvis, spine, chest, neck, head } as Record<Joint, Object3D>
  for (const side of ['L', 'R'] as const) {
    const s = side === 'L' ? 1 : -1
    const sh = node(chest, s * DIM.clavicle, DIM.shoulderY)
    const reach = DIM.shoulderX - DIM.clavicle
    const arm = node(sh, s * reach, 0)
    const fore = node(arm, 0, -DIM.upper)
    const hand = node(fore, 0, -DIM.fore)
    // The shoulder girdle: it rides on the collarbone joint, so a shrug or a shoulder roll shows.
    const girdle = blob(sh, reach * 0.62 + 0.03, 0.062, 0.074, -0.006)
    girdle.position.x = s * reach * 0.5
    blob(arm, 0.06, 0.06, 0.06, 0, 0, joint)
    tube(arm, 0.052, 0.042, DIM.upper)
    blob(fore, 0.044, 0.044, 0.044, 0, 0, joint)
    tube(fore, 0.041, 0.031, DIM.fore)
    blob(hand, 0.033, 0.033, 0.033, 0, 0, joint)
    blob(hand, 0.024, 0.07, 0.044, -0.075)

    const leg = node(pelvis, s * DIM.hipX, -DIM.hipDrop)
    const shin = node(leg, 0, -DIM.thigh)
    const foot = node(shin, 0, -DIM.shin)
    blob(leg, 0.088, 0.088, 0.088)
    tube(leg, 0.084, 0.058, DIM.thigh)
    blob(shin, 0.061, 0.061, 0.061, 0, 0, joint)
    tube(shin, 0.056, 0.04, DIM.shin)
    blob(foot, 0.044, 0.044, 0.044, 0, 0, joint)
    // Heel to the ball of the foot, with its underside on the floor. The toes have their own joint, so
    // they stay flat on the floor when the heel lifts.
    blob(foot, 0.05, 0.036, 0.102, -DIM.ankle + 0.036, 0.04)
    const toe = node(foot, 0, DIM.toe - DIM.ankle, DIM.ball)
    blob(toe, 0.05, 0.022, 0.05, 0.022 - DIM.toe, 0.022)

    Object.assign(joints, { [`sh${side}`]: sh, [`arm${side}`]: arm, [`fore${side}`]: fore, [`hand${side}`]: hand, [`leg${side}`]: leg, [`shin${side}`]: shin, [`foot${side}`]: foot, [`toe${side}`]: toe })
  }
  return { root, joints, ribs, dispose: () => owned.forEach((o) => o.dispose()) }
}
