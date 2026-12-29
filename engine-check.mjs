import assert from 'node:assert/strict'
import { AudioDrive } from './engine.js'
import { combustion, kerbSpeed, kerbStrikes, referenceRPM } from './power.js'
import { voiceFor } from './power.js'
import { engineer } from './engineer.js'
import {
  mapStands,
  mapBuildings,
  barrierRange,
  trackSound,
} from './acoustics.js'
import { at, length } from './base.js'

function createBuffer(count, length, sampleRate) {
  const data = Array.from({ length: count }, () => new Float32Array(length))
  return { sampleRate, getChannelData: (i) => data[i] }
}

// Measure the actual signal, including the slight jitter in each ignition.
// Look for the rhythm of impacts in the energy of the kerb sample.
function level(buffer, channel, hz, energy = false) {
  const a = buffer.getChannelData(channel)
  const step = (2 * Math.PI * hz) / buffer.sampleRate
  let re = 0
  let im = 0
  for (let i = 0; i < a.length; i++) {
    const s = energy ? a[i] * a[i] : a[i]
    re += s * Math.cos(i * step)
    im += s * Math.sin(i * step)
  }
  return Math.hypot(re, im) / a.length
}
const exhaust = combustion({ createBuffer })
const firingHz = (3 * referenceRPM) / 60
for (const ear of [0, 1]) {
  const firing = level(exhaust, ear, firingHz)
  assert(firing > 0.01 && firing > 5 * level(exhaust, ear, firingHz + 6))
}
for (const sampleRate of [44100, 48000]) {
  const kerb = kerbStrikes({ sampleRate, createBuffer })
  const hz = kerbSpeed / 1.56
  assert(level(kerb, 0, hz, true) > 5 * level(kerb, 0, hz + 1, true))
}

// The input gain halves the signal before it reaches the shaper. Keep
// quiet sounds at unity and leave headroom even if both players crash.
const audio = new AudioDrive({})
audio.guard = {}
for (const split of [false, true, false]) {
  audio.headroom(split)
  const curve = audio.guard.curve
  for (let i = 0; i < curve.length; i++) {
    const x = (4 * i) / (curve.length - 1) - 2
    if (Math.abs(x) <= 0.35) assert(Math.abs(curve[i] - x) < 1e-6)
    if (i) assert(curve[i] >= curve[i - 1])
    assert(Math.abs(curve[i]) * (split ? 2 : 1) <= 0.960001)
  }
  assert(curve.at(-1) * (split ? 2 : 1) > 0.95)
}
console.log('V6 firing frequency, kerb rhythm and split-screen peaks verified')

const cars = Array.from({ length: 6 }, (_, i) => voiceFor(i))
assert.equal(new Set(cars.map((v) => v.hz)).size, 6)
const sides = [{}, {}]
mapStands([
  [at(0, -18, 0), 9],
  [at(0, 22, 0), 8],
])
mapBuildings([[at(0, 48, 0), 12]])
trackSound(0, 0, sides)
assert(sides[0].audience > 0.7 && sides[1].audience === 0)
assert(sides[1].far > 0 && sides[0].far === 0)
assert.equal(barrierRange(-1, 0, 1), barrierRange(length - 1, 0, 1))
assert(barrierRange(0, 5, 1) < barrierRange(0, 5, -1))
const p = { laps: 0, rank: 2, s: 0, v: 48 }
const r = { elapsed: 0, countdown: 4, player: p, cars: [p], laps: 3 }
const advice = engineer({})
assert.equal(advice(r).id, 'grid')
assert(!advice(r))
r.countdown = 0
r.yellow = 1
r.elapsed = 7
assert(!advice(r))
p.flag = 1
assert.match(advice(r).line, /Yellow/)
assert(!advice(r))
p.flag = 0
assert.match(advice(r).line, /Green/)
r.elapsed = 20
p.fade = 0.15
p.frontFade = 0.25
p.rearFade = 0.05
assert.match(advice(r).line, /Front brakes/)
p.fade = 0
r.elapsed = 34
p.laps = 2
assert.equal(advice(r).id, 'last')
r.finished = true
p.rank = 1
assert.equal(advice(r).id, 'win')
console.log(
  'Team voicing, track acoustics and local race engineer calls verified',
)
