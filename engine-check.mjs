import assert from 'node:assert/strict'
import { AudioDrive } from './engine.js'
import { combustion, kerbSpeed, kerbStrikes, referenceRPM } from './power.js'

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
