import { race, advice, lineAt } from './race.js'
import { length } from './base.js'
import assert from 'node:assert/strict'
for (const laps of [1, 3, 5]) {
  let sim = race({ difficulty: 1, assist: 2, laps })
  const p = sim.player
  assert.equal(p.rank, 8)
  let pos = p.s,
    input = { throttle: true, brake: false, steer: 0, boost: false }
  for (let i = 0; i < 40; i++) sim.update(0.1, input)
  assert.equal(p.s, pos)
  for (let i = 0; i < 5000 && !sim.finished; i++) {
    sim.update(0.1, input)
    assert.ok(Number.isFinite(p.v) && p.v >= 0 && p.v <= 97.2)
    assert.ok(Math.abs(p.x) < 11.5)
  }
  assert.ok(sim.finished && p.s >= laps * length)
  assert.equal(p.laptimes.length, laps)
  assert.ok(Math.abs(p.laptimes.reduce((a, b) => a + b, 0) - p.finish) < 0.001)
  assert.equal(sim.order.indexOf(p) + 1, p.rank)
  console.log('Race verified', laps, p.finish, p.rank)
}
let test = race({ difficulty: 2, assist: 1, laps: 1 })
for (let i = 0; i < 100; i++)
  test.update(0.1, {
    throttle: 1,
    boost: i > 70,
    steer: i > 66 && i < 70 ? -1 : 0,
  })
assert.ok(test.player.x < 2.8 && test.player.boost < 100)
let peak = test.player.v,
  energy = test.player.boost
for (let i = 0; i < 10; i++)
  test.update(0.1, { throttle: 0, brake: 1, steer: 0 })
assert.ok(test.player.v < peak && test.player.boost > energy)
console.log('Throttle, steering, boost and braking verified')

import { navigation, medal } from './race.js'
const solo = race({ solo: true, assist: 2, auto: true, laps: 3 })
assert.equal(solo.cars.length, 1)
assert.equal(solo.laps, 1)
for (let k = 0; k < 1111 && !solo.finished; k++) solo.update(0.1, {})
assert(
  solo.finished && solo.player.rank === 1 && solo.player.laptimes.length === 1,
)
assert(solo.player.best < 70)
assert.deepEqual([61, 69, 90, 91].map(medal), [
  'Gold',
  'Silver',
  'Bronze',
  'Finish',
])
assert.equal(navigation(length - 1).index, 1)
assert.equal(navigation(260).index, 2)
assert(navigation(200).right)
console.log(
  'Time trial and automatic throttle verified',
  solo.player.best,
  medal(solo.player.best),
)
const drive = race({ solo: true, assist: 1 })
const run = (n, input) => {
  for (let j = 0; j < n; j++) drive.update(0.1, input)
}
run(55, { brake: true, boost: true })
const car = drive.player
assert(car.reverse && car.v > 1 && car.s < -5 && !car.firing)
let back = car.s
run(32, { throttle: true })
assert(!car.reverse && car.s > back && car.v > 24)
run(4, { throttle: true, steer: 1, drift: true })
assert(car.drift > 0.65 && car.slip > 0.14 && car.slip < 0.55)
run(8, { throttle: true })
assert(car.drift < 0.06 && Math.abs(car.slip) < 0.048)
run(30, { brake: true })
assert(car.reverse)
console.log('Reverse, drift and straightening verified')

import { entryList } from './race.js'
for (let team = 0; team < 6; team++) {
  const grid = entryList(team)
  assert.equal(grid.length, 12)
  assert.equal(grid[7][3], team)
  assert.equal(new Set(grid.map((g) => g[2])).size, 12)
  for (let t = 0; t < 6; t++)
    assert.equal(grid.filter((g) => g[3] === t).length, 2)
}
const frames = [30, 60, 120].map((rate) => {
  let sim = race({ solo: true, assist: 2, auto: true })
  for (let f = 0; f < rate * 36; f++) {
    const t = f / rate
    sim.update(1 / rate, {
      throttle: t < 8 ? 0.64 : 1,
      steer: t >= 6 && t < 6.5 ? 0.22 : 0,
      boost: t >= 7 && t < 9,
    })
  }
  return [
    sim.player.s,
    sim.player.x,
    sim.player.v,
    sim.player.boost,
    sim.player.gear,
  ]
})
assert.deepEqual(frames[0], frames[2])
assert.deepEqual(frames[1], frames[2])
console.log(
  'Team selection, grid numbers and matching physics at 30, 60 and 120 Hz verified',
)
