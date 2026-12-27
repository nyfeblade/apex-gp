import assert from 'node:assert/strict'
globalThis.APEX_LAYOUT = 1
const { race, stages } = await import('./race.js')
const { localSession, session } = await import('./session.js')
const setup = {
  laps: 3,
  assist: 0,
  brakeHelp: 0,
  manual: 1,
  energy: 0,
  seed: 7,
}
const gas = { throttle: 1 }
function straight(options, v, gear) {
  const r = race({ ...setup, solo: 1, ...options })
  r.countdown = 0
  Object.assign(r.player, { v, gear, s: 20, throttle: 1 })
  return r
}

// Replay the same full-battery straight with each gearbox. First gear
// must still hit its limiter when the driver forgets to shift.
for (const boost of [0, 1]) {
  const peaks = [0, 1, 2].map((manual) => {
    const r = straight({ manual }, 89, 8)
    for (let i = 0; i < 240; i++) r.tick({ ...gas, boost })
    return r.player.peakSpeed
  })
  assert.ok(Math.max(...peaks) - Math.min(...peaks) < 0.01)
  assert.ok(Math.abs(peaks[0] - (boost ? 96 : 91)) < 0.2)
}
const first = straight({}, 27, 1)
for (let i = 0; i < 120; i++) first.tick(gas)
assert.ok(first.player.peakSpeed < stages[1] + 0.3)

for (const [energy, battery, boost, expected] of [
  [1, 100, 0, true],
  [1, 60, 0, false],
  [0, 100, 0, false],
  [0, 21, 1, true],
]) {
  const r = straight({ energy }, 41, 3)
  r.player.boost = battery
  r.tick({ throttle: 0.91, boost })
  assert.equal(r.player.firing, expected)
}

function pass(dx) {
  const r = localSession({ ...setup, duel: true, assist: 2, brakeHelp: 1 })
  r.countdown = 0
  r.elapsed = 9
  for (const [i, c] of r.players.entries()) {
    const x = -2 + 2.02 * i
    Object.assign(c, {
      x,
      lane: x,
      s: 95 + 4.5 * i,
      v: 60,
      gear: 5,
      dx: dx * i,
      temperature: 96,
      grip: 36,
    })
  }
  let braking = 0
  for (let i = 0; i < 30; i++) {
    r.tick(gas, gas)
    braking = Math.max(braking, r.player.assistBrake)
  }
  return braking
}
assert.equal(pass(0), 0)
assert.ok(pass(-1) > 0)

const field = session({ ...setup, difficulty: 2 })
while (field.countdown > 0) field.update(1 / 60, gas)
for (let i = 0; i < 120; i++) field.update(1 / 60, gas)
assert.ok(field.cars.every((c) => c.peakSpeed >= c.v && c.peakSpeed > 0))
field.shift(1)
field.update(0.05, gas)
assert.equal(field.player.shiftPull, 1)
field.box()
field.update(0.1, { ...gas, boost: 1 })
field.update(0.05, { ...gas, boost: 1 })
assert.equal(field.player.boxPress, 1)
assert.equal(field.player.boostPress, 1)
for (let i = 0; i < 4; i++) field.update(0.1, {})
assert.ok(
  !field.player.boxPress && !field.player.boostPress && !field.player.shiftPull,
)

const local = localSession({ ...setup, duel: true, energy: 1 })
local.countdown = 0
for (const c of local.players)
  Object.assign(c, { gear: 3, v: 41, throttle: 1, s: 20 })
local.tick(gas, gas)
local.shift(-1, 0)
local.shift(1, 1)
local.box(1, 1)
local.update(0.05, gas, { ...gas, boost: 1 })
assert.ok(
  local.player.shiftPull < 0 && local.player.overRev && local.player.gear === 3,
)
assert.ok(
  local.player.managed && !local.player.boostPress && !local.player.boxPress,
)
assert.ok(
  local.player2.shiftPull === 1 &&
    local.player2.boostPress &&
    local.player2.boxPress,
)
local.update(0.1)
local.shift(-1, 1)
local.update(0.05)
assert.equal(local.player2.shiftPull, -1)
console.log(
  'Eighth gear parity, ERS, clear passes, field peaks and independent hand controls verified',
)
