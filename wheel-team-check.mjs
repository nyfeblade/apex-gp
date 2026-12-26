// Test the handoff against the packaged mesh, independent of camera angle.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { inflateRawSync } from 'node:zlib'
import * as T from 'three'
import { V } from './base.js'
import { wheelTeam } from './stop-motion.js'
import { ease, serviceTime } from './pit.js'
const { raw, nodes } = JSON.parse(
  inflateRawSync(readFileSync(new URL('./media/car.dat', import.meta.url))),
)
function extent(key, value) {
  const p = new Int16Array(
    Uint8Array.from(Buffer.from(raw[key][0], 'base64')).buffer,
  )
  let m = 0
  for (let i = 0; i < p.length; i += 3)
    m = Math.max(m, value(p[i], p[i + 1], p[i + 2]))
  return m * 0.0001
}
const near = (a, b) => assert(Math.abs(a - b) < 0.00001, a + ' vs ' + b)
const group = () => ({ unit: new T.Group() })
for (const name of ['FrontL', 'FrontR', 'RearL', 'RearR']) {
  const [ax, ay, z] = nodes[name]
  const s = Math.sign(ax),
    front = z < 0
  const nut = extent(name + '_Gold', (x) => s * x)
  const radius = extent(name + '_Rubber', (_, y) => y)
  const half = extent(name + '_Rubber', (x) => Math.abs(x))
  const wheel = {
    s,
    front,
    real: new T.Group(),
    old: group(),
    fresh: group(),
    captureSpin: 1.45,
  }
  const old = wheel.old.unit,
    fresh = wheel.fresh.unit
  let gun,
    hands = []
  const rig = {
    gun(side, x, y, z) {
      gun = V(side * x, y, z)
      return [gun.clone(), gun.clone()]
    },
    mechanic(x, z, f, l, h, grips) {
      hands.push(grips)
    },
  }
  // Jump directly into the axle handoff before any rolling pose was seen.
  const lag = (front ? 0 : 0.067) + (s > 0 ? (front ? 0.039 : 0.018) : 0)
  assert(wheelTeam(rig, wheel, lag + 0.293, 0.105))
  near(old.position.distanceTo(V(ax, ay + 0.004 + 0.105, z)), 0)
  near(old.rotation.x, wheel.captureSpin)
  let minGap = Infinity
  for (let i = -120; i <= 360; i++) {
    const t = i / 120
    const lift =
      0.105 *
      ease(t, 0.04, 0.265) *
      (1 - ease(t, serviceTime - 0.42, serviceTime - 0.26))
    const offset = V(ax, ay + 0.004 + lift, z)
    const u = t - lag
    wheel.real.rotation.x = t < 1.97 ? 1.45 : 0
    hands = []
    const swap = wheelTeam(rig, wheel, t, lift)
    assert.equal(wheel.real.visible, !swap)
    assert.equal(old.visible, u >= 0.292)
    assert.equal(fresh.visible, t < 1.97)
    if (u >= 0.292 && u <= 0.295) {
      near(old.position.distanceTo(offset), 0)
      near(old.rotation.x, 1.45)
    }
    if (u > 1.235) {
      near(fresh.position.distanceTo(offset), 0)
      near(fresh.quaternion.w, 1)
    }
    if ((u > 0.023 && u < 0.239) || (u > 1.395 && u < 1.815)) {
      near(gun.y, offset.y)
      near(gun.z, z)
      near((gun.x - ax) * s, nut - 0.0023)
    }
    for (const [j, unit] of [old, fresh].entries()) {
      if (!unit.visible) continue
      const inv = unit.quaternion.clone().invert()
      for (const p of hands[j + 1]) {
        if (p.contact !== 1) continue
        const q = p.clone().sub(unit.position).applyQuaternion(inv)
        near(Math.hypot(q.y, q.z), radius + 0.025)
        assert(Math.abs(q.x) < half)
        near(p.fingers.dot(p.normal), 0)
      }
      for (let k = 0; k < 32; k++)
        for (const side of [-1, 1]) {
          const angle = (k * Math.PI) / 16
          const edge = V(
            half * side,
            radius * Math.cos(angle),
            radius * Math.sin(angle),
          )
            .applyQuaternion(unit.quaternion)
            .add(unit.position)
          assert(edge.y > 0, 'Tyre below floor')
          if (!swap) continue
          const other = unit === old ? fresh : old
          edge
            .sub(other.position)
            .applyQuaternion(other.quaternion.clone().invert())
          minGap = Math.min(
            minGap,
            Math.max(
              Math.abs(edge.x) - half,
              Math.hypot(edge.y, edge.z) - radius,
            ),
          )
        }
    }
  }
  assert(minGap > 0.06, name + ' tyre clearance ' + minGap)
}
console.log(
  'All four wheel handoffs, nut seating, tread contact and tyre clearances verified at 120 Hz',
)
