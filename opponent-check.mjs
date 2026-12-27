import assert from 'node:assert/strict'

// Use the long pit straight so the test covers the merge and the timing line.
globalThis.APEX_LAYOUT = 1
const { race, gap } = await import('./race.js')
const { localSession } = await import('./session.js')
const { length } = await import('./math.js')
const { pitLane } = await import('./pit.js')
const { opening } = await import('./traffic.js')

const settings = {
  laps: 3,
  difficulty: 1,
  damage: 1,
  assist: 2,
  brakeHelp: 0,
  auto: 0,
  seed: 43,
  paint: 1,
  paint2: 4,
}
function approach(seat, kind) {
  const events = []
  const record = (type, data) => events.push([type, data])
  const r = seat < 0 ? race(settings, record) : localSession(settings, record)
  const opponent = r.cars[1]
  const leader = seat === 1 ? r.player2 : r.player
  const seam = kind === 'line'
  const hazard = kind === 'parked' || kind === 'reverse' || kind === 'wreck'
  const s = seam ? length - 20 : 137
  const x = hazard ? -4 : -2.5
  const v = hazard ? 76 : 64
  r.countdown = 0
  r.elapsed = 9
  for (const c of r.cars) {
    if (c !== leader && c !== opponent)
      Object.assign(c, { cleared: 1, s: -length * 0.35 })
    else Object.assign(c, { x, lane: x, temperature: 96, grip: 37 })
  }
  Object.assign(opponent, { s, v, gear: hazard ? 7 : 6 })
  if (kind === 'lapping') {
    opponent.s += length
    opponent.laps++
  }
  Object.assign(leader, {
    s: s + (hazard ? 110 : 15),
    v: hazard ? 0 : 53,
    gear: hazard ? 1 : 5,
  })
  if (kind === 'reverse') Object.assign(leader, { reverse: true, v: 8 })
  if (kind === 'wreck') leader.retired = 1
  let first = 0,
    across = false,
    yellow = false,
    used = false
  for (let i = 0; i < (seam ? 34 : 510); i++) {
    const input = hazard
      ? {}
      : {
          throttle: Math.min(1, Math.max(0, 0.15 + (53 - leader.v) * 0.7)),
          analog: true,
        }
    r.tick(seat === 1 ? {} : input, seat === 1 ? input : {})
    if (opponent.attack) {
      assert.equal(opponent.opponent, leader.id)
      assert(!opponent.flag)
      first ||= opponent.attack
      if (leader.laps !== opponent.laps) {
        assert.equal(first, opponent.attack)
        across = true
      }
    }
    used ||= !!opponent.firing
    yellow ||= !!opponent.flag
    if (Math.abs(gap(leader, opponent)) < 5.38)
      assert(Math.abs(leader.x - opponent.x) > 1.99)
  }
  assert(!opponent.retired && !events.some(([type]) => type === 'collision'))
  const passes = events
    .filter(([type]) => type === 'pass')
    .map(([, ids]) => ids)
  if (kind === 'position') {
    assert(first && used && opponent.boost < 100)
    assert(gap(leader, opponent) < -5.38)
    assert.deepEqual(passes, [[opponent.id, leader.id]])
  } else if (seam) {
    assert(first && across && opponent.attack)
    assert.equal(opponent.battles, 1)
  } else {
    assert(!first && !passes.length && !opponent.passes)
    if (hazard) assert(gap(leader, opponent) < -5.38)
    if (kind === 'wreck') assert(yellow)
  }
}
for (const seat of [-1, 0, 1])
  for (const kind of [
    'position',
    'line',
    'lapping',
    'parked',
    'reverse',
    'wreck',
  ])
    approach(seat, kind)
const car = (x, v = 60) => ({ x, dx: 0, v })
const right = [car(3), 2],
  left = [car(-3), 2]
assert.equal(opening(car(0), car(0, 50), 15, [left], -1, 3), 1)
assert.equal(opening(car(0), car(0, 50), 15, [right], 1, 3), -1)
assert.equal(opening(car(0), car(0, 50), 15, [right, left], 1, 3), 0)
console.log(
  'Clean passes, ERS, lane choice, timing line, lapping and hazards passed in single and split-screen grids',
)

// A car racing down the blend line must clear before a rival merges.
// A driver on the far side of the same straight should not delay it.
function merge(x) {
  const car = { team: 1, compound: 1 }
  const player = {
    team: 0,
    compound: 1,
    x,
    dx: 0,
    a: 0,
    v: 88,
    s: 190 - 88 * 2.68,
  }
  const pit = pitLane(
    { laps: 3, cars: [car, player], player },
    settings,
    () => {},
  )
  Object.assign(car, {
    pit: 3,
    stops: 1,
    line: length,
    s: length + 125,
    x: 13.39,
    startX: 2.6,
    pitStart: -242,
    v: 80 / 3.6,
  })
  for (let tick = 0; tick < 1200; tick++) {
    player.s += player.v / 120
    const old = car.v
    pit(car, 1 / 120)
    assert((old - car.v) * 120 < 31.01)
    if (Math.abs(car.x - player.x) < 2)
      assert(Math.abs(car.s - length - player.s) > 6)
    if (!car.pit) return tick
  }
  assert.fail('Pit exit did not release')
}
assert(merge(3.37) > merge(-4))

// Exercise the actual calls before the pit splitter. Requiring a stop
// overrides track position. Bad tyres override a planned extension.
function calls(strategy, wear) {
  const r = race({ ...settings, strategy })
  r.countdown = 0
  r.elapsed = 180
  for (const c of r.cars)
    Object.assign(c, {
      wear,
      laps: 1,
      s: 2 * length - 290 - 10 * c.id,
      v: 57,
      gear: 5,
    })
  r.tick({})
  return r.cars.filter((c) => c !== r.player && c.requested).length
}
const free = calls(0, 0.18)
assert(free > 0 && free < 11)
assert.equal(calls(0, 0.58), 11)
assert.equal(calls(1, 0.18), 11)
console.log(
  'Pit exit timing, optional stops, projected wear and mandatory calls passed',
)
