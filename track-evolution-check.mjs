import assert from 'node:assert/strict'
import { session, localSession, instruments, conditions } from './session.js'
import { race } from './race.js'
import { traffic } from './traffic.js'
import { wheelHeat, powerUnit } from './thermals.js'
import {
  footprint,
  surfaceGrip,
  evolveTrack,
  tyreCall,
} from './track-evolution.js'
import { length } from './math.js'

const setup = { solo: 2, assist: 0, brakeHelp: 0, weather: 3, damage: 1 }
const dt = 1 / 120
const r = race(setup)
const p = r.player
const s = session(setup)
const controls = { throttle: 1, engineMap: 2, brakeBias: 60 }
for (let i = 0; i < 100; i++) {
  s.update(1 / 60, controls)
  r.tick(controls)
  r.tick(controls)
}
for (const k of conditions) assert.equal(s[k], r[k])
for (const k of instruments) {
  assert(Number.isFinite(s.player[k]), k)
  assert.equal(s.player[k], p[k], k)
}
assert.equal(s.player.brakeBias, 60)
assert.equal(s.player.engineMap, 2)
const split = localSession({ ...setup, solo: 0, duel: 1, engineMap: 2 })
assert.equal(split.player.engineMap, 2)
assert.equal(split.player2.engineMap, 2)
split.countdown = 0
split.tick(controls, { engineMap: 0, brakeBias: 50 })
assert.equal(split.player.engineMap, 2)
assert.equal(split.player2.engineMap, 0)
assert.equal(split.player.brakeBias, 60)
assert.equal(split.player2.brakeBias, 50)

const wet = race(setup)
const c = wet.player
c.v = 64
function advance(t) {
  while (wet.elapsed < t) {
    wet.elapsed += dt
    evolveTrack(wet, dt)
  }
}
advance(94)
assert(wet.wetness > 0.78 && wet.rain > 0.99)
assert.equal(tyreCall(wet, c), 4)
c.x = 0
footprint(c, wet, 0)
const slick = surfaceGrip(c)
c.compound = 4
assert(surfaceGrip(c) > slick)
advance(180)
assert(wet.rain === 0 && wet.wetness > 0.45)
assert.equal(tyreCall(wet, c), 3)
advance(300)
assert(wet.wetness < 0.22 && wet.rubber > 0)
assert.equal(tyreCall(wet, c), 1)
footprint(c, wet, 0)
const path = c.water
c.x = 5
footprint(c, wet, 0)
assert(c.water > path && c.marbles > 0)
for (let i = 0; i < 240; i++) wheelHeat(c, dt)
assert(c.pickup > 0)
const stint = race(setup)
const d = stint.player
d.s = length - 215
d.v = 45
d.brakeFL = 630
d.tempFLOuter = 132
d.pickup = 0.4
for (let i = 0; i < 4; i++) stint.box(2)
stint.box(1)
assert.equal(d.nextTyre, 4)
for (let i = 0; i < 3600 && !d.service; i++) stint.tick({})
assert(d.service && d.compound === 4 && d.tempFLOuter === 78 && d.pickup === 0)
assert(d.brakeFL !== 285)

Object.assign(p, { lateral: 32, v: 78, a: -35, pressure: 1, lock: 0.4 })
for (let i = 0; i < 360; i++) wheelHeat(p, dt)
assert(p.brakeFL > p.brakeFR && p.brakeFL > p.brakeRL && p.fade > 0.07)
assert(p.tempFLOuter > p.tempFLInner && p.tempFLOuter > p.tempFROuter)
p.pressure = 0
p.lateral = 0
for (let i = 0; i < 1200; i++) wheelHeat(p, dt)
assert.equal(p.fade, 0)
const runs = [0, 1, 2].map((engineMap) => {
  const car = race({ ...setup, solo: 0, laps: 12 })
  car.countdown = 0
  Object.assign(car.player, { s: 15, v: 38, gear: 3, throttle: 1 })
  car.tick({ throttle: 1, engineMap })
  return car.player
})
assert(runs[0].a < runs[1].a && runs[1].a < runs[2].a)
assert(runs[0].fuel > runs[1].fuel && runs[1].fuel > runs[2].fuel)
const engine = runs[2]
Object.assign(engine, { rpm: 12400, throttle: 1 })
for (let i = 0; i < 3600; i++) powerUnit(engine, dt, true)
assert(engine.heat > 110 && engine.reliability < 1 && !engine.retired)
const remaining = engine.reliability
engine.engineMap = 0
for (let i = 0; i < 2400; i++) powerUnit(engine, dt, true)
assert(engine.heat < 100 && engine.reliability <= remaining)
engine.engineMap = 2
for (let i = 0; i < 24000 && !engine.retired; i++) powerUnit(engine, dt, true)
assert.equal(engine.retired, 7)
assert.equal(engine.power, 0)

const defend = traffic(0.8, 1)
const leader = { x: 0, v: 52, pressure: 0, dx: 0 }
const pursuer = { human: true, v: 53, x: 1.55, dx: 0 }
for (const s of [220, 430, 640]) {
  leader.s = s
  pursuer.s = s - 12
  const aim = defend(leader, 0, [[pursuer, -12]], (q) =>
    q > s + 10 ? 0.02 : 0,
  )
  // The driver learns that the player attacks on the outside.
  assert.equal(Math.sign(aim), s === 640 ? 1 : -1)
}
const trial = race({ solo: 1, weather: 0 })
trial.player.v = 80
evolveTrack(trial, 1)
assert.equal(trial.rubber, 0)
console.log(
  'Track evolution, wet strategy, axle heat, maps, fatigue and adaptive defence verified',
)
