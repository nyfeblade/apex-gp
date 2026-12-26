import assert from 'node:assert/strict'
import { pedalTravel } from './pedal-travel.js'
import { session } from './session.js'

const up = 'ArrowUp',
  down = 'ArrowDown'
const controls = pedalTravel()
const near = (actual, expected) =>
  assert(Math.abs(actual - expected) < 1e-9, actual + ' vs ' + expected)
assert.equal(controls.key('KeyA', true, 0), false)
controls.key(up, true, 0)
near(controls.read(120).throttle, 0.43)
controls.key(up, true, 150)
near(controls.read(240).throttle, 1)
controls.key(up, false, 245)
near(controls.read(267.5).throttle, 0.43)
near(controls.read(290).throttle, 0)
controls.key(up, true, 300)
controls.key(down, true, 420)
near(controls.read(420).throttle, 0)
near(controls.read(482.5).brake, 0.5875)
near(controls.read(545).brake, 1)
controls.key(down, false, 600)
near(controls.read(600).throttle, 0)
near(controls.read(720).throttle, 0.43)
controls.key('KeyW', true, 721)
near(controls.read(721).throttle, 1)
controls.key('KeyS', true, 722)
near(controls.read(722).throttle, 0)
near(controls.read(722).brake, 1)
controls.reset()
near(controls.read(900).throttle, 0)
near(controls.read(900).brake, 0)

// The same timestamped taps sampled between different numbers of draws.
function trace(fps) {
  const p = pedalTravel()
  const steps = [
    [0, up, true],
    [93, up, false],
    [102, up, true],
    [231, down, true],
    [345, down, false],
    [508, up, false],
  ]
  const result = []
  for (let t = 0, frame = 0; t <= 600; t += 10) {
    while (steps.length && steps[0][0] <= t) {
      const [when, key, pressed] = steps.shift()
      p.key(key, pressed, when)
    }
    while (frame <= t) {
      p.read(frame)
      frame += 1000 / fps
    }
    result.push(p.read(t))
  }
  return result
}
for (const fps of [24, 60, 90, 144, 240])
  assert.deepEqual(trace(fps), trace(30))

// Drive the existing kernel through both directions. Lifting, braking,
// holding reverse and engaging forward must work with assists off.
const sim = session({ solo: 2, assist: 0, brakeHelp: 0, auto: 0 })
let ms = 0
const drive = (duration) => {
  for (let j = 0; j < duration; j += 10) {
    ms += 10
    sim.update(0.01, controls.read(ms))
  }
}
drive(6000)
controls.key(up, true, ms)
drive(2200)
assert(sim.player.v > 15)
controls.key(down, true, ms)
drive(3000)
assert(sim.player.reverse && sim.player.v > 1)
controls.key(down, false, ms)
drive(2700)
assert(!sim.player.reverse && sim.player.v > 10)
controls.key(up, false, ms)
drive(400)
assert(sim.player.throttle < 0.002)
console.log(
  'Progressive keyboard pedals verified at 24–240 Hz, including lift, priority, reset and reverse',
)
