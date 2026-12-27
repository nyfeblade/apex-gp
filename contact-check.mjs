// Run from the checkout with node contact-check.mjs.
import assert from 'node:assert/strict'
import { race, gap } from './race.js'
import { collisions } from './collisions.js'
import { length } from './math.js'
import { fresh } from './damage.js'
import { session, version, fields } from './session.js'
import { checkMarks } from './contact-marks-check.mjs'
import { archive } from './broadcast.js'

const close = (a, b, tol = 1e-9) =>
  assert.ok(Math.abs(a - b) < tol, [a, b].join(' != '))
const settings = {
  auto: 1,
  assist: 0,
  brakeHelp: 1,
  solo: 2,
  laps: 1,
  damage: 1,
  seed: 73,
  paint: 4,
}
assert.equal(version, 6)
assert.ok(!fields.includes('contacts'))
const options = { ...settings, solo: 0 }
const r = race(options)
const a = r.player,
  b = r.cars[1]
const events = []
const { barrier, contact } = collisions(r, options, gap, (t, e) => {
  events.push(e)
  assert.equal(t, 'collision')
  assert.deepEqual(
    e.bodies.map((body) => body.id),
    e.ids,
  )
  assert.equal(e.contacts.length, e.ids.length)
  for (const [i, h] of e.contacts.entries()) {
    assert.ok(Object.isFrozen(h))
    assert.ok(Object.values(h).every(Number.isFinite))
    assert.ok(Object.values(e.bodies[i]).every(Number.isFinite))
    close(Math.hypot(h.nx, h.ny, h.nz), 1)
    close(Math.hypot(h.dx, h.dy, h.dz), 1)
    assert.ok(h.dx * h.nx + h.dz * h.nz >= -1e-9)
    assert.ok(
      h.x >= -1 &&
        h.x <= 1 &&
        h.z >= -2.78 &&
        h.z <= 2.55 &&
        h.y >= 0.08 &&
        h.y <= 0.8,
    )
    assert.ok(h.kJ >= 0 && h.kN >= 0 && h.force > 1.54)
    assert.equal(h.kJ, e.kJ)
    assert.equal(h.kN, e.kN)
  }
})
Object.assign(a, { s: length - 1, x: -0.8, v: 39, dx: 4 })
Object.assign(b, { s: 0.35, x: 1.1, v: 47, dx: -3 })
contact(b, a)
assert.equal(events.length, 1)
const first = a.contacts[0]
assert.equal(first, events[0].contacts[0])
close(first.z, -0.675)
close(b.contacts[0].z, 0.675)
close(first.x, 0.95)
close(b.contacts[0].x, -0.95)
close(first.nx, -1)
close(b.contacts[0].nx, 1)
close(first.rub, 8)
assert.ok(first.dz < 0 && b.contacts[0].dz > 0)
assert.notEqual(first.seed, b.contacts[0].seed)
assert.deepEqual(
  events[0].bodies.map((v) => v.dx),
  [4, -3],
)
assert.equal(events[0].bodies[0].v, 39)
assert.equal(events[0].bodies[0].vs, 39)
const early = { ...a }
r.elapsed += 0.4
Object.assign(a, { s: 501, x: 0.2, v: 52, dx: 0, angle: 0 })
Object.assign(b, { s: 506.32, x: 0.4, v: 34, dx: 0, angle: 0 })
contact(a, b)
assert.equal(events.length, 2)
assert.equal(early.contacts.length, 1)
assert.equal(early.contacts[0], first)
assert.equal(a.contacts[0], first)
assert.ok(a.contacts[1].z < -2.5 && b.contacts[1].z > 2.45)
close(a.contacts[1].nz, 1)
close(b.contacts[1].nz, -1)
assert.equal(a.contacts[1].bits, events[1].parts[0].bits)
assert.equal(events[1].bodies[0].ns, -1)
assert.equal(events[1].bodies[1].ns, 1)
const before = a.contacts
assert.throws(() => before.pop(), TypeError)
assert.throws(() => {
  before[0].x = 42
}, TypeError)
fresh(a)
assert.equal(a.contacts.length, 0)
assert.equal(before.length, 2)
for (const [i, angle] of [0, 0.1, 0.3, Math.PI / 2, Math.PI, -0.3].entries()) {
  r.elapsed += 0.4
  Object.assign(a, {
    s: 415,
    x: 12.34,
    v: 13,
    angle,
    dx: 3,
    spin: 0,
    rotation: 0,
    slip: 0,
    reverse: i === 0,
  })
  barrier(a)
  const h = a.contacts.at(-1)
  close(h.nx, -Math.cos(angle))
  close(h.nz, Math.sin(angle))
  if (!i) {
    assert.ok(h.dz < 0)
    assert.equal(events.at(-1).bodies[0].v, -13)
  }
  if (i === 3) close(h.x, 0)
  if (i === 4) close(h.x, -1)
  if (i === 5) assert.ok(h.z > 2)
}
assert.ok(
  a.contacts[0].z > a.contacts[1].z && a.contacts[1].z > a.contacts[2].z,
)
fresh(a)
for (let i = 0; i < 130; i++) {
  r.elapsed += 0.4
  Object.assign(a, {
    s: 415,
    x: i ? 12.34 : -12.34,
    v: 16,
    dx: i ? 1.3 : -9,
    angle: i ? 0 : -0.35,
    spin: 0,
    rotation: 0,
    reverse: false,
  })
  barrier(a)
}
assert.equal(a.contacts.length, 24)
assert.ok(a.contacts[0].bits)
assert.equal(a.contacts[0].side, -1)
assert.ok(!r.incidents.includes(events.at(-130)))
assert.equal(a.contacts.at(-1).t, r.elapsed)
assert.equal(new Set(a.contacts.map((h) => h.seed)).size, 24)
assert.equal(r.incidents.length, 100)
assert.equal(a.strikes, 130)
console.log(
  'Contact sides, rotated hull, lap seam, compression, reverse, energy, history budget and reset pass',
)

globalThis.document = { getElementById: () => ({}) }
checkMarks()
function drive(rate, damage = 1, seed = 73) {
  const opt = { ...settings, damage, seed }
  const s = session(opt)
  const ref = race(opt)
  const movie = archive()
  const paint = [s.player.team, s.player.color, s.player.num]
  function step(input) {
    s.update(1 / rate, input)
    for (let k = 0; k < 120 / rate; k++) ref.tick(input)
    assert.deepEqual(s.player.contacts, ref.player.contacts)
    assert.equal(s.player.broken, ref.player.broken)
    assert.equal(s.player.strikes, ref.player.strikes)
    assert.deepEqual([s.player.team, s.player.color, s.player.num], paint)
    movie.save(s)
  }
  for (let t = 0; t < rate * 4.5; t++)
    step({ steer: t < rate * 2.5 ? 0 : 0.17, analog: 1 })
  assert.equal(s.incidents.length, 1)
  assert.equal(s.incidents[0].ids[0], 7)
  if (!damage) {
    assert.equal(s.player.contacts.length, 0)
    assert.equal(s.player.strikes, 0)
    assert.equal(s.incidents[0].contacts.length, 1)
    return
  }
  const before = s.player.contacts
  assert.equal(before.length, 1)
  assert.equal(before[0].wing, 1)
  assert.equal(before[0].bits, 2)
  movie.show(true)
  const strikeTime = s.incidents[0].t
  assert.equal(movie.sample(0, strikeTime - 0.001).player.contacts.length, 0)
  assert.deepEqual(movie.sample(0, strikeTime).player.contacts, before)
  assert.equal(movie.sample(0, strikeTime - 0.5).player.contacts.length, 0)
  movie.show(false)
  assert.ok(s.recover() && ref.recover())
  assert.equal(before, s.player.contacts)
  opt.assist = 2
  s.box()
  ref.box(1)
  let replaceTime
  for (let i = 0; i < rate * 120 && !s.player.stops && !s.finished; i++) {
    step({})
    if (!replaceTime && !s.player.contacts[0].wing)
      replaceTime = s.player.pitTime
  }
  assert.equal(s.player.stops, 1)
  assert.ok(replaceTime >= 4.72 && replaceTime <= 4.72 + 1 / rate)
  assert.equal(s.player.broken, 0)
  assert.equal(s.player.front, 0)
  assert.deepEqual(s.player.contacts, [{ ...before[0], wing: 0 }])
  assert.equal(before[0].wing, 1)
  assert.equal(s.incidents[0].contacts[0].wing, 1)
  assert.equal(session(opt).player.contacts.length, 0)
  return before
}
const baseline = drive(30)
assert.deepEqual(baseline, drive(60))
assert.deepEqual(baseline, drive(120))
assert.notEqual(baseline[0].seed, drive(30, 1, 4)[0].seed)
drive(30, 0)
console.log(
  'Real drive, immutable replay seeks, paint, recovery, wing service and v6 transport pass at 30/60/120 Hz',
)

// A field session batches twelve physics ticks in one frame. Validate
// every participant's event dispatch and subsequent snapshot, including AI.
const grid = {
  ...settings,
  solo: 0,
  paint: 0,
  seed: 1,
  assist: 2,
  difficulty: 1,
  energy: 1,
  laps: 3,
  compound: 1,
}
const direct = race(grid)
let fightCount = 0
const view = session(grid, (kind, e) => {
  if (kind !== 'collision') return
  if (e.ids.length > 1 && !e.player) fightCount++
  for (const [i, id] of e.ids.entries()) {
    const c = view.cars.find((c) => c.id === id)
    assert.equal(c.contacts.at(-1), e.contacts[i])
  }
})
for (let i = 0; i < 3200 && !view.finished && !fightCount; i++) {
  view.update(0.1, {})
  for (let n = 0; n < 12 && !direct.finished; n++) direct.tick({})
  for (let j = 0; j < view.cars.length; j++)
    assert.deepEqual(view.cars[j].contacts, direct.cars[j].contacts)
}
assert.ok(fightCount > 0)
console.log(
  'Field session assigns rival contact records to the correct two cars before dispatch',
)
