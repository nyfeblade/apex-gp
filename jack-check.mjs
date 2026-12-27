import assert from 'node:assert/strict'
import fs from 'node:fs'
import { inflateRawSync } from 'node:zlib'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { MeshBVH } from 'three-mesh-bvh'
import { support } from './stop-motion.js'
import { V } from './base.js'
import { race } from './race.js'
import { ease as E, pitX } from './pit.js'
// Reconstruct the actual OpenWeld shell in the service rig frame, including
// the four tyres. The service plane sits 4 mm below the chassis origin.
const { raw, nodes } = JSON.parse(
  inflateRawSync(fs.readFileSync('media/car.dat')),
)
const bytes = (t) => Uint8Array.from(Buffer.from(t, 'base64')).buffer
const models = []
for (const [name, [a, , , d, f]] of Object.entries(raw)) {
  const g = new T.BufferGeometry()
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      Float32Array.from(new Int16Array(bytes(a)), (n) => n * 0.0001),
      3,
    ),
  )
  g.setIndex(
    new T.BufferAttribute(
      f === 2 ? new Uint16Array(bytes(d)) : new Uint32Array(bytes(d)),
      1,
    ),
  )
  const [x, y, z] = nodes[name.split('_')[0]] || [0, 0, 0]
  models.push(g.translate(x, y + 0.004, z))
}
const mesh = new MeshBVH(mergeGeometries(models))
// Test the baked panels that the crew actually touch. A solid cap over a
// duct or cooling cassette can look convincing from one angle alone.
for (const side of [-1, 1]) {
  for (const x of [0.4, 0.54, 0.72]) {
    const ray = new T.Ray(V(side * x, 0.465, -0.75), V(0, 0, 1))
    const hit = mesh.raycastFirst(ray, T.DoubleSide)
    assert(hit && Math.abs(hit.distance - 0.356) < 0.01, 'radiator depth')
  }
  // The cassette starts with an open slot, followed by nine blade edges.
  let last = 0
  let edges = 0
  const ray = new T.Ray(V(side * 0.5, 0.78, 0), V(0, -1, 0))
  for (let mm = -135; mm <= 425; mm++) {
    ray.origin.z = mm / 1000
    const hit = mesh.raycastFirst(ray, T.DoubleSide)
    assert(hit && hit.distance < 0.27, 'missing cooling duct backing')
    if (last && hit.distance - last > 0.025) edges++
    last = hit.distance
  }
  assert.equal(edges, 9, 'sidepod cooling blades')
}
const up = V(0, 1, 0)
const errors = {},
  ranges = {}
let rollerGap = 0,
  rollers = 0
let dt = 1 / 120,
  fast = 0,
  where,
  mismatch = 0
const test = (p, t, end, s, prev) => {
  const lift = E(t, 0.04, 0.265) * (1 - E(t, end - 0.42, end - 0.26)) * 0.105
  const transform = new T.Matrix4()
    .makeRotationY(p.angle)
    .multiply(new T.Matrix4().makeTranslation(pitX - p.x, -lift, p.pitPos))
  let id = 0
  const next = []
  const check = (pt, size, q = new T.Quaternion()) => {
    id++
    const m = transform
      .clone()
      .multiply(new T.Matrix4().compose(pt, q, V(1, 1, 1)))
    // Inset by 2 mm for rubber compression and baker precision.
    const max = size.multiplyScalar(0.5).addScalar(-0.002)
    if (mesh.intersectsBox(new T.Box3(max.clone().negate(), max), m)) {
      const entry = (errors[[s, id]] ??= {
        min: t,
        max: t,
        end,
        pt: pt.toArray().map((x) => x.toFixed(3)),
      })
      entry.max = t
    }
  }
  const rig = {
    box(pt, w, h, d) {
      check(pt, V(w, h, d))
    },
    rod(a, b, r) {
      if (r === 0.011 && lift > 0) {
        const centre = a.clone().lerp(b, 0.5).applyMatrix4(transform)
        const hit = mesh.raycastFirst(new T.Ray(centre, up), T.DoubleSide)
        assert.ok(hit)
        rollerGap = Math.max(rollerGap, Math.abs(hit.distance - r))
        rollers++
      }
      check(
        a.clone().lerp(b, 0.5),
        V(2 * r, a.distanceTo(b), 2 * r),
        new T.Quaternion().setFromUnitVectors(up, b.clone().sub(a).normalize()),
      )
    },
    mechanic(x, z, f, lean, h, hands, kneel, { boots }) {
      for (const [i, p] of boots.entries()) {
        const joint = V(x, h, z).addScaledVector(
          V(f.z, 0, -f.x),
          i ? 0.1 : -0.1,
        )
        const dist = joint.distanceTo(p.clone().add(V(0, 0.094, 0)))
        const key = [s, next.length, end]
        if (!ranges[key] || ranges[key].dist < dist) ranges[key] = { dist, t }
      }
      next.push(V(x, h, z), ...hands, ...boots)
      for (const p of boots)
        check(
          p
            .clone()
            .addScaledVector(f, 0.05)
            .add(V(0, 0.075, 0)),
          V(0.13, 0.15, 0.25),
          new T.Quaternion().setFromUnitVectors(V(0, 0, 1), f),
        )
      for (const p of hands) {
        if (!p.handle && p.contact === 1) {
          const from = p.clone().applyMatrix4(transform)
          const hit = mesh.raycastFirst(
            new T.Ray(from, V(0, -1, 0)),
            T.DoubleSide,
          )
          mismatch = Math.max(mismatch, Math.abs(hit.distance - 0.028))
        }
      }
    },
  }
  support(rig, s, t, end, lift, 0)
  if (prev)
    for (const [i, a] of next.entries()) {
      const v = prev[i].distanceTo(a) / dt
      if (v > fast) {
        fast = v
        where = { s, t, end, i }
      }
    }
  return next
}
// Check both real practice entry and departure packets, then resample
// at 120 Hz in the same local timeline used by replay and the pit camera.
for (const end of [2.46, 5.38]) {
  const r = race({ practice: 1, solo: 1, paint: 1 })
  const p = r.player
  for (let i = 0; i < 4000 && !r.finished; i++) {
    r.tick({})
    if (p.pit === 2 || p.pitPos < -12 || p.pitPos > 12) continue
    const t =
      p.pit === 1 ? -Math.sqrt(-p.pitPos / 8) : end + Math.sqrt(p.pitPos / 5.4)
    for (const s of [-1, 1]) test(p, t, end, s)
  }
  for (const s of [-1, 1]) {
    let prev
    for (let i = -145; i <= (end + 1.25) * 120; i++) {
      const t = i / 120
      if (t >= 0 && t <= end) {
        prev = test({ angle: 0, x: pitX, pitPos: 0 }, t, end, s, prev)
        continue
      }
      const q = t < 0 ? -8 * t * t : 5.4 * (t - end) ** 2
      const x = (p) => pitX - 3.54 * (1 - E(p, -16.5, -2.5) + E(p, 2.5, 16.5))
      prev = test(
        {
          angle: Math.atan((x(q + 0.2) - x(q - 0.2)) / 0.4),
          x: x(q),
          pitPos: q,
        },
        t,
        end,
        s,
        prev,
      )
    }
  }
}
assert.deepEqual(errors, {}, 'Jack or boot intersects car')
assert.ok(fast < 10, JSON.stringify(where))
assert.ok(rollers > 1000 && rollerGap < 0.001)
assert.ok(mismatch < 0.001)
assert.ok(Object.values(ranges).every((r) => r.dist < 0.91))
console.log(
  'Jack and boot sweeps through both stop lengths pass. Peak saddle and brace errors in mm',
  (rollerGap * 1000).toFixed(2),
  (mismatch * 1000).toFixed(2),
)
