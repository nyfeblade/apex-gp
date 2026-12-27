// Exercise the shared world with no browser, input devices or renderer.
import { strict as assert } from 'node:assert'
import { localSession } from './session.js'
import { length } from './math.js'

function make(options = {}) {
  const events = []
  const r = localSession(
    { duel: true, laps: 1, paint: 2, paint2: 5, ...options },
    (...e) => events.push(e),
  )
  return { r, events }
}

for (let paint = 0; paint < 6; paint++)
  for (let paint2 = 0; paint2 < 6; paint2++) {
    const { r } = make({ paint, paint2, duel: false, solo: 2, practice: 1 })
    assert.ok(r.local && !r.duel && !r.solo)
    assert.equal(r.count, 12)
    assert.deepEqual(r.players, [r.cars[7], r.cars[6]])
    assert.equal(r.player.team, paint)
    assert.equal(r.player2.team, paint === paint2 ? (paint + 1) % 6 : paint2)
    assert.equal(new Set(r.cars.map((c) => [c.team, c.num].join('/'))).size, 12)
    for (let team = 0; team < 6; team++)
      assert.equal(r.cars.filter((c) => c.team === team).length, 2)
  }

{
  const { r, events } = make()
  const [a, b] = r.players
  assert.equal(r.count, 2)
  assert.equal(a.s, b.s)
  assert.equal(a.x, -b.x)
  r.tick({ throttle: 1 }, {})
  assert.ok(a.rpm > b.rpm)
  r.tick({ auto: 0 }, { auto: 1 })
  assert.ok(a.rpm < b.rpm)
  r.box(1, 1)
  assert.equal(events.at(-1)[0], 'noStop')
  assert.equal(events.at(-1)[2], 1)
  assert.ok(!r.recover(1))
  r.countdown = 0
  r.shift(1, 1)
  r.tick(
    { steer: 0.3, analog: 1, assist: 0, throttle: 0.8 },
    { steer: -0.4, analog: 1, assist: 0 },
  )
  assert.ok(a.turn > 0 && b.turn < 0)
  assert.deepEqual([a.gear, b.gear, a.manual, b.manual], [1, 2, 0, 1])
  r.shift(2, 1)
  r.tick()
  assert.equal(b.manual, 0)
  a.x = 0
  Object.assign(b, { spin: 3, front: 0.6, angle: 0.6 })
  const before = { ...a }
  assert.ok(r.recover(1))
  assert.deepEqual(a, before)
  assert.ok(Math.abs(b.x - a.x) >= 2.2)
  assert.deepEqual([b.spin, b.angle, b.front], [0, 0, 0.6])
}

{
  const { r, events } = make()
  const [a, b] = r.players
  r.countdown = 0
  Object.assign(a, { s: 100, x: 0, v: 44 })
  Object.assign(b, { s: 105.42, x: 0, v: 28 })
  r.tick()
  const [, impact] = events.find(([name]) => name === 'collision')
  assert.deepEqual(impact.seats, [0, 1])
  assert.ok(impact.player && impact.player2)
  assert.equal(impact.playerSide, -impact.playerSide2)
  assert.ok(a.contacts.length && b.contacts.length)
  r.tick()
  assert.ok(r.yellow > 0)
  assert.ok(r.players.every((c) => c.flag === 0 || c.flag === 1))
  assert.equal(r.recover(0), !a.retired)
  assert.equal(r.recover(1), !b.retired)
}

{
  const { r, events } = make()
  const [a, b] = r.players
  r.countdown = 0
  Object.assign(a, { s: 300, x: 4, v: 19 })
  Object.assign(b, { s: 100, x: -11, v: 44, angle: -0.96 })
  r.tick({ auto: 1 }, { auto: 1 })
  assert.deepEqual(events.find(([name]) => name === 'collision')[1].seats, [1])
  assert.ok(b.retired && !a.retired)
  r.tick()
  assert.ok(r.yellow > 0)
  assert.equal(a.flag, 0)
  assert.equal(a.limit, 120)
  for (let i = 0; i < 300; i++) r.update(0.1)
  assert.ok(b.cleared && !r.finished)
  r.endRace()
  r.endRace()
  assert.ok(r.finished)
  assert.deepEqual(
    events.filter(([type]) => type === 'driverDNF').map((e) => e[2]),
    [1, 0],
  )
  assert.equal(events.filter(([type]) => type === 'finish').length, 1)
  assert.ok(r.finishTable().every((c) => c.retired && !c.finish))
}

// The first case is a dead heat at pit entry. In the other, a faster
// trailing car catches the leader just as the pit lane narrows.
for (const closing of [false, true]) {
  const { r, events } = make({ laps: 3 })
  const [a, b] = r.players
  r.countdown = 0
  Object.assign(a, { s: length - 242, x: closing ? -1.025 : 3, v: 80 })
  Object.assign(b, {
    s: length - (closing ? 251 : 242),
    x: closing ? 1.025 : -3,
    v: closing ? 90 : 80,
  })
  r.box()
  assert.ok(a.requested && !b.requested)
  r.box(2, 1)
  r.box(1, 1)
  for (
    let i = 0;
    i < 120 * 40 && !r.players.every((c) => c.stops && !c.pit);
    i++
  ) {
    r.tick()
    if (a.pit && b.pit)
      assert.ok(Math.abs(a.x - b.x) > 1.99 || Math.abs(a.s - b.s) > 5.38)
  }
  assert.deepEqual([a.stops, b.stops, a.compound, b.compound], [1, 1, 0, 1])
  const service = ['pitEntry', 'onJacks', 'release', 'pitExit']
  for (const { seat } of r.players)
    assert.deepEqual(
      events
        .filter(([type, , i]) => i === seat && service.includes(type))
        .map((e) => e[0]),
      service,
    )
}

{
  const { r, events } = make({ laps: 3, strategy: 1 })
  const [a, b] = r.players
  r.countdown = 0
  r.elapsed = 125
  Object.assign(a, { s: 3 * length - 0.1, laps: 2, v: 40 })
  Object.assign(b, { s: 3 * length - 25, laps: 2, v: 45, stops: 1 })
  r.update(0.02)
  assert.ok(
    a.finish &&
      a.penalty === 25 &&
      !b.finish &&
      !r.finished &&
      r.elapsed < 125.03,
  )
  for (let i = 0; i < 20 && !r.finished; i++) r.update(0.1)
  assert.ok(r.finished && b.finish < a.finish)
  assert.deepEqual(
    events.filter(([type]) => type === 'driverFinish').map((e) => e[2]),
    [0, 1],
  )
  assert.equal(r.finishTable()[0].id, b.id)
}

function run(rate, duel) {
  const { r, events } = make({ duel, paint: 4, paint2: 3, auto: 1, assist: 2 })
  for (let i = 0; i < rate * 160 && !r.finished; i++) r.update(1 / rate)
  assert.ok(r.finished && r.players.every((c) => c.finish && !c.retired))
  assert.equal(events.filter(([type]) => type === 'go').length, 1)
  assert.equal(events.filter(([type]) => type === 'finish').length, 1)
  const snapshot = () =>
    JSON.stringify([r.elapsed, r.cars, r.order.map((c) => c.id), events])
  const before = snapshot()
  const table = r.finishTable()
  assert.equal(table.length, r.count)
  assert.equal(before, snapshot())
  assert.equal(table, r.finishTable())
  for (const [index, c] of table.entries()) {
    assert.ok(!r.cars.includes(c))
    assert.equal(c.rank, index + 1)
    assert.ok(c.finish || c.retired || c.timedOut)
    if (index && c.finish) assert.ok(table[index - 1].finish <= c.finish)
  }
  return [
    table.map((c) => [c.id, c.finish, c.best, c.stops]),
    r.elapsed,
    events,
  ]
}
assert.deepEqual(run(30, true), run(120, true))
run(60, false)
console.log(
  'Local racing passed grid, independent inputs, contact, local yellows, pit merge, penalties and classification checks',
)
