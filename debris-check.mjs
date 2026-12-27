import assert from 'node:assert/strict'
import fs from 'node:fs'
import zlib from 'node:zlib'
import * as T from 'three'
import { destruction } from './impact.js'
import { collisions, panels, limitAt, resetMotion } from './collisions.js'
import { fresh } from './damage.js'
import { gap } from './race.js'
import { swatch } from './livery.js'
import { road } from './base.js'
globalThis.document = {
  createElement: () => ({
    getContext: () => ({
      createRadialGradient: () => ({ addColorStop() {} }),
      fillRect() {},
    }),
  }),
}
const { raw } = JSON.parse(
  zlib.inflateRawSync(fs.readFileSync('./media/car.dat')).toString(),
)
const sources = Object.fromEntries(panels.map((n) => [n, new T.Group()]))
for (let [k, [a, b, c, d, f]] of Object.entries(raw)) {
  let [n, mat] = k.split('_')
  if (!sources[n]) continue
  const g = new T.BufferGeometry()
  const p = new Int16Array(Uint8Array.from(Buffer.from(a, 'base64')).buffer)
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      p.map((x) => x),
      3,
    ),
  )
  g.scale(0.0001, 0.0001, 0.0001)
  const indexBytes = Uint8Array.from(Buffer.from(d, 'base64')).buffer
  g.setIndex(
    new T.BufferAttribute(
      f === 2 ? new Uint16Array(indexBytes) : new Uint32Array(indexBytes),
      1,
    ),
  )
  g.setAttribute(
    'normal',
    new T.BufferAttribute(
      new Int8Array(Uint8Array.from(Buffer.from(b, 'base64')).buffer),
      3,
      true,
    ),
  )
  sources[n].add(new T.Mesh(g, new T.MeshBasicMaterial()))
}
let requested = 0
function actor(team) {
  const mats = swatch.map(
    (x) => new T.MeshStandardMaterial({ color: x, map: new T.Texture() }),
  )
  return {
    team,
    mats,
    panelSource(n) {
      requested++
      const group = sources[n].clone(true)
      group.children.forEach((o) => (o.material = mats[this.team]))
      return group
    },
  }
}
const actors = [actor(2), actor(4)]
const scene = new T.Scene()
let sounds = 0
const fx = destruction(
  scene,
  () => actors,
  () => sounds++,
)
function body(id, x, s, v, angle = 0) {
  const c = {
    id,
    x,
    s,
    v,
    angle,
    slip: 0,
    yawRate: 0,
    dx: Math.sin(angle) * v,
    team: actors[id].team,
    color: swatch[actors[id].team],
  }
  resetMotion(c)
  fresh(c)
  return c
}
function hit(a, b = null) {
  const r = { player: a, cars: b ? [a, b] : [a], elapsed: 1 }
  const model = collisions(r, { seed: 111, damage: 1 }, gap, () => {})
  if (b) model.contact(a, b)
  else model.barrier(a)
  assert.equal(r.incidents.length, 1)
  const e = r.incidents[0]
  assert(e.parts.length)
  return r
}
function inspect(r, t, seek = false, q = 2) {
  const e = r.incidents[0]
  r.elapsed = t
  r.seek = seek
  fx.draw(r, q)
  const groups = scene.children.filter((o) => o.isGroup)
  const ids = e.parts.flatMap((p) =>
    panels.flatMap((_, i) => ((1 << i) & p.bits ? [p.id] : [])),
  )
  assert.equal(groups.length, t < e.t || t > e.t + 8 ? 0 : ids.length)
  return groups.map((o, i) => {
    const owner = actors[ids[i]]
    const mat = owner.mats[owner.team]
    o.children[0].children.forEach((child) => {
      assert.equal(child.material, mat)
      const normals = child.geometry.attributes.normal.array
      assert(normals instanceof Float32Array)
      assert(normals.every(Number.isFinite))
      // Check the full, unmasked path on every detached wing against Three.
      const reference = child.geometry.clone()
      reference.deleteAttribute('normal')
      reference.computeVertexNormals()
      assert.deepEqual(normals, reference.attributes.normal.array)
      reference.dispose()
    })
    const state = [...o.position.toArray(), ...o.quaternion.toArray()]
    assert(state.every(Number.isFinite))
    assert(o.position.y > -0.35 && o.position.y < 18)
    return state
  })
}
const wall = (angle = 0.35, speed = 52) => {
  const x = limitAt(40, 1) - 1.02 * Math.cos(angle) - 2.55 * Math.sin(angle)
  return hit(body(0, x, 40, speed, angle))
}
const r = wall()
console.log('wall', r.incidents[0].parts)
const init = inspect(r, 1)
const sampled = inspect(r, 1.56)
const parent = scene.children.find((o) => o.isGroup)
let disposed = 0
parent.children[0].children.forEach((o) =>
  o.geometry.addEventListener('dispose', () => disposed++),
)
actors[0].team = 5
assert.deepEqual(inspect(r, 1.56), sampled)
assert(disposed)
const old = actors[0]
actors[0] = actor(1)
assert.deepEqual(inspect(r, 1.56), sampled)
assert.equal(sounds, 1)
inspect(r, 0)
assert.deepEqual(inspect(r, 1.56, true), sampled)
assert.equal(sounds, 1)
assert.deepEqual(inspect(r, 1, true), init)
for (let i = 0; i <= 50; i++) inspect(r, 1 + i * 0.1)
const full = inspect(r, 6.42)
assert.deepEqual(inspect(r, 6.42, true), full)
console.log(
  'starts',
  init[0].slice(0, 3),
  'toss',
  sampled[0].slice(0, 3),
  'rests',
  full[0].slice(0, 3),
)
assert.notDeepEqual(inspect(wall(0.35, 35), 1.56, true), sampled)
assert.notDeepEqual(inspect(wall(0.53, 52), 1.56, true), sampled)
inspect(r, 9.05)
const duel = hit(body(0, 0, 42, 78), body(1, 0.32, 47.34, 38))
console.log('rear-end', duel.incidents[0].parts)
assert.equal(duel.incidents[0].parts.length, 2)
const first = inspect(duel, 1),
  after = inspect(duel, 1.04)
const f = road(42).f
const travels = after.map(
  (q, i) => new T.Vector3(...q).sub(new T.Vector3(...first[i])).dot(f) * 30,
)
console.log('incoming 78 38 deformed panel velocities', travels)
assert(travels[0] < 78)
assert(travels.at(-1) > 38)
assert.deepEqual(inspect(duel, 1.04, true, 0), after)
inspect(duel, 8.6)
inspect(duel, 9.1)
fx.reset()
assert.equal(scene.children.length, 4)
assert.equal(scene.children[0].count, 0)
console.log('ok', requested, 'panel builds')
const lateral = hit(
  body(0, -0.992, 40, 56, 0.246),
  body(1, 0.992, 40.01, 47, -0.239),
)
const event = lateral.incidents[0]
assert.equal(event.ids.length, 2)
assert(event.parts.length)
const coords = inspect(lateral, 1)
const chip = scene.children.find((el) => el.isInstancedMesh)
const tints = []
const sites = event.contacts.map((hit, i) => {
  const b = event.bodies[i],
    ref = road(b.s, b.x, 0.012 + b.hop)
  return new T.Vector3(hit.x, hit.y, hit.z)
    .applyEuler(new T.Euler(ref.pitch, ref.yaw - b.angle, 0, 'YXZ'))
    .add(ref.p)
})
for (let k = 0; k < chip.count; k++) {
  const m = new T.Matrix4(),
    color = new T.Color()
  chip.getMatrixAt(k, m)
  chip.getColorAt(k, color)
  tints.push(color.getHex())
  const v = new T.Vector3().setFromMatrixPosition(m)
  assert(Math.min(...sites.map((s) => v.distanceTo(s))) < 0.31)
}
for (let actor of actors)
  assert(tints.includes(new T.Color(swatch[actor.team]).getHex()))
assert(!tints.includes(new T.Color(swatch[0]).getHex()))
for (let i = 0; i < 40; i++) inspect(lateral, 1 + i * 0.09)
assert.deepEqual(inspect(lateral, 1), coords)
assert.notDeepEqual(inspect(r, 1), coords)
fx.reset()
console.log('Car-to-car side impact and team chip tints passed')
