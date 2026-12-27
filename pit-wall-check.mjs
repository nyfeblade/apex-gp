import assert from 'node:assert/strict'
import { Matrix4 } from 'three'

// Run on the real scene before the clearance sweep. Check the joint
// connections independently of the animated positions used to pose them.
export function assertPitWall(scene, world, { V, road }) {
  const names = [
    'engineers',
    'headsets',
    'sleeves',
    'forearms',
    'hands',
    'distant seats',
  ]
  const pieces = names.map((name) => scene.getObjectByName('Pit wall ' + name))
  const [body, head, upper, fore, hands, far] = pieces
  for (const item of pieces) assert(item?.isInstancedMesh)
  const posts = scene.getObjectByName('Pit wall stations')
  const displays = scene.getObjectByName('Pit wall timing')
  assert(posts?.isMesh && displays?.isMesh)
  const frame = road(0)
  const vertex = V()
  for (const obj of [posts, displays]) {
    const points = obj.geometry.attributes.position
    for (let i = 0; i < points.count; i++) {
      vertex.fromBufferAttribute(points, i).sub(frame.p)
      const local = road(vertex.dot(frame.f))
      const offset = vertex.add(frame.p).sub(local.p).dot(local.r)
      // Keep the entire booth inside the divider. Start/pit cameras can
      // come as close as x=12.01 m during an automatic stop.
      assert(offset > 9.46 && offset < 11.99, 'Pit wall intrusion ' + offset)
    }
  }
  const m = new Matrix4()
  const point = (obj, i, y = 0) => {
    obj.getMatrixAt(i, m)
    return V(0, y, 0).applyMatrix4(m)
  }
  const sample = () =>
    pieces.map((obj) =>
      Array.from(obj.instanceMatrix.array.subarray(0, obj.count * 16)),
    )
  const where = road(-45, 13.39, 1.1).p
  world.update(where, 1.61)
  const first = sample()
  let radio = 0
  for (let step = 0; step <= 40; step++) {
    world.update(where, step * 0.29)
    assert.equal(body.count + far.count, 36)
    assert.equal(body.count, head.count)
    for (const part of [upper, fore, hands])
      assert.equal(part.count, 2 * body.count)
    for (let j = 0; j < body.count; j++) {
      const ear = point(head, j)
      const hip = point(body, j)
      assert(Math.abs(hip.distanceTo(ear) - 0.673) < 0.04)
      for (let k = 2 * j; k < 2 * j + 2; k++) {
        const shoulder = point(upper, k),
          elbow = point(fore, k),
          wrist = point(hands, k)
        assert(point(upper, k, 1).distanceTo(elbow) < 0.00002)
        assert(point(fore, k, 1).distanceTo(wrist) < 0.00002)
        assert(Math.abs(shoulder.distanceTo(elbow) - 0.31) < 0.0001)
        assert(Math.abs(elbow.distanceTo(wrist) - 0.28) < 0.0001)
        const gap = wrist.distanceTo(ear)
        if (gap < 0.19) radio++
      }
    }
  }
  assert(radio > 0, 'No radio motion detected')
  assert.notDeepEqual(sample(), first)
  world.update(road(590).p, 9)
  assert.equal(head.count, 0)
  world.update(where, 1.61)
  assert.deepEqual(
    sample(),
    first,
    'Pit wall poses changed after a replay seek',
  )
  world.update(V(), 0)
}
