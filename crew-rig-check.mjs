// Exercise the rendered geometry as well as the target paths in crew-check.
// The 2D paint pass is irrelevant to this test and need not allocate images.
import assert from 'node:assert/strict'
import * as T from 'three'
import { transfer } from './wing-service.js'
import { teamRig } from './crew.js'
import { wheelTeam, support } from './stop-motion.js'
import { V } from './base.js'
import { ease } from './pit.js'

const c = new Proxy({}, { get: () => () => c })
globalThis.document = { createElement: () => ({ getContext: () => c }) }
const matrix = new T.Matrix4()
const v = V()
for (const detailed of [false, true]) {
  const root = new T.Group()
  const rig = teamRig(root, () => {}, detailed)
  const unit = () => ({ unit: new T.Group() })
  const wheels = [true, false].flatMap((front) =>
    [-1, 1].map((s) => ({
      front,
      s,
      old: unit(),
      fresh: unit(),
      real: { rotation: { x: 1.37 } },
    })),
  )
  for (const t of [
    -0.56, -0.12, 0.05, 0.29, 0.37, 0.64, 0.84, 1.01, 1.17, 1.54, 1.8, 2.19,
    2.45, 2.91, 3.62, 4.23, 4.69, 4.72, 5.08, 5.41, 5.82,
  ]) {
    const end = t > 2.45 ? 5.38 : 2.46
    const lift =
      ease(t, 0.04, 0.265) * (1 - ease(t, end - 0.42, end - 0.26)) * 0.105
    rig.begin(0x112233, 0xff1212, t, 2)
    for (const wheel of wheels) wheelTeam(rig, wheel, t, lift)
    for (const s of [-1, 1]) support(rig, s, t, end, lift, 0xd71212)
    if (end > 3) transfer(rig, t, lift, 0)
    rig.end()
    let soles = 0
    for (const o of root.children) {
      const geom = o.geometry
      const pos = geom.attributes.position
      if (o.isInstancedMesh) {
        assert(o.count <= o.instanceMatrix.count)
        for (let j = 0; j < o.count; j++) {
          o.getMatrixAt(j, matrix)
          assert(matrix.elements.every(Number.isFinite))
          if (geom.type === 'BufferGeometry' && pos.count === 100) {
            let min = Infinity
            for (let i = 0; i < pos.count; i++)
              min = Math.min(
                min,
                v.fromBufferAttribute(pos, i).applyMatrix4(matrix).y,
              )
            assert(
              min >= 0.0029 && min < 0.14,
              'Sole below ground or floating at ' + t,
            )
            soles++
          }
        }
      } else {
        assert(geom.drawRange.count <= geom.index.count)
        const normals = geom.attributes.normal
        for (let j = 0; j < pos.count; j++) {
          assert(Number.isFinite(v.fromBufferAttribute(pos, j).lengthSq()))
          assert(v.y > -0.01, 'Suit below floor at ' + t)
          assert(Number.isFinite(v.fromBufferAttribute(normals, j).lengthSq()))
        }
      }
    }
    assert.equal(soles, end < 3 ? 32 : t < 4.72 ? 38 : 36)
  }
}
console.log(
  'Crew meshes, boots, joints and 19-person instance limits verified at both detail levels',
)
