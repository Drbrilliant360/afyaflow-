/**
 * The studio the mannequin stands in, and the clock that moves it.
 * Clip time and camera moves run on separate clocks: turning the view never changes the movement.
 */
import {
  BoxGeometry, CircleGeometry, Color, CylinderGeometry, DirectionalLight, Group, HemisphereLight, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PerspectiveCamera, Scene, PlaneGeometry, ShadowMaterial, SRGBColorSpace, Vector3, VSMShadowMap, WebGLRenderer, type Material, type Object3D,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { ClipId } from './catalog'
import { CLIPS, type Clip, type PropKind } from './clips'
import { applyPose, compile, type Compiled } from './pose'
import { buildRig, type Rig } from './rig'

const FOV = 27, ELEVATION = 11, TURN_MS = 300
const compiled = new Map<ClipId, Compiled>()
const clipData = (id: ClipId) => { let c = compiled.get(id); if (!c) compiled.set(id, (c = compile(CLIPS[id]))); return c }
const easeOut = (u: number) => 1 - (1 - u) ** 3

export class GuideStage {
  /** Seconds into the current loop. */
  time = 0
  playing = false
  tempo = 1
  /** Camera angle round the figure, in degrees. */
  azimuth = 0

  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera = new PerspectiveCamera(FOV, 1, 0.1, 30)
  private rig: Rig
  private props = new Group()
  private made: { dispose: () => void }[] = []
  private propSet: Partial<Record<Exclude<PropKind, 'dumbbells'>, Object3D>> = {}
  private wall: Object3D | null = null
  private wallMaterial: MeshStandardMaterial | null = null
  private floor!: Mesh
  private clip: Clip
  private data: Compiled
  private raf = 0
  private last = 0
  private onScreen = true
  private turn: { from: number; to: number; start: number } | null = null
  private look = { target: new Vector3(), distance: 5 }
  private observers: { disconnect: () => void }[] = []
  private width = 0
  private height = 0

  constructor(private canvas: HTMLCanvasElement, clip: ClipId, private instant: () => boolean) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2))
    this.renderer.outputColorSpace = SRGBColorSpace
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = VSMShadowMap
    this.renderer.setClearColor(new Color(0xfafafa), 0)

    this.scene.add(new HemisphereLight(0xffffff, 0xd9e0e0, 1.5))
    // The key light sits high, so the one shadow it casts pools softly under the figure.
    const key = new DirectionalLight(0xffffff, 2)
    key.position.set(1.3, 6, 2.2)
    key.castShadow = true
    // A small, blurred shadow map: soft at the edges and cheap enough for a phone.
    key.shadow.mapSize.set(512, 512)
    key.shadow.radius = 5
    key.shadow.blurSamples = 10
    key.shadow.bias = -0.0005
    Object.assign(key.shadow.camera, { left: -2.2, right: 2.2, top: 2.4, bottom: -2.4, near: 1, far: 12 })
    const fill = new DirectionalLight(0xeaf2f2, 0.6)
    fill.position.set(-3, 2.2, 2)
    // A low light from behind keeps the wall and the figure's back from going dark.
    const back = new DirectionalLight(0xffffff, 0.9)
    back.position.set(-1.5, 2.5, -4)
    this.scene.add(key, fill, back)

    // A pale round platform; the shadow is drawn on a clear sheet just above it.
    const disc = new CircleGeometry(1, 96), plain = new MeshBasicMaterial({ color: 0xf1f1ef }), sheet = new PlaneGeometry(8, 8), shade = new ShadowMaterial({ opacity: 0.2 })
    this.floor = new Mesh(disc, plain); this.floor.rotation.x = -Math.PI / 2; this.floor.position.y = -0.003
    const shadow = new Mesh(sheet, shade); shadow.rotation.x = -Math.PI / 2; shadow.receiveShadow = true
    this.made.push(disc, plain, sheet, shade)
    this.scene.add(this.floor, shadow, this.props)

    this.rig = buildRig()
    this.scene.add(this.rig.root)
    this.clip = CLIPS[clip]
    this.data = clipData(clip)
    this.setClip(clip, true)

    const ro = new ResizeObserver(() => this.resize())
    ro.observe(canvas)
    const io = new IntersectionObserver(([e]) => { this.onScreen = e.isIntersecting; if (this.onScreen) this.wake() })
    io.observe(canvas)
    this.observers.push(ro, io)
    document.addEventListener('visibilitychange', this.wake)
    canvas.addEventListener('webglcontextlost', this.lost)
    canvas.addEventListener('webglcontextrestored', this.wake)
    this.resize()
  }

  setClip(id: ClipId, first = false) {
    if (!first && id === this.clip.id) return
    this.clip = CLIPS[id]
    this.data = clipData(id)
    this.time = 0
    this.showProps()
    this.frame()
    if (first) { this.azimuth = this.clip.azimuth; this.turn = null } else this.turnTo(this.clip.azimuth)
    this.pose()
  }
  /** Shows one moment of the loop, drawn before this returns. */
  setTime(t: number) { this.time = ((t % this.data.duration) + this.data.duration) % this.data.duration; this.pose() }
  get duration() { return this.data.duration }
  get clipId() { return this.clip.id }
  get poster() { return this.clip.poster }
  play() { if (this.playing) return; this.playing = true; this.wake() }
  pause() { this.playing = false }
  /** Turns the camera to an angle, or back to the clip's own angle. Eased over 300 ms; the movement carries on. */
  turnTo(deg: number) {
    const to = this.azimuth + MathUtils.euclideanModulo(deg - this.azimuth + 180, 360) - 180
    if (this.instant()) { this.azimuth = to; this.turn = null; this.draw(); return }
    this.turn = { from: this.azimuth, to, start: performance.now() }
    this.wake()
  }
  turnBy(deg: number) { this.turnTo((this.turn?.to ?? this.azimuth) + deg) }
  /** Where the camera is, or is turning to, in degrees from 0 to 360. */
  get heading() { return MathUtils.euclideanModulo(this.turn?.to ?? this.azimuth, 360) }
  /** Follows a drag straight away, without easing. */
  orbit(deg: number) { this.turn = null; this.azimuth += deg; this.draw() }

  dispose() {
    cancelAnimationFrame(this.raf)
    this.raf = -1
    this.observers.forEach((o) => o.disconnect())
    document.removeEventListener('visibilitychange', this.wake)
    this.canvas.removeEventListener('webglcontextlost', this.lost)
    this.canvas.removeEventListener('webglcontextrestored', this.wake)
    this.rig.dispose()
    this.made.forEach((o) => o.dispose())
    this.scene.traverse((o) => { if ((o as DirectionalLight).isDirectionalLight) (o as DirectionalLight).shadow.map?.dispose() })
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }

  // ---- internals -----------------------------------------------------------
  private lost = (e: Event) => e.preventDefault()
  private wake = () => {
    if (this.raf !== 0) return
    this.last = performance.now()
    this.raf = requestAnimationFrame(this.tick)
  }
  private tick = (now: number) => {
    if (this.raf === -1) return
    this.raf = 0
    const visible = this.onScreen && document.visibilityState === 'visible'
    const dt = Math.min(0.1, (now - this.last) / 1000)
    this.last = now
    let more = false
    if (this.playing && visible) {
      this.time = (this.time + dt * this.tempo) % this.data.duration
      applyPose(this.rig, this.data, this.time)
      more = true
    }
    if (this.turn) {
      const u = Math.min(1, (now - this.turn.start) / TURN_MS)
      this.azimuth = MathUtils.lerp(this.turn.from, this.turn.to, easeOut(u))
      if (u >= 1) this.turn = null
      more = true
    }
    if (visible) this.draw()
    if (more && visible) this.raf = requestAnimationFrame(this.tick)
  }
  private pose() { applyPose(this.rig, this.data, this.time); this.draw() }
  private draw() {
    if (!this.width) return
    const { target, distance } = this.look
    const a = MathUtils.degToRad(this.azimuth), e = MathUtils.degToRad(ELEVATION)
    this.camera.position.set(target.x + distance * Math.sin(a) * Math.cos(e), target.y + distance * Math.sin(e), target.z + distance * Math.cos(a) * Math.cos(e))
    this.camera.lookAt(target)
    // A solid wall between the camera and the figure would hide the movement, so from in front it thins to a pane.
    if (this.wall && this.wallMaterial) {
      const through = MathUtils.clamp((this.camera.position.z - this.wall.position.z) / 0.9, 0, 1)
      this.wallMaterial.opacity = 1 - 0.7 * through
      this.wallMaterial.depthWrite = through === 0
    }
    this.renderer.render(this.scene, this.camera)
  }
  private resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight
    if (!w || !h || (w === this.width && h === this.height)) return
    this.width = w; this.height = h
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2))
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.frame()
    this.draw()
  }
  /** Backs the camera off until the whole movement, and the platform under it, fits the canvas, tall or wide. */
  private frame() {
    const f = this.clip.frame, half = Math.tan(MathUtils.degToRad(FOV / 2)), e = MathUtils.degToRad(ELEVATION)
    const r = this.clip.floor ?? 0.85
    const top = f.y + f.h / 2, width = Math.max(f.w, r * 2.1 + 0.1)
    let bottom = f.y - f.h / 2, centre = f.y, distance = 1
    for (let i = 0; i < 8; i++) {
      centre = (top + bottom) / 2
      distance = Math.max((top - bottom) / 2 / half, width / 2 / (half * this.camera.aspect)) * 1.03
      if (!r) break
      // The near edge of the platform is closer to the camera than the figure, so it lands lower on
      // screen than its height suggests. Lower the frame until the whole platform is inside it.
      const drop = ((centre * Math.cos(e) + r * Math.sin(e)) * distance) / (distance + centre * Math.sin(e) - r * Math.cos(e))
      const room = distance * half - 0.04
      if (drop <= room) break
      bottom -= drop - room
    }
    this.look.target.set(0, centre, f.z ?? 0)
    this.look.distance = distance
    // The platform is centred under the movement. A mat is its own floor.
    this.floor.visible = r > 0
    this.floor.scale.setScalar(r || 1)
    this.floor.position.z = f.z ?? 0
  }

  private showProps() {
    const wanted = this.clip.props ?? []
    const bells = wanted.some((p) => p.kind === 'dumbbells')
    if (bells && !this.dumbbells.length) this.buildDumbbells()
    this.dumbbells.forEach((d) => { d.visible = bells })
    for (const [kind, o] of Object.entries(this.propSet)) o.visible = wanted.some((p) => p.kind === kind)
    this.wall = null
    for (const p of wanted) {
      if (p.kind === 'dumbbells') continue
      const o = (this.propSet[p.kind] ??= this.buildProp(p.kind))
      o.visible = true
      o.position.z = p.z ?? PROP_Z[p.kind]
      if (p.kind === 'wall') this.wall = o
    }
  }
  private material(color: number, roughness = 0.9) { const m = new MeshStandardMaterial({ color, roughness, metalness: 0 }); this.made.push(m); return m }
  private part(parent: Object3D, g: BoxGeometry | CylinderGeometry, m: Material, x: number, y: number, z: number, shadow = true) {
    if (!this.made.includes(g)) this.made.push(g)
    const o = new Mesh(g, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o
  }
  private buildProp(kind: Exclude<PropKind, 'dumbbells'>): Object3D {
    const g = new Group()
    if (kind === 'chair') {
      const wood = this.material(0xd8d3ca), leg = new CylinderGeometry(0.017, 0.014, 0.44, 10), post = new CylinderGeometry(0.016, 0.016, 0.44, 10)
      this.part(g, new RoundedBoxGeometry(0.44, 0.04, 0.42, 3, 0.014), wood, 0, 0.44, 0)
      this.part(g, new RoundedBoxGeometry(0.44, 0.2, 0.03, 3, 0.012), wood, 0, 0.82, -0.2)
      for (const x of [-0.19, 0.19]) { this.part(g, leg, wood, x, 0.22, 0.17); this.part(g, leg, wood, x, 0.22, -0.18); this.part(g, post, wood, x, 0.66, -0.2) }
    } else if (kind === 'wall') {
      this.wallMaterial = this.material(0xe6e4df)
      this.wallMaterial.transparent = true
      // A wall that receives shadows would also cast one with this shadow type; it should do neither.
      this.part(g, new RoundedBoxGeometry(1.2, 2.3, 0.08, 2, 0.01), this.wallMaterial, 0, 1.15, 0.04, false).receiveShadow = false
    } else {
      this.part(g, new RoundedBoxGeometry(0.66, 0.014, 1.9, 2, 0.006), this.material(0xbfd0cc), 0, 0.007, 0, false)
    }
    this.props.add(g)
    return g
  }
  /** One dumbbell in each hand, lying front to back. They ride on the hands. */
  private buildDumbbells() {
    const steel = this.material(0x6f7778, 0.6), bar = new CylinderGeometry(0.014, 0.014, 0.15, 10), head = new CylinderGeometry(0.042, 0.042, 0.05, 18)
    for (const side of ['handL', 'handR'] as const) {
      const d = new Group()
      for (const [geo, z] of [[bar, 0], [head, -0.085], [head, 0.085]] as const) this.part(d, geo, steel, 0, 0, z).rotation.x = Math.PI / 2
      d.position.y = -0.07
      this.rig.joints[side].add(d)
      this.dumbbells.push(d)
    }
  }
  private dumbbells: Object3D[] = []
}
const PROP_Z: Record<Exclude<PropKind, 'dumbbells'>, number> = { chair: 0.07, wall: 0.56, mat: 0.06 }
