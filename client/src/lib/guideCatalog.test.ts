import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { CLIP_IDS, CLIP_INFO, clipForExercise } from '../guide/catalog.ts'
import { ROUTINES } from '../data/demo.ts'

describe('exercise guide catalog', () => {
  it('describes every clip in English and Kiswahili', () => {
    for (const id of CLIP_IDS) {
      const info = CLIP_INFO[id]
      for (const text of [info.name.en, info.name.sw, info.shows.en, info.shows.sw]) assert.ok(text && text.trim().length > 3, id)
      // The description is read out as a sentence.
      assert.match(info.shows.en, /\.$/, id); assert.match(info.shows.sw ?? '', /\.$/, id)
    }
  })
  it('gives every exercise name used in the app a fitting clip', () => {
    const names: [string, string][] = [
      // The assigned recovery plan, and the clinic's reviewed library.
      ['Seated knee extension', 'knee-extension'], ['Supported heel raise', 'heel-raise'], ['Short walk', 'walk'], ['Sit to stand', 'sit-to-stand'],
      ['Shoulder roll', 'shoulder-roll'], ['Wall press', 'wall-pushup'], ['Ankle circles', 'ankle-circles'], ['Standing side reach', 'side-reach'],
      // Names a clinician might type for the same movements.
      ['Sit-to-stand x 10', 'sit-to-stand'], ['Chair stands', 'sit-to-stand'], ['Calf raises', 'heel-raise'], ['Wall push-ups', 'wall-pushup'],
      ['Dumbbell squat', 'squat-dumbbell'], ['Bodyweight squats', 'squat'], ['Glute bridge', 'bridge'], ['Calf stretch at the wall', 'calf-stretch'],
      ['Neck stretch', 'neck-stretch'], ['Overhead reach', 'overhead-reach'], ['Knee to chest', 'knee-to-chest'], ['Hip circles', 'hip-circles'],
      ['Marching on the spot', 'walk'], ['Deep breathing', 'breathe'], ['Stand tall', 'stand'], ['Standing posture', 'stand'],
    ]
    for (const [name, clip] of names) assert.equal(clipForExercise(name), clip, name)
  })
  it('shows no animation for an exercise it has no clip for, rather than a wrong one', () => {
    for (const name of ['', 'Hamstring curl', 'Plank', 'Swimming', 'Balance on one leg', 'Stair climbing', 'Understanding pain']) assert.equal(clipForExercise(name), null, name)
  })
  it('matches each routine step to a clip that exists', () => {
    for (const r of ROUTINES) {
      assert.ok(Math.abs(r.chapters.reduce((n, c) => n + c.share, 0) - 1) < 1e-9, `${r.id}: the steps should fill the session`)
      for (const c of r.chapters) assert.ok((CLIP_IDS as readonly string[]).includes(c.clip), `${r.id}: ${c.title.en}`)
    }
  })
  it('uses the clip its own name asks for, where a step is named after an exercise', () => {
    // A step called "Warm-up" or "Finish and breathe" names no exercise, so it is free to pick its clip.
    for (const r of ROUTINES) for (const c of r.chapters) { const byName = clipForExercise(c.title.en); if (byName) assert.equal(c.clip, byName, `${r.id}: ${c.title.en}`) }
  })
})
