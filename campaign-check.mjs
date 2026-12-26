// Run with node campaign-check.mjs. No browser or presentation state required.
import assert from 'node:assert/strict'
import {
  cast,
  pilot,
  nico,
  park,
  events,
  newStory,
  mission,
  validStory,
  objective,
  evaluate,
  outcome,
  lockResult,
  standings,
  progress,
  ending,
} from './campaign.js'
import { circuitNames, layout } from './course-data.js'
import { session } from './session.js'

const ids = cast.map((_, i) => i)
const order = (...leaders) => [
  ...leaders,
  ...ids.filter((id) => !leaders.includes(id)),
]
const grid = order(nico, pilot, park)
const reload = (s) => JSON.parse(JSON.stringify(s))
const base = newStory(0, 0, 1, 43)
assert.equal(ids.length, 12)
assert.equal(events.length, 8)
assert(validStory(reload(base)))
assert.equal(mission(base), null)
assert.equal(ending(base), null)

// The order is a complete classification, including drivers without a finish.
function classification(m, field = ids, retired = []) {
  return {
    pick: m.pick,
    grid: m.slot,
    order: field.slice(),
    out: retired.reduce((mask, id) => mask | (1 << id), 0),
    contact: 0,
    stops: +!!m.stopLap,
    pitLap: m.stopLap,
  }
}
function select(s, pick) {
  return {
    ...s,
    pick,
    grid: events[s.rounds.length].quali ? grid.slice() : null,
  }
}
function commit(s, row) {
  const waiting = { ...s, pending: row }
  assert(validStory(reload(waiting)))
  assert.deepEqual(
    progress(waiting),
    progress(s),
    'pending results must not score',
  )
  const before = reload(waiting)
  const locked = lockResult(waiting)
  assert.deepEqual(waiting, before)
  assert.equal(locked.rounds.length, s.rounds.length + 1)
  for (const key of ['pending', 'grid', 'pick']) assert.equal(locked[key], null)
  assert.deepEqual(
    lockResult(locked),
    locked,
    'locking again must not duplicate points',
  )
  assert(validStory(reload(locked)))
  return reload(locked)
}

const missions = []
const checkpoints = []
for (const distance of [0, 1]) {
  let s = newStory(2, distance, 5, 65535)
  const seeds = new Set()
  const route = []
  for (const [i, event] of events.entries()) {
    if (!distance) checkpoints.push(s)
    assert.equal(ending(s), null)
    const pair = [0, 1].map((pick) => {
      const preview = mission(s, pick),
        selected = select(s, pick)
      assert.equal(s.pick, null)
      assert.equal(preview.slot, event.quali ? 0 : event.slot)
      if (event.quali) assert.equal(preview.grid, null)
      assert(validStory(selected))
      const m = mission(selected)
      assert.deepEqual(m, mission(reload(selected)))
      assert.equal(m.index, i)
      assert.equal(m.track, circuitNames[[0, 1, 2, 3, 4, 0, 1, 5][i]])
      assert.equal(m.weather, [1, 0, 2, 1, 0, 0, 2, 1][i])
      assert.equal(
        m.laps,
        (distance ? [3, 3, 3, 4, 5, 3, 5, 5] : [1, 2, 2, 2, 3, 1, 3, 3])[i],
      )
      assert.equal(m.slot, [10, 8, 7, 2, 6, 9, 5, 2][i])
      assert.deepEqual(
        m.grid.slice().sort((a, b) => a - b),
        ids,
      )
      assert.equal(m.grid[m.slot - 1], pilot)
      if (i === 6) assert.equal(m.grid[m.slot - 2], nico)
      assert.equal(m.difficulty, 2)
      assert.equal(m.compound, 1 - pick)
      assert.equal(m.stopLap, i !== 4 ? 0 : pick ? 1 : m.laps - 1)
      assert(m.label && m.goal && m.seed > 0 && m.seed <= 65535)
      return m
    })
    assert.equal(pair[0].seed, pair[1].seed)
    assert.notEqual(pair[0].label, pair[1].label)
    seeds.add(pair[0].seed)
    route.push(pair)
    const pick = i % 2
    s = commit(select(s, pick), classification(pair[pick]))
  }
  assert.equal(seeds.size, 8)
  assert.equal(mission(s, 0), null)
  assert(!validStory({ ...s, pick: 0 }))
  assert(!validStory({ ...s, rounds: [...s.rounds, s.rounds[0]] }))
  missions.push(route)
}
console.log(
  'All eight missions, both routes and distances, qualification, save reload and result locking passed.',
)

// Check exact thresholds and the setback immediately beyond each target.
function check(chapter, pick, pass, ...fail) {
  const m = missions[0][chapter][pick]
  assert(objective(m, pass), m.goal)
  for (const row of fail) assert(!objective(m, { ...pass, ...row }), m.goal)
  assert(!objective(m, { ...pass, pos: 0 }), 'DNFs never complete a goal')
}
check(0, 0, { pos: 10 }, { pos: 11 }, { contact: 1 })
check(0, 1, { pos: 7, contact: 1 }, { pos: 8 })
check(1, 0, { pos: 8 }, { pos: 9 })
check(1, 1, { pos: 5, mate: 6, rival: 1 }, { mate: 4 })
check(2, 0, { pos: 12 }, { contact: 1 })
check(2, 1, { pos: 6, rival: 7, mate: 1 }, { rival: 5 })
check(3, 0, { pos: 6 }, { pos: 7 })
check(3, 1, { pos: 5, grid: 5 }, { pos: 6 }, { grid: 6 })
check(4, 0, { pos: 8, pitLap: 2 }, { pitLap: 1 }, { pitLap: 0 }, { pos: 9 })
check(4, 1, { pos: 5, pitLap: 1 }, { pitLap: 2 }, { pos: 6 })
assert(objective(missions[1][4][0], { pos: 8, pitLap: 4 }))
assert(!objective(missions[1][4][0], { pos: 8, pitLap: 2 }))
check(5, 0, { grid: 9, pos: 6 }, { pos: 7 })
check(5, 1, { pos: 4, rival: 5, mate: 1 }, { rival: 3 })
check(6, 0, { pos: 10, mate: 9 }, { pos: 11 }, { pos: 8 }, { mate: 0 })
check(6, 1, { pos: 8, mate: 9 }, { contact: 1 }, { pos: 10 })
check(7, 0, { pos: 9, mate: 10 }, { mate: 11 }, { pos: 11 }, { mate: 0 })
check(7, 1, { pos: 1 }, { pos: 2 })
const hold = select(checkpoints[6], 0)
for (const [field, bond] of [
  [order(nico, pilot), 2],
  [order(pilot, nico), -1],
]) {
  assert.equal(evaluate(hold, classification(mission(hold), field)).bond, bond)
}
console.log(
  'Objective boundaries, teammate calls, contact, pit timing and consequences passed.',
)

const opening = select(base, 0),
  first = classification(mission(opening))
const invalid = (s) =>
  assert(!validStory(s), 'accepted invalid save ' + JSON.stringify(s))
for (const raw of [null, {}, 'damaged', false, 0]) invalid(raw)
for (const patch of [
  { version: 2 },
  { distance: -1 },
  { difficulty: 3 },
  { origin: 6 },
  { seed: 65536 },
  { seed: 1.5 },
  { rounds: {} },
  { rounds: [null] },
  { pick: 2 },
  { pick: false },
  { pick: null, pending: false },
  { pick: null, grid: 0 },
  { pick: null, pending: first },
  { pick: 0, grid },
  { pick: 1, pending: first },
])
  invalid({ ...base, ...patch })
for (const patch of [
  { order: ids.slice(1) },
  { order: ids.map(() => 0) },
  { order: null },
  { pick: 3 },
  { grid: 0 },
  { grid: 13 },
  { grid: 1 },
  { out: 4096 },
  { out: -1 },
  { out: '128' },
  { contact: 2 },
  { pitLap: 2 },
  { pitLap: 1, stops: 0 },
  { stops: -1 },
]) {
  const row = { ...first, ...patch }
  invalid({ ...opening, pending: row })
  invalid({ ...base, rounds: [row] })
}
const qualifying = select(checkpoints[3], 1)
const qualified = classification(mission(qualifying))
invalid({ ...qualifying, grid: ids.map(() => 1) })
invalid({ ...qualifying, grid: null, pending: qualified })
invalid({ ...qualifying, pending: { ...qualified, grid: 3 } })
assert(validStory({ ...qualifying, pending: qualified }))
console.log(
  'Malformed story saves and mismatched pending choices or grids rejected.',
)

// Use the final table for a finish, including pit penalties and timeouts.
// Starting a stop without service must not satisfy either pit contract.
const pit = select(checkpoints[4], 1)
const field = order(1, 2, pilot).map((id) => ({
  id,
  retired: id === nico,
  timedOut: id === park,
}))
const result = {
  finished: true,
  laps: mission(pit).laps,
  player: { id: pilot, finish: 143.5, stops: 1 },
  firstBoxLap: 1,
  order: field.slice().reverse(),
  finishTable: () => field,
}
const serviced = outcome(pit, result)
assert.equal(serviced.out, (1 << nico) | (1 << park))
assert.equal(serviced.pitLap, 1)
assert.equal(serviced.stops, 1)
const review = evaluate(pit, serviced)
assert(review.success)
assert.equal(review.pos, 3)
assert.equal(review.earned, 15)
assert.equal(review.mate, 0)
assert.equal(review.rival, 0)
const aborted = outcome(pit, {
  ...result,
  player: { ...result.player, stops: 0 },
})
assert.equal(aborted.pitLap, 0)
assert(!evaluate(pit, aborted).success)
assert.equal(
  outcome(pit, { ...result, finishTable: () => field.slice(1) }),
  null,
)
assert.equal(
  outcome({ ...qualifying, grid: null }, { ...result, laps: 2 }),
  null,
)

// 25 + 1 and 18 + 8 tie on points. The win breaks the tie. A true tie
// shares rank until one driver earns a better classified finish.
const firstTwo = order(pilot, nico)
const round = (order, out = 0) => ({ order, out })
const countback = standings([
  round(firstTwo),
  round(order(park, 1, 2, 3, 4, nico, 6, 8, 9, pilot)),
])
assert.equal(countback.player.points, 26)
assert.equal(countback.mate.points, 26)
assert(countback.player.rank < countback.mate.rank)
const tied = standings([round(firstTwo), round(order(nico, pilot))])
assert.equal(tied.player.rank, 1)
assert.equal(tied.mate.rank, 1)
assert.equal(tied.sorted[2].rank, 3)
const noScore = standings([
  round(order(park, 1, 2, 3, 4, 6, 8, 9, 10, 11, pilot, nico), 1 << nico),
])
assert.equal(noScore.player.points, 0)
assert.equal(noScore.mate.points, 0)
assert(noScore.player.rank < noScore.mate.rank)
assert.equal(
  noScore.mate.finishes.reduce((a, b) => a + b),
  0,
)
assert.deepEqual(
  standings([round(ids)]).sorted.map((d) => d.points),
  [25, 18, 15, 12, 10, 8, 6, 4, 2, 1, 0, 0],
)

// Exercise all five endings via the same pending/lock path, checking the
// champion and external offer take precedence over the two-seat deal.
for (const [id, picks, leaders] of [
  ['champion', '00000100', [pilot, nico, park]],
  ['vertex', '00000100', [park, nico, pilot]],
  ['pair', '00000000', [park, nico, pilot]],
  ['contract', '00000010', [park, pilot, nico]],
  ['reserve', '00000010', [park, nico, pilot]],
  ['reserve', '11111111', []],
]) {
  let s = base
  for (const [i, digit] of [...picks].entries()) {
    const next = select(s, Number(digit))
    const field =
      id === 'vertex' && i === 5 ? order(nico, pilot, park) : order(...leaders)
    const row = classification(
      mission(next),
      field,
      leaders.length ? [] : [pilot],
    )
    assert.equal(ending({ ...next, pending: row }), null)
    s = commit(next, row)
  }
  const results = progress(s)
  assert.equal(ending(s).id, id)
  assert.equal(results.wins, id === 'champion' ? 8 : 0)
  if (!leaders.length) {
    assert.equal(results.relationship, 'Rivals')
    assert.equal(results.goals, 0)
    assert.equal(results.player.points, 0)
  }
  if (id === 'pair') assert.equal(results.relationship, 'Allies')
}
console.log(
  'Points, countback, ties, DNFs and all five campaign endings passed.',
)

// Drive the first event through the public 120 Hz session adapter. Use
// the automatic driver for a complete race and steer into the barrier for
// a real retirement. Scoring must not alter the live finish frame or log.
assert.equal(layout, 0)
for (const crash of [false, true]) {
  const m = mission(opening),
    log = []
  const r = session(
    {
      ...m,
      paint: 0,
      auto: +!crash,
      assist: crash ? 0 : 2,
      brakeHelp: 1,
      energy: 1,
      damage: 1,
    },
    (type) => log.push(type),
  )
  assert.deepEqual(
    r.order.map((c) => c.id),
    m.grid,
  )
  assert(!r.finished)
  assert.equal(outcome(opening, r), null)
  const input = crash ? { throttle: 1, steer: 1 } : {}
  for (let i = 0; !r.finished && i < 2000; i++) r.update(0.1, input)
  assert(r.finished)
  assert.equal(!!r.player.retired, crash)
  assert.equal(!!r.player.finish, !crash)
  assert.equal(log.filter((t) => t === 'finish').length, 1)
  for (const patch of [
    { solo: 1 },
    { laps: 2 },
    { finished: false },
    { player: { ...r.player, id: nico } },
  ]) {
    assert.equal(outcome(opening, { ...r, ...patch }), null)
  }
  const snapshot = JSON.stringify({ r, log })
  const row = outcome(opening, r)
  assert(row)
  assert.deepEqual(outcome(opening, r), row)
  assert.equal(outcome({ ...opening, pending: row }, r), null)
  assert.equal(JSON.stringify({ r, log }), snapshot)
  assert.equal(row.grid, m.slot)
  assert.equal(row.contact, +!!r.player.strikes)
  assert.equal(!!(row.out & (1 << pilot)), crash)
  const result = evaluate(opening, row)
  const locked = commit(opening, row)
  assert.equal(progress(locked).player.points, result.earned)
  if (crash) {
    assert.equal(result.pos, 0)
    assert.equal(result.earned, 0)
    assert(!result.success)
    assert.deepEqual(
      row.order,
      r.order.map((c) => c.id),
    )
  } else {
    assert(result.pos > 0)
    assert.deepEqual(
      row.order,
      r.finishTable().map((c) => c.id),
    )
  }
}
console.log(
  'Simulated race finish and impact retirement scored once with unchanged session and event snapshots.',
)
