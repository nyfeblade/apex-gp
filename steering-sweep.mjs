// node steering-sweep.mjs [path to the game source directory]
// Six layouts × ten pairs of feedback delay and input cadence × two brake
// settings, on keys and on analog. Each run uses only player input. This is
// a regression sweep of a particular driver model, not a human study.
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const script = fileURLToPath(import.meta.url)
const home = dirname(script)
const src = process.argv[2]
  ? resolve(process.argv[2])
  : existsSync(join(home, 'race.js'))
    ? home
    : resolve(home, '../../source/Apex GP')
const cadencePairs = [
  [0, 4],
  [10, 10],
  [12, 12],
  [16, 12],
  [18, 12],
  [18, 16],
  [20, 15],
  [24, 12],
  [24, 18],
  [24, 21],
]

if (process.argv[3] === undefined) {
  const rows = []
  // Each circuit owns immutable tables initialized when race.js is imported.
  for (let layout = 0; layout < 6; layout++) {
    const run = spawnSync(process.execPath, [script, src, String(layout)], {
      encoding: 'utf8',
    })
    if (run.status !== 0)
      throw new Error(run.stderr || 'Failed to run layout ' + layout)
    rows.push(...JSON.parse(run.stdout))
  }
  for (const keys of [true, false]) {
    for (const brakeHelp of [1, 0]) {
      const sample = rows.filter(
        (r) => r.keys === keys && r.brakeHelp === brakeHelp,
      )
      const finished = sample.filter((r) => r.clean).length
      const peak = sample.reduce((sum, r) => sum + r.peak, 0) / sample.length
      console.log(
        keys ? 'Keyboard' : 'Analog',
        'brake help',
        brakeHelp,
        finished + '/' + sample.length,
        'barrier-free laps, mean peak offset',
        peak.toFixed(2),
        'm',
      )
      for (const r of sample.filter((r) => !r.clean)) {
        console.log(
          '  layout',
          r.layout,
          'delay',
          r.delay,
          'ticks, cadence',
          r.cadence,
          'ticks, stopped at',
          r.distance.toFixed(0),
          'm',
        )
      }
    }
  }
} else {
  const layout = Number(process.argv[3])
  globalThis.APEX_LAYOUT = layout
  const { race, corner, advice } = await import(
    pathToFileURL(join(src, 'race.js'))
  )
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
  function lap(keys, brakeHelp, delay, cadence) {
    const sim = race({
      solo: 1,
      assist: 0,
      damage: 1,
      difficulty: 1,
      laps: 1,
      brakeHelp,
      response: 1,
      weather: 0,
    })
    sim.countdown = 0
    const p = sim.player
    const history = []
    let steer = 0,
      brake = 0,
      peak = 0
    for (let i = 0; i < 120 * 180 && !sim.finished && !p.strikes; i++) {
      history.push({ s: p.s, x: p.x, angle: p.angle, v: p.v, grip: p.grip })
      if (i % cadence === 0 && i >= delay) {
        const { s, x, angle, v, grip } = history[i - delay]
        const k = corner(s + v * 0.31)
        // Use past observations to pick a heading and unwind near the middle.
        const aim =
          (-k * v) / Math.max(0.86, 1 + k * x) -
          3.04 * angle -
          (2.8 * x) / Math.max(8, v)
        const req = clamp((aim * Math.max(v, 8)) / Math.max(18, grip), -1, 1)
        if (keys) steer = Math.abs(req) > 0.24 ? Math.sign(req) : 0
        else steer = Math.round(Math.abs(req) ** 0.9 * Math.sign(req) * 20) / 20
        if (!brakeHelp) {
          const error = v - advice(s + v * 0.42) * 0.86
          brake = keys ? Number(error > 0) : clamp(error * 0.3, 0, 1)
        }
      }
      peak = Math.max(peak, Math.abs(p.x))
      sim.tick({
        steer,
        brake,
        throttle: brake ? 0 : 1,
        analog: !keys && !!steer,
      })
    }
    return {
      layout,
      keys,
      brakeHelp,
      delay,
      cadence,
      clean: p.finish > 0 && !p.strikes,
      distance: p.s,
      peak,
    }
  }
  const rows = []
  for (const keys of [true, false])
    for (const brakeHelp of [1, 0])
      for (const [delay, cadence] of cadencePairs)
        rows.push(lap(keys, brakeHelp, delay, cadence))
  console.log(JSON.stringify(rows))
}
