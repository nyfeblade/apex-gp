// Deterministic regression checks. The test driver sends inputs only.
import assert from 'node:assert/strict'
import { handling } from './dynamics.js'
import { race, corner, advice, stages } from './race.js'
import { fresh, strike, impulse, degrade } from './damage.js'
import { collisions } from './collisions.js'
import { gap } from './race.js'
const dt = 1 / 120
function setup(overrides = {}) {
  const s = race({
    solo: 1,
    assist: 0,
    brakeHelp: 0,
    damage: 1,
    difficulty: 1,
    laps: 1,
    ...overrides,
  })
  s.countdown = 0
  return s
}
function run(sim, seconds, input = {}) {
  for (let i = 0; i < Math.round(seconds * 120); i++) sim.tick(input)
}
function impact(speed, end = 1, side = 1, rub = 43) {
  const c = { v: 30, throttle: 1 }
  fresh(c)
  strike(c, { ...impulse(speed, rub, true, end), wall: true }, side, end)
  return c
}
const skim = impact(1, 1, 1, 74),
  light = impact(3),
  hard = impact(7),
  flat = impact(10),
  rear = impact(15, -1, -1)
assert(
  skim.front < light.front &&
    light.front < hard.front &&
    hard.front < flat.front,
)
assert(!skim.broken && !light.broken && hard.broken === 2)
assert(flat.punctures === 2 && flat.linkFL === 0 && !flat.retired)
const pressure = flat.lossFR
for (let i = 0; i < 480; i++) degrade(flat, dt)
assert(
  flat.lossFR > pressure &&
    flat.flat === 1 &&
    flat.pull > 0 &&
    flat.drag > hard.drag,
)
assert(
  rear.retired === 2 &&
    rear.broken === 4 &&
    rear.linkRL > 0 &&
    rear.power === 0,
)
assert.equal(impact(20).retired, 1)
assert.equal(impact(28).retired, 3)
const side = impact(9, 0)
assert(!side.retired)
for (let i = 0; i < 1800; i++) degrade(side, dt)
assert.equal(side.retired, 4)
assert(impulse(20, 0, false, 1).kN < impulse(20, 0, true, 1).kN)
const pile = setup({ solo: 0 }),
  car = pile.player
const { barrier, contact } = collisions(pile, { damage: 1 }, gap, () => {})
const bot = pile.cars[2]
Object.assign(car, { v: 71, s: 500, x: 1, dx: 0 })
Object.assign(bot, { v: 16, s: 505.3, x: 0.89, dx: 0 })
contact(car, bot)
assert(car.front > 0 && car.rear === 0 && bot.rear > 0 && bot.front === 0)
assert.equal(car.impactKN, bot.impactKN)
assert(!pile.recover())
run(pile, 10, { throttle: 1, steer: 1, boost: true })
assert(
  pile.finished &&
    car.retired &&
    !car.finish &&
    !car.v &&
    !car.braking &&
    !car.firing &&
    !car.rpm,
)
assert(pile.order.at(-1).retired)
const injured = setup()
const hit = collisions(injured, { damage: 1 }, gap, () => {})
const p = injured.player
for (let i = 0; i < 2; i++) {
  Object.assign(p, { s: 320, v: 44, x: -12, dx: -6.2, angle: -0.14 })
  const old = p.front
  hit.barrier(p)
  assert(p.front > old)
  const saved = [p.broken, p.alignment, p.front, p.floor, p.linkFL]
  assert(injured.recover())
  assert.deepEqual([p.broken, p.alignment, p.front, p.floor, p.linkFL], saved)
  run(injured, 0.3)
}
assert(!setup().player.strikes)
console.log(
  'Impact direction, progressive loss, repeated contact, DNFs, recovery and restart verified',
)
const turn = setup()
Object.assign(turn.player, { v: 46, gear: 3, s: 20 })
run(turn, 1 / 3, { steer: 1, analog: true })
assert(turn.player.yawRate > 0.48)
let delay = 0
while (turn.player.yawRate > 0 && delay < 120) {
  turn.tick({ steer: -1, analog: true })
  delay++
}
assert(delay <= 10)
run(turn, 0.19)
assert(Math.abs(turn.player.yawRate) < 0.05)
const straight = setup({ brakeHelp: 1 })
Object.assign(straight.player, { v: 31, gear: 2, s: 241, x: 1 })
run(straight, 0.25, { throttle: 1 })
assert.equal(straight.player.yawRate, 0)
assert(Math.abs(straight.player.angle) > 0.02)
console.log(
  'No steering intervention on a bend. Direction reversal took',
  Math.round((delay * 1000) / 120),
  'ms',
)
const gears = setup()
Object.assign(gears.player, { v: 22, s: 50, throttle: 1 })
gears.tick({ throttle: 1 })
const first = gears.player.rpm
gears.shift(1)
gears.tick({ throttle: 1 })
assert(
  gears.player.manual && gears.player.gear === 2 && gears.player.rpm < first,
)
run(gears, 1.6, { throttle: 1 })
gears.shift(-1)
gears.tick({})
assert(gears.player.overRev && gears.player.gear === 2)
gears.shift(2)
run(gears, 1.2, { throttle: 1 })
assert(!gears.player.manual && gears.player.gear > 2)
const speeds = []
for (const gear of [1, 2, 6]) {
  const test = setup({ manual: 1 })
  test.player.gear = gear
  run(test, 3.2, { throttle: 1 })
  assert.equal(test.player.gear, gear)
  speeds.push(Math.round(test.player.v * 3.6))
}
assert(
  speeds[0] > 100 &&
    speeds[0] < 107 &&
    speeds[2] < speeds[0] &&
    speeds[1] < speeds[0],
)
console.log(
  'Manual override, torque, shift protection, limiter and return to auto verified',
)
for (const keys of [0, 1])
  for (const brakeHelp of [0, 1]) {
    const sim = setup({ brakeHelp })
    const p = sim.player
    let peak = 0
    for (let i = 0; i < 30 * 95 && !sim.finished; i++) {
      const v = p.v,
        k = corner(p.s + v * 0.16)
      const demand =
        (-k * v) / (1 + k * p.x) - p.angle * 3 - (p.x * 2.8) / Math.max(7, v)
      let steer = Math.max(
        -1,
        Math.min(1, (demand * Math.max(7, v)) / Math.max(p.grip, 18)),
      )
      if (keys) steer = Math.abs(steer) > 0.23 ? Math.sign(steer) : 0
      const brake = brakeHelp
        ? 0
        : Math.min(1, Math.max(0, (v - advice(p.s + v * 0.32) * 0.87) * 0.27))
      run(sim, 1 / 30, { steer, brake, throttle: brake ? 0 : 1, analog: !keys })
      peak = Math.max(peak, Math.abs(p.x))
    }
    assert(sim.finished && p.finish && !p.strikes && peak < 7.2)
    console.log(
      'Direct steering',
      keys ? 'keys' : 'analog',
      'brake help',
      brakeHelp,
      'peak',
      peak.toFixed(2),
      'm',
    )
  }
const pace = []
for (let difficulty = 0; difficulty <= 2; difficulty++) {
  const field = setup({ solo: 0, assist: 2, brakeHelp: 1, auto: 1, difficulty })
  const rivals = field.cars.filter((c) => c !== field.player)
  for (let i = 0; i < 120 * 95 && !field.finished; i++) {
    field.tick({})
    if (i % 60 === 0)
      for (const b of rivals) {
        assert(
          b.pressure >= 0 &&
            b.pressure <= 1 &&
            Math.abs(b.rack) <= 1 &&
            Math.abs(b.turn) <= 1,
        )
        assert(Math.abs(b.dx) <= b.v + 0.38)
      }
  }
  assert(field.player.finish)
  assert(
    rivals.every(
      (c) => c.wear > 0.02 && c.temperature > 50 && c.grip > 0 && c.rpm > 0,
    ),
  )
  pace.push(Math.round(rivals.reduce((sum, c) => sum + c.s, 0) / rivals.length))
}
assert(pace[2] > pace[1] && pace[1] > pace[0])
console.log(
  'Rival tires, rack, speed, brake pressure and difficulty ordering verified',
)

// A clear straight must allow the full accelerator at high speed. Deployment
// comes from the same finite battery as the driver's overtake button.
for (const energy of [0, 1]) {
  const sim = setup({ energy, brakeHelp: 1 })
  const c = sim.player
  Object.assign(c, { v: 82, s: 0, gear: 8, throttle: 1 })
  sim.tick({ throttle: 1 })
  assert.equal(c.throttle, 1)
  assert.equal(c.assistBrake, 0)
  assert.equal(c.managed, energy)
  assert.equal(c.boost < 100, !!energy)
  c.boost = 21
  sim.tick({ throttle: 1 })
  assert(!c.firing)
  sim.tick({ throttle: 1, boost: true })
  assert(c.firing && !c.managed)
}
for (const manual of [1, 2]) {
  const sim = setup({ manual })
  Object.assign(sim.player, { v: 27, gear: 7 })
  run(sim, 0.85)
  assert.equal(sim.player.gear, manual === 2 ? 1 : 7)
}
const flicks = [0, 1, 2].map((response) => {
  const s = setup({ response })
  Object.assign(s.player, { v: 57, gear: 5 })
  run(s, 0.075, { steer: 1 })
  const peak = s.player.turn
  run(s, 0.15, { steer: 0 })
  assert.equal(s.player.turn, 0)
  return peak
})
assert(flicks[0] < flicks[1] && flicks[1] < flicks[2])
console.log(
  'Straight-line throttle, ERS reserve, paddle downshifts and steering response verified',
)

import { session } from './session.js'
import { pilot } from './racecraft.js'
import { contactPatch, lateralForces } from './driver.js'
const probe = { x: 7.28, s: 258, angle: 0, slip: 0, rotation: 0 }
contactPatch(probe, corner)
assert(probe.kerbR > 0 && !probe.kerbL && probe.clearance < 0)
probe.x *= -1
contactPatch(probe, corner)
assert(probe.kerbL > 0 && !probe.kerbR)
probe.s = 55
contactPatch(probe, corner)
assert.equal(probe.kerb, 0)
// Same corner, same driver, same seed. A wheel alongside on the right
// must change the steering request. The pilot may not move the vehicle.
const testCar = Object.freeze({
  ...setup().player,
  s: 222,
  v: 43,
  grip: 28,
  x: 1,
})
const obstacle = Object.freeze({ x: 3.2, dx: 0, v: 43 })
const request = (seed = 1, near = []) =>
  pilot(2, 2, seed)(testCar, dt, near, corner)
assert.equal(request(), request())
assert(request(1, [[obstacle, 0.1]]) < request())
const trial = session({
  laps: 1,
  difficulty: 2,
  auto: 1,
  assist: 2,
  brakeHelp: 1,
  energy: 1,
  seed: 1,
})
for (let i = 0; i < 30 * 28; i++) trial.update(1 / 30, {})
const firstBend = trial.corners[0]
assert.equal(firstBend.index, 1)
assert(
  firstBend.cars.every(
    (point) => point.done && point.low < point.entry && point.brake > 0.1,
  ),
)
const field = firstBend.cars.filter((_, id) => id !== 7)
assert(
  field.some((point) => point.kerb && point.edge < 0) &&
    field.some((point) => point.edge > 1),
)
assert(
  trial.cars
    .filter((c) => c !== trial.player)
    .every((c) => Number.isFinite(c.bodyRate) && c.frontSlip !== 0),
)
assert(trial.corners.length > 3)
console.log(
  'Side-by-side spacing, tire contact, turn speeds, brake pressure and different rival lines verified',
)

// Grip loss should build at partial travel on both sides. Countersteer
// must arrest rotation without an instantaneous snap on button release.
for (const assist of [0, 1, 2])
  for (const side of [-1, 1]) {
    const turn = setup({ assist })
    const p = turn.player
    Object.assign(p, { s: 9, x: 0, v: 23, gear: 2 })
    run(turn, 46 / 120, {
      drift: true,
      steer: 0.3 * side,
      analog: true,
      throttle: 0.5,
    })
    assert(p.drift > 0.78 && p.slip * side > 0.18 && p.yawRate * side > 0.32)
    assert(p.v > 21 && p.rearSlip * side > 0.19)
    for (let i = 0; i < 84; i++) {
      const last = p.slip
      turn.tick({
        steer: i < 20 ? -0.5 * side : 0,
        analog: true,
        throttle: 0.5,
      })
      assert(Math.abs(p.slip - last) < 0.027)
      if (i === 17) assert(p.yawRate * side < 0 && Math.abs(p.slip) < 0.065)
    }
    assert(Math.abs(p.slip) < 0.05 && !p.drift && !p.strikes)
  }
for (const v of [0, 5, 26]) {
  const sim = setup()
  Object.assign(sim.player, { v, s: 4, x: 0 })
  run(sim, 0.32, { drift: true, steer: v < 6 ? 1 : 0 })
  assert.equal(sim.player.drift, 0)
}
for (const weather of [0, 2]) {
  const sim = setup({ weather })
  Object.assign(sim.player, { v: 38, gear: 3, s: 10, x: 0 })
  run(sim, 0.35, { drift: true, throttle: 0.48, steer: -1 })
  assert(sim.player.slip < -0.42 && sim.player.drift > 0.95)
  let peak = 0
  for (let i = 0; i < 55; i++) {
    const last = sim.player.slip
    sim.tick({ steer: 1 })
    peak = Math.max(peak, Math.abs(sim.player.slip - last))
  }
  assert(peak < 0.029 && Math.abs(sim.player.slip) < 0.06)
}
console.log(
  'Drift initiation, speed retention, steering reversal and smooth recovery verified',
)

// Isolate axle dynamics. The road does not participate in this test.
for (const v of [14, 18, 20, 40, 76]) {
  const load = 18.45 + 0.00502 * v * v
  const c = { v, turn: 0, bodyRate: 0, frontAngle: 0, slip: 0 }
  function hold(turn, ticks, rear = 1) {
    c.turn = turn
    let heading = 0
    for (let i = 0; i < ticks; i++) {
      lateralForces(c, dt, load, 1, rear, load / v, 0)
      heading += c.yawRate * dt
    }
    return heading
  }
  hold(0.5, 65)
  const steady = c.yawRate
  assert((steady * v) / load > 0.42 && (steady * v) / load < 0.57)
  hold(0.23, 24)
  assert(c.yawRate > 0 && c.yawRate < steady * 0.68)
  hold(0.5, 42)
  assert(Math.abs(c.yawRate / steady - 1) < 0.03)
  hold(1, 65, 0.8)
  assert((c.yawRate * v) / load > 0.74)
  // Unwind the steering with the rear tyres still under power.
  assert(Math.abs(hold(0, 65, 0.8)) < 0.03 && Math.abs(c.bodyRate) < 0.01)
}
// Keep speed fixed on a flat straight and cross without any lane guidance.
// Equal opposite pulses should leave the car parallel, even without a gap.
for (const keys of [true, false]) {
  for (const side of [-1, 1]) {
    for (const ticks of [25, 42]) {
      const sim = setup()
      const drive = handling(
        sim,
        { assist: 0, brakeHelp: 0 },
        () => 0,
        () => 0,
        () => 9,
        stages,
      )
      const p = sim.player
      Object.assign(p, {
        v: 75,
        gear: stages.findIndex((speed) => speed >= 75),
        temperature: 96,
      })
      const pulse = side * (keys ? 1 : 0.5)
      for (let i = 0; i < 2 * ticks + 90; i++) {
        const steer = i < ticks ? pulse : i < 2 * ticks ? -pulse : 0
        drive(p, dt, { steer, analog: !keys && !!steer, throttle: 0.5 })
      }
      assert(side * p.x > (ticks === 25 ? 0.36 : 2) && side * p.x < 3.2)
      assert(Math.abs(p.dx) < 0.1 && Math.abs(p.yawRate) < 0.001)
    }
  }
}
console.log(
  'Hairpin response, held corrections, powered release and matched lane changes verified',
)

// A driver can be early or late through the first tight bend. Hold the same
// command through the apex and vary its timing without any course correction.
for (const brakeHelp of [0, 1])
  for (const keys of [true, false]) {
    for (const delta of [-0.15, 0, 0.15]) {
      const sim = setup({ brakeHelp })
      const p = sim.player
      Object.assign(p, { s: 218, v: 46, gear: 3, temperature: 92 })
      let peak = 0
      for (let i = 0; i < 360 && p.s < 300; i++) {
        const active = p.s > 223 + delta * 45 && p.s < 276 + delta * 38
        const brake = !brakeHelp && p.v > advice(p.s + 8) * 0.86
        sim.tick({
          throttle: brake ? 0 : 1,
          steer: active ? (keys ? 1 : 0.76) : 0,
          brake: +brake,
          analog: !keys,
        })
        peak = Math.max(peak, Math.abs(p.x))
      }
      assert(!p.strikes && p.s >= 300 && peak < 5.2)
      if (keys && brakeHelp) assert(peak < (delta ? 3.5 : 1))
    }
  }
// Isolate input timing from speed changes. Leave room for a small tap
// on entry, but let the driver tighten the turn without a second press.
for (const v of [20, 32, 50, 75]) {
  const sim = setup()
  const drive = handling(
    sim,
    { assist: 0, brakeHelp: 0 },
    () => 0,
    () => 0,
    () => 9,
    stages,
  )
  const p = sim.player
  Object.assign(p, {
    v,
    gear: stages.findIndex((speed) => speed >= v),
    temperature: 96,
  })
  function hold(ticks) {
    for (let i = 0; i < ticks; i++) drive(p, dt, { steer: 1, throttle: 0.5 })
    return p.turn
  }
  const tap = hold(12) // 100 ms
  const short = hold(12) // 200 ms total
  const sustained = hold(36) // 500 ms total
  if (v === 75) {
    assert(short > 0.31 && short < 0.51)
    assert(p.angle > 0.095 && p.angle < 0.14 && sustained < 0.65)
  }
  if (v === 50) {
    assert(tap > 0.25 && tap < 0.32)
    assert(sustained > 0.65 && sustained < 0.74)
  }
  if (v === 32) {
    assert(tap > 0.31 && tap < 0.38)
    assert(sustained > 0.8 && sustained < 0.87)
    assert(hold(42) > 0.99) // 850 ms total
  }
  if (v === 20) assert(sustained > 0.98)
}
// Normal analog input is already normalized by the controller dead zone.
// Keep mid-stick useful at speed and both ends of the range accessible.
for (const side of [-1, 1]) {
  const sim = setup({ response: 1, manual: 1 })
  const p = sim.player
  Object.assign(p, { v: 75, gear: 7, temperature: 96 })
  run(sim, 0.1, { steer: side * 0.5, analog: true })
  assert(side * p.turn > 0.39 && side * p.turn < 0.43)
  run(sim, 0.1, { steer: side, analog: true })
  assert(side * p.turn > 0.99)
  run(sim, 0.15, { steer: 0 })
  assert.equal(p.turn, 0)
}
console.log(
  'Early and late apexes, short taps, sustained lock and analog range verified',
)
