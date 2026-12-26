import assert from 'node:assert/strict'
import { race } from './race.js'
import { archive } from './broadcast.js'

globalThis.document = { getElementById: () => ({}) }
for (const rate of [30, 60, 120]) {
  const r = race({
    practice: true,
    assist: 2,
    brakeHelp: 1,
    auto: 1,
    damage: 1,
    laps: 3,
    compound: 1,
  })
  const movie = archive(),
    p = r.player
  Object.assign(p, { pitWing: 1, broken: 1, front: 0.6, lossFL: 0.6 })
  let start
  for (let frame = 0; frame < rate * 40 && p.pit !== 3; frame++) {
    r.update(1 / rate, {})
    if (p.pit === 2) start ??= r.elapsed - p.pitTime
    movie.save(r)
  }
  assert.equal(p.stops, 1)
  movie.show(true)
  for (const t of [4.724, 1.968, 1.973, 4.718, 4.724, 1.963, 2.003]) {
    const c = movie.sample(0, start + t).player
    assert.ok(Math.abs(c.pitTime - t) < 0.0001)
    assert.equal(c.service, +(t >= 1.97))
    assert.equal(c.broken, +(t < 4.72))
    assert.equal(c.compound, +(t < 1.97))
    assert.equal(c.wear > 0, t < 1.97)
  }
}
console.log(
  'Wheel and wing replay handoffs verified in both directions at 30/60/120 Hz',
)
