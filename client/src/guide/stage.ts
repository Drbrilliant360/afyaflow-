/**
 * The studio the mannequin stands in, the clock that moves it, and the camera a person can turn, tilt and zoom.
 * Clip time and camera moves run on separate clocks: turning the view never changes the movement.
 */
import {
  Box3, BoxGeometry, CircleGeometry, Color, CylinderGeometry, DirectionalLight, Group, HemisphereLight, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PerspectiveCamera, Scene, ShadowMaterial, SRGBColorSpace, Vector3, VSMShadowMap, WebGLRenderer, type Material, type Object3D,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { ClipId } from './catalog'
import { CHAIR_BACK, CLIPS, MAT, SEAT, type Clip, type PropKind } from './clips'
import { applyPose, compile, type Compiled } from './pose'
import { buildRig, type Joint, type Rig } from './rig'

const FOV = 27, ELEVATION = 11, TURN_MS = 300
/** How high the camera may be raised above the floor, in degrees: never under the floor, and never looking straight down. */
const TILT = { min: 3, max: 40 }
/** The picture may be enlarged up to this many times the size at which the whole movement fits. It is never made smaller than that. */
const ZOOM_MAX = 2.5
/** After a drag is let go the turn dies away: over about `fade` seconds, from at most `max` degrees a second, and it is over below `stop`. */
const COAST = { fade: 0.26, max: 320, stop: 5 }
/** The round platform is never smaller than this, in metres. */
const PLATFORM = 0.85
/** Clear space kept round the picture, as a share of the canvas: above, below and at each side. */
const MARGIN = { top: 0.06, bottom: 0.05, side: 0.04 }
const WALL = { width: 1.1, height: 1.98, depth: 0.08 }, WALL_COLOR = 0xe6e4df, WALL_EDGE = 0x9da3a3
type Solid = Exclude<PropKind, 'dumbbells'>
const PROP_Z: Record<Solid, number> = { chair: 0.07, wall: 0.56, mat: 0.07 }
// The parts of the body that reach furthest, each with the room its shape takes round the joint.
const REACH: [Joint, number][] = [['head', 0.24], ['handL', 0.15], ['handR', 0.15], ['foreL', 0.06], ['foreR', 0.06], ['shinL', 0.08], ['shinR', 0.08], ['toeL', 0.1], ['toeR', 0.1], ['footL', 0.08], ['footR', 0.08], ['pelvis', 0.2], ['chest', 0.2]]

const compiled = new Map<ClipId, Compiled>()
const clipData = (id: ClipId) => { let c = compiled.get(id); if (!c) compiled.set(id, (c = compile(CLIPS[id]))); return c }
const easeOut = (u: number) => 1 - (1 - u) ** 3
const v = new Vector3()
/** Where the camera is: its angle round the figure and its height above the floor in degrees, the enlargement, and how far the point it looks at has been moved up, in metres. */
interface View { azimuth: number; tilt: number; zoom: number; lift: number }

/** What the camera has to keep in view: a drum round the whole movement and its props, and the platform under it. */
interface Extent { z: number; radius: number; top: number; platform: number }

export class GuideStage {
  /** Seconds into the current loop. */
  time = 0
  playing = false
  tempo = 1
  /** Camera angle round the figure, in degrees. */
  azimuth = 0
  /** Camera height above the floor, in degrees. */
  tilt = ELEVATION
  /** How much larger than fitted the picture is drawn: 1 shows the whole movement. */
  zoom = 1
  /** Told the moment on show whenever it changes: every frame while the movement plays, and each time someone scrubs. */
  onTime: ((seconds: number) => void) | null = null
  /** Told when the camera comes to rest after an eased move or a coast. */
  onRest: (() => void) | null = null
  /** Told each time the movement starts over. */
  onLoop: (() => void) | null = null

  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera = new PerspectiveCamera(FOV, 1, 0.1, 30)
  private rig: Rig
  private props = new Group()
  private made: { dispose: () => void }[] = []
  private propSet: Partial<Record<Solid, Object3D>> = {}
  private dumbbells: Object3D[] = []
  private wall: { at: Object3D; pane: MeshStandardMaterial; rim: Object3D; edge: MeshStandardMaterial } | null = null
  private floor: Mesh
  private shadow: Mesh
  private clip: Clip
  private data: Compiled
  private extents = new Map<ClipId, Extent>()
  private raf = 0
  private last = 0
  private onScreen = true
  private turn: { from: View; to: View; start: number } | null = null
  /** Degrees a second the view is still turning at, after a drag was let go. */
  private spin = 0
  private lift = 0
  /** A moment held on screen in place of the clock's, while someone has hold of the scrubber. */
  private held: number | null = null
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

    // Soft studio light for dark skin and a black shirt against a pale ground: an even wash from above and below,
    // a warm key from the front on the figure's left (the side the camera starts on), a cooler fill from its right and a rim from behind.
    this.scene.add(new HemisphereLight(0xffffff, 0x6e6660, 1.4))
    const key = new DirectionalLight(0xfff4ea, 2.6)
    key.position.set(2.4, 2, 3.6)
    const fill = new DirectionalLight(0xe8f0f6, 0.8)
    fill.position.set(-3, 1.8, 2.4)
    const rim = new DirectionalLight(0xffffff, 1.4)
    rim.position.set(-1.8, 1.6, -3.6)
    // One light, almost overhead, casts the one shadow: it pools under the figure and stays on the platform.
    const top = new DirectionalLight(0xffffff, 0.6)
    top.position.set(0.9, 6, 1.5)
    top.castShadow = true
    // A small, blurred shadow map: soft at the edges and cheap enough for a phone.
    top.shadow.mapSize.set(512, 512)
    top.shadow.radius = 5
    top.shadow.blurSamples = 10
    top.shadow.bias = -0.0005
    Object.assign(top.shadow.camera, { left: -2.2, right: 2.2, top: 2.4, bottom: -2.4, near: 1, far: 12 })
    this.scene.add(key, fill, rim, top)

    // A pale round platform. The shadow is drawn on a clear disc just above it, so it never spills past the edge.
    const disc = new CircleGeometry(1, 96), plain = new MeshBasicMaterial({ color: 0xf1f1ef }), shade = new ShadowMaterial({ opacity: 0.2 })
    this.floor = new Mesh(disc, plain); this.floor.rotation.x = -Math.PI / 2; this.floor.position.y = -0.003
    this.shadow = new Mesh(disc, shade); this.shadow.rotation.x = -Math.PI / 2; this.shadow.receiveShadow = true
    this.made.push(disc, plain, shade)
    this.scene.add(this.floor, this.shadow, this.props)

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
    this.held = null
    this.showProps()
    this.frame()
    // A new movement opens in its own view: its angle, the usual height and the whole of it in frame.
    if (first) { this.azimuth = this.clip.azimuth; this.turn = null } else this.resetView()
    this.pose()
  }
  get clipId() { return this.clip.id }
  get duration() { return this.data.duration }
  /** Moves the clock to one moment of the loop and shows it, drawn before this returns. */
  setTime(t: number) { this.held = null; this.time = MathUtils.euclideanModulo(t, this.data.duration); this.pose() }
  /**
   * Shows one moment without moving the clock, for as long as someone has hold of the scrubber. The clock runs on
   * underneath if it was running, so `peek(null)` drops back into step with whatever it keeps time with.
   */
  peek(t: number | null) { this.held = t === null ? null : MathUtils.euclideanModulo(t, this.data.duration); this.pose() }
  /** The moment on show: the held one, or the clock's. */
  get shown() { return this.held ?? this.time }
  get poster() { return this.clip.poster }
  play() { if (this.playing) return; this.playing = true; this.wake() }
  pause() { this.playing = false }

  /**
   * Turns the camera to an angle. Eased over 300 ms while the movement carries on; `cut` (a key press,
   * or reduced motion) goes there at once.
   */
  turnTo(deg: number, cut = false) { this.moveTo({ azimuth: deg }, cut) }
  turnBy(deg: number, cut = false) { this.turnTo((this.turn?.to.azimuth ?? this.azimuth) + deg, cut) }
  /** Back to the view the movement opens in: its own angle, the usual height, and all of it in frame. */
  resetView(cut = false) { this.moveTo({ azimuth: this.clip.azimuth, tilt: ELEVATION, zoom: 1, lift: 0 }, cut) }
  /** Where the camera is, or is turning to, in degrees from 0 to 360. */
  get heading() { return MathUtils.euclideanModulo(this.turn?.to.azimuth ?? this.azimuth, 360) }
  /** Whether the camera is where `resetView` would put it. */
  get atHome() {
    const to = this.turn?.to ?? this.view()
    return Math.abs(MathUtils.euclideanModulo(to.azimuth - this.clip.azimuth + 180, 360) - 180) < 0.5 && Math.abs(to.tilt - ELEVATION) < 0.5 && to.zoom < 1.005
  }
  /** Follows a drag straight away, without easing: round the figure, and up or down within the limits. */
  orbit(deg: number, up = 0) {
    this.turn = null; this.spin = 0
    this.azimuth += deg
    if (up) { this.tilt = MathUtils.clamp(this.tilt + up, TILT.min, TILT.max); this.frame() }
    this.draw()
  }
  /** Lets a drag that was let go while moving carry on and die away. Not with reduced motion. */
  coast(degPerSecond: number) {
    if (this.instant() || Math.abs(degPerSecond) < COAST.stop * 4) return
    this.turn = null
    this.spin = MathUtils.clamp(degPerSecond, -COAST.max, COAST.max)
    this.wake()
  }
  /** Stops the camera where it is: a hand on the picture takes over from any move still under way. */
  halt() { this.turn = null; this.spin = 0 }
  /**
   * Enlarges or reduces the picture by `factor`, within the limits. `at` is the height in the picture to keep in
   * place, from -1 at the bottom edge to 1 at the top, so a pinch over the feet closes in on the feet.
   * Returns false when the limit was already reached and nothing changed.
   */
  zoomBy(factor: number, at = 0) {
    // A move still under way is finished first, so the zoom starts from where the camera was going.
    if (this.turn) { this.apply(this.turn.to); this.turn = null }
    const zoom = MathUtils.clamp(this.zoom * factor, 1, ZOOM_MAX)
    if (Math.abs(zoom - this.zoom) < 1e-4) return false
    this.spin = 0
    this.lift += (MathUtils.clamp(at, -1, 1) * this.reach() * (1 / this.zoom - 1 / zoom)) / Math.cos(MathUtils.degToRad(this.tilt))
    this.zoom = zoom
    this.draw()
    return true
  }

  dispose() {
    cancelAnimationFrame(this.raf)
    this.raf = -1
    this.onTime = this.onRest = this.onLoop = null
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
    // Nothing moves and nothing is drawn while the tab is hidden or the picture is scrolled out of view.
    const visible = this.onScreen && document.visibilityState === 'visible'
    const dt = Math.min(0.1, (now - this.last) / 1000)
    this.last = now
    let more = false
    if (this.playing && visible) {
      const next = this.time + dt * this.tempo
      this.time = next % this.data.duration
      if (next >= this.data.duration) this.onLoop?.()
      // With a moment held on screen the clock still runs, but the figure stays where the scrubber put it.
      if (this.held === null) { applyPose(this.rig, this.data, this.time); this.onTime?.(this.time) }
      more = true
    }
    if (this.turn) {
      const { from, to, start } = this.turn, u = Math.min(1, (now - start) / TURN_MS), k = easeOut(u)
      this.apply({ azimuth: MathUtils.lerp(from.azimuth, to.azimuth, k), tilt: MathUtils.lerp(from.tilt, to.tilt, k), zoom: MathUtils.lerp(from.zoom, to.zoom, k), lift: MathUtils.lerp(from.lift, to.lift, k) })
      if (u >= 1) { this.turn = null; this.onRest?.() }
      more = true
    } else if (this.spin) {
      this.azimuth += this.spin * dt
      this.spin *= Math.exp(-dt / COAST.fade)
      if (Math.abs(this.spin) < COAST.stop) { this.spin = 0; this.onRest?.() }
      more = true
    }
    if (visible) this.rig.face.update(dt, { gaze: this.camera.position, mood: 'smile', still: this.instant() })
    if (visible) this.draw()
    if (more && visible) this.raf = requestAnimationFrame(this.tick)
  }
  private pose() { applyPose(this.rig, this.data, this.shown); this.onTime?.(this.shown); this.draw() }
  private view(): View { return { azimuth: this.azimuth, tilt: this.tilt, zoom: this.zoom, lift: this.lift } }
  private apply(to: View) {
    const tilted = to.tilt !== this.tilt
    this.azimuth = to.azimuth; this.tilt = to.tilt; this.zoom = to.zoom; this.lift = to.lift
    // The fit depends on the height the scene is seen from.
    if (tilted) this.frame()
  }
  /** Eases the camera to a view, or goes there at once. An angle is reached the short way round. */
  private moveTo(change: Partial<View>, cut: boolean) {
    this.spin = 0
    const from = this.view(), to = { ...(this.turn?.to ?? from), ...change }
    to.azimuth = from.azimuth + MathUtils.euclideanModulo(to.azimuth - from.azimuth + 180, 360) - 180
    if (cut || this.instant()) { this.turn = null; this.apply(to); this.draw(); return }
    this.turn = { from, to, start: performance.now() }
    this.wake()
  }
  /** Half the height of what a fitted picture shows at the figure, in metres. */
  private reach() { return this.look.distance * Math.tan(MathUtils.degToRad(FOV / 2)) }
  private draw() {
    if (!this.width) return
    const { target, distance } = this.look
    const a = MathUtils.degToRad(this.azimuth), e = MathUtils.degToRad(this.tilt)
    // An enlarged picture can look higher or lower, but never past what the fitted picture showed.
    const room = (this.reach() * (1 - 1 / this.zoom)) / Math.cos(e)
    this.lift = MathUtils.clamp(this.lift, -room, room)
    const y = target.y + this.lift
    if (this.camera.zoom !== this.zoom) { this.camera.zoom = this.zoom; this.camera.updateProjectionMatrix() }
    this.camera.position.set(target.x + distance * Math.sin(a) * Math.cos(e), y + distance * Math.sin(e), target.z + distance * Math.cos(a) * Math.cos(e))
    this.camera.lookAt(target.x, y, target.z)
    // A solid wall between the camera and the figure would hide the movement. Seen from in front it
    // clears to a pane of glass with a rim, which darkens so that it still reads as the wall being pressed.
    if (this.wall) {
      const through = MathUtils.clamp((this.camera.position.z - this.wall.at.position.z) / 0.9, 0, 1)
      this.wall.pane.opacity = 1 - 0.88 * through
      this.wall.pane.depthWrite = through === 0
      this.wall.rim.visible = through > 0
      this.wall.edge.color.set(WALL_COLOR).lerp(edgeColor, through)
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

  /** Measures the clip once: how high and how wide the whole loop reaches, props included, round one upright axis. */
  private extent(): Extent {
    const known = this.extents.get(this.clip.id)
    if (known) return known
    const points: Vector3[] = []
    let top = 0, ground = 0
    const samples = 36
    for (let i = 0; i < samples; i++) {
      applyPose(this.rig, this.data, (this.data.duration * i) / samples)
      for (const [joint, room] of REACH) {
        this.rig.joints[joint].getWorldPosition(v)
        top = Math.max(top, v.y + room)
        points.push(new Vector3(v.x, room, v.z))
      }
    }
    const box = new Box3()
    for (const p of this.clip.props ?? []) {
      if (p.kind === 'dumbbells') continue
      box.setFromObject(this.propSet[p.kind]!)
      top = Math.max(top, box.max.y)
      for (const x of [box.min.x, box.max.x]) for (const z of [box.min.z, box.max.z]) points.push(new Vector3(x, -1, z))
    }
    // The axis the camera turns about: midway along the movement, front to back.
    const z = (Math.min(...points.map((p) => p.z)) + Math.max(...points.map((p) => p.z))) / 2
    let radius = 0
    for (const p of points) {
      const d = Math.hypot(p.x, p.z - z)
      radius = Math.max(radius, d + Math.max(p.y, 0))
      // `y` holds the room a body part needs, or -1 for the corner of a prop standing on the floor.
      if (p.y < 0) ground = Math.max(ground, d)
    }
    const extent = { z, radius, top, platform: Math.max(PLATFORM, ground + 0.08) }
    this.extents.set(this.clip.id, extent)
    applyPose(this.rig, this.data, this.shown)
    return extent
  }
  /**
   * Backs the camera off until the whole movement and the platform under it fit the canvas, tall or wide,
   * with the same clear margin whichever way the view is turned.
   */
  private frame() {
    const ext = this.extent(), half = Math.tan(MathUtils.degToRad(FOV / 2)), e = MathUtils.degToRad(this.tilt), aspect = this.camera.aspect
    const sin = Math.sin(e), cos = Math.cos(e)
    // Three rings stand in for everything: the foot and the top of the drum, and the rim of the platform.
    const rings = [[ext.radius, 0], [ext.radius, ext.top], [ext.platform, 0]]
    let centre = ext.top / 2, distance = 6
    for (let pass = 0; pass < 8; pass++) {
      // Where the rings land on screen, as slopes from the line of sight: highest, lowest and furthest to one side.
      let up = -Infinity, down = Infinity, side = 0
      for (const [r, y] of rings) {
        for (let k = 0; k < 24; k++) {
          const a = (k / 24) * Math.PI * 2, px = r * Math.cos(a), pz = r * Math.sin(a), py = y - centre
          const depth = distance - (py * sin + pz * cos), rise = (py * cos - pz * sin) / depth
          up = Math.max(up, rise); down = Math.min(down, rise); side = Math.max(side, Math.abs(px) / depth)
        }
      }
      const scale = Math.max((up - down) / (2 * half * (1 - MARGIN.top - MARGIN.bottom)), side / (half * aspect * (1 - 2 * MARGIN.side)))
      distance *= scale
      // Then slide the view up or down, so that the room left over is shared out above and below.
      centre += (((up + down) / 2 / scale - half * (MARGIN.bottom - MARGIN.top)) * distance) / cos
    }
    this.look.target.set(0, centre, ext.z)
    this.look.distance = distance
    this.floor.scale.setScalar(ext.platform)
    this.shadow.scale.setScalar(ext.platform - 0.01)
    this.floor.position.z = this.shadow.position.z = ext.z
  }

  private showProps() {
    const wanted = this.clip.props ?? []
    const bells = wanted.some((p) => p.kind === 'dumbbells')
    if (bells && !this.dumbbells.length) this.buildDumbbells()
    this.dumbbells.forEach((d) => { d.visible = bells })
    for (const [kind, o] of Object.entries(this.propSet)) o.visible = wanted.some((p) => p.kind === kind)
    for (const p of wanted) {
      if (p.kind === 'dumbbells') continue
      const o = (this.propSet[p.kind] ??= this.buildProp(p.kind))
      o.visible = true
      o.position.z = p.z ?? PROP_Z[p.kind]
      o.updateMatrixWorld(true)
    }
  }
  private material(color: number, roughness = 0.9) { const m = new MeshStandardMaterial({ color, roughness, metalness: 0 }); this.made.push(m); return m }
  private part(parent: Object3D, g: BoxGeometry | CylinderGeometry, m: Material, x: number, y: number, z: number, shadow = true) {
    if (!this.made.includes(g)) this.made.push(g)
    const o = new Mesh(g, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o
  }
  private buildProp(kind: Solid): Object3D {
    const g = new Group()
    if (kind === 'chair') {
      const wood = this.material(0xd8d3ca), leg = new CylinderGeometry(0.017, 0.014, SEAT - 0.02, 10), post = new CylinderGeometry(0.016, 0.016, CHAIR_BACK - SEAT, 10)
      this.part(g, new RoundedBoxGeometry(0.44, 0.04, 0.42, 3, 0.014), wood, 0, SEAT - 0.02, 0)
      this.part(g, new RoundedBoxGeometry(0.44, 0.2, 0.03, 3, 0.012), wood, 0, CHAIR_BACK - 0.1, -0.2)
      for (const x of [-0.19, 0.19]) { this.part(g, leg, wood, x, (SEAT - 0.02) / 2, 0.17); this.part(g, leg, wood, x, (SEAT - 0.02) / 2, -0.18); this.part(g, post, wood, x, (SEAT + CHAIR_BACK) / 2 - 0.01, -0.2) }
    } else if (kind === 'wall') {
      const pane = this.material(WALL_COLOR), edge = this.material(WALL_COLOR), { width: w, height: h, depth: d } = WALL
      pane.transparent = true
      // A wall that receives shadows would also cast one with this shadow type; it should do neither.
      this.part(g, new RoundedBoxGeometry(w - 0.006, h - 0.003, d, 2, 0.01), pane, 0, (h - 0.003) / 2, d / 2, false).receiveShadow = false
      // A narrow rim, a little proud of the pane all round, that stays solid when the pane clears.
      const rim = new Group(), r = 0.028, upright = new BoxGeometry(r, h, d + 0.006), rail = new BoxGeometry(w - r * 2, r, d + 0.006)
      for (const x of [-1, 1]) this.part(rim, upright, edge, (x * (w - r)) / 2, h / 2, d / 2, false).receiveShadow = false
      for (const y of [r / 2, h - r / 2]) this.part(rim, rail, edge, 0, y, d / 2, false).receiveShadow = false
      g.add(rim)
      this.wall = { at: g, pane, rim, edge }
    } else {
      this.part(g, new RoundedBoxGeometry(0.66, MAT, 1.9, 2, 0.006), this.material(0xbfd0cc), 0, MAT / 2, 0, false)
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
}
const edgeColor = new Color(WALL_EDGE)
