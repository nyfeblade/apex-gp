import assert from 'node:assert/strict'
import { race } from './race.js'
import { session } from './session.js'
import { length } from './math.js'
import { bay } from './pit.js'

const settings = {
  auto: 1,
  assist: 2,
  brakeHelp: 1,
  energy: 1,
  damage: 1,
  laps: 3,
  seed: 1,
  difficulty: 1,
  compound: 1,
}
const close = (x, y, e = 0.0001) =>
  assert.ok(Math.abs(x - y) < e, [x, y].join(' / '))
function run(r, inspect = () => {}) {
  for (let t = 0; t < 120 * 380 && !r.finished; t++) {
    r.tick({})
    inspect(r)
  }
  assert.ok(r.finished)
}
const log = []
const battle = race(settings, (type, data) => log.push({ type, data }))
let collected = 0

run(battle, (r) => {
  if (r.sc === 1) {
    const first = r.order.find(
      (c) => !c.retired && !c.spin && !c.pit && !c.finish,
    )
    assert.ok(r.scS > first.s)
    if (r.scS - first.s < 21) collected++
    assert.ok(r.cars.every((c) => !c.attack || !c.flag))
  }
})

for (const event of [
  'pass',
  'lock',
  'spin',
  'safetyCar',
  'lightsOut',
  'restart',
])
  assert.ok(
    log.some((l) => l.type === event),
    event,
  )
assert.ok(
  log.some(
    (l) => l.type === 'collision' && l.data.ids.length === 2 && !l.data.player,
  ),
)
assert.ok(collected > 120)
const local = race({ ...settings, difficulty: 2, seed: 23 })
let yellow = 0
run(local, (r) => {
  if (r.cars.some((c) => c.flag === 1 && !r.sc)) yellow++
})
assert.ok(yellow > 0 && !local.yellow)
console.log(
  'Competitive passes, lock-ups, spin, car contact, local flags, safety car and restart verified',
)

const snapshots = []
for (let fps of [30, 60, 120]) {
  const study = session({ ...settings, practice: 1, paint: 5 })
  for (let i = 0; i < fps * 26 && !study.finished; i++)
    study.update(1 / fps, {})
  const { stops, compound, pitTime, wear } = study.player
  assert.equal(stops, 1)
  assert.equal(compound, 0)
  assert.equal(wear, 0)
  close(pitTime, 2.46, 0.009)
  snapshots.push([study.elapsed, pitTime, study.player.s])
}
assert.deepEqual(snapshots[0], snapshots[1])
assert.deepEqual(snapshots[1], snapshots[2])
for (let team = 0; team < 6; team++) {
  const r = race({ ...settings, paint: team })
  const p = r.player
  Object.assign(p, {
    s: length - 240,
    v: 72,
    x: -3,
    front: 0.82,
    broken: 7,
    rear: 0.78,
    punctures: 1,
    lossFL: 0.22,
    flat: 0.22,
    wear: 0.39,
  })
  r.countdown = 0
  r.box(2)
  r.box(2)
  r.box(1)
  r.box(1)
  assert.equal(p.requested, 0)
  r.box(1)
  let entered = false
  for (let j = 0; j < 120 * 43; j++) {
    r.tick({})
    if (p.pit) entered = true
    if (p.pit === 2) close(p.s, length + bay(team))
    if (entered && !p.pit) break
  }
  assert.ok(entered && !p.pit)
  assert.equal(p.stops, 1)
  assert.equal(p.laps, 1)
  assert.equal(p.compound, 2)
  assert.equal(p.punctures, 0)
  assert.equal(p.front, 0)
  assert.equal(p.broken, 4)
  assert.equal(p.rear, 0.78)
  close(p.pitTime, 5.38, 0.009)
}
console.log(
  'Six garage locations, practice at 30/60/120 Hz, tire change, front wing and retained rear damage verified',
)

const stack = race({ ...settings, intense: 1, strategy: 1 })
stack.box(1)
let held = false
run(stack, (r) => {
  const lane = r.cars.filter((c) => c.pit)
  if (lane.some((c) => c.pitWait)) held = true
  for (const c of lane) {
    if (c.pitPos + bay(c.team) > -140 && c.pitPos + bay(c.team) < 148)
      assert.ok(c.v <= 80 / 3.6 + 0.01)
    for (const a of lane)
      if (c !== a)
        assert.ok(Math.abs(a.s - c.s) > 5 || Math.abs(a.x - c.x) > 1.96)
  }
})
assert.ok(held)
assert.ok(stack.cars.every((c) => c.stops === 1 && !c.penalty))
const missed = race({ ...settings, strategy: 1 })
run(missed)
const p = missed.player
assert.equal(p.penalty, 25)
close(p.finish, p.laptimes.reduce((a, b) => a + b, 0) + 25)
assert.equal(
  p.rank,
  1 + missed.cars.filter((c) => c.finish && c.finish < p.finish).length,
)
console.log(
  'Double stacking, traffic holds, speed limit, pit exits and missed-stop classification verified',
)
