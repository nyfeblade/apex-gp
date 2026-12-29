// Render-independent clearance test. Use the real scene meshes, including
// bases of signs, balcony overhangs and masts. Only texture drawing is stubbed.
import * as T from 'three'
import { assertPitWall } from './pit-wall-check.mjs'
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
  const { road, length, V, sun } = await import('./base.js')
  const { station, edge } = await import('./course-data.js')
  const { environment } = await import('./world.js')
  const context = new Proxy({}, { get: () => () => context })
  globalThis.document = { createElement: () => ({ getContext: () => context }) }
  const textures = new Proxy(
    {},
    { get: (obj, key) => (obj[key] ??= new T.Texture()) },
  )
  const scene = new T.Scene()
  const world = environment(scene, textures)
  assertPitWall(scene, world, { V, road })
  // Test the actual light matrices, including the compressed projection
  // used at sunset. The racing surface and the pit boxes must all fit.
  const { fitBackdrop, followSun, circuitSun } = await import('./sunlight.js')
  const { worldScale } = await import('./course-data.js')
  const day = sun.clone()
  const far = new T.DirectionalLight()
  const key = new T.DirectionalLight()
  far.target.position.set(338 * worldScale, 8, 29 * worldScale)
  key.shadow.mapSize.set(2048, 2048)
  const project = (light) => {
    light.target.updateMatrixWorld(true)
    light.updateMatrixWorld(true)
    light.shadow.updateMatrices(light)
    return light.shadow.matrix
  }
  const volume = new T.Box3(V(0, 0, 0), V(1, 1, 1))
  circuitSun(key, far)
  const maps = T.UniformsUtils.clone(T.ShaderLib.standard.uniforms).circuitDepth
    .value
  for (const [i, { shadow }] of [key, far].entries()) {
    assert.equal(maps[i], shadow.map.depthTexture)
    assert.equal(maps[i].compareFunction, T.LessEqualCompare)
    assert.equal(maps[i].magFilter, T.LinearFilter)
    assert.equal(maps[i].minFilter, T.LinearFilter)
    assert.equal(shadow.map.width, shadow.mapSize.x)
  }
  for (const source of [day, V(-0.292, 0.174, -1), V(0.16, 0.49, 0.19)]) {
    sun.copy(source)
    fitBackdrop(far)
    const matrix = project(far)
    for (let i = 0; i < 256; i++)
      for (const x of [-13, 0, 22]) {
        const point = road((i * length) / 256, x, 1.8).p
        assert(
          volume.containsPoint(point.applyMatrix4(matrix)),
          'Sun coverage ' + [i, x],
        )
      }
    const p = road(43, 1.75).p
    followSun(key, p)
    const origin = V().applyMatrix4(project(key))
    for (const value of [origin.x, origin.y]) {
      assert(
        Math.abs(value * 2048 - Math.round(value * 2048)) < 0.000001,
        'Moving shadow texel drift',
      )
    }
  }
  sun.copy(day)
  // A trackside advert occupies three adjacent quads. None of a word
  // should disappear where the panels turn into metal railings.
  // The two sides of the course are interleaved. Use the sign's
  // texture direction to track the continuity of each wall separately.
  const {
    panelUV: banner,
    uv: signUV,
    position: signPoints,
  } = scene.getObjectByName('Barrier panels').geometry.attributes
  const nextPanel = [0, 0],
    ends = [V(), V()]
  for (let i = 0; i < banner.count; i += 4) {
    const side = signUV.getX(i) > signUV.getX(i + 1) ? 1 : 0
    const panel = Math.round(banner.getX(i) * 3) % 3
    assert.equal(panel, nextPanel[side])
    if (panel)
      assert(
        ends[side].distanceTo(V().fromBufferAttribute(signPoints, i)) < 0.001,
        'Split advert',
      )
    ends[side].fromBufferAttribute(signPoints, i + 1)
    nextPanel[side] = (panel + 1) % 3
  }
  assert.deepEqual(nextPanel, [0, 0])
  const roadData =
    scene.getObjectByName('Circuit surface').geometry.attributes.color
  assert(Math.abs(roadData.getZ(roadData.count - 1)) < 0.0001)
  for (let i = 0; i < roadData.count; i += 4) {
    assert(roadData.getY(i) >= 0 && roadData.getY(i) <= 1)
    assert(roadData.getZ(i + 2) > roadData.getZ(i))
  }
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
  for (const [name, channel] of [
    ['Kerbs and markings', 'finishZone'],
    ['Armco barriers', 'panelUV'],
    ['Barrier panels', 'panelUV'],
  ]) {
    const attrs = scene.getObjectByName(name).geometry.attributes
    assert.equal(attrs[channel].count, attrs.position.count, name)
    assert.ok(attrs[channel].array.every(Number.isFinite), name)
    if (channel === 'finishZone') {
      const tags = new Set()
      for (let i = 0; i < attrs.position.count; i++)
        tags.add(attrs[channel].getX(i))
      assert.deepEqual(tags, new Set([0, 1, 2, 3]))
    }
  }
  // Culling is per cell. Every referenced vertex must be inside both
  // bounds, including triangles that straddle a cell boundary.
  const groups = new Map()
  for (const o of scene.children) {
    if (!o.isMesh) continue
    const p = o.geometry.attributes.position
    if (!groups.has(p)) groups.set(p, [])
    groups.get(p).push(o.geometry)
  }
  const vertex = V()
  for (const [attr, parts] of groups) {
    if (parts.length < 2) continue
    const covered = new Uint8Array(attr.count)
    for (const g of parts) {
      assert.ok(g.boundingBox && g.boundingSphere)
      assert.equal(g.index.count % 3, 0)
      for (const index of g.index.array) {
        vertex.fromBufferAttribute(attr, index)
        assert.ok(g.boundingBox.containsPoint(vertex))
        assert.ok(g.boundingSphere.distanceToPoint(vertex) < 1e-5)
        covered[index] = 1
      }
    }
    assert.ok(covered.every(Boolean), 'Cell lost scenery vertices')
  }
  const meshes = [],
    geometry = new Map()
  scene.traverse((o) => {
    if (!o.isMesh) return
    const g = o.geometry
    if (!geometry.has(g)) geometry.set(g, new MeshBVH(g, { indirect: true }))
    if (!o.isInstancedMesh) {
      meshes.push({
        object: o,
        bvh: geometry.get(g),
        inverse: o.matrixWorld.clone().invert(),
      })
      return
    }
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, cabinTransform)
      meshes.push({
        object: o,
        bvh: geometry.get(g),
        inverse: o.matrixWorld.clone().multiply(cabinTransform).invert(),
      })
    }
  })
  // Independent vertical rays through rendered triangles. Check the
  // driving surface on both sides of the centre, plus the raised kerbs
  // and the crown of the runoff. Exclude the painted grid decals.
  const surfaces = meshes.filter(({ object }) =>
    ['Runoff', 'Circuit surface', 'Kerbs and markings'].includes(object.name),
  )
  let kerbSamples = 0
  for (let j = 0; j < 360; j++) {
    const s = (length * (j + 0.373)) / 360
    for (const x of [-9.86, -edge - 0.812, -1.34, 1.37, edge + 0.809, 10.31]) {
      const p = road(s, x, 0.73).p
      const ray = new T.Ray(p, V(0, -1, 0))
      let y = -Infinity
      for (const { bvh, object } of surfaces) {
        const paint = object.geometry.attributes.finishZone
        for (const hit of bvh.raycast(ray, T.DoubleSide, 0, 2)) {
          if (paint && !paint.getX(hit.face.a)) {
            const floor = world.roadY(s, p.x, p.z)
            assert(
              Math.abs(hit.point.y - floor) < 0.0041,
              'Paint lifted off surface',
            )
            continue
          }
          y = Math.max(y, hit.point.y)
        }
      }
      if (Math.abs(x) > edge && Math.abs(x) < edge + 1 && y > p.y - 0.71)
        kerbSamples++
      const solved = world.roadY(s - 1.815, p.x, p.z)
      assert(Number.isFinite(solved), 'Missing ground at ' + s + ' lane ' + x)
      assert(
        Math.abs(y - solved) < 0.0003,
        'Ground projection ' + [s, x, y, solved].join(' '),
      )
    }
  }
  assert(kerbSamples > 40)
  console.log(
    'Verified 2160 road samples, including',
    kerbSamples,
    'raised shoulders',
  )
  // A board can be well outside the track yet disappear behind a post.
  // Check real sight lines at eye height to the numeral area and lenses.
  function sight(s, object, i, x, y) {
    const from = road(s, 0, 0.82).p
    const corners = object.geometry.attributes.position
    const point = (n) =>
      V()
        .fromBufferAttribute(corners, i * 4 + n)
        .applyMatrix4(object.matrixWorld)
    const target = point(0)
      .lerp(point(1), x)
      .lerp(point(3).lerp(point(2), x), y)
    for (const [key, { bvh, inverse, object: mesh }] of meshes.entries()) {
      if (mesh === object) continue
      const origin = from.clone().applyMatrix4(inverse)
      const diff = target.clone().applyMatrix4(inverse).sub(origin)
      const length = diff.length()
      const hit = bvh.raycastFirst(
        new T.Ray(origin, diff.normalize()),
        T.DoubleSide,
        0,
        length - 0.002,
      )
      assert(
        !hit,
        object.name +
          ' ' +
          i +
          ' blocked from ' +
          s +
          ' by ' +
          (mesh.name || key) +
          ' at ' +
          hit?.distance,
      )
    }
  }
  const board = scene.getObjectByName('Braking boards')
  assert.equal(board.geometry.attributes.position.count, 24 * 4)
  let index = 0
  for (const ref of [619, 850, 1432, 1795, 1999, 2326, 2560, 2711]) {
    for (const d of [50, 100, 150]) {
      const s = station(ref) - d
      const lower = V().fromBufferAttribute(
        board.geometry.attributes.position,
        index * 4,
      )
      const frame = road(s)
      assert(
        Math.abs(lower.clone().sub(frame.p).dot(frame.f.setY(0).normalize())) <
          0.047,
      )
      assert(lower.y - frame.p.y > 4.3)
      for (const x of [0.2, 0.5, 0.8]) sight(s - 28, board, index, x, 0.5)
      index++
    }
  }
  assert.equal(world.lights.length, 5)
  for (let j = 1; j <= 5; j++) {
    const signal = scene.getObjectByName('Start signal ' + j)
    assert.equal(signal.geometry.attributes.position.count, 16)
    for (let i = 0; i < 4; i++)
      for (const y of [0.27, 0.5, 0.73]) sight(-19, signal, i, 0.5, y)
  }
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
