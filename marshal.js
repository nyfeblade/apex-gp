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
        return g.applyMatrix4(o.matrix)
      })
      const geometry = mergeGeometries(pieces)
      if (cloth && mat.roughness > 0.35) {
        const colors = new Float32Array(geometry.attributes.position.count * 3)
        for (let i = 0; i < colors.length; i += 3) mat.color.toArray(colors, i)
        geometry.setAttribute('color', new T.BufferAttribute(colors, 3))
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
  const { box, orb, rod, path, loft, finish } = batch(car)
  const body = new T.MeshPhysicalMaterial({
      color: 0xb91416,
      roughness: 0.245,
      metalness: 0.33,
      clearcoat: 0.84,
      clearcoatRoughness: 0.13,
      side: T.DoubleSide,
    }),
    black = surface(0x0b0e14, 0.44, 0.2),
    glass = surface(0x091621, 0.086, 0.72),
    chrome = surface(0xc3ccd2, 0.23, 0.76),
    graphite = surface(0x292c33, 0.32, 0.58),
    red = lamp(0xff3020),
    front = lamp(0xecfcff),
    flash = [lamp(0x5e380c), lamp(0x5e380c)]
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
  loft(
    body,
    rings.map(([z, w, h, c]) => {
      // Keep the bonnet over the liner as the fenders rise at the axles.
      const dz = Math.min(...wheelZ.map((v) => Math.abs(z - v)))
      const crown = 0.36 + Math.sqrt(Math.max(0, 0.39 ** 2 - dz * dz))
      // Smooth maximum, preserving 20 mm clearance above the wheel lining.
      const flare = 0.5 * (crown - c + Math.hypot(crown - c, 0.047))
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
      return [
        ...half.map(([x, y]) => [-x, y, z]),
        [0, c + 0.021, z],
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
        const lip = dz <= 0.38601 ? 0.347 + arch : 0.145,
          top = h - 0.069
        return pts(
          [w, top, z],
          [w - 0.006, top * 0.79 + lip * 0.21, z],
          [w - 0.035, top * 0.32 + lip * 0.68, z],
          [w - 0.018, lip, z],
          [w - 0.107, lip, z],
        )
      }),
    )
    for (const z of wheelZ) {
      const arc = Array.from({ length: 33 }, (_, i) => [
        1.002 * s,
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
      box(body, [s * 1.024, 0.352, z + 0.147], 0.013, 0.157, 0.057, 0.006)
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
    // Doors, flush handles, extractor vanes, mirror caps and sill extensions.
    path(
      graphite,
      pts(
        [0.971, 0.759, -0.75],
        [0.971, 0.666, -0.71],
        [0.944, 0.315, -0.654],
        [0.943, 0.229, -0.524],
        [0.942, 0.229, 0.562],
        [0.943, 0.309, 0.721],
        [0.989, 0.783, 0.877],
      ),
      0.006,
    )
    box(black, [s * 0.935, 0.154, 0.02], 0.139, 0.089, 1.969, 0.024)
    box(body, [s * 0.99, 0.177, 0.083], 0.048, 0.018, 1.732, 0.008)
    path(
      black,
      pts(
        [0.96, 0.254, -0.624],
        [0.95, 0.251, 0.14],
        [0.953, 0.276, 0.589],
        [0.966, 0.382, 0.756],
      ),
      0.011,
    )
    path(
      body,
      pts(
        [0.973, 0.186, -0.918],
        [0.996, 0.224, -0.878],
        [0.987, 0.278, -0.851],
      ),
      0.016,
    )
    // Character line across the rear haunch and the hood shut line.
    path(
      graphite,
      pts(
        [0.352, 0.76, -0.85],
        [0.458, 0.733, -1.18],
        [0.521, 0.684, -1.57],
        [0.515, 0.622, -1.9],
        [0.465, 0.553, -2.251],
      ),
      0.004,
    )
    path(
      graphite,
      pts(
        [0.854, 0.801, 1.61],
        [0.798, 0.832, 1.76],
        [0.757, 0.828, 2.051],
        [0.739, 0.772, 2.229],
      ),
      0.005,
    )
    box(chrome, [s * 0.949, 0.691, 0.544], 0.021, 0.025, 0.166, 0.01)
    sign(
      car,
      'SAFETY CAR',
      [s * 0.964, 0.508, 0.061],
      1.235,
      0.203,
      (s * PI) / 2,
    )
    for (let j = 0; j < 3; j++)
      box(
        black,
        [s * 0.967, 0.543, -0.91 + 0.061 * j],
        0.039,
        0.323,
        0.038,
        0.013,
      ).rotation.x = -0.26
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
  loft(glass, windows.slice(0, 7))
  loft(
    glass,
    windows.slice(6).map((row) => row.slice(1, -1)),
  )
  for (const s of sides)
    loft(
      body,
      windows.slice(6).map((row) => (s < 0 ? row.slice(0, 2) : row.slice(-2))),
    )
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
    rod(black, [0.865 * s, 0.77, 0.463], [s * 0.652, 1.255, 0.436], 0.033)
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
    for (const y of [0.215, 0.296]) {
      path(
        graphite,
        [
          [0.841 * s, y, -2.353],
          [0.906 * s, y + 0.013, -2.224],
          [0.957 * s, y + 0.042, -2.119],
          [0.972 * s, y + 0.073, -2.009],
        ],
        0.014,
      )
    }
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
  box(black, [0, 0.334, -2.338], 1.19, 0.342, 0.069, 0.069)
  for (let i = -12; i <= 12; i++)
    box(graphite, [i * 0.044, 0.333, -2.376], 0.011, 0.27, 0.008)
  for (let i = 0; i < 5; i++)
    box(graphite, [0, 0.217 + i * 0.059, -2.378], 1.096, 0.011, 0.008)
  sign(car, 'SAFETY CAR', [0, 0.323, -2.389], 0.667, 0.112, PI)
  for (const s of sides) {
    box(black, [s * 0.735, 0.31, -2.341], 0.232, 0.267, 0.044, 0.024)
    for (let j = 0; j < 3; j++)
      box(graphite, [s * 0.736, 0.237 + 0.066 * j, -2.365], 0.199, 0.023, 0.017)
    const lamps = [
      [0.46 * s, 0.536, -2.329],
      [0.666 * s, 0.555, -2.316],
      [0.821 * s, 0.581, -2.262],
      [0.925 * s, 0.635, -2.129],
    ]
    path(black, lamps, 0.065)
    for (const h of [-0.026, 0.025])
      path(
        front,
        lamps.map(([x, y, z]) => [x * 1.022, y + h, z - 0.057]),
        0.009,
      )
    for (let j = 0; j < 4; j++)
      orb(
        front,
        [s * (0.525 + 0.059 * j), 0.546 + j * 0.006, -2.388 + 0.005 * j],
        0.018,
        0.014,
        0.012,
      )
  }
  // Rear bumper, continuous light blade, side vents and functional diffuser.
  box(body, [0, 0.516, 2.162], 1.852, 0.532, 0.219, 0.086)
  box(black, [0, 0.252, 2.176], 1.814, 0.234, 0.259, 0.065)
  for (let j = -3; j <= 3; j++)
    box(
      graphite,
      [j * 0.133, 0.21, 2.241],
      0.024,
      0.187,
      0.341,
      0.01,
    ).rotation.x = -0.18
  sign(car, 'SAFETY CAR', [0, 0.497, 2.286], 0.858, 0.144, 0)
  // Rear deck lip, high stop lamp and grille under the rear registration plate.
  path(
    graphite,
    [
      [-0.789, 0.798, 2.204],
      [-0.452, 0.826, 2.189],
      [0, 0.831, 2.196],
      [0.452, 0.826, 2.189],
      [0.789, 0.798, 2.204],
    ],
    0.012,
  )
  box(red, [0, 0.797, 2.235], 0.493, 0.017, 0.021, 0.005)
  for (let k = 0; k < 3; k++)
    box(graphite, [0, 0.302 + k * 0.032, 2.298], 0.712, 0.013, 0.021, 0.003)
  const blade = [
    [-0.955, 0.674, 2.134],
    [-0.862, 0.661, 2.252],
    [-0.746, 0.654, 2.277],
    [0, 0.65, 2.28],
    [0.746, 0.654, 2.277],
    [0.862, 0.661, 2.252],
    [0.955, 0.674, 2.134],
  ]
  path(black, blade, 0.052, 34)
  path(
    red,
    blade.map(([x, y, z]) => [1.021 * x, y + 0.013, z + 0.048]),
    0.014,
    32,
  )
  for (const s of sides) {
    for (let i = 0; i < 12; i++)
      box(red, [s * (0.51 + 0.027 * i), 0.635, 2.328], 0.014, 0.023, 0.012)
    for (const x of [0.6, 0.755]) {
      rod(chrome, [s * x, 0.251, 2.24], [s * x, 0.251, 2.361], 0.076, 0.074, 24)
      rod(black, [s * x, 0.251, 2.35], [s * x, 0.251, 2.366], 0.065, 0.065, 24)
    }
    box(black, [s * 0.761, 0.472, 2.274], 0.236, 0.099, 0.028, 0.012)
    box(red, [s * 0.761, 0.477, 2.292], 0.189, 0.017, 0.01)
    box(black, [0.51 * s, 0.906, 2.078], 0.028, 0.212, 0.137, 0.01).rotation.x =
      0.288
    box(black, [0.938 * s, 1.008, 2.122], 0.04, 0.085, 0.244, 0.018)
    box(
      flash[s === 1 ? 1 : 0],
      [s * 0.428, 0.32, 2.329],
      0.107,
      0.043,
      0.022,
      0.006,
    )
  }
  box(graphite, [0, 1.014, 2.137], 1.91, 0.046, 0.244, 0.016).rotation.x = 0.11
  // A sealed, low-profile double row of warning lights on mounting feet.
  for (const s of sides) {
    box(black, [0.382 * s, 1.303, 0.216], 0.135, 0.103, 0.211, 0.018)
    const light = flash[s === 1 ? 1 : 0]
    box(light, [s * 0.31, 1.39, 0.22], 0.52, 0.082, 0.202, 0.028)
    for (let i = 0; i < 7; i++)
      box(graphite, [s * (0.077 + 0.073 * i), 1.39, 0.22], 0.01, 0.081, 0.215)
  }
  box(black, [0, 1.345, 0.22], 1.18, 0.037, 0.247, 0.016)
  box(black, [0, 1.442, 0.22], 1.17, 0.031, 0.235, 0.012)
  rod(black, [0, 1.275, 0.638], [0, 1.531, 0.716], 0.011, 0.003)
  const wheel = new T.Group(),
    rim = batch(wheel)
  const rubber = surface(0x121418, 0.76, 0)
  rim.rod(rubber, [-0.143, 0, 0], [0.143, 0, 0], 0.349, 0.349, 44)
  rim.add(
    rubber,
    new T.TorusGeometry(0.306, 0.042, 10, 44),
    V(0.114, 0, 0),
  ).rotation.y = PI / 2
  rim.rod(graphite, [0.134, 0, 0], [0.158, 0, 0], 0.269, 0.269, 44)
  rim.rod(black, [0.157, 0, 0], [0.16, 0, 0], 0.235, 0.235, 44)
  rim.rod(graphite, [0.16, 0, 0], [0.162, 0, 0], 0.181, 0.181, 36)
  rim.add(
    chrome,
    new T.TorusGeometry(0.25, 0.007, 6, 44),
    V(0.16, 0, 0),
  ).rotation.y = PI / 2
  for (let j = 0; j < 10; j++) {
    const point = (d, a, x) => [
      x,
      d * Math.sin(j * 0.2 * PI + a),
      d * Math.cos(j * 0.2 * PI + a),
    ]
    for (const s of sides)
      rim.rod(
        chrome,
        point(0.047, 0, 0.169),
        point(0.239, 0.112 * s, 0.165),
        0.011,
        0.007,
        5,
      )
    if (j % 2) rim.orb(chrome, point(0.049, 0, 0.181), 0.009, 0.009, 0.009)
  }
  for (let j = 0; j < 26; j++) {
    const a = (j * 2 * PI) / 26
    rim.rod(
      black,
      [0.162, 0.152 * Math.sin(a), 0.152 * Math.cos(a)],
      [0.164, 0.152 * Math.sin(a), 0.152 * Math.cos(a)],
      0.008,
      0.008,
      6,
    )
  }
  for (const radius of [0.278, 0.287, 0.308])
    rim.add(
      graphite,
      new T.TorusGeometry(radius, 0.0017, 4, 52),
      V(0.156, 0, 0),
    ).rotation.y = PI / 2
  rim.rod(black, [0.156, 0, 0], [0.175, 0, 0], 0.063, 0.058, 18)
  rim.rod(body, [0.173, 0, 0], [0.18, 0, 0], 0.034, 0.034, 16)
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
// Each station reuses a static body. Only the shoulder, forearm, hand
// and flag move, which also makes a backwards replay deterministic.
function official() {
  const trunk = new T.Group(),
    upper = new T.Group(),
    fore = new T.Group(),
    grip = new T.Group()
  const fabric = surface(0xff510b, 0.84, 0),
    reflective = surface(0xf9f5cd, 0.48, 0.08),
    black = surface(0x121623, 0.66, 0.04),
    rubber = surface(0x292936, 0.8, 0.03),
    shell = surface(0xf5f1ed, 0.28, 0.14),
    visor = surface(0x152433, 0.17, 0.63)
  const b = batch(trunk)
  const sleeve = (obj, l, a, c) => {
    const arm = batch(obj)
    arm.rod(fabric, [0, 0, 0], [l, 0, 0], a, c)
    arm.orb(fabric, [0, 0, 0], a, a, a)
    arm.rod(
      reflective,
      [l * 0.53, 0, 0],
      [l * 0.68, 0, 0],
      a * 0.56 + c * 0.46,
      a * 0.39 + c * 0.63,
    )
    for (const t of [0.19, 0.247, 0.72, 0.81]) {
      const rad = a * (1 - t) + c * t
      const fold = arm.orb(
        fabric,
        [t * l, 0, 0],
        0.019,
        rad + 0.004,
        rad + 0.005,
      )
      fold.rotation.z = 0.25 * Math.sin(26 * t)
    }
    if (obj === fore)
      arm.rod(black, [l - 0.046, 0, 0], [l, 0, 0], c + 0.008, c + 0.003)
    arm.finish(false, true)
  }
  sleeve(upper, 0.31, 0.081, 0.071)
  sleeve(fore, 0.308, 0.072, 0.052)
  // Cuffed leather glove, finger wraps and opposing thumb.
  const g = batch(grip)
  g.orb(black, [0.018, 0, 0], 0.06, 0.064, 0.049)
  for (let i = 0; i < 4; i++)
    g.orb(rubber, [0.004 + i * 0.018, 0.004, 0.033], 0.013, 0.047, 0.019)
  g.orb(black, [-0.022, 0.041, 0.024], 0.048, 0.025, 0.028)
  g.finish(false, true)
  for (const s of sides) {
    b.orb(black, [0.11 * s, 0.063, 0.049], 0.079, 0.055, 0.139)
    b.box(rubber, [0.11 * s, 0.014, 0.046], 0.155, 0.028, 0.266, 0.013)
    for (let j = 0; j < 3; j++)
      b.box(
        rubber,
        [0.11 * s, 0.113 - 0.005 * j, 0.067 + 0.021 * j],
        0.089,
        0.009,
        0.007,
        0.003,
      )
    b.path(
      rubber,
      [
        [s * 0.177, 0.837, 0.039],
        [s * 0.18, 0.594, 0.067],
        [s * 0.18, 0.444, 0.067],
        [s * 0.184, 0.295, 0.043],
        [s * 0.188, 0.139, 0.019],
      ],
      0.004,
      10,
    )
    b.path(
      black,
      [
        [s * 0.161, 1.01, 0.06],
        [s * 0.162, 1.14, 0.096],
        [s * 0.162, 1.325, 0.122],
      ],
      0.005,
      8,
    )
    b.box(fabric, [0.098 * s, 1.099, 0.149], 0.109, 0.113, 0.027, 0.012)
    b.box(rubber, [0.098 * s, 1.137, 0.165], 0.102, 0.008, 0.006, 0.002)
    b.rod(
      fabric,
      [0.111 * s, 0.068, 0],
      [0.097 * s, 0.469, 0.041],
      0.089,
      0.081,
    )
    b.rod(
      reflective,
      [0.109 * s, 0.18, 0.009],
      [0.106 * s, 0.247, 0.016],
      0.09,
      0.09,
    )
    b.rod(fabric, [0.096 * s, 0.438, 0.041], [0.102 * s, 0.86, 0], 0.093, 0.104)
    b.orb(fabric, [0.096 * s, 0.445, 0.049], 0.094, 0.1, 0.102)
    b.box(fabric, [0.096 * s, 0.675, 0.094], 0.14, 0.132, 0.042, 0.019)
    b.box(rubber, [0.096 * s, 0.719, 0.116], 0.12, 0.016, 0.016, 0.005)
    for (let k = 0; k < 4; k++)
      b.orb(fabric, [0.105 * s, 0.282 + 0.027 * k, 0.022], 0.091, 0.024, 0.09)
    b.rod(
      reflective,
      [0.132 * s, 1.353, 0.145],
      [0.133 * s, 1.228, 0.135],
      0.017,
    )
  }
  b.orb(fabric, [0, 0.871, 0], 0.194, 0.157, 0.142)
  b.rod(fabric, [0, 0.86, 0], [0, 1.314, 0.026], 0.159, 0.2, 16).scale.z = 0.763
  b.orb(fabric, [0, 1.32, 0.026], 0.209, 0.12, 0.155)
  b.rod(black, [0, 0.911, 0.002], [0, 0.971, 0.003], 0.177, 0.18, 16).scale.z =
    0.756
  b.rod(
    reflective,
    [0, 1.167, 0.019],
    [0, 1.224, 0.023],
    0.194,
    0.197,
    16,
  ).scale.z = 0.768
  b.rod(rubber, [0, 0.96, 0.145], [0, 1.398, 0.19], 0.008)
  b.box(shell, [0.064, 1.272, 0.18], 0.085, 0.044, 0.009)
  b.box(black, [0.064, 1.273, 0.186], 0.066, 0.011, 0.004)
  b.box(black, [0.128, 0.928, 0.1], 0.087, 0.115, 0.065, 0.013)
  b.box(black, [-0.137, 0.938, 0.098], 0.063, 0.125, 0.065, 0.011)
  b.box(reflective, [0.121, 0.955, 0.134], 0.044, 0.013, 0.01)
  b.box(black, [-0.109, 1.269, 0.164], 0.073, 0.101, 0.043, 0.011)
  b.rod(black, [-0.113, 1.292, 0.172], [-0.15, 1.448, 0.177], 0.008)
  // Rest the other hand on a radio belt.
  b.rod(fabric, [-0.157, 1.33, 0.036], [-0.25, 1.094, 0.132], 0.088, 0.074)
  b.orb(fabric, [-0.25, 1.094, 0.132], 0.075, 0.08, 0.071)
  b.rod(fabric, [-0.247, 1.084, 0.139], [-0.102, 0.997, 0.189], 0.071, 0.058)
  b.rod(reflective, [-0.22, 1.16, 0.102], [-0.239, 1.125, 0.117], 0.083)
  b.orb(black, [-0.077, 0.986, 0.195], 0.073, 0.058, 0.049)
  b.rod(fabric, [0, 1.373, 0.031], [0, 1.465, 0.045], 0.136, 0.106, 18)
  b.rod(rubber, [0, 1.449, 0.045], [0, 1.465, 0.045], 0.111, 0.114, 18)
  b.rod(black, [0, 1.391, 0.028], [0, 1.541, 0.063], 0.104, 0.08)
  b.orb(black, [0, 1.568, 0.076], 0.124, 0.144, 0.124)
  // Wraparound protective glasses, cheek pads and a folded fabric mask.
  b.orb(visor, [0.012, 1.595, 0.155], 0.128, 0.052, 0.075)
  b.orb(rubber, [0.008, 1.525, 0.153], 0.105, 0.058, 0.064)
  for (const y of [1.511, 1.529, 1.547])
    b.path(
      black,
      [
        [-0.081, y, 0.177],
        [0.009, y - 0.007, 0.216],
        [0.099, y, 0.177],
      ],
      0.0035,
      9,
    )
  for (const s of sides) {
    b.path(
      black,
      [
        [s * 0.115, 1.605, 0.117],
        [s * 0.11, 1.619, 0.193],
        [s * 0.018, 1.635, 0.214],
      ],
      0.005,
      8,
    )
    b.box(rubber, [s * 0.153, 1.555, 0.062], 0.034, 0.068, 0.086, 0.014)
    b.box(
      rubber,
      [s * 0.074, 1.723, 0.141],
      0.022,
      0.004,
      0.034,
      0.002,
    ).rotation.x = 0.54
  }
  b.orb(shell, [0, 1.659, 0.067], 0.151, 0.119, 0.146)
  b.orb(shell, [0.025, 1.645, 0.134], 0.153, 0.021, 0.134)
  b.orb(fabric, [0.033, 1.697, 0.188], 0.06, 0.019, 0.012)
  b.rod(shell, [0.001, 1.766, 0.015], [0.021, 1.71, 0.184], 0.014)
  for (const s of sides) {
    b.orb(black, [s * 0.124, 1.56, 0.056], 0.043, 0.084, 0.059)
    b.orb(reflective, [s * 0.152, 1.562, 0.056], 0.026, 0.052, 0.037)
    b.rod(black, [s * 0.127, 1.553, 0.055], [s * 0.126, 1.696, 0.061], 0.012)
  }
  b.path(
    black,
    [
      [-0.145, 1.543, 0.085],
      [-0.138, 1.487, 0.161],
      [-0.025, 1.49, 0.203],
    ],
    0.009,
  )
  b.finish(false, true)
  return { trunk, upper, fore, grip }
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
    body = official(),
    base = postModel(),
    silver = surface(0xcad2d8, 0.35, 0.55)
  const linen = [0xffcf09, 0x13e175].map(
    (color) =>
      new T.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.36,
        roughness: 0.96,
        side: T.DoubleSide,
      }),
  )
  const off = panel('#1e2328'),
    green = panel('#16f598'),
    yellow = panel('#ffca0b'),
    sc = panel('#ffce0b', 'SC')
  const screen = new T.PlaneGeometry(1.044, 0.686),
    shaft = new T.CylinderGeometry(0.018, 0.018, 1.435, 8)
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
    person.position.set(0.021, 0.122, 0.198)
    person.rotation.y = 0.34
    root.add(person)
    const upper = body.upper.clone(),
      fore = body.fore.clone(),
      grip = body.grip.clone(),
      staff = new T.Group()
    person.add(body.trunk.clone(), upper)
    upper.position.set(0.163, 1.33, 0.048)
    upper.add(fore)
    fore.position.x = 0.31
    fore.add(grip)
    grip.position.x = 0.308
    grip.add(staff)
    mesh(staff, shaft, silver, V(0.617, 0, 0)).rotation.z = PI * 0.5
    const cloth = mesh(
      staff,
      new T.PlaneGeometry(1, 0.63, 14, 8),
      linen[0],
      V(0.354, 0, 0.005),
    )
    cloth.frustumCulled = false
    posts.push({ s, root, face, person, upper, fore, grip, staff, cloth })
  }
  return (r) => {
    update(r)
    for (const [
      j,
      { s, root, face, person, upper, fore, grip, staff, cloth },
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
      const phase = r.elapsed * 7.42 + j * 2.1
      // Drive from the replay clock. Angular offsets cascade down the arm
      // and the staff inherits the glove transform at every point of its arc.
      const wave = Math.sin(phase),
        active = staff.visible
      person.rotation.y = 0.34 + 0.066 * Math.sin(phase * 0.47)
      upper.rotation.z = active ? -0.43 + 0.28 * wave : -1.33
      upper.rotation.y = active ? -0.11 : -0.4
      fore.rotation.z = active ? 0.721 + 0.19 * Math.sin(phase - 0.52) : 0.835
      grip.rotation.z = active ? 0.06 * Math.sin(phase - 0.83) : 0.054
      if (!active) continue
      cloth.material = r.sc || amber ? linen[0] : linen[1]
      const geo = cloth.geometry,
        pos = geo.attributes.position,
        uv = geo.attributes.uv
      for (let i = 0; i < pos.count; i++) {
        const u = uv.getX(i),
          v = 1 - uv.getY(i),
          angle = phase - u * 2.1 - v * 1.3
        pos.setXYZ(
          i,
          u + v * 0.092 * Math.cos(angle),
          -v * (0.61 - 0.047 * Math.cos(angle)),
          v * 0.182 * Math.sin(angle) +
            0.071 * v * Math.sin(12 * u - phase * 1.9),
        )
      }
      pos.needsUpdate = true
      geo.computeVertexNormals()
    }
  }
}
