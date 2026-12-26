import * as T from 'three'
import { V } from './base.js'

// Resolve the palm against the actual surface, including folds from previous
// hits. Sample each local grip once per geometry and keep it for the carry.
const cache = new WeakMap()
function surface(g, x, z) {
  let points = cache.get(g)
  if (!points) cache.set(g, (points = new Map()))
  const key = Math.round(x * 10000) + ':' + Math.round(z * 10000)
  if (points.has(key)) return points.get(key)
  const ray = new T.Ray(V(x, 1, z), V(0, -1, 0))
  const p = g.getAttribute('position'),
    ix = g.index
  const a = V(),
    b = V(),
    c = V(),
    hit = V()
  let height = -Infinity
  for (let i = 0, n = ix ? ix.count : p.count; i < n; i += 3) {
    a.fromBufferAttribute(p, ix ? ix.getX(i) : i)
    b.fromBufferAttribute(p, ix ? ix.getX(i + 1) : i + 1)
    c.fromBufferAttribute(p, ix ? ix.getX(i + 2) : i + 2)
    if (ray.intersectTriangle(a, b, c, false, hit))
      height = Math.max(height, hit.y)
  }
  points.set(key, height)
  return height
}
export function seatGlove(hand, group, x, z, offset, hold) {
  if (!group || hold <= 0) return
  let height = -Infinity
  for (const mesh of group.children) {
    if (mesh.isMesh) height = Math.max(height, surface(mesh.geometry, x, z))
  }
  if (!Number.isFinite(height)) return
  const point = V(x, height + 0.028, z)
    .applyQuaternion(group.quaternion)
    .add(offset)
  // Move the contact frame with the load. The glove base is 28 mm thick.
  hand.lerp(point, hold)
  hand.normal.applyQuaternion(group.quaternion)
  hand.fingers.applyQuaternion(group.quaternion)
  hand.contact = hold
  hand.shoulder = 0.104
}

// The baked panels are detachable left and right sections. Join them with
// an under-nose carbon mounting plate so the spare is a rigid assembly.
export function cradle(rig, offset) {
  const at = (x, y, z) => V(x, y, z).add(offset)
  rig.box(at(0, 0.082, -2.555), 0.187, 0.038, 0.472, 0x191d23)
  for (const x of [-0.054, 0.054]) {
    rig.box(at(x, 0.119, -2.619), 0.029, 0.072, 0.236, 0x12141a)
    rig.rod(at(x, 0.084, -2.797), at(x, 0.084, -2.805), 0.01, 0x969faa)
  }
}
