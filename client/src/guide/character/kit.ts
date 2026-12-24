/** The colours and materials the character is made of, and the list of what to free when it goes. */
import { Mesh, MeshStandardMaterial, type BufferGeometry, type Material, type Object3D } from 'three'
import { hex, type Shape } from './build'

/** What each part should read as on screen, under the studio's lights. */
export const TONE = {
  skin: hex(0x8e5a40), palm: hex(0xb07a5c), lip: hex(0x7a4034), hair: hex(0x1a1412),
  tee: hex(0x15181d), jeans: hex(0x254e8f), shoe: hex(0xf5f2ee), sole: hex(0xfbfaf8), red: hex(0xc93a36), green: hex(0x2f9a5b), gold: hex(0xc9a24b),
  white: hex(0xf3eee8), iris: hex(0x4a2c1b), pupil: hex(0x0d0908),
}

export class Kit {
  private owned: { dispose: () => void }[] = []
  // Every part takes its colour from its vertices, so parts that feel alike share one material.
  readonly skin = this.keep(new MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 }))
  readonly cloth = this.keep(new MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }))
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
