/**
 * Geometry for the guide's character, made in code: every shape is a smooth grid of points with a colour
 * at each vertex, so several shapes can share one mesh and one material.
 */
import { BufferAttribute, BufferGeometry, Color, Matrix4, Vector3 } from 'three'

/** A colour, or a rule that gives one for a point on the shape (`u` runs round it, `v` along it, both 0 to 1). */
export type Paint = Color | ((p: Vector3, u: number, v: number) => Color)
export type Point = (u: number, v: number, out: Vector3) => void

export const hex = (c: number) => new Color(c)
export const shade = (c: Color, by: number) => c.clone().multiplyScalar(by)
export const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/**
 * One cross-section of a lofted shape: a rounded outline in the x-z plane at height `y`.
 * `w` is the half-width (x), `f` and `b` how far it reaches to the front (+z) and the back,
 * `e` how square it is (2 is an ellipse), `tip` how far its front edge rises and `dip` how far its back edge falls (as far as the front rises, unless given).
 * `under` marks a ring that is drawn in under a neighbouring piece. It is lit as if the wall it comes from went straight on,
 * so that no line shows where one piece hands over to the other.
 */
export interface Ring { y: number; w: number; f: number; b?: number; x?: number; z?: number; e?: number; tip?: number; dip?: number; under?: boolean }
/** How a loft ends: left open, closed by a dome `cap` metres high, or turned in as the edge of a garment `lip` metres thick. */
type End = 'open' | { cap: number } | { lip: number; depth: number; inside: Color }
interface LoftOptions { paint: Paint; around?: number; rows?: number; start?: End; end?: End; at?: Matrix4; other?: Ring[] }

const FIELDS = ['y', 'w', 'f', 'b', 'x', 'z', 'e', 'tip', 'dip'] as const
const full = (r: Ring) => ({ y: r.y, w: r.w, f: r.f, b: r.b ?? r.f, x: r.x ?? 0, z: r.z ?? 0, e: r.e ?? 2, tip: r.tip ?? 0, dip: r.dip ?? r.tip ?? 0 })
type Full = ReturnType<typeof full>
interface Row { t: number; scale: number; inset: number; lift: number; inside: boolean }

/** A smooth curve through points `[x, y]`, given with x rising, that never overshoots them. Outside the points it holds the end values. */
export function curve(points: [number, number][]) {
  const n = points.length, slope: number[] = []
  for (let k = 0; k < n; k++) {
    const before = k > 0 ? (points[k][1] - points[k - 1][1]) / (points[k][0] - points[k - 1][0]) : null
    const after = k < n - 1 ? (points[k + 1][1] - points[k][1]) / (points[k + 1][0] - points[k][0]) : null
    slope.push(before === null ? after ?? 0 : after === null ? before : before * after <= 0 ? 0 : (2 * before * after) / (before + after))
  }
  return (x: number) => {
    if (n < 2 || x <= points[0][0]) return points[0][1]
    if (x >= points[n - 1][0]) return points[n - 1][1]
    let k = 0
    while (k < n - 2 && points[k + 1][0] <= x) k++
    const h = points[k + 1][0] - points[k][0], s = (x - points[k][0]) / h, a = points[k][1], b = points[k + 1][1]
    return (2 * s ** 3 - 3 * s * s + 1) * a + (s ** 3 - 2 * s * s + s) * h * slope[k] + (-2 * s ** 3 + 3 * s * s) * b + (s ** 3 - s * s) * h * slope[k + 1]
  }
}
const through = (values: number[]) => curve(values.map((v, k) => [k, v]))
/** The outline of every ring, read anywhere along the stack: `t` counts rings from 0. */
function stack(rings: Ring[]) {
  const all = rings.map(full), curve = Object.fromEntries(FIELDS.map((k) => [k, through(all.map((r) => r[k]))])) as Record<(typeof FIELDS)[number], (t: number) => number>
  return (t: number): Full => ({ y: curve.y(t), w: curve.w(t), f: curve.f(t), b: curve.b(t), x: curve.x(t), z: curve.z(t), e: curve.e(t), tip: curve.tip(t), dip: curve.dip(t) })
}
const pow = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** (2 / e)

const a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3()

export class Shape {
  private position: number[] = []
  private normal: number[] = []
  private color: number[] = []
  private index: number[] = []
  /** A second set of positions and normals, when the shape can change from one form to another. */
  private other: { position: number[]; normal: number[] } | null = null

  get triangles() { return this.index.length / 3 }

  /**
   * A grid of `nu` by `nv` faces over a surface. `closed` joins the last column to the first; rows that
   * shrink to a point (the pole of a dome) are found and smoothed. `flip` turns the faces over.
   * `lit` is a surface to take the light as, in place of the shape's own: its points give the normals.
   */
  surface(nu: number, nv: number, point: Point, o: { paint: Paint; closed?: boolean; flip?: boolean; at?: Matrix4; other?: Point; lit?: Point; otherLit?: Point }) {
    const cols = o.closed ? nu : nu + 1, first = this.position.length / 3, count = cols * (nv + 1)
    const flip = !!o.flip !== (o.at ? o.at.determinant() < 0 : false)
    const fill = (fn: Point, position: number[], normal: number[], lit?: Point) => {
      const lay = (form: Point, into: number[]) => { for (let j = 0; j <= nv; j++) for (let i = 0; i < cols; i++) { form(i / nu, j / nv, a); if (o.at) a.applyMatrix4(o.at); into.push(a.x, a.y, a.z) } }
      const seen = lit ? [] : position, at = seen.length
      lay(fn, position)
      if (lit) lay(lit, seen)
      const sum = new Float32Array(count * 3)
      const face = (i0: number, i1: number, i2: number) => {
        a.fromArray(seen, at + i0 * 3); b.fromArray(seen, at + i1 * 3).sub(a); c.fromArray(seen, at + i2 * 3).sub(a); n.crossVectors(b, c)
        for (const i of [i0, i1, i2]) { sum[i * 3] += n.x; sum[i * 3 + 1] += n.y; sum[i * 3 + 2] += n.z }
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const p = j * cols + i, q = j * cols + ((i + 1) % cols), r = (j + 1) * cols + ((i + 1) % cols), s = (j + 1) * cols + i
        if (flip) { face(p, s, q); face(q, s, r) } else { face(p, q, s); face(q, r, s) }
      }
      // A row whose points all meet is a pole: its points share one normal.
      for (const j of [0, nv]) {
        a.fromArray(seen, at + j * cols * 3); b.fromArray(seen, at + (j * cols + Math.floor(cols / 2)) * 3)
        if (a.distanceToSquared(b) > 1e-12) continue
        n.set(0, 0, 0)
        for (let i = 0; i < cols; i++) { n.x += sum[(j * cols + i) * 3]; n.y += sum[(j * cols + i) * 3 + 1]; n.z += sum[(j * cols + i) * 3 + 2] }
        for (let i = 0; i < cols; i++) sum.set([n.x, n.y, n.z], (j * cols + i) * 3)
      }
      for (let i = 0; i < count; i++) { n.fromArray(sum, i * 3).normalize(); normal.push(n.x, n.y, n.z) }
    }
    if (o.other && !this.other) this.other = { position: [...this.position], normal: [...this.normal] }
    fill(point, this.position, this.normal, o.lit)
    if (this.other) fill(o.other ?? point, this.other.position, this.other.normal, o.other ? o.otherLit : o.lit)
    for (let j = 0; j <= nv; j++) for (let i = 0; i < cols; i++) {
      const k = first + j * cols + i
      // The colour rule sees the point before it is moved into place.
      const tint = o.paint instanceof Color ? o.paint : (point(i / nu, j / nv, a), o.paint(a, i / nu, j / nv))
      this.color[k * 3] = tint.r; this.color[k * 3 + 1] = tint.g; this.color[k * 3 + 2] = tint.b
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const p = first + j * cols + i, q = first + j * cols + ((i + 1) % cols), r = first + (j + 1) * cols + ((i + 1) % cols), s = first + (j + 1) * cols + i
      if (flip) this.index.push(p, s, q, q, s, r); else this.index.push(p, q, s, q, r, s)
    }
    return this
  }

  /** A shape drawn through a stack of rings, as on a potter's wheel but with any outline. `other` gives a second form with the same number of rings. */
  loft(rings: Ring[], o: LoftOptions) {
    const around = o.around ?? 20, per = o.rows ?? 4, spans = rings.length - 1, down = rings[spans].y < rings[0].y
    const forms = [stack(rings), o.other ? stack(o.other) : null]
    // A ring drawn in under a neighbour takes the light as the nearest ring that is not: the same outline, at its own height.
    const straight = (list: Ring[] | undefined) => (list?.some((r) => r.under) ? stack(list.map((r, k) => {
      let near: Ring | undefined
      for (let d = 1; r.under && d < list.length && !near; d++) near = [list[k - d], list[k + d]].find((other) => other && !other.under)
      return near ? { ...near, y: r.y } : r
    })) : null)
    const lit = [straight(rings), straight(o.other)]
    const ending = (end: End | undefined, t: number, dir: number): Row[] => {
      if (!end || end === 'open') return []
      // A dome. Its first row repeats the rim, so the dome's curve does not tilt the shading of the wall it closes.
      if ('cap' in end) return (end.cap < 0.011 ? [0, 30, 60, 90] : [0, 7, 20, 36, 54, 72, 90]).map((deg) => { const g = (deg * Math.PI) / 180; return { t, scale: deg === 90 ? 0 : Math.cos(g), inset: 0, lift: dir * end.cap * Math.sin(g), inside: false } })
      // The edge of the cloth rolls over, runs back up the inside and closes in shadow.
      return [
        { t, scale: 1, inset: end.lip * 0.3, lift: dir * end.lip * 0.45, inside: false }, { t, scale: 1, inset: end.lip, lift: 0, inside: false },
        { t, scale: 1, inset: end.lip, lift: -dir * end.depth, inside: true }, { t, scale: 0, inset: 0, lift: -dir * end.depth, inside: true },
      ]
    }
    // Rows of the body, with the rows that close each end before and after.
    const away = down ? 1 : -1
    const rows: Row[] = [...ending(o.start, 0, away).reverse()]
    for (let k = 0; k <= spans * per; k++) rows.push({ t: k / per, scale: 1, inset: 0, lift: 0, inside: false })
    rows.push(...ending(o.end, spans, -away))
    const shadow = [o.start, o.end].map((e) => (e && e !== 'open' && 'lip' in e ? e.inside : null)).find(Boolean) ?? null
    const place = (form: (t: number) => Full): Point => (u, v, out) => {
      const row = rows[Math.round(v * (rows.length - 1))], r = form(row.t), k = row.scale * Math.max(0, 1 - row.inset / r.w)
      const g = u * Math.PI * 2, s = Math.sin(g), co = Math.cos(g)
      out.set(r.x + r.w * k * pow(s, r.e), r.y + row.lift + (co >= 0 ? r.tip : r.dip) * k * pow(co, r.e), r.z + (co >= 0 ? r.f : r.b) * k * pow(co, r.e))
    }
    const base = o.paint
    const paint: Paint = shadow ? (p, u, v) => (rows[Math.round(v * (rows.length - 1))].inside ? shadow : base instanceof Color ? base : base(p, u, v)) : base
    return this.surface(around, rows.length - 1, place(forms[0]!), {
      paint, closed: true, flip: down, at: o.at, other: forms[1] ? place(forms[1]) : undefined, lit: lit[0] ? place(lit[0]) : undefined, otherLit: lit[1] ? place(lit[1]) : undefined,
    })
  }

  /** A ball, or with three radii an egg. */
  ball(x: number, y: number, z: number, rx: number, ry: number, rz: number, paint: Paint, o: { around?: number; rows?: number; at?: Matrix4 } = {}) {
    return this.surface(o.around ?? 20, o.rows ?? 12, (u, v, out) => {
      const g = v * Math.PI, s = Math.sin(g), h = u * Math.PI * 2
      out.set(x + rx * s * Math.sin(h), y - ry * Math.cos(g), z + rz * s * Math.cos(h))
    }, { paint, closed: true, at: o.at })
  }

  /** A ring of cord lying in the x-z plane, `rx` by `rz` across. The cord is `r` thick, or `ry` high if it is flattened. */
  hoop(rx: number, rz: number, r: number, paint: Paint, o: { around?: number; sides?: number; ry?: number; at?: Matrix4 } = {}) {
    return this.surface(o.around ?? 28, o.sides ?? 8, (u, v, out) => {
      const h = u * Math.PI * 2, g = v * Math.PI * 2, reach = 1 + (r * Math.cos(g)) / Math.max(rx, rz)
      out.set(rx * Math.sin(h) * reach, (o.ry ?? r) * Math.sin(g), rz * Math.cos(h) * reach)
    }, { paint, closed: true, at: o.at })
  }

  geometry(): BufferGeometry {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3))
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.normal), 3))
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.color), 3))
    const count = this.position.length / 3
    g.setIndex(new BufferAttribute(count > 65535 ? new Uint32Array(this.index) : new Uint16Array(this.index), 1))
    if (this.other) {
      g.morphAttributes.position = [new BufferAttribute(new Float32Array(this.other.position), 3)]
      g.morphAttributes.normal = [new BufferAttribute(new Float32Array(this.other.normal), 3)]
    }
    g.computeBoundingSphere()
    return g
  }
}

/**
 * Small surfaces that change shape while the figure is on screen: eyelids, brows and lips. Each is a grid
 * whose points are worked out again when its shape changes; all of them share one mesh.
 */
export class Live {
  readonly geometry = new BufferGeometry()
  private grids: { first: number; cols: number; nu: number; nv: number; flip: boolean }[] = []
  private color: number[] = []
  private index: number[] = []
  private count = 0
  private position!: Float32Array
  private normal!: Float32Array

  /** Adds a grid of `nu` by `nv` faces and returns its number. `paint` gives the colour at each point. */
  grid(nu: number, nv: number, paint: Color | ((u: number, v: number) => Color), flip = false) {
    const cols = nu + 1, first = this.count
    for (let j = 0; j <= nv; j++) for (let i = 0; i < cols; i++) { const tint = paint instanceof Color ? paint : paint(i / nu, j / nv); this.color.push(tint.r, tint.g, tint.b) }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const p = first + j * cols + i, q = p + 1, r = p + cols + 1, s = p + cols
      if (flip) this.index.push(p, s, q, q, s, r); else this.index.push(p, q, s, q, r, s)
    }
    this.count += cols * (nv + 1)
    return this.grids.push({ first, cols, nu, nv, flip }) - 1
  }
  /** Call once, when every grid has been added. */
  seal() {
    this.position = new Float32Array(this.count * 3); this.normal = new Float32Array(this.count * 3)
    this.geometry.setAttribute('position', new BufferAttribute(this.position, 3))
    this.geometry.setAttribute('normal', new BufferAttribute(this.normal, 3))
    this.geometry.setAttribute('color', new BufferAttribute(new Float32Array(this.color), 3))
    this.geometry.setIndex(new BufferAttribute(new Uint16Array(this.index), 1))
    return this
  }
  /** Gives a grid its shape. */
  fill(id: number, point: Point) {
    const { first, cols, nu, nv, flip } = this.grids[id], position = this.position, normal = this.normal
    for (let j = 0; j <= nv; j++) for (let i = 0; i < cols; i++) { point(i / nu, j / nv, a); a.toArray(position, (first + j * cols + i) * 3) }
    normal.fill(0, first * 3, (first + cols * (nv + 1)) * 3)
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const p = first + j * cols + i, corners = flip ? [p, p + cols, p + 1, p + cols + 1] : [p, p + 1, p + cols, p + cols + 1]
      // The two triangles of a face, each adding its slant to its corners.
      for (const [i0, i1, i2] of [[corners[0], corners[1], corners[2]], [corners[1], corners[3], corners[2]]]) {
        a.fromArray(position, i0 * 3); b.fromArray(position, i1 * 3).sub(a); c.fromArray(position, i2 * 3).sub(a); n.crossVectors(b, c)
        for (const k of [i0, i1, i2]) { normal[k * 3] += n.x; normal[k * 3 + 1] += n.y; normal[k * 3 + 2] += n.z }
      }
    }
    for (let k = first; k < first + cols * (nv + 1); k++) { n.fromArray(normal, k * 3); if (n.lengthSq() > 0) n.normalize().toArray(normal, k * 3) }
    this.geometry.attributes.position.needsUpdate = true
    this.geometry.attributes.normal.needsUpdate = true
  }
}

/** Moves and turns a shape as it is added: `turn` is in degrees about x, then y, then z. */
export function placed(x = 0, y = 0, z = 0, turn: [number, number, number] = [0, 0, 0], scale: [number, number, number] = [1, 1, 1]) {
  const m = new Matrix4().makeTranslation(x, y, z), r = new Matrix4()
  const rad = (d: number) => (d * Math.PI) / 180
  m.multiply(r.makeRotationZ(rad(turn[2]))).multiply(r.makeRotationY(rad(turn[1]))).multiply(r.makeRotationX(rad(turn[0])))
  return m.multiply(r.makeScale(...scale))
}
