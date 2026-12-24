/** The colours and materials the character is made of, and the list of what to free when it goes. */
import { Mesh, MeshLambertMaterial, MeshStandardMaterial, type BufferGeometry, type Material, type Object3D } from 'three'
import { hex, type Shape } from './build'

/**
 * The colour of each material before light falls on it. The studio's key light is strong, so these are a little
 * deeper than what the screen shows: the lit side of the face reads near #B87352, the shirt #15181D to #1F2228,
 * the jeans about #254E8F and the top of a shoe #F5F2EE.
 */
export const TONE = {
  skin: hex(0xa96846), palm: hex(0xc48a68), hair: hex(0x1a1412),
  tee: hex(0x1e2127), jeans: hex(0x234b8f), shoe: hex(0xdad7d2), sole: hex(0xe4e1dc), red: hex(0xc93a36), green: hex(0x2f9a5b), gold: hex(0xc9a24b),
  white: hex(0xf3eee8), iris: hex(0x4a2c1b), pupil: hex(0x0d0908),
}

export class Kit {
  private owned: { dispose: () => void }[] = []
  // Every part takes its colour from its vertices, so parts that feel alike share one material.
  readonly skin = this.keep(new MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 }))
  // Cloth takes light softly and gives back no shine, so a black shirt stays black.
  readonly cloth = this.keep(new MeshLambertMaterial({ vertexColors: true }))
  readonly leather = this.keep(new MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0 }))
  readonly hair = this.keep(new MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0 }))
  readonly gloss = this.keep(new MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0 }))
  readonly metal = this.keep(new MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.35 }))

  keep<T extends { dispose: () => void }>(o: T) { this.owned.push(o); return o }
  geometry(shape: Shape) { return this.keep(shape.geometry()) }
  /** Hangs a part on a joint. `mirror` shows the left part's geometry on the right. */
  mesh(parent: Object3D, geometry: BufferGeometry, material: Material, o: { mirror?: boolean; shadow?: boolean } = {}) {
    const m = new Mesh(geometry, material)
    m.castShadow = o.shadow ?? true
    if (o.mirror) m.scale.x = -1
    parent.add(m)
    return m
  }
  dispose() { this.owned.forEach((o) => o.dispose()) }
}
