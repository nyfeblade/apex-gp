import { official } from './marshal-crew.js'
import * as T from 'three'
import { V, mesh, paint, road, length, mod, PI } from './base.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
const surface = (color, roughness = 0.36, metalness = 0.35) =>
  new T.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    side: T.DoubleSide,
  })

// Bake rigid parts into material batches. Moving parts keep their own pivots.
function batch(root) {
  const sets = new Map()
  function add(mat, g, p = V()) {
    const o = new T.Mesh(g, mat)
    o.position.copy(p)
    if (!sets.has(mat)) sets.set(mat, [])
    sets.get(mat).push(o)
    return o
  }
  function box(m, p, w, h, d, r = 0) {
    return add(
      m,
      r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d),
      V(...p),
    )
  }
  function orb(m, p, a, b, c) {
    const o = add(m, new T.SphereGeometry(1, 12, 9), V(...p))
    o.scale.set(a, b, c)
    return o
  }
  function rod(m, a, b, r, r2 = r, n = 10) {
    const p = V(...a),
      q = V(...b),
      o = add(
        m,
        new T.CylinderGeometry(r2, r, p.distanceTo(q), n),
        p.clone().lerp(q, 0.5),
      )
    o.quaternion.setFromUnitVectors(V(0, 1, 0), q.sub(p).normalize())
    return o
  }
  function path(m, pts, r, n = 16) {
    return add(
      m,
      new T.TubeGeometry(
        new T.CatmullRomCurve3(pts.map((p) => V(...p))),
        n,
        r,
        6,
      ),
    )
  }
  function loft(m, rows) {
    const pos = [],
      idx = [],
      cols = rows[0].length
    for (const row of rows)
      for (let i = 0; i < cols; i++) {
        const n = pos.length / 3
        if (n >= cols && i)
          idx.push(n - cols - 1, n - 1, n, n - cols - 1, n, n - cols)
        pos.push(...row[i])
      }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    return add(m, geo)
  }
  function finish(cast = false, cloth = false) {
    const clothParts = []

    for (const [mat, parts] of sets) {
      const pieces = parts.map((o) => {
        o.updateMatrix()
        const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry
        g.deleteAttribute('uv')
        if (cloth && mat.roughness > 0.35 && !g.hasAttribute('color')) {
          const colors = new Float32Array(g.attributes.position.count * 3)
          for (let i = 0; i < colors.length; i += 3)
            mat.color.toArray(colors, i)
          g.setAttribute('color', new T.BufferAttribute(colors, 3))
        }
        return g.applyMatrix4(o.matrix)
      })
      const geometry = mergeGeometries(pieces)
      if (cloth && mat.roughness > 0.35) {
        clothParts.push(geometry)
        continue
      }
      const o = mesh(root, geometry, mat)
      o.receiveShadow = true
      o.castShadow = cast && !mat.isMeshBasicMaterial
    }
    if (clothParts.length)
      mesh(
        root,
        mergeGeometries(clothParts),
        new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.74 }),
      ).receiveShadow = true
  }
  return { add, box, orb, rod, path, loft, finish }
}
function postModel() {
  const stand = new T.Group(),
    frame = batch(stand),
    metal = surface(0x7e8997, 0.33, 0.58),
    black = surface(0x171a20, 0.62, 0.14)
  // Raised box is flush with the wall. Its upper rim and mounting bolts
  // keep the inactive LED panel legible against the catch fencing.
  frame.box(black, [0, 0.064, 0], 0.53, 0.116, 1.1, 0.016)
  for (const z of [-0.5, 0.5])
    frame.rod(metal, [0.248, 0.066, z], [0.248, 1.15, z], 0.026)
  for (const y of [0.58, 1.137])
    frame.rod(metal, [0.248, y, -0.51], [0.248, y, 0.51], 0.023)
  frame.rod(metal, [0.086, 0, -0.576], [0.086, 2.122, -0.576], 0.054)
  frame.box(
    black,
    [0.092, 2.455, -0.576],
    1.156,
    0.786,
    0.131,
    0.039,
  ).rotation.y = 0.853
  frame.box(metal, [0.092, 2.846, -0.576], 1.177, 0.027, 0.206).rotation.y =
    0.853
  frame.finish()
  return stand
}
function panel(bg) {
  const map = paint(320, 212, (c) => {
    c.fillStyle = bg
    c.fillRect(0, 0, 320, 212)
    c.fillStyle = 'rgba(0,0,0,.19)'
    for (let i = 0; i < 320; i += 6) c.fillRect(i, 0, 1, 212)
    for (let j = 0; j < 212; j += 6) c.fillRect(0, j, 320, 1)
  })
  return new T.MeshBasicMaterial({ map, toneMapped: false })
}
export function marshals(scene) {
  const body = official(batch, surface),
    base = postModel(),
    silver = surface(0xcad2d8, 0.35, 0.55)
  const hem = paint(512, 320, (c) => {
    c.fillStyle = '#fafafa'
    c.fillRect(0, 0, 512, 320)
    c.strokeStyle = '#dedede'
    c.lineWidth = 6
    c.strokeRect(3, 3, 506, 314)
    c.setLineDash([3, 2])
    c.lineWidth = 1.25
    c.strokeStyle = '#979797'
    c.strokeRect(5, 5, 502, 310)
    c.beginPath()
    c.moveTo(0, 14)
    c.lineTo(512, 14)
    c.stroke()
  })
  hem.anisotropy = 4
  const linen = [0xffcf09, 0x13e175].map(
    (color) =>
      new T.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.115,
        map: hem,
        roughness: 0.96,
        side: T.DoubleSide,
      }),
  )
  const off = panel('#1e2328'),
    green = panel('#16f598'),
    yellow = panel('#ffca0b')
  const screen = new T.PlaneGeometry(1.044, 0.686),
    shaft = new T.CylinderGeometry(0.0145, 0.0145, 1.36, 10)
  const posts = []
  for (let j = 0; j < 30; j++) {
    const s = (length * j) / 30
    const t = road(s, -12.244, 1.061)
    const root = base.clone()
    root.position.copy(t.p)
    root.rotation.y = t.yaw
    scene.add(root)
    const face = mesh(root, screen, off, V(0.153, 2.455, -0.522))
    face.name = 'Marshal light panel'
    face.rotation.y = 0.853
    const person = new T.Group()
    person.position.set(-0.016, 0.122, 0.145)
    person.rotation.y = 0.34
    root.add(person)
    const upper = body.upper.clone(),
      fore = body.fore.clone(),
      grip = body.grip.clone(),
      staff = new T.Group()
    const legs = body.legs.clone(),
      jacket = body.jacket.clone(),
      head = body.head.clone(),
      spine = new T.Group()
    legs.name = 'Marshal boots and trousers'
    grip.name = 'Marshal grip'
    head.name = 'Marshal headset'
    spine.position.y = 0.92
    jacket.position.y = -0.92
    person.add(legs, spine)
    spine.add(jacket, head, upper)
    upper.position.set(0.172, 0.414, 0.038)
    head.position.set(0, 0.529, 0.04)
    upper.add(fore)
    fore.position.x = 0.31
    fore.add(grip)
    grip.position.x = 0.308
    grip.add(staff)
    const handle = mesh(staff, shaft, silver, V(0.647, 0, 0))
    handle.name = 'Flagstaff'
    handle.rotation.z = PI * 0.5
    const cloth = mesh(
      staff,
      new T.PlaneGeometry(1, 0.63, 24, 16),
      linen[0],
      V(0.32, 0, 0),
    )
    cloth.name = 'Signal flag'
    cloth.geometry.boundingSphere = new T.Sphere(V(0.5, -0.27, 0), 1)
    cloth.geometry.attributes.position.setUsage(T.DynamicDrawUsage)
    cloth.geometry.attributes.normal.setUsage(T.DynamicDrawUsage)
    posts.push({
      s,
      root,
      face,
      person,
      spine,
      head,
      upper,
      fore,
      grip,
      staff,
      cloth,
    })
  }
  // All thirty stations share the same shaders and maps. Include the
  // hidden cloth and both lit panels in the incident warm-up.
  update.prepare = (preview) => {
    preview.add(
      posts[0].staff.clone(),
      new T.Mesh(screen, yellow),
      new T.Mesh(screen, green),
    )
  }
  return update
  function update(r) {
    for (const [
      j,
      { s, root, face, person, spine, head, upper, fore, grip, staff, cloth },
    ] of posts.entries()) {
      const distance = (c) =>
        c ? Math.abs(mod(c.s - s + length / 2, length) - length / 2) : Infinity
      const d = Math.min(distance(r?.player), distance(r?.player2))
      root.visible = d < 300
      if (!root.visible) continue
      const amber = r.flagMask & (1 << j)
      face.material = amber ? yellow : r.green ? green : off
      staff.visible = face.material !== off
      person.visible = staff.visible || d < 142
      if (!person.visible) continue
      const phase = r.elapsed * (6.59 + 0.37 * Math.sin(j * 2.03)) + j * 2.1
      const wave = Math.sin(phase),
        active = staff.visible
      // Hips and feet stay planted as the shoulder follows the flag.
      // Drive every part from race time for instant reverse replay seeks.
      const breathe = Math.sin(r.elapsed * 2.438 + j * 1.61)
      const scan = Math.sin(r.elapsed * 1.093 + j * 2.4)
      spine.rotation.set(
        0.082 + 0.014 * breathe,
        active ? 0.041 * wave : 0.08 * scan,
        active ? -0.049 + 0.036 * wave : -0.033 + 0.016 * breathe,
      )
      head.rotation.set(
        0.031 + 0.04 * scan,
        0.194 + 0.23 * scan,
        0.041 - 0.02 * breathe,
      )
      upper.rotation.set(
        0,
        active ? -0.218 + 0.069 * Math.cos(phase) : -0.68,
        active ? -0.385 + 0.247 * wave : -0.877,
        'YZX',
      )
      fore.rotation.z = active
        ? 0.634 + 0.247 * Math.sin(phase - 0.57)
        : 1.05 + 0.024 * breathe
      grip.rotation.z = active ? 0.125 * Math.sin(phase - 1.03) : 0.051
      if (!active) continue
      cloth.material = amber ? linen[0] : linen[1]
      const g = cloth.geometry,
        pos = g.attributes.position
      // Pin the stitched edge to the pole. Integrate a row of unit
      // tangents so the signal fabric keeps its length at full speed.
      for (let col = 0; col <= 24; col++) {
        const u = col / 24
        let x = u,
          y = -0.004,
          z = 0.009
        pos.setXYZ(col, x, y, z)
        const curl = Math.sin(10 * u - 1.27 * phase)
        const lag = phase - 0.81 * u
        for (let row = 1; row <= 16; row++) {
          const v = row / 16
          const dx = -0.156 * Math.sin(lag - 1.12 * v) - 0.136 + 0.052 * curl
          const dz =
            0.417 * Math.sin(lag - 3.95 * v) +
            0.133 * curl +
            0.081 * Math.sin(20 * u + 3 * v - phase * 1.59)
          x += 0.039 * dx
          z += 0.039 * dz
          y -= 0.039 * Math.sqrt(1 - dx * dx - dz * dz)
          pos.setXYZ(25 * row + col, x, y, z)
        }
      }
      pos.needsUpdate = true
      g.computeVertexNormals()
    }
  }
}
