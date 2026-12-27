import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
if (!process.argv[2]) {
  for (const id of [1, 2, 3, 4, 5])
    execFileSync(process.execPath, [process.argv[1], String(id)], {
      stdio: 'inherit',
    })
} else {
  globalThis.APEX_LAYOUT = +process.argv[2]
  const { race, corner, turns, lineAt } = await import('./race.js')
  const { layout, length, gridSpacing, edge, distances, apexStations, medals } =
    await import('./course-data.js')
  const { length: rendered, point, bend } = await import('./base.js')
  const { lapTrace } = await import('./lap-trace.js')
  const { session } = await import('./session.js')
  assert.equal(Math.round(length), [2978, 5420, 6280, 6840, 4760, 5900][layout])
  assert(Math.abs(length - rendered) < 0.001)
  assert.equal(edge * 2, 15.2)
  assert.equal(gridSpacing, 8)
  assert.equal(distances[layout] * 1000, Math.round(length))
  if (apexStations) {
    assert.deepEqual(turns, apexStations)
    for (const [i, s] of turns.entries()) {
      assert(!i || s - turns[i - 1] > 70)
      assert(Math.abs(corner(s)) > 0.002)
      assert(lineAt(s) * corner(s) < 0)
    }
    for (let s = -211; s <= 211; s += 2) assert(Math.abs(point(s).x) < 0.1)
    for (let s = 0; s < length; s += 3) {
      assert(Math.abs(corner(s) - bend(s, 11)) < 0.0002)
      assert(Math.abs(corner(s)) < 1 / 30)
    }
    const { qualify } = await import('./weekend.js')
    const grid = qualify({ difficulty: 1, seed: 1 }, medals[0])
    assert(grid.every((c) => Number.isFinite(c.time)))
  }
  for (const keys of [1, 0]) {
    const s = race({
      laps: 1,
      difficulty: 1,
      assist: 0,
      auto: 1,
      brakeHelp: 1,
      energy: 1,
      solo: 1,
    })
    for (let i = 0; i < 30 * 200 && !s.finished; i++) {
      let p = s.player,
        k = corner(p.s + p.v * 0.16),
        yaw =
          (-k * p.v) / (1 + k * p.x) -
          p.angle * 3 -
          (p.x * 2.8) / Math.max(p.v, 7)
      let steer = Math.max(
        -1,
        Math.min(1, (yaw * Math.max(7, p.v)) / Math.max(18, p.grip)),
      )
      if (keys === 1) steer = Math.abs(steer) > 0.23 ? Math.sign(steer) : 0
      s.update(1 / 30, { steer, analog: keys === 0 })
    }
    assert(s.player.finish > 0 && !s.player.strikes)
  }
  const r = session({
    laps: 3,
    assist: 2,
    auto: 1,
    energy: 1,
    brakeHelp: 1,
    damage: 1,
    seed: 23,
    strategy: 1,
  })
  const trace = lapTrace()
  r.box(1)
  for (let i = 0; i < 10 * 590 && !r.finished; i++) {
    r.update(0.1, {})
    trace.record(r)
  }
  assert(r.finished && r.cars.every((c) => c.stops))
  assert.equal(r.player.strikes, 0)
  if (apexStations) {
    const field = r.finishTable()
    assert.equal(field.length, 12)
    assert(field.every((c) => c.finish > 0 && c.laps === 3))
  }
  assert.equal(trace.laps.length, 3)
  assert(trace.best)
  assert(trace.laps[0].invalid)
  for (const row of trace.laps) {
    assert(row.parts.every((t) => t > 0))
    assert(Math.abs(row.parts.reduce((a, b) => a + b) - row.time) < 0.001)
  }
  const manual = race({ laps: 3, assist: 0, brakeHelp: 0 })
  manual.countdown = 0
  Object.assign(manual.player, {
    s: length - 215,
    x: 8.81,
    v: 32,
    dx: 1,
    angle: 0.05,
  })
  manual.tick({})
  assert.equal(manual.player.pit, 1)
  console.log(
    Math.round(length) +
      ' m, manual steering, sector timing, rival pit strategy and pit entry passed',
  )
}
