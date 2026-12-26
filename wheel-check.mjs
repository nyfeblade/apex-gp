import assert from 'node:assert/strict'
import { createWheel, sampleWheel } from './wheel-math.js'

// Model a rigid prop at a non-centred position in a mirrored preview.
// Produce raw camera landmarks, reversing detector order every other frame.
function simulator(w = 640, h = 480, fps = 30) {
  const wheel = createWheel()
  let t = 0,
    frame = 0,
    seed = 91
  function noisy() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 2147483648 - 1
  }
  function next({
    turn = 0,
    scale = 1,
    drop = 0,
    pan = 0,
    noise = 0,
    hands = 2,
    skip = 0,
  } = {}) {
    const angle = ((turn + 3) * Math.PI) / 180,
      span = w * 0.33 * scale
    const input = [-1, 1].slice(0, hands).map((side) => {
      const x =
        0.5 +
        (span * (pan - 0.06 + side * 0.5 * Math.cos(angle) + noise * noisy())) /
          w
      const y =
        0.5 +
        (span *
          (drop + 0.12 + side * 0.5 * Math.sin(angle) + noise * noisy())) /
          h
      return Array.from({ length: 21 }, () => ({ x: 1 - x, y, z: 0 }))
    })
    if (++frame % 2) input.reverse()
    t += 1000 / fps + skip
    return wheel.update(input, w, h, t)
  }
  function hold(p, seconds = 0.55) {
    let s
    for (let i = 0; i < Math.ceil(fps * seconds); i++) s = next(p)
    return s
  }
  return { wheel, next, hold }
}
function idle(s) {
  assert.deepEqual([s.steer, s.throttle, s.brake, s.drift], [0, 0, 0, false])
}
for (const [w, h, fps] of [
  [640, 480, 30],
  [1280, 720, 60],
  [480, 640, 18],
  [800, 600, 12],
]) {
  const { wheel, next, hold } = simulator(w, h, fps)
  assert.equal(next({ hands: 0 }).status, 'search')
  assert.equal(next({ hands: 1 }).status, 'search')
  assert.equal(next({ scale: 0.25 }).status, 'search')
  assert.equal(next({ turn: 45 }).status, 'search')
  assert.equal(hold({}, 0.65).status, 'centering')
  assert.equal(hold({ turn: 11 }, 0.6).status, 'centering')
  hold({}, 1.2)
  const zero = next()
  assert.equal(zero.status, 'ready')
  assert.ok(zero.points[0].x < zero.points[1].x)
  idle(zero)
  for (let i = 0; i < 2 * fps; i++) idle(next({ noise: 0.012 }))
  for (const sign of [-1, 1]) {
    const gentle = hold({ turn: sign * 12 })
    assert.ok(gentle.steer * sign > 0.25 && gentle.steer * sign < 0.32)
    const lock = hold({ turn: sign * 35 })
    assert.ok(lock.steer * sign > 0.92 && lock.steer * sign < 0.96)
    assert.ok(Math.abs(lock.angle - (35 * sign * Math.PI) / 180) < 0.002)
    assert.deepEqual([lock.brake, lock.throttle, lock.drift], [0, 0, false])
    assert.equal(hold({ turn: sign * 42 }).steer, sign)
    idle(hold({}))
  }
  const gas = hold({ scale: 1.12 })
  assert.ok(gas.throttle > 0.38 && gas.throttle < 0.53 && !gas.brake)
  const full = hold({ scale: 1.26, turn: 28 })
  assert.ok(
    full.steer > 0.7 && full.throttle === 1 && !full.brake && !full.drift,
  )
  idle(hold({}))
  const brake = hold({ scale: 0.89 })
  assert.ok(brake.brake > 0.43 && brake.brake < 0.6 && !brake.throttle)
  const hard = hold({ scale: 0.8, turn: -30 })
  assert.ok(
    hard.steer < -0.75 && hard.brake === 1 && !hard.throttle && !hard.drift,
  )
  idle(hold({ drop: 0.26, pan: 0.18 }))
  idle(hold({}))
  assert(!hold({ turn: 12, drop: 0.09 }).drift)
  assert(hold({ turn: 12, drop: 0.17 }).drift)
  assert(!hold({ turn: 12, drop: 0.06 }).drift)
  const slide = hold({ turn: -25, drop: 0.24, scale: 1.23 })
  assert.ok(slide.drift && slide.throttle > 0.98 && slide.steer < -0.6)
  assert.equal(hold({ turn: -25, drop: 0.15 }).drift, true)
  assert.equal(hold({ turn: -25, drop: 0.07 }).drift, false)
  hold({ scale: 1.25 })
  const lost = next({ hands: 1 })
  idle(lost)
  assert.equal(lost.status, 'lost')
  assert.ok(hold({ scale: 1.25 }, 0.25).throttle > 0.88)
  idle(next({ skip: 550, scale: 1.25 }))
  assert.equal(hold({ scale: 1.25 }).status, 'lost')
  assert.equal(hold({}, 0.15).status, 'lost')
  assert.equal(hold({}).status, 'ready')
  idle(next())
  wheel.reset()
  assert.equal(next().status, 'centering')
}
{
  const { wheel, next, hold } = simulator()
  hold({}, 1.2)
  const jump = next({ turn: 54, scale: 1.5 })
  idle(jump)
  assert.equal(jump.status, 'lost')
  assert.equal(next().status, 'ready')
  idle(wheel.update([[{}], []], 640, 480, 1300))
}
// Simulate occasional failed detections and one isolated jump while
// calibrating, then a noisy grip, quick steering reversals and a stream stall.
for (const fps of [12, 24, 30, 60]) {
  const { next, hold } = simulator(640, 480, fps)
  const frames = Math.ceil(1.3 * fps)
  let sample
  for (let i = 0; i < frames; i++)
    sample = next({
      noise: 0.015,
      turn: i === 4 ? 11 : 0,
      hands: i % 7 === 2 ? 1 : 2,
    })
  assert.equal(next().status, 'ready', 'calibration restarts on gaps')
  for (let i = 0; i < 2 * fps; i++) {
    sample = next({ noise: 0.023 })
    assert.ok(Math.abs(sample.steer) < 0.02, 'unstable straight')
    assert.equal(sample.throttle + sample.brake, 0)
  }
  assert.ok(hold({ turn: 22 }, 0.1).steer > 0.48)
  assert.ok(hold({ turn: -22 }, 0.12).steer < -0.48)
  sample = hold({ turn: -25, scale: 1.26 })
  const lost = next({ hands: 0 })
  idle(lost)
  const short = sampleWheel(sample, 42, false)
  assert.equal(short.steer, sample.steer)
  assert.equal(short.throttle + short.brake, 0)
  assert.equal(short.drift, false)
  const fade = sampleWheel(sample, 125, false)
  assert.ok(fade.steer < 0 && fade.steer > short.steer)
  idle(sampleWheel(sample, 230, false))
  idle(sampleWheel(sample, 500, true))
  assert.equal(sampleWheel(sample, 195, true).throttle, 0)
  sample = next({ turn: -25, scale: 1.26 })
  assert.equal(sample.status, 'ready')
  assert.ok(sample.steer < -0.4)
  next({ hands: 0, skip: 610 })
  idle(hold({ scale: 1.24 }, 0.5))
  const centred = hold({ turn: 5, scale: 1.075, pan: 0.18 })
  assert.equal(centred.status, 'ready')
  idle(centred)
  assert.ok(hold({ turn: 25, scale: 1.32, pan: 0.18 }).throttle > 0.92)
}
// Real movement during calibration must still restart the hold timer.
{
  const { next, hold } = simulator()
  hold({}, 0.8)
  assert.equal(hold({ turn: 12 }, 0.45).status, 'centering')
  assert.equal(hold({ turn: 12 }, 0.8).status, 'ready')
  idle(next({ turn: 12 }))
}
console.log(
  'Camera wheel calibration, steering, pedals, drift, perspective, noise and reacquisition verified',
)
