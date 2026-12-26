import { strict as assert } from 'node:assert'
import { createTracker } from './prop-tracker.js'

// Rasterize the same printed prop against a static background. Use raw
// (unmirrored) camera coordinates and include exposure changes and noise.
function run(h, blocks = false) {
  const w = 320
  const tracker = createTracker()
  let now = 0,
    seed = 91
  function frame({
    turn = 0,
    scale = 1,
    down = 0,
    pan = 0,
    occlude = false,
    flat = false,
    exposure = 0,
  } = {}) {
    const gray = new Uint8Array(w * h)
    gray.fill(86)
    if (!flat) {
      const theta = (-turn * Math.PI) / 180
      const a = Math.cos(theta) / scale,
        b = Math.sin(theta) / scale
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          const x = i - w * 0.5 - pan,
            y = j - h * 0.5 - down * scale * w * 0.36
          const u = a * x + b * y,
            v = a * y - b * x
          if (Math.abs(u) > 92 || Math.abs(v) > 31 || (occlude && u < 0))
            continue
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
          const printed = blocks
            ? ((Math.sin(
                234.237 * Math.floor((u + 35) / 4) +
                  37.817 * Math.floor((v + 22) / 6),
              ) *
                5634.3) %
                1) *
              94
            : 52 * Math.sin(0.415 * u + 0.071 * v) +
              37 * Math.sin(0.312 * v - 0.021 * u) +
              ((Math.floor((u + 35) / 7) ^ Math.floor((v + 23) / 5)) & 1) * 46
          gray[j * w + i] =
            111 + exposure + printed + 6 * (seed / 4294967296 - 0.5)
        }
    }
    now += 1000 / 30
    return tracker.update(gray, w, h, now)
  }
  const hold = (params, n = 13) => {
    let output
    for (let i = 0; i < n; i++) output = frame(params)
    return output
  }
  const idle = (o) =>
    assert.deepEqual([o.steer, o.throttle, o.brake, o.drift], [0, 0, 0, false])
  assert.equal(hold({ flat: true }, 35).status, 'search')
  assert.equal(hold({ occlude: true }, 35).status, 'search')
  assert.equal(hold({}, 16).status, 'centering')
  frame({ occlude: true })
  const neutral = hold({}, 19)
  assert.equal(neutral.status, 'ready')
  idle(neutral)
  assert.ok(Math.abs(neutral.points[0].x - 0.32) < 0.004)
  for (const sign of [-1, 1]) {
    for (let i = 0; i <= 12; i++) {
      const current = frame({ turn: sign * i * 3, pan: i * 0.7, exposure: 12 })
      assert.equal(current.status, 'ready', 'lost at ' + i * 3)
      assert.equal(current.brake + current.throttle, 0)
    }
    const lock = hold({ turn: sign * 36, pan: 9, exposure: 9 })
    assert.ok(lock.steer * sign > 0.93)
    assert.ok(Math.abs(lock.angle - (sign * Math.PI) / 5) < 0.023)
    idle(hold({}))
  }
  const sudden = hold({ turn: -27, scale: 1.25 })
  assert.ok(sudden.steer < -0.6 && sudden.throttle > 0.9)
  idle(hold({}))
  for (const [turn, down, scale] of [
    [18, 0.24, 1.14],
    [-21, 0.18, 0.88],
    [23, 0.3, 1.07],
  ]) {
    const pushed = hold({ scale: 1.24 })
    assert(pushed.throttle > 0.98)
    const flick = hold({ turn, scale, down }, 8)
    assert(
      flick.drift && flick.steer * Math.sign(turn) > 0.36,
      'missed drift ' + [turn, scale, down],
    )
    const travel = 1 - 1 / scale
    const expected =
      travel > 0 ? (travel - 0.047) / 0.138 : (travel + 0.048) / 0.152
    assert(Math.abs(flick.throttle - flick.brake - expected) < 0.08)
    idle(hold({}))
  }
  const gas = hold({ scale: 1.27 })
  assert.equal(gas.throttle, 1)
  assert.equal(gas.brake, 0)
  const loss = frame({ occlude: true })
  assert.equal(loss.status, 'lost')
  idle(loss)
  idle(hold({ flat: true }, 18))
  const reentry = hold({ scale: 1.27 }, 8)
  assert.equal(reentry.status, 'lost')
  idle(reentry)
  const ready = hold({}, 21)
  assert.equal(ready.status, 'ready')
  idle(ready)
  const braking = hold({ scale: 0.81 })
  assert.equal(braking.brake, 1)
  assert.equal(braking.throttle, 0)
  idle(hold({}))
  for (let i = 0; i <= 10; i++) {
    const p = frame({ turn: 2.5 * i, scale: 1 + 0.014 * i, down: 0.025 * i })
    assert.equal(p.status, 'ready')
  }
  const drift = hold({ turn: 25, scale: 1.14, down: 0.25 })
  assert.ok(drift.drift && drift.steer > 0.56 && drift.throttle > 0.46)
  idle(hold({}))
  idle(hold({ down: 0.24 }))
  // Return slightly off centre after a complete occlusion, then move
  // both grips rapidly in opposite directions while panning laterally.
  idle(hold({ flat: true }, 19))
  const aligned = hold({ pan: 23 }, 18)
  assert.equal(aligned.status, 'ready')
  idle(aligned)
  for (let i = 0; i < 6; i++) {
    const s = frame({ turn: 7 * i, pan: 23 - 6 * i, exposure: 6 })
    assert.equal(s.status, 'ready', 'tracking failed at ' + 7 * i)
    assert.equal(s.throttle + s.brake, 0)
  }
  const sharp = hold({ turn: 35, pan: -7 })
  assert.ok(sharp.steer > 0.9)
  tracker.reset()
  assert.equal(frame().status, 'centering')
}
run(240)
run(180, true)
console.log(
  'Object tracking verified on two frame shapes, including drift, exposure, occlusion and relock',
)
