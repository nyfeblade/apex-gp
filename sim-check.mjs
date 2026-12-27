// No DOM, Three.js, Web Audio, timers, browser globals or native modules.
import { strict as assert } from 'node:assert'
import { readFileSync, writeFileSync } from 'node:fs'
import {
  session,
  version,
  fields,
  header,
  inputFields,
  settings,
} from './session.js'
import './local-check.mjs'
import { race, corner } from './race.js'
import { length, curves as table } from './course-data.js'
assert.equal(table.length, 1500)
function run(scenario, rate = 60) {
  const records = [],
    hits = []
  const options = {
    auto: 1,
    assist: 2,
    solo: 1,
    laps: 1,
    difficulty: 1,
    damage: 1,
    ...scenario.options,
  }
  const callback = (name, hit) => {
    if (name === 'collision')
      hits.push([
        +hit.t.toFixed(5),
        +hit.force.toFixed(3),
        hit.parts.map((p) => p.bits),
      ])
  }
  const sim = session(options, callback)
  const reference = race(options)
  let maxX = 0
  for (let i = 0; i < scenario.seconds * rate && !sim.finished; i++) {
    const ctl = { ...scenario.input?.(i / rate, sim.player) }
    if (ctl.shift) {
      reference.shift(ctl.shift)
      sim.shift(ctl.shift)
    }
    if (ctl.recover) {
      const before = { ...sim.player }
      const moved = sim.recover()
      assert.equal(moved, !!reference.recover())
      assert.equal(moved, !before.retired)
      for (const key of [
        'broken',
        'alignment',
        'lossFL',
        'linkFL',
        'floor',
        'gearbox',
        'cooling',
        'heat',
        'punctures',
        'wear',
      ])
        assert.equal(sim.player[key], before[key])
      if (moved) assert.equal(sim.player.spin, 0)
    }
    sim.update(1 / rate, ctl)
    for (let j = 0; j < 120 / rate; j++) {
      reference.tick(ctl)
      maxX = Math.max(maxX, Math.abs(reference.player.x))
    }
    let c = sim.player
    maxX = Math.max(maxX, Math.abs(c.x))
    if (i % rate === rate - 1 || sim.finished) {
      for (const key of fields) {
        assert.equal(
          c[key],
          Number(reference.player[key] ?? 0),
          'Transport mismatch for ' + key,
        )
        assert(Number.isFinite(c[key]))
      }
      records.push([
        +c.s.toFixed(4),
        +c.x.toFixed(4),
        +c.v.toFixed(4),
        c.gear,
        c.rank,
        c.broken,
        +c.temperature.toFixed(3),
        +c.wear.toFixed(6),
        c.retired,
        c.manual,
        c.rpm,
        +c.flat.toFixed(4),
        +c.floor.toFixed(4),
        +c.heat.toFixed(3),
      ])
    }
  }
  return { records, hits, maxX: +maxX.toFixed(4) }
}
const scenarios = {
  cornering: {
    seconds: 75,
    input: (_, p) => {
      const k = corner(p.s + 10)
      return { steer: Math.abs(k) > 0.006 ? -Math.sign(k) : 0 }
    },
  },
  field: {
    seconds: 28,
    options: { solo: 0 },
    input: (t) => ({ boost: t > 9 && t < 12 }),
  },
  crash: {
    seconds: 17,
    options: { assist: 0 },
    input: (t) => ({ recover: t === 14 }),
  },
  recover: {
    seconds: 16,
    options: { assist: 0, brakeHelp: 1 },
    input: (t) => ({ recover: t === 13 }),
  },
  cosmetic: { seconds: 14, options: { assist: 0, damage: 0 } },
  paddles: {
    seconds: 14,
    options: { manual: 1 },
    input: (t) => ({
      shift: [8, 9, 10, 11].includes(t) ? 1 : t === 12 ? -1 : 0,
    }),
  },
}
const checks = {}
for (const [key, scenario] of Object.entries(scenarios))
  checks[key] = run(scenario)
assert(checks.cornering.maxX < 7.2)
assert(checks.cornering.records.at(-1)[0] >= length - 0.001)
assert.equal(checks.cornering.hits.length, 0)
assert(checks.crash.hits[0][2][0] === 3)
assert.equal(checks.crash.records.at(-1)[5], 3)
assert(checks.crash.records.at(-1)[8] > 0)
assert.equal(checks.crash.records.at(-1)[2], 0)
assert(checks.recover.records[13][5] !== 0 && !checks.recover.records[13][8])
assert(
  checks.cosmetic.hits.length && checks.cosmetic.records.every((r) => !r[5]),
)
assert(checks.paddles.records.some((r) => r[3] === 5))
for (const rate of [30, 120])
  assert.deepEqual(run(scenarios.crash, rate), checks.crash)
const snapshot = { version, settings, inputFields, header, fields, checks }
if (process.argv.includes('--record'))
  writeFileSync('sim-fixture.json', JSON.stringify(snapshot, null, 2) + '\n')
else
  assert.deepEqual(
    snapshot,
    JSON.parse(readFileSync('sim-fixture.json', 'utf8')),
  )
console.log(
  'Portable kernel contract, wheel inputs, collision and recovery verified. Peak assisted offset',
  checks.cornering.maxX,
  'm',
)
