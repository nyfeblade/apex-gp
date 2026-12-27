import assert from 'node:assert/strict'
import { Matrix4, Box3 } from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { colors } from './car.js'
import { fresh, impulse, strike } from './damage.js'

export function checkRearWing(factory) {
  const player = factory.create(),
    rival = factory.create(colors[1], 12)
  // Use copies. A BVH can reorder indices in place, while the real geometry
  // is shared by every clean vehicle and by detached panel snapshots.
  const pieces = new Map()
  for (const { geometry: g } of player.parts.TailWing.children) {
    const clone = g.clone()
    clone.boundsTree = new MeshBVH(clone)
    pieces.set(g.name, clone)
  }
  const byName = (key) => pieces.get('Rear wing ' + key)
  const blade = byName('Blade'),
    main = byName('Aero'),
    fences = byName('Vane'),
    identity = new Matrix4()
  const slot = main.boundsTree.closestPointToGeometry(blade, identity).distance
  assert(slot > 0.005 && slot < 0.022, 'mainplane to flap clearance')
  for (const g of [main, blade, byName('Carbon')]) {
    assert(fences.boundsTree.intersectsGeometry(g, identity), 'fence junction')
  }
  for (const rig of [player, rival]) {
    const wing = rig.parts.TailWing
    const count = () =>
      wing.children.reduce((a, o) => a + o.geometry.index.count / 3, 0)
    const pose = (distance, driver) => rig.move(0, 0, 0, distance, driver, 2.4)
    const clean = () => wing.children.map((o) => o.geometry)
    pose(0)
    const high = clean()
    const bounds = new Box3().setFromObject(wing)
    assert(bounds.min.x > -0.58 && bounds.max.x < 0.58, 'rear slick clearance')
    assert(count() > 3000 && count() < 8800, 'near wing triangle budget')
    const light = high.find((g) => {
      g.computeBoundingBox()
      return g.boundingBox.min.z > 2.558
    })
    assert(light && light.index.count === 12 * 36, 'rear lamp cells')
    if (rig === rival) {
      pose(45)
      assert(count() < 1800, 'distant wing triangle budget')
      const farLamp = clean()[high.indexOf(light)]
      farLamp.computeBoundingBox()
      assert(
        farLamp.index.count === light.index.count &&
          farLamp.boundingBox.equals(light.boundingBox),
        'lamp LOD continuity',
      )
    }
    // A strike must deform the displayed copy and leave the wing available
    // in its original state for panel flight, recovery and replay seeks.
    const driver = {}
    fresh(driver)
    const hit = {
      ...impulse(6, 11, true, -1),
      t: 2,
      wall: 1,
      seed: 31,
      x: -0.52,
      y: 0.63,
      z: 2.5,
      nx: 0.52,
      ny: 0,
      nz: -0.85,
      dx: 0.6,
      dy: 0,
      dz: -0.58,
      end: -1,
      side: -1,
      wing: 1,
    }
    hit.bits = strike(driver, hit, -1, -1)
    driver.contacts = [hit]
    pose(0, driver)
    assert(wing.visible && clean().some((g, i) => g !== high[i]), 'rear impact')
    pose(0, { ...driver, broken: 4, rear: 1 })
    assert(!wing.visible, 'detachment')
    const flying = rig.panelSource('TailWing')
    assert(
      flying.children.every((o, i) => o.visible && o.geometry === high[i]),
      'panel source',
    )
    pose(0)
    assert(
      wing.visible && clean().every((g, i) => g === high[i]),
      'clean frame seek',
    )
  }
  console.log(
    'Rear wing mounts, lights, both detail levels and replay verified. Flap clearance in mm',
    (slot * 1000).toFixed(2),
  )
}
