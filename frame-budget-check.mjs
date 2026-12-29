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
assert.equal(drive(3600, 60), 1)
assert.equal(drive(90, 25), 0.52)
scale = 1
budget.reset()
assert(drive(160, 25, 60, true) > 0.54)
assert.equal(drive(3600, 60), 1)
assert.equal(drive(1, 5), 1)
budget.reset()
assert(drive(48, 48) < 0.96)
assert(drive(330, 60) < 0.96)
assert.equal(drive(3600, 60), 1)
// A single long CPU task shouldn't cost resolution. Repeated missed
// refreshes should, even if the average is within ten percent of target.
budget.reset()
for (let i = 0; i < 6; i++) {
  drive(1, 15)
  assert.equal(drive(80, 60), 1)
}
function nearLimit() {
  budget.clear()
  for (let i = 0; i < 5; i++) {
    drive(1, 30)
    drive(13, 60)
  }
}
budget.reset()
nearLimit()
assert.equal(scale, 0.95)
assert.equal(drive(900, 60), 0.95)
assert.equal(drive(360, 60), 1)
nearLimit()
assert.equal(scale, 0.95)
assert.equal(drive(1500, 60), 0.95)
assert.equal(drive(900, 60), 1)
console.log(
  'Display cadence, missed refresh, backoff, recovery and compact resolution floor verified',
)
