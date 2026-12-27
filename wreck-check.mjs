// A persistent player rig changes paint between races. Exercise the scar
// shader, both levels of detail and frame seeks on that same rig.
import assert from 'node:assert/strict'
import * as T from 'three'
import { damageVisuals, refreshFinish } from './wreck.js'
import { fresh, impulse, strike } from './damage.js'
import { swatch } from './livery.js'
globalThis.document = {
  createElement: () => ({
    getContext: () => ({
      fillRect() {},
      beginPath() {},
      lineTo() {},
      moveTo() {},
      stroke() {},
    }),
  }),
}
function shell(divisions) {
  const g = new T.BoxGeometry(1.76, 0.4, 2, 7, 4, divisions)
  g.translate(0, 0.34, 0.1)
  g.setAttribute(
    'color',
    new T.Float32BufferAttribute(
      new Float32Array(g.attributes.position.count * 3).fill(1),
      3,
    ),
  )
  return g
}
const car = new T.Group(),
  g = shell(30),
  low = shell(10)
const m = new T.MeshPhysicalMaterial({
  color: swatch[0],
  map: new T.Texture(),
  vertexColors: true,
})
const o = new T.Mesh(g, m)
car.add(o)
const rig = damageVisuals(car, {}, [[o, low, g]], {})
function mark(side, z, normal = 7, seed = 81) {
  const d = {}
  fresh(d)
  const h = {
    ...impulse(normal, 15, true, 0),
    t: 2,
    wall: 1,
    seed,
    x: 0.93 * side,
    y: 0.28,
    z,
    nx: -side,
    ny: 0,
    nz: 0,
    dx: -side * 0.55,
    dy: 0,
    dz: 0.8,
    end: 0,
    side,
    wing: 1,
  }
  h.bits = strike(d, h, side, 0)
  d.contacts = Object.freeze([Object.freeze(h)])
  return d
}
const coords = () => o.geometry.attributes.position.array.slice()
const base = coords()
const preview = rig.damagePreview()
assert.equal(preview.children.length, 2)
assert.equal(car.children.length, 1)
assert.equal(o.parent, car)
assert.equal(o.geometry, g)
assert.equal(o.material, m)
assert.deepEqual(coords(), base)
const hit = mark(1, -0.48)
rig.damage(hit)
assert.equal(o.material, preview.children[0].material)
const crushed = coords()
assert.notDeepEqual(crushed, base)
for (const team of [5, 2, 1, 3, 4, 0]) {
  const prior = m.map
  m.map = new T.Texture()
  m.color.set(swatch[team])
  refreshFinish(m)
  assert.equal(o.material.map, m.map)
  assert.ok(o.material.color.equals(m.color))
  prior.dispose()
  rig.damage(null)
  assert.equal(o.material, m)
  assert.equal(o.geometry, g)
  assert.deepEqual(coords(), base)
  rig.damage(hit, true, 2.2)
  assert.equal(
    o.geometry.attributes.position.count,
    low.attributes.position.count,
  )
  assert.equal(o.material.map, m.map)
  rig.damage(hit, false, 2.01)
  assert.notDeepEqual(coords(), crushed)
  rig.damage(hit, false, 2.2)
  assert.deepEqual(coords(), crushed)
  assert.equal(o.material.map, m.map)
  assert.ok(o.material.color.equals(m.color))
}
// Check the spatial distribution of actual vertex motion, not just a hash.
function centroid(h) {
  rig.damage(h)
  const after = coords()
  let x = 0,
    z = 0,
    total = 0
  for (let i = 0; i < base.length; i += 3) {
    const w = Math.hypot(
      after[i] - base[i],
      after[i + 1] - base[i + 1],
      after[i + 2] - base[i + 2],
    )
    x += w * base[i]
    z += w * base[i + 2]
    total += w
  }
  assert.ok(total > 0)
  for (const k of ['crush', 'scrapeUV', 'normal'])
    assert.ok(o.geometry.attributes[k].array.every(Number.isFinite))
  return { x: x / total, z: z / total, total }
}
const right = centroid(hit),
  left = centroid(mark(-1, -0.48))
assert.ok(right.x > 0.4 && left.x < -0.4)
assert.ok(centroid(mark(1, 0.57)).z > right.z + 0.5)
assert.ok(centroid(mark(1, -0.48, 12)).total > right.total)
rig.damage(mark(1, -0.48, 7, 41501))
assert.notDeepEqual(coords(), crushed)
rig.damage(hit)
assert.deepEqual(coords(), crushed)
rig.damage(null)
assert.deepEqual(coords(), base)
console.log(
  'Six livery swaps, detail levels, impact position, force and replay deformation pass',
)
