import { official } from './marshal-crew.js'
import * as T from 'three'
import {
  V,
  mesh,
  paint,
  label,
  road,
  length,
  clamp,
  mod,
  bend,
} from './base.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
const PI = Math.PI,
  sides = [-1, 1]
const surface = (color, roughness = 0.36, metalness = 0.35) =>
  new T.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    side: T.DoubleSide,
  })
const lamp = (color) => new T.MeshBasicMaterial({ color, toneMapped: false })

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
function sign(root, text, p, w, h, yaw) {
  const map = paint(768, 128, (c) => {
    c.fillStyle = '#0c121b'
    c.fillRect(0, 0, 768, 128)
    for (const i of [0, 1, 2]) {
      c.fillStyle = ['#d72711', '#ff5929', '#ffba37'][i]
      c.beginPath()
      const x = 12 + i * 28
      c.moveTo(x, 110)
      c.lineTo(x + 26, 18)
      c.lineTo(x + 47, 18)
      c.lineTo(x + 21, 110)
      c.fill()
    }
    label(c, text, 431, 62, 99, 'white', 'barlow', 608)
  })
  mesh(
    root,
    new T.PlaneGeometry(w, h),
    new T.MeshStandardMaterial({ map, roughness: 0.4 }),
    V(...p),
  ).rotation.y = yaw
}
function safetyCar(scene) {
  const car = new T.Group()
  car.name = 'Safety car'
  scene.add(car)
  const { add, box, orb, rod, path, loft, finish } = batch(car)
  const body = new T.MeshPhysicalMaterial({
      color: 0xb91416,
      roughness: 0.245,
      metalness: 0.33,
      clearcoat: 0.84,
      clearcoatRoughness: 0.13,
      side: T.DoubleSide,
    }),
    black = surface(0x0b0e14, 0.44, 0.2),
    glass = new T.MeshPhysicalMaterial({
      color: 0x0b1724,
      metalness: 0.66,
      roughness: 0.109,
      clearcoat: 0.8,
      clearcoatRoughness: 0.064,
      transparent: true,
      opacity: 0.728,
      depthWrite: false,
      side: T.DoubleSide,
    }),
    chrome = surface(0xc3ccd2, 0.23, 0.76),
    graphite = surface(0x292c33, 0.32, 0.58),
    red = lamp(0xff3020),
    front = lamp(0xecfcff),
    flash = [lamp(0x5e380c), lamp(0x5e380c)]
  // Both mirrored housings share their emitter material. Open ribbons
  // must stay luminous on the two opposite windings.
  front.side = red.side = T.DoubleSide
  const wheelZ = [-1.372, 1.39]
  // Cross-sections of the body, hood, haunches and rear deck.
  const sections = [
    [-2.33, 0.76, 0.531, 0.485],
    [-2.28, 0.874, 0.586, 0.531],
    [-2.13, 0.966, 0.673, 0.581],
    [-1.9, 0.99, 0.751, 0.609],
    [-1.57, 1.026, 0.809, 0.659],
    [-1.29, 1.025, 0.813, 0.69],
    [-1.02, 1.004, 0.79, 0.726],
    [-0.84, 0.974, 0.765, 0.742],
    [-0.56, 0.958, 0.759, 0.747],
    [0.21, 0.944, 0.766, 0.762],
    [0.72, 0.966, 0.791, 0.778],
    [1.05, 1.011, 0.828, 0.787],
    [1.42, 1.044, 0.86, 0.79],
    [1.76, 1.03, 0.859, 0.81],
    [2.08, 0.97, 0.832, 0.808],
    [2.234, 0.896, 0.787, 0.761],
    [2.26, 0.83, 0.748, 0.72],
  ]
  const profile = (z) => {
    const i = Math.max(
        1,
        sections.findIndex((p) => p[0] >= z),
      ),
      a = sections[i - 1],
      b = sections[i]
    return b.map((v, j) =>
      T.MathUtils.lerp(a[j], v, clamp((z - a[0]) / (b[0] - a[0]), 0, 1)),
    )
  }
  const coords = sections.map((x) => x[0])
  for (const z of wheelZ)
    for (let i = 0; i <= 30; i++)
      coords.push(z + 0.386 * Math.cos((PI * i) / 30))
  for (const z of wheelZ) coords.push(z - 0.39, z + 0.39)
  box(black, [0, 0.147, 0], 1.729, 0.069, 4.312, 0.024)
  coords.sort((a, b) => a - b)
  const rings = coords.map(profile)
  // Side crease and rocker return. Door joints and emblems reuse this
  // same section so that they stay flush even at grazing camera angles.
  const line = [
    [0, 0],
    [0.088, 0.007],
    [0.136, 0.005],
    [0.19, -0.003],
    [0.51, -0.014],
    [0.75, -0.042],
    [0.8, -0.044],
    [0.876, -0.025],
    [1, -0.017],
  ]
  function flank(z, h, w, lip = 0.145) {
    const scale = T.MathUtils.smoothstep(h - 0.069 - lip, 0.05, 0.34)
    return line.map(([t, offset]) => [
      w + offset * scale,
      h - 0.069 + (lip - h + 0.069) * t,
      z,
    ])
  }
  function skin(z, y, raise = 0.002) {
    const [, w, h] = profile(z),
      n = flank(z, h, w)
    n.unshift([w * 0.974, h - 0.02, z], [w, h - 0.069, z])
    for (let i = 1; i < n.length; i++) {
      const a = n[i - 1],
        b = n[i]
      if (y >= b[1])
        return [
          T.MathUtils.lerp(
            a[0],
            b[0],
            clamp((a[1] - y) / (a[1] - b[1]), 0, 1),
          ) + raise,
          y,
          z,
        ]
    }
    return [n.at(-1)[0] + raise, y, z]
  }
  const decal = new T.MeshStandardMaterial({
    roughness: 0.34,
    metalness: 0.13,
    alphaTest: 0.35,
    side: T.DoubleSide,
    map: paint(1024, 190, (c) => {
      c.fillStyle = '#13171d'
      c.beginPath()
      c.moveTo(4, 175)
      c.lineTo(55, 14)
      c.lineTo(1020, 14)
      c.lineTo(969, 175)
      c.fill()
      for (let i = 0; i < 3; i++) {
        const x = 18 + i * 38
        c.fillStyle = ['#d92716', '#ff5f25', '#ffbd3f'][i]
        c.beginPath()
        c.moveTo(x, 164)
        c.lineTo(x + 44, 25)
        c.lineTo(x + 71, 25)
        c.lineTo(x + 27, 164)
        c.fill()
      }
      label(c, 'SAFETY CAR', 561, 95, 131, '#f8fbfc', 'barlow', 794)
    }),
  })

  loft(
    body,
    rings.map(([z, w, h, c]) => {
      // Keep the bonnet over the liner as the fenders rise at the axles.
      const dz = Math.min(...wheelZ.map((v) => Math.abs(z - v)))
      const crown = 0.36 + Math.sqrt(Math.max(0, 0.39 ** 2 - dz * dz))
      // Smooth maximum, preserving 20 mm clearance above the wheel lining.
      const flare = 0.5 * (crown - c + Math.hypot(crown - c, 0.047))
      const well =
        T.MathUtils.smoothstep(z, -0.7, -0.31) *
        (1 - T.MathUtils.smoothstep(z, 0.6, 1.04))
      const half = [
        [w, h - 0.069],
        [w * 0.974, h - 0.02],
        [w * 0.903, h],
        [w * 0.848, h + 0.002],
        [w * 0.816, h - 0.003],
        [w * 0.79, 0.88 * h + 0.12 * c - 0.003],
        [w * 0.738, 0.35 * h + 0.65 * (c + flare) + 0.012],
        [w * 0.707, c + flare + 0.014],
        [w * 0.662, c + flare + 0.004],
        [w * 0.622, c + flare - 0.001],
        [w * 0.592, c + flare * 0.46 - 0.003],
        [w * 0.56, c - 0.003],
        [w * 0.36, c + 0.01],
      ]
      for (const pt of half)
        pt[1] -=
          0.234 * well * (1 - T.MathUtils.smoothstep(pt[0], 0.613, 0.797))
      return [
        ...half.map(([x, y]) => [-x, y, z]),
        [0, c + 0.021 - 0.234 * well, z],
        ...half.reverse().map(([x, y]) => [x, y, z]),
      ]
    }),
  )
  for (const s of sides) {
    const pts = (...points) => points.map(([x, y, z]) => [s * x, y, z])
    loft(
      body,
      rings.map(([z, w, h]) => {
        const dz = Math.min(...wheelZ.map((k) => Math.abs(z - k))),
          arch = dz < 0.386 ? Math.sqrt(Math.max(0, 0.386 ** 2 - dz ** 2)) : 0
        const lip = dz <= 0.38601 ? 0.347 + arch : 0.145
        return pts(...flank(z, h, w, lip), [w - 0.107, lip, z])
      }),
    )
    for (const z of wheelZ) {
      const arc = Array.from({ length: 33 }, (_, i) => [
        (profile(z + 0.383 * Math.cos((PI * i) / 32))[1] - 0.004) * s,
        0.346 + 0.383 * Math.sin((PI * i) / 32),
        z + 0.383 * Math.cos((PI * i) / 32),
      ])
      path(black, arc, 0.012, 32)
      // Lip of the rolled wheel arch and a fixed caliper behind the wheel.
      path(
        body,
        arc.map(([x, y, z]) => [x + s * 0.008, y + 0.011, z]),
        0.008,
        32,
      )
      box(body, [s * 0.984, 0.351, z + 0.165], 0.028, 0.163, 0.061, 0.012)
      // Wrap the liner around the upper tyre only. A solid cylinder ran
      // through the road and eclipsed the contact patch on each corner.
      const edge = [[0, 0.146, z + 0.383], ...arc, [0, 0.146, z - 0.383]]
      loft(
        black,
        edge.map(([, y, v]) =>
          pts([0.962, y, v], [0.654, y, v], [0.654, 0.146, v]),
        ),
      )
    }
    // Door seams and the black sill follow the compound side panel.
    const shut = [
      [-0.731, 0.735],
      [-0.702, 0.678],
      [-0.696, 0.609],
      [-0.678, 0.511],
      [-0.646, 0.378],
      [-0.623, 0.28],
      [-0.595, 0.246],
      [-0.491, 0.225],
      [0.026, 0.226],
      [0.412, 0.233],
      [0.574, 0.259],
      [0.658, 0.303],
      [0.718, 0.396],
      [0.746, 0.51],
      [0.774, 0.603],
      [0.784, 0.69],
      [0.808, 0.764],
    ]
    path(black, pts(...shut.map(([z, y]) => skin(z, y, 0.0016))), 0.0034, 44)
    loft(
      black,
      [
        [-0.997, 0.993, 0.22],
        [-0.896, 1.01, 0.192],
        [-0.729, 0.987, 0.2],
        [0.431, 0.984, 0.213],
        [0.727, 0.997, 0.245],
        [0.909, 1.019, 0.313],
        [0.988, 1.021, 0.347],
      ].map(([z, x, y]) =>
        pts(
          [0.89, 0.114, z],
          [x, 0.114, z],
          [x, 0.137, z],
          [x - 0.035, 0.164, z],
          [x - 0.058, y, z],
          [0.869, 0.185, z],
        ),
      ),
    )
    path(
      body,
      pts(
        [0.986, 0.142, -0.961],
        [0.99, 0.139, -0.766],
        [0.979, 0.141, 0.182],
        [0.997, 0.142, 0.716],
        [1.008, 0.167, 0.946],
      ),
      0.0065,
      12,
    )
    // Pressed opening behind each front fender. The vanes sit behind
    // the red upper lip of the recess.
    loft(
      black,
      [
        [0.632, -0.974, -0.753],
        [0.555, -0.966, -0.752],
        [0.406, -0.939, -0.743],
        [0.302, -0.906, -0.737],
      ].map(([y, a, b]) =>
        pts(skin(a, y, 0.004), skin(a + 0.023, y, 0.009), skin(b, y, 0.004)),
      ),
    )
    for (let i = 0; i < 3; i++) {
      const z = -0.93 + 0.062 * i
      loft(
        chrome,
        [0.329, 0.472, 0.569, 0.613].map((y) => {
          const v = z + 0.19 * (0.61 - y)
          return pts(
            skin(v - 0.021, y, 0.008),
            skin(v - 0.01, y, 0.021),
            skin(v + 0.014, y, 0.015),
          )
        }),
      )
    }
    path(
      graphite,
      pts(
        ...Array.from({ length: 19 }, (_, i) => {
          const z = -0.927 - i * 0.07,
            [, w, , c] = profile(z)
          return [0.549 * w, c - 0.001, z]
        }),
      ),
      0.0025,
      28,
    )
    path(
      graphite,
      pts(
        ...Array.from({ length: 12 }, (_, i) => {
          const z = 1.715 + i * 0.045,
            [, w, h] = profile(z)
          return [0.847 * w, h + 0.002, z]
        }),
      ),
      0.003,
      14,
    )
    const handle = skin(0.54, 0.673, 0.001)
    box(
      black,
      [s * handle[0], 0.673, 0.54],
      0.018,
      0.036,
      0.195,
      0.009,
    ).rotation.y = s * 0.035
    box(
      chrome,
      [s * (handle[0] + 0.009), 0.677, 0.54],
      0.018,
      0.019,
      0.173,
      0.008,
    ).rotation.y = s * 0.035
    const badge = new T.PlaneGeometry(1, 1, 32, 12),
      pos = badge.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const [x, y, z] = skin(
        0.04 - s * pos.getX(i) * 1.249,
        0.48 + pos.getY(i) * 0.223,
        0.0025,
      )
      pos.setXYZ(i, s * x, y, z)
    }
    badge.computeVertexNormals()
    mesh(car, badge, decal).receiveShadow = true
    rod(
      black,
      [0.827 * s, 0.765, -0.464],
      [s * 1.002, 0.872, -0.39],
      0.035,
      0.024,
    )
    orb(black, [s * 1.049, 0.884, -0.382], 0.137, 0.061, 0.098)
    orb(body, [s * 1.049, 0.901, -0.395], 0.135, 0.054, 0.096)
    orb(chrome, [s * 1.048, 0.878, -0.316], 0.109, 0.037, 0.024)
    for (let j = 0; j < 6; j++) {
      const z = -1.681 + j * 0.068
      const height = profile(z)[3] + 0.019
      for (const [mat, dy, depth] of [
        [black, 0, 0.053],
        [graphite, 0.006, 0.011],
      ]) {
        const slat = box(
          mat,
          [s * (0.347 - 0.004 * j), height + dy, z + dy * 2],
          0.219,
          0.013,
          depth,
          0.005,
        )
        slat.rotation.set(-0.139, s * 0.016, -s * 0.056)
      }
    }
  }
  // Windscreen, side glazing and roof rails.
  const canopy = [
    [-0.947, 0.836, 0.738, 0.807, 0.732],
    [-0.73, 0.852, 0.886, 0.744, 0.745],
    [-0.31, 0.85, 1.116, 0.691, 0.751],
    [-0.04, 0.848, 1.218, 0.657, 0.756],
    [0.15, 0.854, 1.254, 0.651, 0.756],
    [0.494, 0.856, 1.267, 0.656, 0.764],
    [0.799, 0.858, 1.23, 0.65, 0.775],
    [1.071, 0.863, 1.124, 0.677, 0.792],
    [1.525, 0.856, 0.875, 0.71, 0.805],
    [1.69, 0.834, 0.798, 0.75, 0.793],
  ]
  const windows = canopy.map(([z, w, h, a, l]) => [
    [-w, l, z],
    [-a, h - 0.027, z],
    [-a * 0.86, h, z],
    [-a * 0.55, h + 0.02, z],
    [-a * 0.28, h + 0.029, z],
    [0, h + 0.033, z],
    [a * 0.28, h + 0.029, z],
    [a * 0.55, h + 0.02, z],
    [a * 0.86, h, z],
    [a, h - 0.027, z],
    [w, l, z],
  ])
  // Laminate on separate panels. Normals break at the pillars rather than
  // averaging the reflections of the windscreen through the side glass.
  const windshield = windows.slice(0, 4).map((row) => row.slice(1, -1))
  const hatch = windows.slice(6).map((row) => row.slice(1, -1))
  loft(glass, windshield)
  loft(glass, hatch)
  for (const end of [windshield[0], windshield.at(-1), hatch[0], hatch.at(-1)])
    path(black, end, 0.014, 11)
  for (const s of sides) {
    const at = (row) => (s < 0 ? row.slice(0, 2) : row.slice(-2))
    loft(glass, windows.slice(0, 7).map(at))
    loft(body, windows.slice(6).map(at))
    loft(
      black,
      canopy.slice(0, 7).map(([z, w, h, a, l]) => {
        const y = h - 0.027,
          f = clamp(0.036 / Math.max(0.036, y - l), 0, 1)
        return [
          [s * (a - 0.022), y + 0.011, z],
          [s * (a + 0.013), y, z],
          [
            s * (T.MathUtils.lerp(a, w, f) + 0.005),
            T.MathUtils.lerp(y, l, f),
            z,
          ],
        ]
      }),
    )
    path(
      black,
      windows.slice(0, 7).map((row) => row[s < 0 ? 0 : 10]),
      0.025,
      16,
    )
  }
  // The cockpit is sealed from the painted deck with the black dash,
  // door cappings and parcel shelf, just inside the rubber window seals.
  loft(black, [
    windshield[3],
    windshield[3].map((p, i) =>
      p.map(
        (v, j) =>
          T.MathUtils.lerp(v, windshield[2][i][j], 0.21) -
          (j === 1 ? 0.003 : 0),
      ),
    ),
  ])
  const felt = surface(0x0c1016, 0.98, 0)
  loft(
    felt,
    canopy.map(([z, w, h, a, l]) => {
      const y =
        profile(z)[3] +
        0.037 -
        0.162 *
          T.MathUtils.smoothstep(z, -0.7, -0.31) *
          (1 - T.MathUtils.smoothstep(z, 0.6, 1.04))
      return [
        [-w, l + 0.026, z],
        [-0.679, y + 0.004, z],
        [0, y, z],
        [0.679, y + 0.004, z],
        [w, l + 0.026, z],
      ]
    }),
  )
  box(felt, [0, 0.815, -0.577], 1.44, 0.067, 0.295, 0.032)
  box(graphite, [0, 0.816, -0.417], 1.371, 0.029, 0.053, 0.014)
  box(black, [-0.371, 0.853, -0.504], 0.432, 0.104, 0.182, 0.052)
  rod(black, [0, 1.235, 0.011], [0, 1.143, -0.128], 0.014)
  box(black, [0, 1.143, -0.117], 0.224, 0.064, 0.052, 0.019)
  box(felt, [0, 0.68, 0.135], 0.307, 0.258, 1.341, 0.052)
  box(felt, [0, 0.699, 0.738], 1.31, 0.239, 0.175, 0.038)
  // Split visor band, sculpted full-face helmets, shoulder harnesses and
  // high seat bolsters read through both front and side windows.
  for (const s of sides) {
    const x = s * 0.359,
      seat = s < 0 ? 0.166 : 0.268
    box(
      black,
      [x, 0.934, seat + 0.181],
      0.367,
      0.411,
      0.126,
      0.056,
    ).rotation.x = 0.18
    for (const side of sides) {
      box(
        graphite,
        [x + side * 0.135, 1.033, seat + 0.111],
        0.069,
        0.223,
        0.145,
        0.034,
      ).rotation.x = 0.143
      rod(
        black,
        [x + 0.136 * side, 0.866, seat - 0.018],
        [x + 0.224 * side, 0.782, seat - 0.128],
        0.085,
        0.072,
      )
      rod(
        body,
        [x + 0.116 * side, 0.914, seat - 0.091],
        [x + 0.089 * side, 0.773, seat - 0.145],
        0.024,
        0.021,
        8,
      )
    }
    if (s > 0)
      for (const side of sides) {
        rod(
          black,
          [x + 0.223 * side, 0.782, seat - 0.129],
          [x + 0.112 * side, 0.716, seat - 0.321],
          0.071,
          0.046,
          9,
        )
        orb(
          graphite,
          [x + 0.224 * side, 0.782, seat - 0.126],
          0.072,
          0.073,
          0.073,
        )
      }
    box(graphite, [x, 0.774, seat - 0.005], 0.344, 0.295, 0.214, 0.083)
    const shell = (levels, n = 18, span = PI) =>
      levels.map(([dy, rx, rz, offset = 0]) =>
        Array.from({ length: n + 1 }, (_, i) => {
          const a = ((2 * i) / n - 1) * span
          return [
            x + rx * Math.sin(a),
            (s < 0 ? 1.019 : 1.049) + dy,
            seat + offset - rz * Math.cos(a),
          ]
        }),
      )
    loft(
      s < 0 ? chrome : graphite,
      shell([
        [-0.132, 0.089, 0.112, -0.03],
        [-0.12, 0.116, 0.146, -0.019],
        [-0.068, 0.124, 0.15, -0.015],
        [0.018, 0.127, 0.152],
        [0.07, 0.12, 0.139],
        [0.104, 0.086, 0.111],
        [0.128, 0.045, 0.062],
        [0.136, 0, 0],
      ]),
    )
    loft(
      black,
      shell(
        [
          [-0.06, 0.13, 0.157, -0.016],
          [-0.042, 0.132, 0.159, -0.017],
          [0.014, 0.134, 0.16, -0.01],
          [0.027, 0.131, 0.158, -0.006],
        ],
        14,
        1.54,
      ),
    )
    loft(
      graphite,
      shell(
        [
          [-0.09, 0.115, 0.161, -0.019],
          [-0.081, 0.12, 0.162, -0.018],
        ],
        10,
        0.79,
      ),
    )
    loft(
      body,
      shell(
        [
          [0.024, 0.132, 0.159, -0.006],
          [0.042, 0.13, 0.157, -0.003],
        ],
        14,
        1.75,
      ),
    )
    for (const side of sides)
      rod(
        graphite,
        [x + 0.123 * side, s < 0 ? 1.01 : 1.039, seat],
        [x + 0.139 * side, s < 0 ? 1.01 : 1.039, seat],
        0.029,
        0.026,
      )
    // Tubular roll hoop and rear X brace behind both bucket seats.
    rod(graphite, [0.665 * s, 0.774, 0.55], [0.564 * s, 1.205, 0.573], 0.022)
    rod(graphite, [0.56 * s, 1.187, 0.586], [-0.56 * s, 0.806, 1.131], 0.019)
    rod(black, [s * 0.682, 0.781, 1.148], [s * 0.528, 1.209, 0.58], 0.021)
  }
  rod(graphite, [-0.578, 1.205, 0.573], [0.578, 1.205, 0.573], 0.023)
  const steering = new T.TorusGeometry(0.143, 0.017, 6, 26)
  add(black, steering, V(-0.359, 0.814, -0.31)).rotation.x = -0.4
  for (const s of sides) {
    rod(
      graphite,
      [-0.359 + s * 0.204, 0.782, 0.11],
      [-0.359 + s * 0.124, 0.849, -0.272],
      0.06,
      0.04,
    )
    orb(black, [-0.359 + s * 0.126, 0.86, -0.278], 0.046, 0.064, 0.052)
  }
  // Fine heater wires run across the inside surface of the tailgate.
  for (let j = 1; j < 6; j++) {
    const f = j * 0.333,
      i = Math.floor(f)
    path(
      graphite,
      hatch[i].map((p, k) =>
        p.map(
          (v, d) =>
            T.MathUtils.lerp(v, hatch[i + 1][k][d], f - i) -
            (d === 1 ? 0.007 : 0),
        ),
      ),
      0.0016,
      8,
    )
  }
  loft(
    body,
    canopy.slice(3, 7).map(([z, w, h, a]) => [
      [-a, h - 0.01, z],
      [-a * 0.87, h + 0.01, z],
      [-a * 0.55, h + 0.03, z],
      [0, h + 0.043, z],
      [a * 0.55, h + 0.03, z],
      [a * 0.87, h + 0.01, z],
      [a, h - 0.01, z],
    ]),
  )
  for (const s of sides) {
    path(
      body,
      canopy.slice(0, -1).map(([z, w, h, a]) => [a * s, h - 0.017, z]),
      0.032,
      28,
    )
    path(
      black,
      canopy.map(([z, w, h, a, l]) => [s * w, l + 0.016, z]),
      0.018,
    )
    rod(black, [0.86 * s, 0.77, 0.483], [0.655 * s, 1.242, 0.455], 0.026)
    loft(body, [
      [
        [0.875 * s, 0.778, 0.758],
        [0.654 * s, 1.227, 0.762],
      ],
      [
        [0.93 * s, 0.783, 1.225],
        [0.686 * s, 1.138, 1.079],
      ],
      [
        [0.872 * s, 0.785, 1.75],
        [0.731 * s, 0.828, 1.647],
      ],
    ])
  }
  // Two resting blades with pivot arms follow the base of the windscreen.
  for (const side of sides) {
    path(
      black,
      [
        [side * 0.68, 0.795, -0.884],
        [side * 0.41, 0.817, -0.884],
        [side * 0.24, 0.839, -0.859],
      ],
      0.009,
    )
    path(
      graphite,
      [
        [side * 0.68, 0.819, -0.852],
        [side * 0.45, 0.847, -0.836],
        [side * 0.17, 0.857, -0.839],
        [side * 0.033, 0.859, -0.843],
      ],
      0.008,
    )
    orb(black, [side * 0.66, 0.797, -0.876], 0.026, 0.019, 0.021)
  }
  // Front air dam, side intake slats and twin LED daytime running lamps.
  box(body, [0, 0.309, -2.248], 1.795, 0.432, 0.183, 0.081)
  // Continuous wraparound carbon splitter, tucked into the wheel arches.
  loft(
    graphite,
    [
      [-2.404, 0.534],
      [-2.391, 0.718],
      [-2.36, 0.833],
      [-2.26, 0.944],
      [-2.15, 0.967],
      [-1.935, 0.974],
      [-1.786, 0.953],
    ].map(([z, w]) => [
      [-w, 0.158, z],
      [-w, 0.108, z],
      [w, 0.108, z],
      [w, 0.158, z],
      [-w, 0.158, z],
    ]),
  )
  box(black, [0, 0.134, -2.397], 1.068, 0.048, 0.017, 0.008)
  for (const s of sides) {
    path(
      black,
      [
        [s * 0.748, 0.222, 2.29],
        [s * 0.916, 0.194, 2.201],
        [s * 0.955, 0.174, 2.091],
        [s * 0.986, 0.165, 1.862],
      ],
      0.026,
    )
  }
  // Mouth of the cooling pack. The stepped rim and the solid backing
  // give the grille depth behind the cut edges of the painted bumper.
  const mouth = [
    [0.168, 0.547],
    [0.19, 0.577],
    [0.227, 0.58],
    [0.424, 0.542],
    [0.473, 0.508],
    [0.48, 0.469],
  ]
  loft(
    black,
    mouth.map(([y, w]) => [
      [-w - 0.021, y, -2.329],
      [-w, y, -2.369],
      [-w + 0.034, y, -2.355],
      [w - 0.034, y, -2.355],
      [w, y, -2.369],
      [w + 0.021, y, -2.329],
    ]),
  )
  for (let k = -11; k <= 11; k++) {
    const h = 0.277 - 0.047 * (Math.abs(k) / 11) ** 3
    box(graphite, [k * 0.043, 0.315, -2.364], 0.009, h, 0.012)
  }
  for (let k = 0; k < 5; k++)
    box(graphite, [0, 0.202 + k * 0.061, -2.37], 1.077 - 0.017 * k, 0.01, 0.016)
  box(black, [0, 0.323, -2.373], 0.667, 0.116, 0.027, 0.009)
  sign(car, 'SAFETY CAR', [0, 0.323, -2.389], 0.659, 0.11, PI)
  for (const s of sides) {
    const ms = (rows) => rows.map(([x, y, z]) => [s * x, y, z])
    // Side intakes and their swept fins carry the splitter into the arch.
    const vent = [
      [0.181, 0.626, 0.848],
      [0.212, 0.606, 0.872],
      [0.407, 0.642, 0.855],
      [0.441, 0.683, 0.831],
    ]
    loft(
      black,
      vent.map(([y, a, b]) =>
        ms([
          [a - 0.012, y, -2.341],
          [a, y, -2.371],
          [a + 0.023, y, -2.351],
          [b - 0.026, y, -2.351],
          [b, y, -2.354],
          [b + 0.024, y, -2.25],
        ]),
      ),
    )
    for (const [y, r] of [
      [0.236, 0.024],
      [0.313, 0.013],
      [0.388, 0.005],
    ]) {
      loft(
        graphite,
        [
          [0.628, y, -2.368],
          [0.838, y + 0.006, -2.365],
          [0.905, y + 0.016, -2.272],
          [0.96, y + 0.033, -2.133],
          [0.95, y + 0.044, -2.024],
        ].map(([x, h, z]) =>
          ms([
            [x - 0.015, h + 0.014, z + 0.017],
            [x + r, h + 0.004, z - 0.019],
            [x + r, h - 0.003, z - 0.019],
            [x - 0.026, h - 0.008, z + 0.015],
          ]),
        ),
      )
    }
    // Wrap-around projector pockets with LED brows. Both perimeter ends
    // taper back into the bonnet, leaving no exposed tube cross-sections.
    const optics = [
      [0.44, 0.518, -2.329, 0.003, 0.05],
      [0.479, 0.53, -2.349, 0.043, 0.051],
      [0.61, 0.541, -2.342, 0.051, 0.1],
      [0.763, 0.561, -2.316, 0.054, 0.3],
      [0.832, 0.581, -2.274, 0.049, 0.59],
      [0.89, 0.619, -2.208, 0.043, 0.85],
      [0.93, 0.657, -2.124, 0.025, 0.97],
      [0.935, 0.681, -2.08, 0.002, 0.982],
    ]
    function lens([x, y, z, h, tilt], dy, depth) {
      return [
        s * (x + tilt * depth),
        y + dy * h,
        z - depth * Math.sqrt(1 - tilt * tilt),
      ]
    }
    loft(
      black,
      optics.map((p) => [
        lens(p, -1, -0.046),
        lens(p, -1, 0.014),
        lens(p, -0.8, 0.027),
        lens(p, 0.74, 0.031),
        lens(p, 1, 0.013),
        lens(p, 0.25, -0.047),
      ]),
    )
    for (const h of [-0.63, 0.63])
      loft(
        front,
        optics.map((p) => [
          lens(p, h - 0.116, 0.034),
          lens(p, h + 0.116, 0.034),
        ]),
      )
    for (let j = 0; j < 3; j++) {
      const x = s * (0.537 + j * 0.076),
        y = 0.533 + j * 0.008,
        z = -2.374 + j * 0.008
      rod(graphite, [x, y, z + 0.015], [x, y, z - 0.009], 0.026, 0.024, 12)
      rod(chrome, [x, y, z - 0.01], [x, y, z - 0.012], 0.019, 0.016, 12)
      rod(front, [x, y, z - 0.012], [x, y, z - 0.014], 0.012, 0.011, 10)
    }
  }
  // Low sculpted rear valance, pressure extraction vents and a recessed
  // backing for the race control plate.
  box(body, [0, 0.514, 2.152], 1.87, 0.538, 0.235, 0.098)
  loft(
    black,
    [
      [-0.82, 1.971, 0.162, 0.241],
      [-0.893, 2.162, 0.135, 0.303],
      [-0.857, 2.266, 0.129, 0.37],
      [-0.771, 2.28, 0.129, 0.36],
      [-0.502, 2.301, 0.124, 0.331],
      [-0.446, 2.31, 0.121, 0.341],
      [0, 2.314, 0.11, 0.352],
      [0.446, 2.31, 0.121, 0.341],
      [0.502, 2.301, 0.124, 0.331],
      [0.771, 2.28, 0.129, 0.36],
      [0.857, 2.266, 0.129, 0.37],
      [0.893, 2.162, 0.135, 0.303],
      [0.82, 1.971, 0.162, 0.241],
    ].map(([x, z, b, h]) => [
      [x, b, z - 0.27],
      [x, b, z + 0.024],
      [x, b + 0.04, z + 0.02],
      [x, h - 0.032, z],
      [x, h, z - 0.035],
      [x, h + 0.043, z - 0.115],
    ]),
  )
  for (let j = -3; j <= 3; j++) {
    const x = j * 0.127
    loft(
      graphite,
      [
        [2.054, 0.132, 0.21],
        [2.293, 0.083, 0.306],
        [2.377, 0.086, 0.238],
        [2.404, 0.147, 0.21],
      ].map(([z, b, h]) => [
        [x - 0.009, h, z],
        [x - 0.009, b, z],
        [x + 0.009, b, z],
        [x + 0.009, h, z],
      ]),
    )
  }
  box(graphite, [0, 0.484, 2.27], 0.884, 0.17, 0.027, 0.013)
  sign(car, 'SAFETY CAR', [0, 0.484, 2.286], 0.83, 0.138, 0)
  for (let i = 0; i < 3; i++)
    box(graphite, [0, 0.281 + i * 0.021, 2.318], 0.71, 0.007, 0.012)
  box(red, [0, 0.791, 2.23], 0.46, 0.014, 0.026, 0.004)
  const tail = [
    [0.0, 0.657, 2.295, 0.048],
    [0.45, 0.657, 2.293, 0.047],
    [0.736, 0.666, 2.289, 0.057],
    [0.846, 0.68, 2.27, 0.06],
    [0.905, 0.686, 2.242, 0.059],
    [0.944, 0.691, 2.193, 0.049],
    [0.973, 0.707, 2.113, 0.036],
    [0.998, 0.732, 2.032, 0.017],
    [1.003, 0.746, 1.978, 0.001],
  ]
  for (const s of sides) {
    function blade([x, y, z, h], v, d) {
      const f = T.MathUtils.smoothstep(x, 0.822, 0.969)
      return [s * (x + f * d), y + v * h, z + (1 - f) * d]
    }
    loft(
      black,
      tail.map((p) => [
        blade(p, -1, -0.068),
        blade(p, -1, 0.01),
        blade(p, -0.84, 0.022),
        blade(p, 0.8, 0.024),
        blade(p, 1, 0.009),
        blade(p, 1, -0.1),
      ]),
    )
    loft(
      red,
      tail.map((p) => [blade(p, 0.246, 0.025), blade(p, 0.524, 0.025)]),
    )
    for (let i = 0; i < 12; i++) {
      const x = 0.49 + i * 0.031
      box(
        red,
        [s * x, 0.641 + i * 0.0014, 2.32 - 0.032 * (i / 11) ** 3],
        0.022,
        0.024,
        0.01,
      ).rotation.z = -s * 0.24
    }
    const vent = [
      [0.379, 0.666, 0.876],
      [0.406, 0.624, 0.894],
      [0.529, 0.703, 0.885],
      [0.55, 0.758, 0.851],
    ]
    loft(
      black,
      vent.map(([y, a, b]) => [
        [s * (a - 0.01), y, 2.253],
        [s * a, y, 2.291],
        [s * (b - 0.065), y, 2.284],
        [s * b, y, 2.243],
        [s * (b + 0.042), y, 2.158],
      ]),
    )
    for (let i = 0; i < 4; i++)
      box(
        i === 2 ? red : graphite,
        [s * (0.741 + i * 0.01), 0.413 + i * 0.028, 2.29],
        0.189 - i * 0.014,
        0.009,
        0.015,
      ).rotation.y = s * 0.107
    // Rolled exhaust ends with a real return and a dark, recessed bore.
    for (const x of [0.607, 0.772]) {
      const z = 2.37 - (x - 0.607) * 0.19
      const pipe = (mat, profile) => {
        const g = new T.LatheGeometry(
          profile.map(([r, t]) => new T.Vector2(r, t)),
          22,
        )
        add(mat, g.rotateX(PI / 2), V(x * s, 0.242, z))
      }
      pipe(chrome, [
        [0.075, -0.125],
        [0.075, -0.008],
        [0.071, 0],
        [0.064, 0],
        [0.061, -0.007],
      ])
      pipe(graphite, [
        [0.061, -0.007],
        [0.062, -0.036],
      ])
      pipe(black, [
        [0.062, -0.036],
        [0, -0.043],
      ])
    }
    loft(
      black,
      [
        [1.79, 0.989, 0.18],
        [1.92, 0.978, 0.172],
        [2.101, 0.948, 0.191],
        [2.19, 0.926, 0.222],
        [2.256, 0.88, 0.294],
      ].map(([z, x, h]) => [
        [s * (x - 0.093), 0.111, z],
        [s * (x + 0.008), 0.112, z],
        [s * (x + 0.007), 0.151, z],
        [s * x, h, z],
        [s * (x - 0.04), h + 0.017, z],
      ]),
    )
    box(
      flash[s === 1 ? 1 : 0],
      [s * 0.43, 0.316, 2.332],
      0.107,
      0.037,
      0.024,
      0.007,
    )
    // Wing mount feet, slotted carbon uprights and wing end caps.
    box(graphite, [s * 0.496, 0.823, 2.058], 0.093, 0.028, 0.18, 0.011)
    loft(
      black,
      [
        [0.817, 2.054, 0.081],
        [0.86, 2.073, 0.066],
        [0.955, 2.116, 0.054],
        [0.988, 2.145, 0.072],
      ].map(([y, z, d]) => [
        [s * 0.481, y, z - d],
        [s * 0.508, y, z - d],
        [s * 0.508, y, z + d],
        [s * 0.481, y, z + d],
        [s * 0.481, y, z - d],
      ]),
    )
    for (const z of [2.012, 2.11])
      rod(chrome, [0.484 * s, 0.834, z], [0.484 * s, 0.841, z], 0.008, 0.008, 6)
    loft(
      black,
      [
        [2.031, 0.986, 1.04],
        [2.067, 0.956, 1.064],
        [2.265, 0.945, 1.053],
        [2.316, 0.975, 1.036],
      ].map(([z, b, h]) => [
        [s * 0.914, b, z],
        [s * 0.932, b, z],
        [s * 0.932, h, z],
        [s * 0.914, h, z],
        [s * 0.914, b, z],
      ]),
    )
  }
  // A true cambered section across the plane, thicker near the supports.
  loft(
    graphite,
    [-0.921, -0.78, -0.5, 0, 0.5, 0.78, 0.921].map((x) => {
      const y = 0.992 + 0.017 * x * x,
        z = 2.107 + 0.042 * x * x
      return [
        [x, y, z - 0.104],
        [x, y + 0.018, z - 0.093],
        [x, y + 0.024, z - 0.036],
        [x, y + 0.022, z + 0.061],
        [x, y + 0.032, z + 0.153],
        [x, y + 0.022, z + 0.153],
        [x, y - 0.014, z + 0.026],
        [x, y - 0.015, z - 0.031],
        [x, y, z - 0.104],
      ]
    }),
  )
  // A sealed, low-profile double row of warning lights on mounting feet.
  for (const s of sides) {
    box(black, [0.382 * s, 1.303, 0.216], 0.135, 0.103, 0.211, 0.018)
    const light = flash[s === 1 ? 1 : 0]
    box(graphite, [s * 0.306, 1.391, 0.22], 0.552, 0.094, 0.198, 0.024)
    for (let j = 0; j < 8; j++) {
      const x = s * (0.074 + j * 0.066)
      for (const dy of [-0.017, 0.017])
        box(light, [x, 1.391 + dy, 0.22], 0.058, 0.028, 0.216)
    }
    box(light, [s * 0.578, 1.391, 0.22], 0.017, 0.059, 0.163, 0.008)
    box(graphite, [s * 0.374, 1.311, 0.22], 0.167, 0.018, 0.236, 0.009)
    for (const z of [0.151, 0.278])
      rod(black, [s * 0.44, 1.287, z], [s * 0.44, 1.351, z], 0.014, 0.012, 7)
  }
  box(black, [0, 1.342, 0.22], 1.185, 0.028, 0.245, 0.013)
  box(black, [0, 1.44, 0.22], 1.185, 0.025, 0.24, 0.012)
  box(graphite, [0, 1.391, 0.22], 0.075, 0.078, 0.219, 0.011)
  rod(black, [0, 1.275, 0.638], [0, 1.531, 0.716], 0.011, 0.003)
  // The section turns about local X. A shared angular texture carries the
  // radial sidewall markings and directional tread round the shoulder.
  const wheel = new T.Group(),
    rim = batch(wheel)
  const rubber = paint(1536, 256, (c, w, h) => {
    c.fillStyle = '#191a20'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#2a2b30'
    c.fillRect(0, 66, w, 188)
    for (const y of [6, 9, 54, 58, 62, 101, 138, 177, 214]) {
      c.fillStyle = '#08080d'
      c.fillRect(0, y, w, y > 64 ? 7 : 1)
      c.fillStyle = '#414245'
      c.fillRect(0, y - 1, w, 1)
    }
    for (let x = -24; x < w; x += 24) {
      c.beginPath()
      for (const side of [-1, 1]) {
        c.moveTo(x, 160 + side * 98)
        c.lineTo(x + 6, 160 + side * 62)
        c.lineTo(x + 15, 160 + side * 48)
      }
      c.strokeStyle = '#12141b'
      c.lineWidth = 3.4
      c.stroke()
    }
    for (let x = 192; x < w; x += 768) {
      label(c, 'A P E X', x, 31, 38, '#89898a', 'barlow')
      label(c, '295 / 30  ZR 21', x + 381, 31, 26, '#696a6f', 'tall')
      label(c, 'R  •  01', x + 192, 31, 23, '#46474e', 'tall')
      c.fillStyle = '#a67836'
      c.fillRect(x + 271, 24, 7, 7)
    }
    // Fixed local noise keeps the mould finish independent of race RNG.
    const pixels = c.getImageData(0, 0, w, h)
    let seed = 147
    for (let i = 0; i < pixels.data.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const grain = (seed >>> 27) * 0.47 - 7
      for (let k = 0; k < 3; k++) pixels.data[i + k] += grain
    }
    c.putImageData(pixels, 0, 0)
  })
  rubber.wrapS = T.RepeatWrapping
  const revolve = (rows, n = 44) =>
    new T.LatheGeometry(
      rows.map(([r, x]) => new T.Vector2(r, x)),
      n,
    ).rotateZ(-PI / 2)
  const casing = [
    [0.243, -0.136, 254],
    [0.317, -0.145, 254],
    [0.341, -0.129, 247],
    [0.348, -0.106, 230],
    [0.349, -0.075, 210],
    [0.349, 0.075, 110],
    [0.348, 0.107, 86],
    [0.345, 0.121, 75],
    [0.339, 0.134, 67],
    [0.3311, 0.1429, 66],
    [0.331, 0.143, 1],
    [0.32, 0.149, 11],
    [0.291, 0.153, 41],
    [0.277, 0.151, 54],
    [0.269, 0.148, 61],
    [0.248, 0.14, 65],
  ]
  // Lay out the entire contact patch continuously; sidewall row zero
  // starts just below the shoulder bead and closes at the rim flange.
  const tyre = revolve(casing, 52),
    uv = tyre.attributes.uv
  for (let i = 0; i < uv.count; i++) {
    const j = i % casing.length
    uv.setXY(i, 1 - uv.getX(i), 1 - casing[j][2] / 256)
  }
  mesh(
    wheel,
    tyre,
    new T.MeshStandardMaterial({ map: rubber, roughness: 0.78 }),
  ).receiveShadow = true
  // Recessed barrel, polished rim lip, drilled rotor and central locknut.
  rim.add(
    graphite,
    revolve([
      [0.26, -0.125],
      [0.266, 0.137],
      [0.265, 0.15],
      [0.259, 0.156],
      [0.243, 0.156],
      [0.233, 0.146],
      [0.233, -0.1],
      [0, -0.1],
    ]),
  )
  rim.add(
    chrome,
    revolve([
      [0.261, 0.154],
      [0.258, 0.158],
      [0.254, 0.157],
    ]),
  )
  rim.add(
    graphite,
    revolve(
      [
        [0.199, 0.098],
        [0.197, 0.103],
        [0.087, 0.103],
        [0.077, 0.114],
        [0.063, 0.112],
        [0, 0.112],
      ],
      36,
    ),
  )
  rim.add(
    chrome,
    revolve(
      [
        [0.198, 0.099],
        [0.197, 0.105],
        [0.19, 0.105],
        [0.119, 0.105],
        [0.118, 0.101],
      ],
      36,
    ),
  )
  const point = (d, a, x) => [x, d * Math.sin(a), d * Math.cos(a)]
  for (let j = 0; j < 28; j++) {
    const a = (j * 2 * PI) / 28
    for (const radius of [0.142, 0.178])
      rim.add(
        graphite,
        new T.CircleGeometry(0.0065, 6),
        V(...point(radius, a + radius * 1.51, 0.1055)),
      ).rotation.y = PI / 2
  }
  // A split, swept Y spoke with an inset dark recess and milled outer
  // faces, set clear of the fixed caliper and the drilled brake disc.
  for (let j = 0; j < 5; j++) {
    const a = (j * 2 * PI) / 5
    for (const branch of sides) {
      const spoke = [
        [0.05, 0.176, 0.013, 0.013],
        [0.103, 0.166, 0.068, 0.012],
        [0.169, 0.159, 0.202, 0.0105],
        [0.241, 0.155, 0.312, 0.009],
      ]
      const cross = spoke.map(([r, x, f, w]) => {
        const angle = a + f * branch - 0.19 * r
        return [
          [-w, x - 0.024],
          [-w, x - 0.004],
          [-w * 0.64, x],
          [w * 0.64, x],
          [w, x - 0.004],
          [w, x - 0.024],
        ].map(([u, t]) => point(r, angle + u / r, t))
      })
      rim.loft(graphite, cross)
      rim.loft(
        chrome,
        cross.map((row) =>
          row.slice(2, 4).map(([x, y, z]) => [x + 0.0006, y, z]),
        ),
      )
    }
    rim.rod(
      chrome,
      point(0.043, a, 0.178),
      point(0.043, a, 0.188),
      0.009,
      0.008,
      6,
    )
  }
  rim.add(
    graphite,
    revolve(
      [
        [0.071, 0.107],
        [0.066, 0.173],
        [0.058, 0.181],
        [0.03, 0.181],
        [0.022, 0.191],
        [0, 0.191],
      ],
      24,
    ),
  )
  rim.add(
    chrome,
    revolve(
      [
        [0.032, 0.182],
        [0.031, 0.186],
        [0.023, 0.191],
      ],
      12,
    ),
  )
  rim.finish(true)
  const flares = []
  const glow = paint(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, 'rgba(255,224,150,.94)')
    g.addColorStop(0.3, 'rgba(255,171,30,.35)')
    g.addColorStop(1, 'rgba(243,134,9,0)')
    c.fillStyle = g
    c.fillRect(0, 0, 64, 64)
  })
  for (const s of sides) {
    const pair = []
    for (const z of [0.092, 0.35]) {
      const f = new T.Sprite(
        new T.SpriteMaterial({
          map: glow,
          transparent: true,
          depthWrite: false,
          blending: T.AdditiveBlending,
          toneMapped: false,
        }),
      )
      f.position.set(s * 0.31, 1.39, z)
      f.scale.set(0.98, 0.41, 1)
      car.add(f)
      pair.push(f)
    }
    flares.push(pair)
  }
  const wheels = []
  for (const s of sides)
    for (const z of wheelZ) {
      const w = wheel.clone()
      w.position.set(0.861 * s, 0.345, z)
      car.add(w)
      wheels.push({ w, s, z })
    }
  finish(true)
  for (const o of car.children) if (o.material === glass) o.castShadow = false
  const patches = paint(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 25, 64, 64, 65)
    g.addColorStop(0, '#01030afc')
    g.addColorStop(0.5, '#01030aa9')
    g.addColorStop(1, '#03030b00')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
    for (const x of [30.6, 97.4])
      for (const y of [37.5, 90.5]) {
        const pad = c.createRadialGradient(x, y, 3, x, y, 13)
        pad.addColorStop(0, '#010207f0')
        pad.addColorStop(1, '#01020700')
        c.fillStyle = pad
        c.fillRect(x - 13, y - 13, 26, 26)
      }
  })
  mesh(
    car,
    new T.PlaneGeometry(3.3, 6.65),
    new T.MeshBasicMaterial({
      map: patches,
      transparent: true,
      depthWrite: false,
    }),
    V(0, 0.036, 0),
  ).rotation.x = -Math.PI / 2
  return (r) => {
    car.visible = !!r && !!r.sc && r.sc < 3
    if (!car.visible) return
    const t = road(r.scS, r.scX, 0.012)
    car.position.copy(t.p)
    car.rotation.set(t.pitch, t.yaw - (r.scX > 0 ? 0.132 : 0), 0, 'YXZ')
    const steer = clamp(-2.76 * bend(r.scS), -0.29, 0.29)
    for (const { w, s, z } of wheels)
      w.rotation.set(
        (-s * r.scS) / 0.349,
        (s < 0 ? PI : 0) + (z < 0 ? steer : 0),
        0,
        'YXZ',
      )
    for (let i = 0; i < 2; i++) {
      const phase = (r.elapsed * 1.86 + i * 0.5) % 1
      const lit =
        r.sc === 1 && (phase < 0.188 || (phase > 0.233 && phase < 0.436))
      flash[i].color.set(lit ? 0xffb700 : 0x513208)
      for (const f of flares[i]) f.visible = lit
    }
  }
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
function panel(bg, text) {
  const map = paint(320, 212, (c) => {
    c.fillStyle = bg
    c.fillRect(0, 0, 320, 212)
    if (text) label(c, text, 160, 110, 176, '#120e0b', 'cond')
    c.fillStyle = 'rgba(0,0,0,.19)'
    for (let i = 0; i < 320; i += 6) c.fillRect(i, 0, 1, 212)
    for (let j = 0; j < 212; j += 6) c.fillRect(0, j, 320, 1)
  })
  return new T.MeshBasicMaterial({ map, toneMapped: false })
}
export function marshals(scene) {
  const update = safetyCar(scene),
    body = official(batch, surface),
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
    yellow = panel('#ffca0b'),
    sc = panel('#ffce0b', 'SC')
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
  return (r) => {
    update(r)
    for (const [
      j,
      { s, root, face, person, spine, head, upper, fore, grip, staff, cloth },
    ] of posts.entries()) {
      const d = r
        ? Math.abs(mod(r.player.s - s + length / 2, length) - length / 2)
        : Infinity
      root.visible = d < 300
      if (!root.visible) continue
      const amber = r.flagMask & (1 << j)
      face.material = r.sc ? sc : amber ? yellow : r.green ? green : off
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
      cloth.material = r.sc || amber ? linen[0] : linen[1]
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
