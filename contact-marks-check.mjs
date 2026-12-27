// Exercise the same interleaved buffer sent to the GPU, including a rewind
// into a partially filled page after that page has left the live history.
import * as T from 'three'
import assert from 'node:assert/strict'
import { effects } from './particles.js'
import { contactMarks, wheelPatch } from './contact-marks.js'
import { archive } from './broadcast.js'
import { road, V } from './base.js'

export function checkMarks() {
  const scene = new T.Scene()
  const yAt = (s, x, z) => 0.009 * x - 0.02 * z
  const rubber = contactMarks(scene, yAt)
  const mesh = scene.getObjectByName('Contact rubber')
  const g = mesh.geometry
  const { position, deposit } = g.attributes
  const read = () =>
    position.data.array.slice(
      0,
      (g.drawRange.count / 6) * 4 * position.data.stride,
    )
  const c = {
    id: 7,
    pit: 0,
    hop: 0,
    cleared: 0,
    finish: 0,
    v: 20,
    s: 1,
    x: 0,
    slip: 0,
    angle: 0,
    rotation: 0,
    frontAngle: 0,
    spin: 0,
    lock: 1,
    slipRatio: 0,
    lateral: 22,
    a: -32,
    temperature: 96,
    drift: 0,
  }
  const r = { elapsed: 0, cars: [c], player: c, incidents: [], solo: true }
  const step = (wet = false) => {
    r.elapsed += 1 / 30
    c.s += c.v / 30
    return rubber.record(r, null, wet)
  }
  const patch = wheelPatch(c, true, -1, yAt)
  assert(patch.force > wheelPatch(c, true, 1, yAt).force)
  assert.equal(wheelPatch(c, false, 1, yAt).force, 0)
  // A partial lock under lateral load should start on the light tyre.
  const inside = { ...c, lock: 0.35 }
  assert(wheelPatch(inside, true, 1).force > 0.1)
  assert.equal(wheelPatch(inside, true, -1).force, 0)
  checkPlumes(inside)
  const assertInk = (flag) => {
    assert.equal(mesh.visible, flag)
    assert.equal(g.drawRange.count > 0, flag)
  }
  step()
  assertInk(false)
  step()
  assertInk(true)
  assert.equal(g.drawRange.count, 12)
  const dry = deposit.getX(0)
  function centre(i) {
    const v = V().fromBufferAttribute(position, i)
    return v.lerp(V().fromBufferAttribute(position, i + 1), 0.5)
  }
  assert(
    centre(0).distanceTo(
      wheelPatch({ ...c, s: c.s - c.v / 30 }, true, -1, yAt).p,
    ) < 0.004,
  )
  for (let i = 0; i < 8; i++) {
    const p = V().fromBufferAttribute(position, i)
    assert(Math.abs(p.y - yAt(0, p.x, p.z) - 0.0028) < 0.0001)
  }
  rubber.reset()
  step(true)
  step(true)
  assert(deposit.getX(0) < dry * 0.5)
  const saved = read()
  for (const changes of [
    { pit: 1 },
    { hop: 0.05 },
    { v: 0 },
    { cleared: 1 },
    { finish: 1 },
    { lock: 0 },
  ]) {
    const current = { ...c }
    Object.assign(c, changes)
    step()
    Object.assign(c, current)
    step()
    assert.deepEqual(read(), saved)
  }
  c.x = 3.8
  step()
  assert.deepEqual(read(), saved)
  rubber.reset()
  Object.assign(c, { x: -2, lock: 0, drift: 0.9 })
  const rival = { ...c, id: 2, x: 3, drift: 0, lock: 0.8 }
  r.cars.push(rival)
  for (let i = 0; i < 2; i++) {
    rival.s += rival.v / 30
    step()
  }
  assert.equal(g.drawRange.count, 24)
  for (const [i, driver] of [
    [2, c],
    [10, rival],
  ]) {
    const contact = wheelPatch(driver, driver === rival, -1, yAt)
    assert(contact.p.distanceTo(centre(i)) < 0.004)
  }
  rubber.reset()
  r.cars.pop()
  const movie = archive()
  Object.assign(c, { spin: 3, drift: 0, s: 2, x: 0, rotation: 0 })
  const samples = []
  for (let i = 0; i < 96; i++) {
    c.rotation += 0.1
    const frame = step()
    movie.save(r, frame)
    if (i === 1 || i === 9 || i === 45 || i === 88)
      samples.push([r.elapsed, read()])
  }
  assert.equal(samples[0][1].length, 4 * 4 * position.data.stride)
  for (let i = 0; i < 1300; i++) {
    c.rotation += 0.1
    step()
  }
  assert(g.drawRange.count <= 4096 * 6)
  const latest = read()
  movie.show(true)
  for (const j of [3, 1, 0, 2, 3, 0]) {
    const [time, data] = samples[j]
    rubber.show(movie.sample(0, time).surface)
    assert.deepEqual(read(), data, 'different trace after replay seek ' + j)
  }
  rubber.show()
  assert.deepEqual(read(), latest)
  rubber.reset()
  assertInk(false)
  // Wheel centre must follow the deformed upright, even at a standstill
  // relative to its own chassis. Give it an offset from the design location.
  const root = new T.Group(),
    wheels = {}
  for (const name of ['FrontL', 'FrontR', 'RearL', 'RearR']) {
    const axis = new T.Group()
    const wheel = (wheels[name] = new T.Group())
    root.add(axis)
    axis.add(wheel)
    axis.position.set(
      name.endsWith('L') ? -0.68 : 0.84,
      0.33,
      name.startsWith('Front') ? -1.69 : 1.82,
    )
  }
  const actors = []
  actors[c.id] = { root, wheels }
  Object.assign(c, { spin: 0, rotation: 0, lock: 0.95 })
  for (let i = 0; i < 2; i++) {
    const basis = road(c.s, c.x)
    root.position.copy(basis.p)
    root.rotation.y = basis.yaw
    rubber.record(r, actors, false)
    r.elapsed += 1 / 60
    c.s += 0.35
  }
  const expected = wheels.FrontL.getWorldPosition(V())
  const centreMoved = centre(2)
  assert(
    Math.hypot(centreMoved.x - expected.x, centreMoved.z - expected.z) < 0.0001,
  )
  rubber.record(r, actors, false, false)
  assertInk(false)
  console.log(
    'Mapped four contact patches, load transfer, wet ink, wheel damage, two drivers and rewind through buffer rollover',
  )
}

// Verify both render batches with the same calls as a race or replay seek.
function checkPlumes(driver) {
  const scene = new T.Scene()
  const fx = effects(scene, () => 0)
  const smoke = scene.getObjectByName('Tyre and engine plumes')
  const sparks = scene.getObjectByName('Hot skid particles')
  const count = (o) => o.geometry.instanceCount
  const run = (params, weather = 0) => {
    fx.reset()
    const c = { ...driver, v: 48, s: -61, ...params }
    const r = { cars: [c], player: c, weather, elapsed: 16 }
    for (let i = 0; i < 12; i++) {
      r.elapsed += 1 / 60
      c.s += c.v / 60
      fx.update(r, 1 / 60, true)
    }
    for (const o of [smoke, sparks]) {
      assert.equal(o.visible, count(o) > 0)
      for (const a of Object.values(o.geometry.attributes))
        assert(a.array.every(Number.isFinite))
    }
    return [count(smoke), count(sparks)]
  }
  assert.deepEqual(run({ lock: 0 }), [0, 0])
  assert.deepEqual(run({ lock: 1 }, 2), [0, 0])
  assert.deepEqual(run({ lock: 1, hop: 0.09, kerb: 1 }), [0, 0])
  const locked = run({ lock: 0.86 })
  assert(locked[0] > 0)
  const cloud = smoke.geometry.attributes.centre
  const before = cloud.array.slice(0, 4 * locked[0])
  assert(run({ v: 78, kerb: 0.85 })[1] > 0)
  assert.deepEqual(run({ lock: 0.86 }), locked)
  assert.deepEqual(cloud.array.slice(0, 4 * locked[0]), before)
  fx.reset()
  assert(!smoke.visible && !sparks.visible)
}
