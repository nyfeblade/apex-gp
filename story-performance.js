// Recorded expressions from CREMA-D (Cao et al.) adapted under ODbL 1.0.
// All motion is embedded. Sampling is absolute so pause, replay and seek use
// exactly the same performance. The studio actor's words never drive the lips.
import library from './media/performances.json' with { type: 'json' }
import { viseme } from './story-articulation.js'

const cache = new Map()
const { channels, tracks, curves } = library
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))
const mix = (a, b, x) => a + (b - a) * x
const ease = (x) => ((x = clamp(x)), x * x * (3 - 2 * x))
const neutral = { mara: [], nico: [] }
for (const id of Object.keys(curves))
  if (id.includes('_NEU_'))
    neutral[id.startsWith('1004') ? 'mara' : 'nico'].push(id)

function recording(id) {
  if (!cache.has(id))
    cache.set(
      id,
      Uint8Array.from(atob(curves[id]), (c) => c.charCodeAt(0)),
    )
  return cache.get(id)
}
function sample(id, u) {
  const data = recording(id),
    n = channels.length,
    end = data.length - n
  const at = clamp(u) * (end / n)
  const i = Math.floor(at) * n,
    j = Math.min(end, i + n)
  const out = {}
  for (let k = 0; k < n; k++)
    out[channels[k]] = mix(data[i + k], data[j + k], at % 1) / 255
  return out
}
function warp(markers, u) {
  const i = clamp(u) * (markers.length - 1),
    start = Math.floor(i)
  return mix(markers[start], markers[start + 1] ?? 10000, i - start) / 10000
}
// Keep the individual left and right sides throughout a blend. Dampen
// expression intensity when listening and strip speech from reactions.
function take(line, t, who) {
  const [actor, partner, mood, times] = tracks[line.start]
  const speaking = line.who === who
  const local = t - line.at
  const u = speaking
    ? warp(times, local / line.duration)
    : (local - 0.12) / line.duration
  const c = sample(speaking ? actor : partner, u)
  const strength = speaking ? 1 : 0.62
  const smile = mood === 'HAP' ? 0.71 : mood === 'NEU' ? 0.37 : 0.1
  const frown = mood === 'HAP' ? 0.08 : mood === 'NEU' ? 0.37 : 0.73
  const active =
    ease((local + 0.08) / 0.21) * ease((line.duration + 0.14 - local) / 0.26)
  for (const side of ['Left', 'Right']) {
    c['mouthSmile' + side] = 0.036 + smile * strength * c['mouthSmile' + side]
    c['mouthFrown' + side] = frown * strength * c['mouthFrown' + side]
    c['browInnerUp' + side] = mix(0.18, c['browInnerUp' + side], strength)
    c['browOuterUp' + side] = mix(0.12, c['browOuterUp' + side], strength)
    c['browDown' + side] *= strength
    c['eyeWide' + side] *= strength * 0.74
    c['eyeSquint' + side] *= strength * 0.84
    c['cheekSquint' + side] *= strength * 0.8
    c['noseSneer' + side] *= strength * 0.68
    c['eyeBlink' + side] *= active
  }
  for (const axis of ['pitch', 'yaw', 'roll', 'lookX', 'lookY'])
    c[axis] = mix(0.5, c[axis], strength)
  return c
}
function cross(a, b, x) {
  for (const key of channels) a[key] = mix(a[key], b[key], ease(x))
  return a
}
function idle(id, u) {
  const c = sample(id, u)
  for (const side of ['Left', 'Right']) {
    c['mouthSmile' + side] = 0.045 + 0.18 * c['mouthSmile' + side]
    c['mouthFrown' + side] *= 0.23
    c['cheekSquint' + side] *= 0.45
    c['noseSneer' + side] *= 0.27
  }
  return c
}
function expression(plan, t, who) {
  const { script, chapter, duration } = plan
  const pool = neutral[who]
  const first = script[0],
    last = script.at(-1)
  // The actor is already alive before the first line and stays in the
  // scene after the last one. Let reactions continue over the camera cut.
  if (t < first.at + 0.09) {
    const c = take(first, t, who)
    const opening = idle(
      pool[chapter % pool.length],
      0.12 + (0.68 * t) / (first.at + 0.09),
    )
    return cross(opening, c, (t - first.at + 0.46) / 0.55)
  }
  if (t > last.end - 0.07) {
    const c = take(last, t, who)
    const close = idle(
      pool[(chapter + 5) % pool.length],
      0.16 + (0.73 * (t - last.end)) / (duration - last.end),
    )
    return cross(c, close, (t - last.end + 0.07) / 0.71)
  }
  for (let i = 0; i < script.length - 1; i++) {
    const a = script[i],
      b = script[i + 1]
    if (t < a.end - 0.12) return take(a, t, who)
    if (t < b.at + 0.1)
      return cross(
        take(a, t, who),
        take(b, t, who),
        (t - a.end + 0.12) / (b.at - a.end + 0.22),
      )
  }
  return take(last, t, who)
}
// A short take without a blink may be stretched across a long exchange.
// Only fill extended gaps, favoring an actual turn or a speaker handoff.
// Both eyelids are sampled independently from the same neutral take.
const schedules = new WeakMap()
function blinkSchedule(plan, who) {
  if (!schedules.has(plan)) schedules.set(plan, {})
  const pair = schedules.get(plan)
  if (pair[who]) return pair[who]
  const id = who === 'mara' ? '1004_ITS_NEU_XX' : '1014_ITS_NEU_XX'
  const centre = who === 'mara' ? 34 : 71
  const clock = recording(id).length / channels.length - 1
  const times = []
  const captured = [0]
  for (let i = 1; i < plan.duration * 20; i++) {
    const t = i / 20,
      frame = expression(plan, t, who)
    if (Math.max(frame.eyeBlinkLeft, frame.eyeBlinkRight) > 0.48)
      captured.push(t)
  }
  captured.push(plan.duration)
  for (let j = 1; j < captured.length; j++) {
    let begin = captured[j - 1],
      end = captured[j]
    if (end - begin < 5.55) continue
    const count = Math.floor((end - begin) / 3.78)
    for (let k = 1; k <= count; k++) {
      const mid = begin + ((end - begin) * k) / (count + 1)
      const beats = plan.script.map((l) => l.at - (l.who === who ? 0.15 : 0.33))
      const nearest = beats.reduce((a, b) =>
        Math.abs(a - mid) < Math.abs(b - mid) ? a : b,
      )
      times.push(Math.abs(nearest - mid) < 0.78 ? nearest : mid)
    }
  }
  return (pair[who] = { id, centre, clock, times })
}
function blink(c, t, { id, centre, clock, times }) {
  for (const mid of times) {
    if (Math.abs(t - mid) > 0.19) continue
    const frame = sample(id, (centre + 34 * (t - mid)) / clock)
    const weight = ease((0.19 - Math.abs(t - mid)) / 0.07)
    for (const key of ['eyeBlinkLeft', 'eyeBlinkRight'])
      c[key] = Math.max(frame[key] * weight, c[key])
  }
}
export function facePerformance(plan, t, who, voice) {
  const c = expression(plan, t, who)
  blink(c, t, blinkSchedule(plan, who))
  const line = plan.script.find((l) => l.who === who && t >= l.at && t < l.end)
  const v = viseme(line, line ? t - line.at : 0)
  const energy = line ? voice.open : 0
  const live = clamp(energy * 2.4 + v.open + v.seal + v.teeth)
  // Separate speech from the actor's captured expression. The audio
  // envelope carries stress, the phone track controls the contacts.
  c.jawOpen =
    clamp(0.48 * energy + 0.5 * v.open + 0.125 * c.jawOpen * live, 0, 0.73) *
    (1 - 0.92 * v.seal) *
    (1 - 0.63 * v.teeth)
  c.mouthClose = v.seal
  c.mouthPucker = 0.39 * v.round + 0.15 * c.mouthPucker * live
  c.mouthFunnel =
    0.41 * v.round +
    0.22 * (line ? voice.round : 0) +
    0.16 * c.mouthFunnel * live
  c.mouthRollLower = 0.53 * v.teeth + 0.12 * c.mouthRollLower * live
  for (const key of [
    'jawLeft',
    'jawRight',
    'mouthLeft',
    'mouthRight',
    'mouthShrugUpper',
    'mouthShrugLower',
    'mouthRollUpper',
  ])
    c[key] *= 0.42 * live
  for (const side of ['Left', 'Right']) {
    if (who === 'mara') {
      c['browInnerUp' + side] = 0.104 + 0.87 * c['browInnerUp' + side]
      c['browOuterUp' + side] *= 0.79
      c['browDown' + side] *= 0.78
    }
    c['mouthStretch' + side] =
      0.42 * v.wide +
      0.16 * (line ? voice.wide : 0) +
      0.15 * c['mouthStretch' + side] * live
    c['mouthDimple' + side] *= 0.52
    c['mouthUpperUp' + side] =
      0.14 * v.teeth + 0.11 * v.open + 0.23 * c['mouthUpperUp' + side] * live
    c['mouthLowerDown' + side] =
      0.24 * v.lower + 0.13 * c['mouthLowerDown' + side] * live
    c['mouthPress' + side] = 0.25 * v.seal + 0.31 * c['mouthPress' + side]
  }
  const angle = (v) => clamp((v - 0.5) / 1.45, -0.23, 0.23)
  return {
    capture: c,
    pitch: angle(c.pitch),
    yaw: angle(c.yaw),
    roll: angle(c.roll),
    lookX: clamp(c.lookX - 0.5, -0.3, 0.3),
    lookY: clamp(c.lookY - 0.5, -0.3, 0.3),
  }
}
export function exportPerformance() {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(library) + '\n'], { type: 'application/json' }),
  )
  const a = document.createElement('a')
  a.download = 'performances.json'
  a.href = url
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 3000)
}
