import { facePerformance } from './story-performance.js'
import { performancePose } from './story-body-capture.js'
import { viseme } from './story-articulation.js'
import assert from 'node:assert/strict'
import {
  newStory,
  mission,
  lockResult,
  events,
  ending,
  validStory,
} from './campaign.js'
import { lines, mouthAt } from './story-voices.js'
import * as T from 'three'
import { shotPlan, frameCamera } from './story-camera.js'
import { actionAt } from './story-blocking.js'
import { samplePath, walker } from './story-walk.js'

const sequences = new Set()
const silence = { open: 0, round: 0, wide: 0 }
let seals = 0,
  teeth = 0,
  views = 0
const camera = new T.PerspectiveCamera(35, 16 / 9, 0.03, 2500)
const actors = {}
for (const person of ['mara', 'nico']) {
  const body = new T.Group()
  const mat = new T.MeshBasicMaterial()
  actors[person] = {
    body,
    eyes: new T.Vector3(),
    step: walker(body, person === 'nico', mat, mat, mat),
  }
}
function checkScene(script, chapter, phase) {
  const name = phase + chapter + '/' + script.map((x) => x.start).join('-')
  if (sequences.has(name)) return
  sequences.add(name)
  const plan = { ...shotPlan(script, chapter, phase), script, chapter, phase }
  const { beats, duration, block } = plan
  assert.equal(beats[0].time, 0)
  for (let i = 1; i < beats.length; i++)
    assert(beats[i].time > beats[i - 1].time && beats[i].time < duration, name)
  for (const who of ['mara', 'nico']) {
    const keys = block[who]
    for (let i = 1; i < keys.length; i++)
      assert(keys[i].t > keys[i - 1].t, name)
  }
  for (const sound of block.sounds)
    assert(
      sound.t >= 0 &&
        sound.t < duration &&
        Math.abs(sound.pan) <= 1 &&
        sound.gain > 0,
      name,
    )
  const last = {},
    prev = {}
  for (let t = 0; t < duration; t += 1 / 30) {
    const action = actionAt(plan, t)
    for (const [key, v] of Object.entries(action))
      if (key !== 'block') assert(v >= 0 && v <= 1, name + ' ' + key)
    for (const who of ['mara', 'nico']) {
      const line = script.find((l) => t >= l.at && t < l.end && who === l.who)
      const strength = line ? mouthAt(line, t - line.at) : 0
      const energy = {
        open: strength,
        round: 0.34 * strength,
        wide: 0.48 * strength,
      }
      const pose = facePerformance(plan, t, who, energy)
      const c = pose.capture
      assert.equal(Object.keys(c).length, 47)
      for (const v of Object.values(c))
        assert(Number.isFinite(v) && v >= 0 && v <= 1, name + ' ' + t)
      if (!line) assert.equal(c.jawOpen, 0)
      if (prev[who])
        for (const axis of ['yaw', 'pitch', 'roll'])
          assert(
            Math.abs(prev[who][axis] - pose[axis]) < 0.135,
            name + ' ' + axis + ' ' + t,
          )
      prev[who] = pose
      const body = performancePose(t, who === 'nico', strength, chapter)
      for (const v of [...body.left, ...body.right, body.x, body.y, body.z])
        assert(Number.isFinite(v))
      views++
      const actor = actors[who]
      const path = block[who]
      const centre = samplePath(path, t, who === 'nico')
      const frame = actor.step(path, t)
      const pos = actor.body.position
      assert(Math.hypot(pos.x - centre.x, pos.z - centre.z) < 0.04, name)
      assert(Number.isFinite(frame.swing + frame.walk + pos.y), name)
      if (last[who])
        assert(
          pos.distanceTo(last[who]) < 0.103,
          name + ' moving too fast at ' + t,
        )
      last[who] = pos.clone()
      actor.eyes.copy(pos)
      actor.eyes.y += 0.62
    }
    assert(actors.mara.eyes.distanceTo(actors.nico.eyes) > 0.59, name)
    const depth = frameCamera(camera, plan, t, actors, chapter, true)
    assert(Number.isFinite(depth) && depth > 0.35 && camera.fov > 0, name)
  }
}
const endings = new Set()
let campaigns = 0
const found = new Set()
const patterns = [
  'mnmnm',
  'mnmn',
  'nmnm',
  'nmnm',
  'nmnm',
  'mnm',
  'mnmn',
  'nmnm',
]
function collect(arr) {
  for (const l of arr) {
    if (found.has(l.start)) continue
    assert(['mara', 'nico'].includes(l.who))
    assert(l.text.trim().length > 0)
    assert(l.start >= 0 && l.duration > 0 && l.start + l.duration <= 245.822)
    assert.equal(mouthAt(l, -1), 0)
    assert.equal(mouthAt(l, l.duration), 0)
    let peak = 0,
      jaw = 0
    const plan = {
      script: [{ ...l, at: 0, end: l.duration }],
      duration: l.duration + 0.7,
      chapter: 0,
    }
    for (let t = 0; t < l.duration; t += 1 / 120) {
      const m = mouthAt(l, t)
      assert(m >= 0 && m <= 1)
      const v = viseme(l, t)
      const c = facePerformance(plan, t, l.who, { ...silence, open: m }).capture
      jaw = Math.max(jaw, c.jawOpen)
      if (v.seal > 0.99) {
        assert(c.jawOpen < 0.055)
        seals++
      }
      if (v.teeth > 0.85) {
        assert(c.mouthRollLower > 0.44)
        teeth++
      }
      peak = Math.max(peak, m)
    }
    assert(peak > 0.67 && jaw > 0.37, l.text)
    found.add(l.start)
  }
}
const all = Array.from({ length: 12 }, (_, i) => i)
function ordered(...leaders) {
  return [...leaders, ...all.filter((id) => !leaders.includes(id))]
}
for (let j = 0; j < 256; j++) {
  const scenarios = [
    ordered(7, 5),
    ordered(5, 7),
    ordered(0, 7, 5),
    ordered(0, 5, 7),
    all,
    [...all].reverse(),
  ]
  for (const [w, order] of scenarios.entries()) {
    let s = newStory(1, j % 2, 1, j)
    for (const [i, event] of events.entries()) {
      const scene = lines(s, 'scene')
      assert.equal(scene.map((l) => l.who[0]).join(''), patterns[i])
      collect(scene)
      checkScene(scene, i, 'scene')
      s.pick = (j >> i) & 1
      if (event.quali) s.grid = ordered(7, 5)
      const m = mission(s)
      s.pending = {
        pick: s.pick,
        out: w === 5 && i < 2 ? 128 : 0,
        order,
        contact: 0,
        stops: +!!m.stopLap,
        pitLap: m.stopLap,
        grid: m.slot,
      }
      assert(validStory(s))
      const review = lines(s, 'debrief')
      assert.equal(review.length, 1)
      collect(review)
      checkScene(review, i, 'debrief')
      s = lockResult(s)
    }
    endings.add(ending(s).id)
    campaigns++
    const ep = lines(s, 'ending')
    assert.equal(ep.length, 2)
    collect(ep)
    checkScene(ep, 7, 'ending')
  }
}
assert.equal(endings.size, 5)
assert.equal(found.size, 77)
console.log(
  campaigns,
  'campaign scenarios,',
  endings.size,
  'endings,',
  found.size,
  'voice cues and jaw curves checked',
)

console.log(
  sequences.size,
  'distinct performances checked for cuts, movement, camera depth and effect timing',
)

assert(seals > 400 && teeth > 140)
console.log(
  views,
  'face and body samples,',
  seals,
  'closed-lip samples,',
  teeth,
  'F/V samples',
)
