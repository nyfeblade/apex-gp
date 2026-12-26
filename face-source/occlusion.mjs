// Bake a scalar per neutral vertex. The small distances are in metres.
// These values travel with the morphs, so a speaking actor needs no
// extra shadow pass or texture read at runtime.
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { inflateRawSync } from 'node:zlib'
import * as T from 'three'
import { MeshBVH } from 'three-mesh-bvh'
const src = readFileSync(new URL('../media/face-rig.dat', import.meta.url))
const bundle = JSON.parse(inflateRawSync(src))
const out = { rig: createHash('sha256').update(src).digest('hex') }
function geometry({ pos, idx }) {
  const g = new T.BufferGeometry()
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      pos.map((v) => v / 100000),
      3,
    ),
  )
  g.setIndex(idx.slice())
  g.computeVertexNormals()
  return g
}
const N = 72,
  radius = 0.041
function blocked(tree, ray) {
  const hit = tree.raycastFirst(ray, T.DoubleSide, 0.00013, radius)
  return hit ? 1 - T.MathUtils.smoothstep(hit.distance, 0.001, radius) : 0
}
for (const who of ['mara', 'nico']) {
  const skin = geometry(bundle[who].skin)
  const surface = new MeshBVH(skin),
    hair = new MeshBVH(geometry(bundle[who].hair))
  const { position: p, normal: n } = skin.attributes
  const ray = new T.Ray(),
    v = new T.Vector3(),
    axis = new T.Vector3(0, 0, 1),
    rot = new T.Quaternion()
  const values = [],
    count = p.count
  for (let i = 0; i < count; i++) {
    v.fromBufferAttribute(n, i).normalize()
    rot.setFromUnitVectors(axis, v)
    ray.origin.fromBufferAttribute(p, i).addScaledVector(v, 0.00024)
    let sum = 0
    for (let j = 0; j < N; j++) {
      const a = 2.39996323 * j + 1.771 * i
      const r = Math.sqrt((j + 0.5) / N)
      ray.direction
        .set(Math.cos(a) * r, Math.sin(a) * r, Math.sqrt(1 - r * r))
        .applyQuaternion(rot)
      sum += Math.max(blocked(surface, ray), 0.66 * blocked(hair, ray))
    }
    values.push(sum / N)
  }
  // One short pass confined to connected edges clears sampling speckle.
  const ring = Array.from({ length: count }, () => new Set())
  const indices = skin.index.array
  for (let j = 0; j < indices.length; j++) {
    const a = indices[j],
      b = indices[j % 3 === 2 ? j - 2 : j + 1]
    ring[a].add(b)
    ring[b].add(a)
  }
  out[who] = values.map((v, i) => {
    let sum = 0
    for (const q of ring[i]) sum += values[q]
    return Math.round(
      255 * (ring[i].size ? 0.51 * v + (0.49 * sum) / ring[i].size : v),
    )
  })
  console.log(who, count, Math.min(...out[who]), Math.max(...out[who]))
}
writeFileSync(
  new URL('./occlusion.json', import.meta.url),
  JSON.stringify(out) + '\n',
)
