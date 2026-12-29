import { frameBudget } from './frame-budget.js'
import assert from 'node:assert/strict'
const budget = frameBudget()
let scale = 1
function drive(frames, hz, target = 60, compact = false) {
  for (let i = 0; i < frames; i++)
    scale = budget.step(
      1 / hz,
      scale,
      target,
      compact ? 960000 : 3350000,
      compact,
    )
  return scale
}
assert.equal(drive(300, 60, 120), 1)
assert.equal(drive(200, 120, 120), 1)
assert(drive(200, 60, 120) < 1)
budget.reset()
assert.equal(drive(1200, 60), 1)
assert.equal(drive(90, 25), 0.52)
scale = 1
assert(drive(160, 25, 60, true) > 0.54)
assert.equal(drive(1200, 60), 1)
assert.equal(drive(1, 5), 1)
budget.reset()
assert(drive(48, 48) < 0.96)
assert(drive(330, 60) < 0.96)
assert.equal(drive(1200, 60), 1)
console.log(
  'Display cadence, frame budget, recovery and compact resolution floor verified',
)
