// Use the assembled car. A pose can be individually valid yet still cut
// through the seat cushion, grip or paddle at an intermediate steering angle.
import assert from 'node:assert/strict'
import * as T from 'three'
import { MeshBVH } from 'three-mesh-bvh'

export function checkCockpit(player) {
  const car = player.car
  const find = (name) => {
    const o = car.getObjectByName(name)
    assert(o, name)
    return o
  }
  player.move(0, 0, 0)
  car.updateMatrixWorld(true)
  const eye = new T.PerspectiveCamera(77.6, 16 / 9, 0.161, 2300)
  eye.position.set(0, 0.785, -0.018)
  eye.lookAt(0, -0.955, -25)
  eye.updateMatrixWorld(true)
  assert.equal(player.mirrors.length, 2)
  for (const glass of player.mirrors) {
    const s = Math.sign(glass.position.x)
    const { position, uv } = glass.geometry.attributes
    assert(
      uv.array.every((u) => u > 0 && u < 1),
      'mirror samples beyond camera',
    )
    const p = new T.Vector3()
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i)
        .applyMatrix4(glass.matrixWorld)
        .project(eye)
      assert(
        p.x * s > 0.55 && p.x * s < 1 && Math.abs(p.y) < 0.45,
        'glass outside cockpit view',
      )
    }
    const view = glass.getObjectByName('Reflection')
    const other = new T.Vector3(s * 2.65, 0.49, 4.5).project(view)
    assert(
      Math.max(Math.abs(other.x), Math.abs(other.y)) < 0.9,
      'blind on passing side',
    )
    const across = new T.Vector3(-s * 2.65, 0.49, 4.5).project(view)
    assert(Math.abs(across.x) > 1, 'incorrect mirror direction')
    const mid = Math.floor(uv.count / 2)
    assert(uv.getX(mid - 1) > uv.getX(mid + 1), 'reflection not reversed')
  }

  const fixed = [
    'Wheel hardware',
    'Wheel shell',
    'Cockpit padding',
    'Seat insert',
    'Knees',
  ].map(find)
  const cloth = [
    'Left sleeve',
    'Right sleeve',
    'Grip fingers',
    'Thumb panels',
  ].map(find)
  const paddles = ['Downshift', 'Upshift'].map(find)
  for (const hand of paddles) cloth.push(hand.getObjectByName('Index glove'))
  for (const hand of paddles) {
    const finger = hand.getObjectByName('Index glove')
    const blade = hand.getObjectByName('Shift blade')
    const distance = new MeshBVH(blade.geometry.clone()).closestPointToGeometry(
      finger.geometry,
      blade.matrix.clone().invert(),
    )
    assert(
      distance && distance.distance < 0.05,
      'index fingertip misses shift blade',
    )
  }
  const bvh = new Map()
  for (const o of [...fixed, ...cloth])
    bvh.set(o, new MeshBVH(o.geometry.clone()))
  const mat = new T.Matrix4()
  const samples = 32
  for (let step = 0; step <= samples; step++) {
    const angle = 1.94 * ((2 * step) / samples - 1)
    player.move(0, angle / 7.5, 0)
    for (const [i, hand] of paddles.entries()) {
      hand.rotation.y = ((2 * i - 1) * 0.108 * step) / samples
    }
    car.updateMatrixWorld(true)
    for (const o of cloth) {
      if (o.geometry.attributes.position.usage === T.DynamicDrawUsage) {
        const g = bvh.get(o).geometry
        g.attributes.position.copyArray(o.geometry.attributes.position.array)
        bvh.get(o).refit()
      }
      for (const root of fixed) {
        mat.copy(root.matrixWorld).invert().multiply(o.matrixWorld)
        const hit = bvh
          .get(root)
          .bvhcast(bvh.get(o), mat, {
            intersectsTriangles: (a, b) => a.intersectsTriangle(b),
          })
        assert(!hit, o.name + ' cuts into ' + root.name + ' at ' + angle)
      }
    }
  }
  player.move(0, 0, 0)
  console.log(
    'Both mirrors and glove, knee, wheel and seat clearance across',
    samples + 1,
    'steering poses verified',
  )
}
