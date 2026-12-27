import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// The rear wing lives in a single detachable panel. Build its two shared LODs
// once, reusing the baked material groups and the physical six-cell light bars.
export function bindRearWing(level, coarse) {
  const bins = {}
  const sides = [-1, 1],
    { sin, cos, PI, abs } = Math
  // Connect successive sections, sharing vertices right around rolled edges.
  function loft(
    key,
    rows,
    cols,
    point,
    flip = false,
    loop = false,
    ends = false,
  ) {
    const b = (bins[key] ??= { p: [], ix: [], uv: [], c: [] })
    const first = b.p.length / 3
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < cols; j++) {
        const [x, y, z, c = 0.95, u = x + z * 0.47, v = y + z] = point(i, j)
        b.p.push(x, y, z)
        b.uv.push(u, v)
        b.c.push(c, c, c)
        if (i === rows - 1 || (!loop && j === cols - 1)) continue
        const a = first + i * cols + j,
          d = a + (j === cols - 1 ? 1 - cols : 1)
        if (flip) b.ix.push(a, d, a + cols, d, d + cols, a + cols)
        else b.ix.push(a, a + cols, d, d, a + cols, d + cols)
      }
    if (ends)
      for (const row of [0, rows - 1]) {
        const offset = b.p.length / 3
        for (let j = 0; j < cols; j++) {
          const k = first + row * cols + j
          b.p.push(b.p[3 * k], b.p[3 * k + 1], b.p[3 * k + 2])
          b.uv.push(b.uv[2 * k], b.uv[2 * k + 1])
          b.c.push(b.c[3 * k], b.c[3 * k + 1], b.c[3 * k + 2])
          if (j < 2) continue
          if ((row === 0) === flip)
            b.ix.push(offset, offset + j, offset + j - 1)
          else b.ix.push(offset, offset + j - 1, offset + j)
        }
      }
  }
  // Elliptical sections along Z or Y, with a soft crown on the actuator
  // fairing and a pinched trailing edge on the two carbon pylons.
  function fairing(key, axis, x, sections, n = coarse ? 5 : 10) {
    loft(
      key,
      sections.length,
      n,
      (i, j) => {
        const [s, mid, w, h, taper = 0] = sections[i],
          a = (2 * PI * j) / n
        const dx = w * cos(a) * (1 - taper * sin(a))
        return axis === 'y'
          ? [x + dx, s, mid + h * sin(a)]
          : [x + dx, mid + h * sin(a), s]
      },
      axis === 'z',
      true,
      true,
    )
  }
  function pin(key, a, b, r, n = coarse ? 5 : 8) {
    const start = new T.Vector3(...a),
      dir = new T.Vector3(...b).sub(start)
    const delta = dir.length(),
      u = (
        abs(dir.y) < delta * 0.9
          ? new T.Vector3(0, 1, 0)
          : new T.Vector3(0, 0, 1)
      )
        .cross(dir)
        .normalize(),
      v = dir.clone().normalize().cross(u)
    const end = Math.min(r * 0.18, delta * 0.21)
    const rings =
      r < 0.0065 || coarse
        ? [
            [0, 1],
            [delta, 1],
          ]
        : [
            [0, 0.79],
            [end, 1],
            [delta - end, 1],
            [delta, 0.79],
          ]
    const d = new T.Vector3()
    loft(
      key,
      rings.length,
      n,
      (i, j) => {
        const [s, q] = rings[i],
          theta = (2 * PI * j) / n
        d.copy(start)
          .addScaledVector(dir, s / delta)
          .addScaledVector(u, r * q * cos(theta))
          .addScaledVector(v, r * q * sin(theta))
        return d.toArray()
      },
      true,
      true,
      true,
    )
  }
  // A single continuous airfoil from the lower trailing lip, around the
  // stagnation radius and back. A separate bevel closes the thin trailing
  // edge, retaining the crisp shadow line between the two wing elements.
  function foil(key, xs, n, section, cap = false) {
    function surface(i, j) {
      const x = xs[i],
        a = PI * (j / n - 1),
        t = (1 - cos(a)) * 0.5
      const [z, y, h, shade = 0.97] = section(x, t)
      const dy = h * (0.3 + 0.7 * (1 - t)) * sin(a) + 0.00145 * (j / n - 1)
      if (key === 'Blade')
        return [
          x,
          y + dy,
          z - 0.46 * dy,
          shade,
          0.5 + (x * (j < n ? 1 : -1)) / 1.08,
          t,
        ]
      return [x, y + dy, z, shade * (1 - 0.1 * sin(a))]
    }
    loft(key, xs.length, 2 * n + 1, surface, true)
    loft(key, xs.length, 2, (i, j) => surface(i, j * 2 * n))
    if (cap)
      for (const k of [0, xs.length - 1]) {
        const b = bins[key],
          root = b.p.length / 3
        loft(
          key,
          n,
          2,
          (i, j) => surface(k, n + (j ? 1 : -1) * (i + 1)),
          k !== 0,
        )
        const [x, y, z, c] = surface(k, n)
        b.p.push(x, y, z)
        b.c.push(c, c, c)
        b.uv.push(x + 0.47 * z, y + z)
        b.ix.push(root + n * 2, root + (k ? 1 : 0), root + (k ? 0 : 1))
      }
  }
  const span = (xs) => [...xs.map((x) => -x).reverse(), 0, ...xs]
  const wing = span(
    coarse
      ? [0.32, 0.455, 0.539]
      : [0.138, 0.26, 0.354, 0.417, 0.468, 0.501, 0.517, 0.527, 0.539],
  )
  const shoulder = (x) => {
    const u = Math.min(1, abs(x) / 0.533)
    return u ** 4 * (0.64 + 0.36 * u ** 18)
  }
  // The spoon rises sharply into the fences, giving a wider clear exhaust
  // path in the middle and a rolled, narrow outboard chord.
  foil('Aero', wing, coarse ? 5 : 13, (x, t) => {
    const s = shoulder(x)
    return [
      2.045 + 0.369 * t + s * (0.089 - 0.074 * t),
      0.775 + 0.056 * t - 0.151 * t * (1 - t) + s * (0.116 - 0.056 * t),
      0.034 - 0.012 * s,
      1 - 0.25 * s,
    ]
  })
  foil('Blade', wing, coarse ? 4 : 10, (x, t) => {
    const s = shoulder(x)
    return [
      2.36 + 0.131 * t + 0.026 * s * (1 - t),
      0.84 + 0.171 * t - 0.043 * t * (1 - t) + s * (0.064 - 0.073 * t),
      0.021 - 0.007 * s,
      1 - 0.19 * s,
    ]
  })
  const beam = span(
    coarse ? [0.2, 0.533] : [0.086, 0.13, 0.202, 0.33, 0.468, 0.533],
  )
  foil('Aero', beam, coarse ? 4 : 9, (x, t) => {
    const s = shoulder(x),
      center = Math.exp(-(x * x) / 0.021)
    return [
      2.135 + 0.331 * t + 0.066 * s * (1 - t),
      0.495 +
        0.11 * t -
        0.126 * t * (1 - t) +
        0.059 * center * (1 - t * t) +
        0.025 * s,
      0.023 - 0.006 * s,
      0.88 - 0.17 * s,
    ]
  })
  // Measured fence stations: elevation, leading and trailing edges, outer
  // profile, half thickness. Keep the original two-sided paint atlas.
  const stations = [
    [0.282, 2.24, 2.265, 0.54, 0.003],
    [0.294, 2.222, 2.322, 0.54, 0.009],
    [0.323, 2.217, 2.35, 0.541, 0.011],
    [0.38, 2.221, 2.388, 0.542, 0.011],
    [0.465, 2.228, 2.414, 0.542, 0.011],
    [0.524, 2.227, 2.444, 0.542, 0.011],
    [0.563, 2.22, 2.48, 0.542, 0.011],
    [0.61, 2.208, 2.526, 0.542, 0.011],
    [0.65, 2.191, 2.546, 0.542, 0.011],
    [0.7, 2.161, 2.546, 0.542, 0.012],
    [0.747, 2.12, 2.546, 0.542, 0.013],
    [0.813, 2.053, 2.546, 0.542, 0.014],
    [0.86, 2.033, 2.547, 0.542, 0.014],
    [0.892, 2.038, 2.547, 0.542, 0.014],
    [0.921, 2.057, 2.544, 0.542, 0.014],
    [0.949, 2.092, 2.538, 0.542, 0.014],
    [0.976, 2.153, 2.524, 0.542, 0.014],
    [0.997, 2.231, 2.505, 0.542, 0.013],
    [1.008, 2.301, 2.487, 0.542, 0.01],
    [1.014, 2.361, 2.459, 0.542, 0.006],
    [1.016, 2.393, 2.44, 0.542, 0.002],
  ]
  const fence = coarse ? stations.filter((_, i) => i % 2 === 0) : stations
  const oval = coarse
    ? [
        [0, 0],
        [0.06, 1],
        [0.96, 1],
        [1, 0],
        [0.96, -1],
        [0.06, -1],
      ]
    : [
        [0, 0],
        [0.007, 0.57],
        [0.025, 0.89],
        [0.07, 1],
        [0.38, 1],
        [0.88, 1],
        [0.978, 0.92],
        [0.997, 0.66],
        [1, 0],
        [0.997, -0.66],
        [0.978, -0.92],
        [0.88, -1],
        [0.38, -1],
        [0.07, -1],
        [0.025, -0.89],
        [0.007, -0.57],
      ]
  for (const s of sides) {
    loft(
      'Vane',
      fence.length,
      oval.length,
      (i, j) => {
        const [y, lead, trail, mid, w] = fence[i],
          [t, r] = oval[j]
        // Face the artwork towards the observer on the inboard face too.
        const z = lead + (trail - lead) * t,
          side = r < 0 ? -s : s
        return [
          s * (mid + w * r),
          y,
          z,
          0.93 + 0.065 * r,
          0.5 - (side * (z - 2.35)) / 0.667,
          (y - 0.244) / 1.608,
        ]
      },
      s < 0,
      true,
      true,
    )
    if (!coarse) {
      // Diagonal stay terminating on the inside face of each fence.
      pin(
        'CarbonEdge',
        [s * 0.31, 0.516, 2.301],
        [s * 0.534, 0.684, 2.32],
        0.0045,
        6,
      )
      pin(
        'Magnesium',
        [s * 0.522, 0.676, 2.319],
        [s * 0.534, 0.684, 2.32],
        0.008,
        7,
      )
    }
    fairing('Aero', 'y', s * 0.084, [
      [0.244, 1.992, 0.014, 0.171, 0.25],
      [0.321, 2.003, 0.014, 0.145, 0.23],
      [0.48, 2.036, 0.014, 0.091, 0.28],
      [0.587, 2.048, 0.014, 0.059, 0.3],
      [0.692, 2.065, 0.014, 0.046, 0.28],
      [0.731, 2.078, 0.015, 0.048, 0.23],
      [0.765, 2.111, 0.017, 0.073, 0.19],
      [0.782, 2.137, 0.019, 0.081, 0.15],
      [0.798, 2.134, 0.018, 0.063],
      [0.805, 2.129, 0.013, 0.049],
      [0.81, 2.126, 0.004, 0.023],
    ])
    if (!coarse) {
      // Three slim stand-offs keep the slot open, without a line of pins
      // poking through the flap's rear artwork.
      for (const at of [0.17, 0.36, 0.463]) {
        const q = shoulder(at)
        const y = 0.831 + 0.06 * q,
          z = 2.414 + 0.015 * q
        fairing(
          'CarbonEdge',
          'z',
          s * at,
          [
            [z - 0.045, y - 0.006, 0.001, 0.004],
            [z - 0.027, y + 0.007, 0.002, 0.023],
            [z - 0.009, y + 0.005, 0.003, 0.014],
            [z + 0.003, y + 0.004, 0.002, 0.006],
          ],
          6,
        )
        pin(
          'Magnesium',
          [s * at, y + 0.002, z - 0.004],
          [s * at, y + 0.003, z + 0.003],
          0.004,
          6,
        )
      }
      // Recessed fasteners are set into both knees over the mounting feet.
      for (const [y, z] of [
        [0.808, 2.111],
        [0.802, 2.168],
      ]) {
        pin(
          'Ink',
          [s * 0.084, y - 0.007, z],
          [s * 0.084, y + 0.003, z],
          0.006,
          8,
        )
        pin(
          'Alloy',
          [s * 0.084, y + 0.003, z],
          [s * 0.084, y + 0.004, z],
          0.0035,
          6,
        )
      }
    }
    // Narrow standoff and recessed socket for each existing LED column.
    const rail = coarse
      ? [
          [0.618, 0.011],
          [0.646, 0.021],
          [0.844, 0.021],
          [0.863, 0.01],
        ]
      : [
          [0.617, 0.004],
          [0.622, 0.013],
          [0.634, 0.02],
          [0.645, 0.021],
          [0.842, 0.021],
          [0.855, 0.018],
          [0.864, 0.011],
          [0.867, 0.004],
        ]
    const railProfile = coarse
      ? oval
      : [
          [0, 0],
          [0.24, 1],
          [0.89, 1],
          [1, 0.76],
          [1, -0.76],
          [0.89, -1],
          [0.24, -1],
        ]
    loft(
      'Carbon',
      rail.length,
      railProfile.length,
      (i, j) => {
        const [y, w] = rail[i],
          [t, k] = railProfile[j]
        return [s * 0.542 + k * w, y, 2.527 + 0.033 * t]
      },
      false,
      true,
      true,
    )
    if (!coarse) {
      // Narrow mask and lens dividers between the six emissive cells.
      for (let i = 0; i < 6; i++) {
        const y = 0.671 + i * 0.029,
          x = s * 0.542
        loft('Ink', 2, 2, (a, b) => [
          x + (a - 0.5) * 0.027,
          y + (b - 0.5) * 0.022,
          2.5605,
        ])
        loft('Magnesium', 2, 2, (a, b) => [
          x + (a - 0.5) * 0.0016,
          y + (b - 0.5) * 0.018,
          2.56525,
        ])
      }
      for (const y of [0.642, 0.845])
        pin('Alloy', [s * 0.542, y, 2.558], [s * 0.542, y, 2.561], 0.0039, 6)
      // Outboard hinge cover and recessed hex drive.
      const axle = (y, z, r, key, lo, hi, n) =>
        pin(key, [s * lo, y, z], [s * hi, y, z], r, n)
      axle(0.973, 2.466, 0.023, 'CarbonEdge', 0.52, 0.557, 14)
      axle(0.973, 2.466, 0.014, 'Magnesium', 0.556, 0.56, 12)
      axle(0.973, 2.466, 0.006, 'Alloy', 0.56, 0.562, 6)
      axle(0.973, 2.466, 0.003, 'Ink', 0.561, 0.563, 6)
      for (const [y, z] of [
        [0.918, 2.452],
        [0.872, 2.195],
        [0.49, 2.323],
        [0.58, 2.427],
      ]) {
        axle(y, z, 0.006, 'CarbonEdge', 0.548, 0.557)
        axle(y, z, 0.0031, 'Alloy', 0.556, 0.558, 6)
      }
    }
  }
  // Hydraulic actuator, tapered shroud, visible pushrod and pinned clevis.
  fairing(
    'Ink',
    'z',
    0,
    [
      [2.054, 0.791, 0.005, 0.009],
      [2.065, 0.796, 0.021, 0.022],
      [2.097, 0.801, 0.035, 0.036],
      [2.154, 0.823, 0.043, 0.061],
      [2.231, 0.85, 0.04, 0.067],
      [2.283, 0.881, 0.033, 0.049],
      [2.316, 0.908, 0.028, 0.03],
      [2.326, 0.912, 0.023, 0.023],
      [2.329, 0.912, 0.009, 0.009],
    ],
    coarse ? 6 : 16,
  )
  pin('Magnesium', [0, 0.905, 2.309], [0, 0.926, 2.351], 0.016)
  pin('Alloy', [0, 0.924, 2.346], [0, 0.953, 2.416], 0.0073)
  for (const s of sides) {
    fairing(
      'CarbonEdge',
      'z',
      s * 0.012,
      [
        [2.401, 0.951, 0.004, 0.004],
        [2.407, 0.951, 0.005, 0.011],
        [2.419, 0.951, 0.005, 0.012],
        [2.433, 0.953, 0.006, 0.014],
        [2.449, 0.955, 0.007, 0.016],
      ],
      6,
    )
  }
  if (!coarse) {
    pin('Alloy', [-0.019, 0.951, 2.412], [0.019, 0.951, 2.412], 0.0054)
    pin('Magnesium', [0, 0.936, 2.377], [0, 0.938, 2.381], 0.0085, 10)
    pin('CarbonEdge', [0, 0.915, 2.329], [0, 0.918, 2.338], 0.019, 12)
  }
  // The lower split beam stays on the diffuser when the detachable
  // upper plane separates. Replace only its two mouldings inside the chassis batch.
  const body = level.Body_Carbon
  // The upright extraction pass may take a few of its leading-edge faces
  // along with adjacent suspension triangles. Locate them by the two exact
  // mould widths and the beam envelope. Keep all other faces and weights.
  let removed = 0
  const retained = [body, level.LinkRL_Carbon, level.LinkRR_Carbon].map((g) => {
    const p = g.attributes.position,
      ix = g.index.array,
      keep = []
    function lower(i) {
      const x = abs(p.getX(i))
      return (
        (abs(x - 0.099) < 0.0012 || abs(x - 0.529) < 0.0012) &&
        p.getZ(i) > 2.185 &&
        p.getZ(i) < 2.524 &&
        p.getY(i) > 0.371 &&
        p.getY(i) < 0.456
      )
    }
    for (let i = 0; i < ix.length; i += 3) {
      if (!lower(ix[i]) || !lower(ix[i + 1]) || !lower(ix[i + 2]))
        keep.push(ix[i], ix[i + 1], ix[i + 2])
    }
    removed += ix.length - keep.length
    return { g, keep }
  })
  if (removed === (coarse ? 32 : 72) * 3) {
    for (const { g, keep } of retained) g.setIndex(keep)
    for (const s of sides) {
      // Pair of webbed mounts that meet the diffuser strakes. The split
      // blades stay supported even after a complete rear-wing separation.
      for (const x of [0.162, 0.313])
        fairing(
          'Lower',
          'y',
          s * x,
          [
            [0.277, 2.396, 0.004, 0.055, 0.19],
            [0.334, 2.407, 0.005, 0.046, 0.22],
            [0.372, 2.394, 0.005, 0.043, 0.24],
            [0.393, 2.382, 0.007, 0.045, 0.19],
          ],
          coarse ? 4 : 8,
        )
      const span = (
        coarse
          ? [0.102, 0.302, 0.535]
          : [0.102, 0.117, 0.158, 0.239, 0.392, 0.479, 0.535]
      ).map((x) => s * x)
      foil(
        'Lower',
        s < 0 ? span.reverse() : span,
        coarse ? 4 : 9,
        (x, t) => {
          const q = shoulder(x)
          return [
            2.204 + t * 0.309 + q * (0.064 - 0.18 * t),
            0.376 + 0.074 * t - 0.098 * t * (1 - t) + 0.014 * q,
            0.018,
            0.84,
          ]
        },
        true,
      )
    }
  }
  for (const [key, { p, c, ix, uv }] of Object.entries(bins)) {
    const g = new T.BufferGeometry()
    g.name = 'Rear wing ' + key
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setAttribute('color', new T.Float32BufferAttribute(c, 3))
    g.setIndex(ix)
    g.computeVertexNormals()
    const a = Int8Array.from(g.attributes.normal.array, (v) =>
      Math.round(127 * v),
    )
    g.setAttribute('normal', new T.BufferAttribute(a, 3, true))
    if (key === 'Lower') level.Body_Carbon = mergeGeometries([body, g])
    else level['TailWing_' + key] = g
  }
}
