import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3, type Mesh } from 'three'
import { CLIPS, MAT } from '../guide/clips.ts'
import { applyPose, compile } from '../guide/pose.ts'
import { buildRig, DIM, JOINTS } from '../guide/rig.ts'

// The figure is plain geometry, so every clip can be posed and measured here without a browser.
const rig = buildRig()
const at = (joint: (typeof JOINTS)[number], x = 0, y = 0, z = 0) => rig.joints[joint].localToWorld(new Vector3(x, y, z))
const bend = (a: Vector3, b: Vector3, c: Vector3) => 180 - (a.clone().sub(b).angleTo(c.clone().sub(b)) * 180) / Math.PI
const SAMPLES = 180

describe('exercise guide clips', () => {
  for (const clip of Object.values(CLIPS)) {
    const data = compile(clip)
    const floor = clip.props?.some((p) => p.kind === 'mat') ? MAT : 0

    it(`${clip.id}: keys run in order inside the loop, and the key pose is part of it`, () => {
      assert.equal(clip.keys[0].t, 0)
      for (let i = 1; i < clip.keys.length; i++) assert.ok(clip.keys[i].t > clip.keys[i - 1].t, `key ${i} at ${clip.keys[i].t}s`)
      assert.ok(clip.keys[clip.keys.length - 1].t < clip.duration)
      assert.ok(clip.poster >= 0 && clip.poster < clip.duration)
      assert.equal(data.duration, clip.duration)
    })

    it(`${clip.id}: the loop is seamless`, () => {
      applyPose(rig, data, 0)
      const start = JOINTS.map((j) => at(j))
      applyPose(rig, data, clip.duration - 1e-6)
      JOINTS.forEach((j, i) => assert.ok(at(j).distanceTo(start[i]) < 0.001, j))
      // One whole loop later is the same moment.
      applyPose(rig, data, clip.duration * 2 + 0.25)
      const later = JOINTS.map((j) => at(j))
      applyPose(rig, data, 0.25)
      JOINTS.forEach((j, i) => assert.ok(at(j).distanceTo(later[i]) < 1e-9, j))
    })

    it(`${clip.id}: knees and elbows bend the right way, and feet stay on the floor without sliding`, () => {
      // A foot that a clip plants is held by a target; a leg that swings free (a knee extension) is not.
      const planted = (['L', 'R'] as const).filter((s) => clip.base.ik?.[`foot${s}`] || clip.keys.some((k) => k.pose.ik?.[`foot${s}`]))
      const slid: Record<string, number> = {}, last: Record<string, Vector3 | null> = {}
      for (let i = 0; i <= SAMPLES; i++) {
        const t = (clip.duration * i) / SAMPLES
        applyPose(rig, data, t)
        for (const s of ['L', 'R'] as const) {
          for (const j of [`leg${s}`, `shin${s}`, `foot${s}`, `arm${s}`, `fore${s}`, `hand${s}`] as const) assert.ok(Number.isFinite(rig.joints[j].quaternion.lengthSq()), `${j} at ${t.toFixed(2)}s`)
          const knee = bend(at(`leg${s}`), at(`shin${s}`), at(`foot${s}`)), elbow = bend(at(`arm${s}`), at(`fore${s}`), at(`hand${s}`))
          assert.ok(knee >= 0 && knee < 145, `knee ${knee.toFixed(0)} at ${t.toFixed(2)}s`)
          assert.ok(elbow >= 0 && elbow < 145, `elbow ${elbow.toFixed(0)} at ${t.toFixed(2)}s`)
          // The knee folds backward and the elbow forward: never the other way.
          assert.ok(rig.joints[`shin${s}`].rotation.x > -0.02, `knee bent backward at ${t.toFixed(2)}s`)
          assert.ok(rig.joints[`fore${s}`].rotation.x < 0.02, `elbow bent backward at ${t.toFixed(2)}s`)

          // The sole, under the ball of the foot and under the heel.
          const sole = { ball: at(`toe${s}`, 0, -DIM.toe, 0), heel: at(`foot${s}`, 0, -DIM.ankle, -0.03) }
          for (const [part, p] of Object.entries(sole)) {
            assert.ok(p.y > floor - 0.004, `${part} ${((p.y - floor) * 1000).toFixed(0)} mm under the floor at ${t.toFixed(2)}s`)
            const key = part + s, before = last[key], down = p.y < floor + 0.006
            if (down && before) slid[key] = (slid[key] ?? 0) + Math.hypot(p.x - before.x, p.z - before.z)
            last[key] = down ? p : null
          }
        }
      }
      // Peeling off and landing moves a foot a centimetre or so; anything more would read as a slide.
      for (const s of planted) for (const part of ['ball', 'heel']) assert.ok((slid[part + s] ?? 0) < 0.02, `${part} of foot ${s} slid ${((slid[part + s] ?? 0) * 1000).toFixed(0)} mm`)
    })
  }

  it('lifts the hips into one line from shoulders to knees at the top of the bridge', () => {
    const data = compile(CLIPS.bridge)
    applyPose(rig, data, 0)
    const resting = at('pelvis').y
    applyPose(rig, data, CLIPS.bridge.poster)
    // Seen from the side: the middle of the shoulder line, of the hip line and of the knees.
    const shoulder = at('chest', 0, DIM.shoulderY, 0), hip = at('pelvis', 0, -DIM.hipDrop, 0), knee = at('shinL').add(at('shinR')).multiplyScalar(0.5)
    assert.ok(at('pelvis').y - resting > 0.12, 'the hips should rise well clear of the mat')
    assert.ok(bend(shoulder, hip, knee) < 3, `shoulders, hips and knees should be in line, off by ${bend(shoulder, hip, knee).toFixed(1)} degrees`)
    assert.ok(Math.abs(at('toeL').y - (MAT + DIM.toe)) < 0.003 && Math.abs(at('footL').y - (MAT + DIM.ankle)) < 0.003, 'both feet stay flat on the mat')
  })

  it('raises the whole body on the balls of the feet in the heel raise, with the toes flat', () => {
    const data = compile(CLIPS['heel-raise'])
    applyPose(rig, data, 0)
    const low = at('head').y, hands = at('handL')
    applyPose(rig, data, CLIPS['heel-raise'].poster)
    assert.ok(at('head').y - low > 0.05 && at('head').y - low < 0.07, `rose ${((at('head').y - low) * 100).toFixed(1)} cm`)
    assert.ok(at('footL', 0, -DIM.ankle, -0.03).y > 0.07, 'the heel should be clearly off the floor')
    assert.ok(Math.abs(at('toeL').y - DIM.toe) < 0.002, 'the toes stay on the floor')
    assert.ok(at('handL').distanceTo(hands) < 0.001, 'the hands stay on the chair back')
  })

  it('stands on the soles of its shoes: the lowest point of the whole figure is on the floor', () => {
    applyPose(rig, compile(CLIPS.stand), 0)
    const p = new Vector3()
    let low = Infinity, lowest = ''
    rig.root.traverse((o) => {
      const mesh = o as Mesh
      if (!mesh.isMesh) return
      const points = mesh.geometry.attributes.position
      for (let i = 0; i < points.count; i++) { const y = p.fromBufferAttribute(points, i).applyMatrix4(mesh.matrixWorld).y; if (y < low) { low = y; lowest = JOINTS.find((j) => rig.joints[j] === mesh.parent) ?? '' } }
    })
    assert.ok(Math.abs(low) < 0.0005, `lowest point is ${(low * 1000).toFixed(1)} mm from the floor`)
    assert.match(lowest, /^(foot|toe)/, 'and it is a shoe')
  })

  it('breathes in the chest of the T-shirt: the front comes forward, and its top edge stays where it is under the shoulders', () => {
    const data = compile(CLIPS.stand), ribs = rig.ribs, made = ribs.geometry.attributes.position, held = ribs.geometry.morphAttributes.position![0]
    // Where each point of the chest piece is, as the chest joint sees it.
    const points = (t: number) => {
      applyPose(rig, data, t)
      const p = new Vector3(), q = new Vector3(), form = ribs.morphTargetInfluences![0]
      return Array.from({ length: made.count }, (_, i) => p.fromBufferAttribute(made, i).lerp(q.fromBufferAttribute(held, i), form).applyMatrix4(ribs.matrix).clone())
    }
    const out = points(0), breathIn = points(3.2), top = Math.max(...out.map((p) => p.y))
    let forward = 0, edge = 0
    out.forEach((p, i) => { forward = Math.max(forward, breathIn[i].z - p.z); if (p.y > top - 0.025) edge = Math.max(edge, breathIn[i].distanceTo(p)) })
    assert.ok(forward > 0.015, `the chest comes forward ${(forward * 1000).toFixed(1)} mm`)
    assert.ok(edge < 0.001, `the top edge moves ${(edge * 1000).toFixed(2)} mm`)
  })

  it('blinks every few seconds, turns its eyes to what it looks at, and holds still when asked', () => {
    const face = rig.joints.head.getObjectByName('face') as Mesh, points = face.geometry.attributes.position.array as Float32Array
    applyPose(rig, compile(CLIPS.stand), 0)
    const settle = (o: Parameters<typeof rig.face.update>[1]) => { for (let i = 0; i < 30; i++) rig.face.update(1, { ...o, still: true }) }
    const far = (from: Float32Array) => points.reduce((most, v, i) => Math.max(most, Math.abs(v - from[i])), 0)
    settle({})
    const open = points.slice()

    // A minute of looking straight ahead: only the lids move, a few millimetres, for about an eighth of a second at a time.
    let blinks = 0, shut = 0, longest = 0
    for (let i = 0; i < 60 * 240; i++) {
      rig.face.update(1 / 240, { gaze: null })
      if (far(open) > 0.004) shut++
      else { if (shut) { blinks++; longest = Math.max(longest, shut / 240) } shut = 0 }
    }
    assert.ok(blinks >= 9 && blinks <= 20, `${blinks} blinks in a minute`)
    assert.ok(longest > 0.04 && longest < 0.16, `a blink lasts ${(longest * 1000).toFixed(0)} ms`)

    // The pupils are the darkest points. They follow a point off to the figure's left, and come back.
    const colours = face.geometry.attributes.color.array, pupils: number[] = []
    for (let i = 0; i < points.length / 3; i++) if (colours[i * 3] < 0.01) pupils.push(i)
    const pupilX = (from: ArrayLike<number>) => pupils.reduce((sum, i) => sum + from[i * 3], 0) / pupils.length
    const left = rig.joints.head.localToWorld(new Vector3(1.5, 0.1, 3))
    let turned = 0
    for (let i = 0; i < 60; i++) { rig.face.update(1 / 60, { gaze: left }); turned = Math.max(turned, pupilX(points) - pupilX(open)) }
    assert.ok(turned > 0.0005, `the eyes turn left: ${(turned * 1000).toFixed(2)} mm`)

    // Still: a point to look at and the passing of time change nothing.
    settle({})
    const still = points.slice()
    for (let i = 0; i < 600; i++) rig.face.update(1 / 60, { gaze: left, still: true })
    assert.equal(far(still), 0)
    // The mouth and brows differ from one mood to the next.
    settle({ mood: 'effort' })
    assert.ok(far(still) > 0.001, 'effort changes the face')
  })

  it('moves the shoulders up toward the ears and back in the shoulder roll, with the arms hanging', () => {
    const data = compile(CLIPS['shoulder-roll'])
    let top = -Infinity, bottom = Infinity, front = -Infinity, back = Infinity, swing = 0
    for (let i = 0; i < SAMPLES; i++) {
      applyPose(rig, data, (CLIPS['shoulder-roll'].duration * i) / SAMPLES)
      const sh = at('armL'), hand = at('handL')
      top = Math.max(top, sh.y); bottom = Math.min(bottom, sh.y); front = Math.max(front, sh.z); back = Math.min(back, sh.z)
      // How far the hand strays from hanging straight below the shoulder.
      swing = Math.max(swing, Math.hypot(hand.x - sh.x, hand.z - sh.z))
    }
    assert.ok(top - bottom > 0.07, `shoulders travel ${((top - bottom) * 100).toFixed(1)} cm up and down`)
    assert.ok(front - back > 0.08, `shoulders travel ${((front - back) * 100).toFixed(1)} cm forward and back`)
    assert.ok(swing < 0.16, `the arms should hang, not swing: ${(swing * 100).toFixed(0)} cm`)
  })
})

// ---- pace ------------------------------------------------------------------
// A clip's clock runs in real seconds at normal tempo, so what the cue or a clinician's text promises
// ("hold two seconds", "pause", "lower slowly") can be timed here from the posed figure itself.
const TICK = 1 / 120
type ClipName = keyof typeof CLIPS
const posed = (id: ClipName, t: number) => { applyPose(rig, compile(CLIPS[id]), t); return JOINTS.map((j) => at(j)) }
/** How long the figure stays as it is at `t`: the stretch of the loop in which no joint is more than a millimetre from that pose. */
function still(id: ClipName, t: number) {
  const D = CLIPS[id].duration, pose = posed(id, t)
  const same = (when: number) => posed(id, when).every((p, i) => p.distanceTo(pose[i]) < 0.001)
  let from = t, to = t
  while (to - t < D && same(to + TICK)) to += TICK
  while (t - from < D && same(from - TICK)) from -= TICK
  return { from, to, lasts: to - from }
}
/** Seconds from the end of the stillness around `a` to the start of the stillness around `b`, going forward round the loop. */
const travel = (id: ClipName, a: number, b: number) => { const D = CLIPS[id].duration; return (((still(id, b).from - still(id, a).to) % D) + D) % D }
const between = (what: string, got: number, low: number, high: number) => assert.ok(got >= low && got <= high, `${what}: ${got.toFixed(2)} s, expected ${low} to ${high} s`)

describe('exercise guide pace at normal tempo', () => {
  it('holds the straight knee for the two seconds the instruction asks for, on each side', () => {
    const { duration: D, poster } = CLIPS['knee-extension']
    for (const [side, t] of [['L', poster], ['R', poster + D / 2]] as const) {
      applyPose(rig, compile(CLIPS['knee-extension']), t)
      assert.ok(bend(at(`leg${side}`), at(`shin${side}`), at(`foot${side}`)) < 12, `the ${side} knee is straight at ${t.toFixed(1)} s`)
      const held = still('knee-extension', t).lasts
      assert.ok(held >= 2, `“hold two seconds” is held for ${held.toFixed(2)} s on side ${side}`)
    }
    between('straightening the knee', travel('knee-extension', 0, poster), 1.1, 1.7)
    between('lowering it', travel('knee-extension', poster, D / 2), 1.3, 1.9)
  })

  it('rises in about a second in the heel raise, pauses, and takes about two to come down', () => {
    const { poster } = CLIPS['heel-raise']
    const pause = still('heel-raise', poster).lasts, up = travel('heel-raise', 0, poster), down = travel('heel-raise', poster, 0)
    assert.ok(pause >= 1, `the pause on the toes lasts ${pause.toFixed(2)} s`)
    between('rising', up, 0.75, 1.15)
    between('lowering', down, 1.6, 2.2)
    assert.ok(down > up * 1.5, 'lowering is clearly slower than rising')
  })

  it('holds the bridge for two seconds and lowers more slowly than it lifts', () => {
    const { poster } = CLIPS.bridge
    const hold = still('bridge', poster).lasts, up = travel('bridge', 0, poster), down = travel('bridge', poster, 0)
    assert.ok(hold >= 2, `the hold lasts ${hold.toFixed(2)} s`)
    between('lifting', up, 1.1, 1.7)
    between('lowering', down, 1.6, 2.2)
    assert.ok(down > up, 'lowering is slower than lifting')
  })

  it('keeps the calf stretch still for about three seconds a side: a stretch, not a bounce', () => {
    const { duration: D, poster } = CLIPS['calf-stretch']
    for (const [back, t] of [['R', poster], ['L', poster + D / 2]] as const) {
      applyPose(rig, compile(CLIPS['calf-stretch']), t)
      assert.ok(at(`foot${back}`, 0, -DIM.ankle, -0.03).y < 0.006, `the back heel (${back}) is down`)
      assert.ok(bend(at(`leg${back}`), at(`shin${back}`), at(`foot${back}`)) < 12, `the back knee (${back}) is straight`)
      const held = still('calf-stretch', t).lasts
      assert.ok(held >= 2.8, `the stretch is held for ${held.toFixed(2)} s on side ${back}`)
      // Getting into it and out of it together take less time than the stretch itself.
      assert.ok(D / 2 - held < held * 2, 'most of each side is the stretch')
    }
  })

  it('keeps every other hold the instructions name', () => {
    const named: [ClipName, number, string][] = [['neck-stretch', 2.2, 'hold, then change sides'], ['overhead-reach', 2, 'holds'], ['knee-to-chest', 2.4, 'hold, then change legs']]
    for (const [id, least, words] of named) {
      const { duration: D, poster } = CLIPS[id]
      for (const t of id === 'overhead-reach' ? [poster] : [poster, poster + D / 2]) {
        const held = still(id, t).lasts
        assert.ok(held >= least, `${id}: “${words}” is held for ${held.toFixed(2)} s at ${t.toFixed(1)} s`)
      }
    }
  })

  it('walks at about 100 steps a minute', () => {
    const { duration: D } = CLIPS.walk, data = compile(CLIPS.walk)
    let steps = 0
    for (const s of ['L', 'R'] as const) {
      let up = false
      for (let t = 0; t <= D * 2; t += TICK) {
        applyPose(rig, data, t)
        const high = at(`foot${s}`).y > DIM.ankle + 0.03
        // A step is a foot coming back down.
        if (up && !high) steps++
        up = high
      }
    }
    const cadence = (steps / (D * 2)) * 60
    assert.ok(cadence >= 95 && cadence <= 105, `${cadence.toFixed(0)} steps a minute`)
  })

  it('breathes at a calm rate in the breathing clip: about four seconds in and six out', () => {
    const { duration: D } = CLIPS.breathe, data = compile(CLIPS.breathe)
    let full = 0, most = -Infinity, least = Infinity, empty = 0
    for (let t = 0; t < D; t += TICK) {
      applyPose(rig, data, t)
      const chest = rig.ribs.scale.z
      if (chest > most + 1e-9) { most = chest; full = t }
      if (chest < least - 1e-9) { least = chest; empty = t }
    }
    assert.ok(most > least * 1.05, 'the chest opens with the breath')
    assert.ok(empty < 0.05, 'the breath starts from empty')
    between('breathing in', full, 3.7, 4.3)
    between('breathing out', D - full, 5.5, 6.5)
    // The arms follow the breath: highest when the lungs are full.
    applyPose(rig, data, full)
    const high = at('handL').y
    applyPose(rig, data, 0)
    assert.ok(high - at('handL').y > 0.8, 'the arms are overhead at the top of the breath')
  })

  it('squats and stands at an unhurried, real pace', () => {
    for (const id of ['squat', 'squat-dumbbell'] as const) {
      between(`${id}: down`, travel(id, 0, CLIPS[id].poster), 1.3, 2)
      between(`${id}: up`, travel(id, CLIPS[id].poster, 0), 1.2, 1.7)
    }
    between('sit to stand: up', travel('sit-to-stand', 0, CLIPS['sit-to-stand'].poster), 1.9, 2.6)
    between('sit to stand: down', travel('sit-to-stand', CLIPS['sit-to-stand'].poster, 0), 1.9, 2.8)
    between('overhead reach: up', travel('overhead-reach', 0, CLIPS['overhead-reach'].poster), 1.6, 2.2)
    between('overhead reach: down', travel('overhead-reach', CLIPS['overhead-reach'].poster, 0), 1.6, 2.3)
    between('side reach: up', travel('side-reach', 0, CLIPS['side-reach'].poster), 1.5, 2.2)
    between('wall push-up: in', travel('wall-pushup', 0, CLIPS['wall-pushup'].poster), 1.2, 1.7)
    between('one shoulder roll', CLIPS['shoulder-roll'].duration, 2.8, 3.5)
  })

  it('names the parts of each movement for the scrubber, in order, in both languages', () => {
    for (const clip of Object.values(CLIPS)) {
      // The walk is one continuous cycle, and the cheer is shown without a scrubber.
      if (!clip.phases) { assert.ok(clip.id === 'walk' || clip.id === 'cheer', `${clip.id} should name its parts`); continue }
      assert.equal(clip.phases[0].at, 0, `${clip.id}: the first part starts with the loop`)
      clip.phases.forEach((p, i) => {
        if (i) assert.ok(p.at > clip.phases![i - 1].at, `${clip.id}: part ${i} starts after the one before`)
        assert.ok(p.at < clip.duration, `${clip.id}: part ${i} starts inside the loop`)
        assert.ok(p.name.en.length > 1 && (p.name.sw ?? '').length > 1, `${clip.id}: part ${i} is named in English and Kiswahili`)
      })
      // A clip that changes sides goes through the same parts on each, half a loop apart.
      const sided = clip.phases.filter((p) => p.side)
      if (sided.length) {
        assert.equal(sided.length, clip.phases.length, `${clip.id}: every part says which side`)
        const half = clip.phases.length / 2
        clip.phases.slice(0, half).forEach((p, i) => {
          const twin = clip.phases![i + half]
          assert.equal(twin.name.en, p.name.en); assert.notEqual(twin.side, p.side)
          assert.ok(Math.abs(twin.at - p.at - clip.duration / 2) < 1e-9, `${clip.id}: the second side is half a loop on`)
        })
      }
    }
  })

  it('calls a part “Hold” or “Pause” only while the figure really is still', () => {
    for (const clip of Object.values(CLIPS)) {
      const phases = clip.phases ?? []
      phases.forEach((p, i) => {
        if (p.name.en !== 'Hold' && p.name.en !== 'Pause') return
        const end = phases[i + 1]?.at ?? clip.duration
        const quiet = still(clip.id, (p.at + end) / 2)
        assert.ok(quiet.from <= p.at + 0.02 && quiet.to >= end - 0.02, `${clip.id}: “${p.name.en}” runs ${p.at} to ${end} s, but the figure is still from ${quiet.from.toFixed(2)} to ${quiet.to.toFixed(2)} s`)
      })
    }
  })

  it('shows the limb each side-changing clip names first', () => {
    // The scrubber says "left" or "right": at the first hold, that is the limb that has moved.
    const moved = (id: ClipName, joint: (typeof JOINTS)[number]) => { const rest = posed(id, 0)[JOINTS.indexOf(joint)]; return posed(id, CLIPS[id].poster)[JOINTS.indexOf(joint)].distanceTo(rest) }
    const first = (id: ClipName) => CLIPS[id].phases![0].side
    assert.equal(first('knee-extension'), 'L'); assert.ok(moved('knee-extension', 'footL') > 0.2 && moved('knee-extension', 'footR') < 0.001)
    assert.equal(first('ankle-circles'), 'L'); assert.ok(moved('ankle-circles', 'footL') > 0.05 && moved('ankle-circles', 'footR') < 0.001)
    assert.equal(first('knee-to-chest'), 'L'); assert.ok(moved('knee-to-chest', 'shinL') > 0.2 && moved('knee-to-chest', 'shinR') < 0.05)
    assert.equal(first('calf-stretch'), 'R'); assert.ok(moved('calf-stretch', 'footR') > 0.3 && moved('calf-stretch', 'footL') < 0.05)
    assert.equal(first('side-reach'), 'R'); assert.ok(moved('side-reach', 'handR') > 0.8 && moved('side-reach', 'handL') < 0.3)
    // The neck stretch tilts the head toward the figure's left shoulder first.
    assert.equal(first('neck-stretch'), 'L')
    const upright = posed('neck-stretch', 0)[JOINTS.indexOf('head')].x
    assert.ok(posed('neck-stretch', CLIPS['neck-stretch'].poster)[JOINTS.indexOf('head')].x > upright + 0.005, 'the head goes toward +x, the figure\'s left')
  })

  it('never jerks: no hand, foot, head or hip moves faster than a person would in a calm demonstration', () => {
    // Metres a second, read 240 times a second, so a sudden jump between two frames would show up as speed.
    const limit = { handL: 1.8, handR: 1.8, footL: 1.4, footR: 1.4, head: 1.05, pelvis: 0.75 } as const
    const parts = Object.keys(limit) as (keyof typeof limit)[]
    for (const clip of Object.values(CLIPS)) {
      const data = compile(clip), dt = 1 / 240
      applyPose(rig, data, 0)
      let last = parts.map((p) => at(p))
      for (let t = dt; t <= clip.duration + dt; t += dt) {
        applyPose(rig, data, t)
        const now = parts.map((p) => at(p))
        parts.forEach((p, i) => { const v = now[i].distanceTo(last[i]) / dt; assert.ok(v <= limit[p], `${clip.id}: ${p} moves at ${v.toFixed(2)} m/s at ${t.toFixed(2)} s`) })
        last = now
      }
    }
  })
})
