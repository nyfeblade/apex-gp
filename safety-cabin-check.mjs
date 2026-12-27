import assert from 'node:assert/strict'
import * as T from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { clamp, length } from './base.js'

export function checkSafetyCabin(safety, flags) {
  const find = (name) => safety.getObjectByName('Safety ' + name)
  const wheel = find('steering'),
    tablet = find('timing tablet')
  const driver = find('driver helmet'),
    observer = find('observer helmet')
  const rightFront = safety.children.find(
    (o) => o.isGroup && o.position.x > 0 && o.position.z < 0,
  )
  const gloveMesh = find('driver gloves mesh')
  const sleeve = find('sleeves').geometry
  const v = new T.Vector3(),
    center = v.clone(),
    target = v.clone()
  const pose = (scS, elapsed) => {
    flags({ sc: 1, scX: 0, scS, elapsed, player: { s: 0 } })
    safety.updateMatrixWorld(true)
  }
  pose(0, 0)
  // The entire glove turns with its grip. Probe both curved grip centres
  // in glove space so a moving finger or a misplaced pivot trips the test.
  const hold = new MeshBVH(gloveMesh.geometry.clone())
  const relative = gloveMesh.matrixWorld
    .clone()
    .invert()
    .multiply(wheel.matrixWorld)
  const steeringMesh = find('steering mesh')
  const rim = new MeshBVH(steeringMesh.geometry.clone())
  assert(
    !hold.bvhcast(rim, relative, {
      intersectsTriangles: (a, b) => a.intersectsTriangle(b),
    }),
    'Steering rim, spoke or paddle through glove',
  )
  for (const angle of [Math.PI, 0]) {
    const core = new T.TorusGeometry(0.152, 0.016, 24, 40, 0.88).rotateZ(
      angle - 0.44,
    )
    core.boundsTree = new MeshBVH(core)
    assert(
      hold.closestPointToGeometry(core, relative).distance < 0.0008,
      'Loose grip',
    )
  }
  // Probe the thumb-side and far-side wraps independently. One touching
  // finger is not sufficient to establish contact for the whole hand.
  for (const side of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      const a = (0.0325 - j * 0.0215) / 0.152
      for (const turn of [0.58, -1.37]) {
        const r = 0.152 + 0.016 * Math.cos(turn)
        v.set(side * r * Math.cos(a), r * Math.sin(a), 0.016 * Math.sin(turn))
        const gap = hold.closestPointToPoint(v).distance
        assert(
          gap < 0.0016,
          'Loose finger ' + j + ' on side ' + side + ' at ' + turn + ': ' + gap,
        )
      }
    }
  }
  const identity = new T.Matrix4()
  for (const pilot of [driver, observer]) {
    const shell = new MeshBVH(
      pilot.getObjectByName('Painted helmet shell').geometry.clone(),
    )
    const lens = new MeshBVH(
      pilot.getObjectByName('Laminated visor').geometry.clone(),
    )
    assert(
      !shell.bvhcast(lens, identity, {
        intersectsTriangles: (a, b) => a.intersectsTriangle(b),
      }),
      'Helmet showing through visor',
    )
  }
  const sleeves = new MeshBVH(sleeve.clone())
  const snapshot = () => [
    ...[wheel, tablet, driver, observer].flatMap((o) => o.matrix.elements),
    ...sleeve.attributes.position.array,
  ]
  const baseline = snapshot()
  const eyes = observer.rotation.x,
    lap = tablet.position.y
  const pilotYaw = [],
    steering = []
  for (let i = 0; i < 150; i++) {
    pose((i * length) / 150, i * 0.073)
    const actual = wheel.rotation.z
    assert(
      Math.abs(actual - clamp(rightFront.rotation.y * 14.5, -1.265, 1.265)) <
        1e-6,
      'Out-of-sync steering',
    )
    steering.push(actual)
    pilotYaw.push(driver.rotation.y)
    const positions = sleeve.attributes.position
    if (i % 5 === 0) {
      sleeves.geometry.attributes.position.copy(positions)
      sleeves.refit()
      assert(
        !rim.bvhcast(sleeves, wheel.matrix.clone().invert(), {
          intersectsTriangles: (a, b) => a.intersectsTriangle(b),
        }),
        'Cuff through wheel',
      )
    }
    // First ring of each sleeve is centred on the wrist. Compare in
    // actual car space, including the steering column's fixed rake.
    for (let j = 0; j < 4; j++) {
      const anchor = j < 2 ? wheel : tablet
      const side = j % 2 ? 1 : -1
      center.set(0, 0, 0)
      for (let k = 0; k < 12; k++)
        center.add(
          v.fromBufferAttribute(positions, (j * positions.count) / 4 + k),
        )
      center.multiplyScalar(1 / 12)
      if (j < 2) target.set(side * 0.168, 0, 0.065)
      else target.set(side * 0.145, -0.053, 0.044)
      target.applyMatrix4(anchor.matrix)
      assert(center.distanceTo(target) < 0.0001, 'Wrist left its grip')
    }
  }
  assert(Math.min(...steering) < -0.1 && Math.max(...steering) > 0.1)
  assert(Math.min(...pilotYaw) < -0.04 && Math.max(...pilotYaw) > 0.04)
  pose(0, 4.1)
  assert(
    tablet.position.y > lap + 0.09 && observer.rotation.x < eyes - 0.4,
    'Missed timing check',
  )
  pose(0, 0)
  assert.deepEqual(snapshot(), baseline, 'Cabin pose drift after seek')
}
