import { frameBudget, frameMeter } from './frame-budget.js'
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
assert.equal(drive(90, 25), Math.sqrt(505000 / 3350000))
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
// Same sustained load and minimum scene area across desktop pixel budgets.
// Allow one held frame without lowering quality, even on a 4K canvas.
for (const pixels of [1920 * 1080, 2560 * 1440, 3840 * 2160]) {
  budget.reset()
  scale = budget.step(0.1, 1, 60, pixels, false)
  for (let i = 0; i < 90; i++)
    scale = budget.step(1 / 60, scale, 60, pixels, false)
  assert.equal(scale, 1)
  for (let i = 0; i < 75; i++)
    scale = budget.step(1 / 30, scale, 60, pixels, false)
  assert(Math.abs(pixels * scale ** 2 - 505000) < 1)
}
const node = {}
const tick = frameMeter(node, { width: 1920, height: 1080 })
for (let i = 0; i <= 60; i++) tick((i * 1000) / 60, true, 0.75, false)
assert.match(node.textContent, /60\.0 FPS.+16\.7 ms P95.+1440×810/)
tick(1800, false, 1, false)
assert(node.hidden)
tick(5000, true, 1, true)
for (let i = 1; i <= 30; i++) tick(5000 + (i * 1000) / 30, true, 1, true)
assert.match(node.textContent, /30\.0 FPS.+33\.3 ms P95.+1920×540 each/)
console.log(
  'Display cadence, missed refresh, backoff, recovery and compact resolution floor verified',
)
