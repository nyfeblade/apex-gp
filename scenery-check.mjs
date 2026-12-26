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
  environment(scene, textures)
  scene.updateMatrixWorld(true)
  const meshes = [],
    geometry = new Map()
  scene.traverse((o) => {
    if (!o.isMesh) return
    const g = o.geometry
    if (!geometry.has(g)) geometry.set(g, new MeshBVH(g))
    meshes.push({
      bvh: geometry.get(g),
      inverse: o.matrixWorld.clone().invert(),
    })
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
