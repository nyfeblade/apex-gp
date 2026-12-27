// Short deterministic regression. --full drives another ~305 km with
// all twelve competitors. --coast selects the longer circuit for both.
import assert from 'node:assert/strict'
globalThis.APEX_LAYOUT = process.argv.includes('--coast') ? 2 : 1
const { race } = await import('./race.js')
const { session } = await import('./session.js')
const { qualify } = await import('./weekend.js')
const { stintPlan } = await import('./strategy.js')
const { pitLane } = await import('./pit.js')
const { length, gridSpacing } = await import('./course-data.js')
const options = {
  laps: 3,
  assist: 2,
  auto: 1,
  brakeHelp: 1,
  energy: 1,
  difficulty: 1,
  damage: 1,
  compound: 1,
  seed: 21,
}
const idle = {}
const run = (r, until, maxSeconds) => {
  for (let j = 0; j < 120 * maxSeconds && !r.finished && !until(); j++)
    r.tick(idle)
  assert.ok(until())
}

const free = session({ ...options, solo: 2 })
assert.equal(free.countdown, 0)
assert.equal(free.cars.length, 1)
assert.equal(free.laps, Infinity)
assert(free.free && !free.qualifying)
free.box(2)
free.box()
assert.equal(free.player.requested, 1)
for (let j = 0; j < 5400 && free.player.laps < 3; j++) free.update(0.1, idle)
assert.equal(free.player.laps, 3)
assert(!free.finished)
assert.equal(free.player.stops, 1)
assert.equal(free.player.stint, 2)
assert(free.player.best > 0)
const announced = race({ ...options, solo: 2 })
Object.assign(announced.player, { s: length - 212, x: 8.8, v: 28, dx: 1 })
announced.tick(idle)
assert.equal(announced.player.pit, 1)
const practice = session({ ...options, solo: 2, practice: 1 })
assert.equal(practice.free, 0)
assert.equal(practice.player.pit, 1)
console.log(
  'Free Drive ran three laps with pit service and no finish. Unannounced entry and pit practice passed.',
)

const solo = race({ ...options, solo: 3 })
assert(solo.qualifying && !solo.free)
solo.box(1)
assert.equal(solo.player.requested, 0)
run(solo, () => solo.finished, 180)
assert.equal(solo.player.laps, 1)
const board = qualify(options, solo.player.finish)
const grid = board.map((c) => c.id)
assert.equal(new Set(grid).size, 12)
assert(
  board.every(
    (c, i) =>
      Number.isFinite(c.time) &&
      c.time > 0 &&
      (!i || c.time >= board[i - 1].time),
  ),
)
assert.equal(board.find((c) => c.id === 7).time, solo.player.finish)
assert.deepEqual(board, qualify(options, solo.player.finish))
const start = session({ ...options, grid, gridSlot: grid.indexOf(7) })
assert.deepEqual(
  start.order.map((c) => c.id),
  grid,
)
for (const [slot, c] of start.order.entries()) {
  assert.equal(c.s, -8.15 - gridSpacing * slot)
  assert.equal(c.gridSlot, slot)
  assert.equal(c.rank, slot + 1)
  assert.equal(start.cars[c.id], c)
}
for (const gridSlot of [0, 5, 7, 11]) {
  const gridOnly = session({ ...options, gridSlot })
  assert.equal(gridOnly.player.id, 7)
  assert.equal(gridOnly.player.rank, gridSlot + 1)
  assert.equal(new Set(gridOnly.cars.map((c) => c.s)).size, 12)
}
console.log(
  'Qualifying ran eleven rival laps and transferred the complete grid in starting order.',
)

const laps = Math.ceil(305000 / length)
const strategy = stintPlan(laps, 1, 0, 0)
const window = strategy.windows[0]
const test = {
  team: 0,
  compound: strategy.start,
  laps: window.lap - 2,
  s: (window.lap - 1) * length - 300,
  wear: 0.35,
  requested: 0,
  flag: 1,
}
// A local yellow doesn't advance a stop. At the scheduled window the
// team waits for a clear box, without losing the planned compound.
const mate = { team: 0, pit: 0, s: test.s + 120 }
const field = { yellow: 1, cars: [test, mate] }
strategy.choose(test, field)
assert.equal(test.requested, 0)
test.laps++
test.s += length
mate.s += length
mate.pit = 1
strategy.choose(test, field)
assert.equal(test.requested, 0)
assert.equal(strategy.windows[0], window)
mate.pit = 0
strategy.choose(test, field)
assert.equal(test.requested, 1)
assert.equal(test.nextTyre, window.next)
const priority = { ...test, requested: 0, wear: 0.05, flat: 0.45 }
mate.pit = 2
strategy.choose(priority, { cars: [priority, mate] })
assert.equal(priority.requested, 1)
const worn = { ...test, requested: 0, wear: 0.76 }
strategy.choose(worn, { cars: [worn] })
assert.equal(worn.requested, 1)

// The short-race planner uses lap offsets, not the long-race windows.
// With this seed, even under yellow, teammates box a lap apart.
const pair = [0, 1].map(() => ({ team: 0, compound: 1, wear: 0.1, flag: 1 }))
const pit = pitLane(
  { laps: 5, yellow: 1, cars: pair },
  { seed: 2, strategy: 1 },
)
for (let lap = 1; lap <= 3; lap++) {
  for (const c of pair) {
    c.laps = lap - 1
    c.s = lap * length - 300
    pit(c, 1 / 120)
  }
  assert.deepEqual(
    pair.map((c) => c.requested),
    [Number(lap === 2), Number(lap === 3)],
  )
  if (lap === 2) Object.assign(pair[0], { requested: 0, stops: 1 })
}
const stop = race({ ...options, laps: 12 })
stop.player.fuel = 0.000001
stop.countdown = 0
stop.tick(idle)
assert.equal(stop.player.retired, 5)
assert.equal(stop.player.fuel, 0)
assert.equal(stop.player.power, 0)
const short = race(options)
assert.equal(short.player.fuelStart, 0)
console.log(
  'Pit windows under local yellow, box priority, wear, puncture and fuel exhaustion passed.',
)

// A rider a lap down can reach the flag first without claiming P2.
// The actual second-place driver has just started the final lap.
const lapped = race({ ...options, laps: 12 })
lapped.countdown = 0
lapped.elapsed = 1021
const [leader, second] = lapped.cars
Object.assign(leader, { s: 12 * length - 0.09, v: 34, x: -3, laps: 11 })
Object.assign(second, { s: 11 * length + 52, v: 38, x: 0, laps: 11 })
Object.assign(lapped.player, { s: 11 * length - 0.18, v: 30, x: 3, laps: 10 })
lapped.tick(idle)
assert(lapped.finished)
assert.equal(lapped.player.laps, 11)
assert.equal(lapped.player.rank, 3)
assert(lapped.player.finish > leader.finish)
assert.equal(second.rank, 2)
console.log(
  'A lapped driver took the flag after the leader and behind a car on its last lap.',
)

const distance = process.argv.includes('--full') ? laps : 12
const grandPrix = race({ ...options, laps: distance, strategy: 1 })
const driver = grandPrix.player
const stops =
  distance === 12
    ? [5]
    : [Math.floor(0.27 * distance), Math.floor(0.66 * distance)]
const initialFuel = driver.fuelStart
let prev = initialFuel,
  peakWear = 0
assert.deepEqual(
  new Set(grandPrix.cars.map((c) => c.compound)),
  new Set([0, 1, 2]),
)
for (let tick = 0; tick < 220 * distance * 120 && !grandPrix.finished; tick++) {
  if (driver.laps === stops[driver.stops] && !driver.requested && !driver.pit) {
    grandPrix.box(1)
    const next = driver.stops === 0 ? 2 : 1
    if (driver.nextTyre !== next) grandPrix.box(2)
    if (driver.nextTyre !== next) grandPrix.box(2)
  }
  grandPrix.tick(idle)
  if (driver.fuel > prev) assert.fail('Fuel increased at a stop')
  prev = driver.fuel
  peakWear = Math.max(peakWear, driver.wear)
}
assert(grandPrix.finished && !driver.retired)
assert.equal(driver.laps, distance)
assert.equal(driver.penalty, 0)
assert.equal(driver.stops, stops.length)
assert(peakWear > 0.12 && peakWear < 0.98)
assert(
  grandPrix.cars.every(
    (c) => c.fuel > 0 && c.fuel < initialFuel * 0.65 && c.stops >= 1,
  ),
)
if (distance > 12) {
  assert(grandPrix.cars.some((c) => c.stops === 1))
  assert(grandPrix.cars.some((c) => c !== driver && c.stops >= 2))
}
console.log(
  distance,
  'laps complete. Every driver changed tyres and retained fuel.',
)

// Final classification runs the remaining cars silently and cannot move
// the live frame or mutate a prior replay sample.
const live = JSON.stringify(grandPrix)
const orderBefore = grandPrix.order.slice()
const lapsBefore = grandPrix.cars.map((c) => c.laptimes)
const final = grandPrix.finishTable()
assert.equal(final.length, 12)
assert(
  final.every(
    (c, i) => c.rank === i + 1 && (c.finish || c.retired) && !c.timedOut,
  ),
)
assert(
  final.every(
    (c, i) =>
      !i ||
      c.retired ||
      final[i - 1].laps > c.laps ||
      (final[i - 1].laps === c.laps && final[i - 1].finish <= c.finish),
  ),
)
assert.equal(final.find((c) => c.id === driver.id).finish, driver.finish)
assert.strictEqual(grandPrix.finishTable(), final)
assert.equal(JSON.stringify(grandPrix), live)
for (const [i, c] of orderBefore.entries())
  assert.strictEqual(c, grandPrix.order[i])
for (const [i, c] of grandPrix.cars.entries())
  assert.strictEqual(c.laptimes, lapsBefore[i])
const events = []
const sprint = session({ ...options, laps: 1 }, (name, data) =>
  events.push([name, data]),
)
assert.strictEqual(sprint.finishTable(), sprint.order)
for (let i = 0; i < 2000 && !sprint.finished; i++) sprint.update(0.1, idle)
assert(sprint.finished && sprint.player.finish)
assert(sprint.order.some((c) => !c.finish && !c.retired))
const frozen = JSON.stringify([sprint, events])
const result = sprint.finishTable()
assert.equal(JSON.stringify([sprint, events]), frozen)
assert.strictEqual(result, sprint.finishTable())
assert.equal(events.filter(([name]) => name === 'finish').length, 1)
assert(
  result.every(
    (c, i) =>
      c.name && c.rank === i + 1 && (c.retired || (c.finish > 0 && c.best > 0)),
  ),
)
assert(result.some((c) => c.finish > sprint.player.finish))
assert.deepEqual(
  result.map((c) => c.id).sort((a, b) => a - b),
  Array.from({ length: 12 }, (_, i) => i),
)
console.log(
  'Final field classification preserves player timing, replay data, all event streams and live car identity.',
)
