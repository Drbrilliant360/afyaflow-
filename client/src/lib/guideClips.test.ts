import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { CLIPS, MAT } from '../guide/clips.ts'
import { applyPose, compile } from '../guide/pose.ts'
import { buildRig, DIM, JOINTS } from '../guide/rig.ts'

// The mannequin is plain geometry, so every clip can be posed and measured here without a browser.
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
