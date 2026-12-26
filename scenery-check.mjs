// Render-independent clearance test. Use the real scene meshes, including
// bases of signs, balcony overhangs and masts. Only texture drawing is stubbed.
import * as T from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
if (!process.argv[2]) {
  for (const i of [0, 1, 2, 3, 4, 5])
    execFileSync(process.execPath, [process.argv[1], String(i)], {
      stdio: 'inherit',
    })
} else {
  globalThis.APEX_LAYOUT = +process.argv[2]
  const { road, length, V } = await import('./base.js')
  const { environment } = await import('./world.js')
  const context = new Proxy({}, { get: () => () => context })
  globalThis.document = { createElement: () => ({ getContext: () => context }) }
  const textures = new Proxy(
    {},
    { get: (obj, key) => (obj[key] ??= new T.Texture()) },
  )
  const scene = new T.Scene()
  const world = environment(scene, textures)
  scene.updateMatrixWorld(true)
  // Each card maps one complete spectator. Check all widths and heights
  // including the inside and outside of bends, where bay lengths differ.
  const crowd = scene.getObjectByName('Grandstand spectators')
  const { position, uv, spectator, fabric } = crowd.geometry.attributes
  for (const attr of [uv, spectator, fabric])
    assert.equal(attr.count, position.count)
  const poses = new Set()
  const corner = (i) => V().fromBufferAttribute(position, i)
  for (let i = 0; i < position.count; i += 4) {
    const width = corner(i).distanceTo(corner(i + 1))
    const height = corner(i).distanceTo(corner(i + 3))
    assert(width > 0.38 && width < 0.84, 'Seating width ' + width)
    assert(height > 0.95 && height < 1.25, 'Seated torso height ' + height)
    assert.equal(spectator.getY(i), 0)
    assert.equal(spectator.getY(i + 3), 1)
    assert.equal(spectator.getZ(i), spectator.getZ(i + 3))
    assert(spectator.getW(i) > 0)
    const left = Math.min(uv.getX(i), uv.getX(i + 1))
    const right = Math.max(uv.getX(i), uv.getX(i + 1))
    assert(left >= 0 && right <= 1 && right - left < 0.13)
    assert(uv.getY(i) > 0 && uv.getY(i + 3) < 1 && uv.getY(i + 3) > uv.getY(i))
    poses.add(left + '_' + uv.getY(i))
  }
  assert.equal(poses.size, 30)
  // The wheel rotates, but every suspended cabin must remain level
  // and follow the rim in both forward playback and backward seeks.
  const cabins = scene.getObjectByName('Observation wheel cabins')
  assert.equal(cabins?.count, 24)
  const cabinTransform = new T.Matrix4()
  for (const time of [0, 60, 120, 0]) {
    world.update(V(), time)
    for (let i = 0; i < cabins.count; i++) {
      cabins.getMatrixAt(i, cabinTransform)
      const a = (2 * Math.PI * i) / cabins.count + time * 0.026
      const hub = V(28.15 * Math.sin(a), 28.15 * Math.cos(a), 0)
      assert.ok(
        V().setFromMatrixPosition(cabinTransform).distanceTo(hub) < 0.00001,
      )
      assert.ok(V(0, 1, 0).transformDirection(cabinTransform).y > 0.99999)
    }
  }
  const meshes = [],
    geometry = new Map()
  scene.traverse((o) => {
    if (!o.isMesh) return
    const g = o.geometry
    if (!geometry.has(g)) geometry.set(g, new MeshBVH(g))
    if (!o.isInstancedMesh) {
      meshes.push({
        bvh: geometry.get(g),
        inverse: o.matrixWorld.clone().invert(),
      })
      return
    }
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, cabinTransform)
      meshes.push({
        bvh: geometry.get(g),
        inverse: o.matrixWorld.clone().multiply(cabinTransform).invert(),
      })
    }
  })
  const hits = new Map(),
    local = new T.Matrix4()
  function section(s, l, r) {
    const frame = road(s)
    const toWorld = new T.Matrix4()
      .makeBasis(frame.r, frame.u, frame.f.negate())
      .setPosition(frame.p)
    const box = new T.Box3(V(l, 0.2, -0.8), V(r, 3.8, 0.8))
    for (const [i, { bvh, inverse }] of meshes.entries()) {
      if (bvh.intersectsBox(box, local.multiplyMatrices(inverse, toWorld))) {
        if (!hits.has(i)) hits.set(i, [])
        hits.get(i).push(s)
      }
    }
  }
  // Confirm the scan sees the start line's outside barrier before checking
  // the free space above the track, kerbs and paved run-off.
  section(0, -12.8, -12.2)
  assert(hits.size > 0, 'Expected a barrier on the outside of the grid')
  hits.clear()
  for (let s = 0; s < length; s++)
    section(s, -11.75, s < 151 || s > length - 137 ? 8.75 : 11.75)
  // The painted lane widens into the bays near the garages. Cover both
  // merges out to the widest path used by the automatic pit controller.
  for (let s = -210; s <= 210; s += 1) {
    if (s < -135 || s > 150) section(s, 8.76, 14.78)
    else section(s, 12.31, Math.abs(s) < 91 ? 18.25 : 14.78)
  }
  for (const [i, loc] of hits)
    console.error(
      'Mesh',
      i,
      'intrudes near metres',
      loc.filter((v, k) => loc[k - 1] !== v - 1).slice(0, 50),
    )
  assert.equal(
    hits.size,
    0,
    'Scenery intersects the driving corridor on layout ' +
      globalThis.APEX_LAYOUT,
  )
  console.log('Scene clear', Math.round(length), 'm')
}
