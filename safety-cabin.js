import * as T from 'three'
import { V, TAU, bend, clamp } from './base.js'

// Car-local metres. The dashboard faces -Z, the driver sits on the left.
// These are rigid coloured parts except the sleeves, which share a single
// deforming buffer. All poses are reconstructed from the replay sample.
const sides = [-1, 1]
const rimRadius = 0.152,
  gripRadius = 0.016
const column = V(-0.359, 0.848, -0.264)
const tilt = -0.305
const ink = 0x10141b,
  cloth = 0x252d39,
  rubber = 0x161a1f,
  silver = 0xaeb7c6
const red = 0xe91c27,
  ivory = 0xf7f8f6,
  accent = 0xffb81f
const smooth = T.MathUtils.smoothstep

// Reuse the trackside coloured geometry batch. Each pivot costs one
// draw, including trim, on both sides of its mesh.
function builder(batch, root) {
  const colours = new Map()
  function mat(color) {
    if (!colours.has(color))
      colours.set(color, new T.MeshStandardMaterial({ color, roughness: 0.6 }))
    return colours.get(color)
  }
  return function part(
    name,
    model,
    roughness = 0.7,
    metalness = 0.08,
    parent = root,
  ) {
    const pivot = new T.Object3D()
    pivot.name = name
    parent.add(pivot)
    const b = batch(pivot)
    const ops = {}
    for (const key of ['add', 'box', 'rod', 'loft', 'orb', 'path'])
      ops[key] = (color, ...args) => b[key](mat(color), ...args)
    model(ops)
    b.finish(false, true)
    const m = pivot.children[0]
    m.name = name + ' mesh'
    Object.assign(m.material, { roughness, metalness, side: T.DoubleSide })
    return pivot
  }
}
function seats({ loft, box, rod, path, orb }) {
  // Three-spoke quick release shaft actually meets the stationary dash.
  rod(ink, [-0.359, 0.8, -0.425], column.toArray(), 0.062, 0.032, 16)
  rod(silver, [-0.359, 0.83, -0.322], [-0.359, 0.833, -0.311], 0.034, 0.034, 16)
  // Narrow radio console and bank of guarded switches.
  box(cloth, [0, 0.675, -0.21], 0.126, 0.046, 0.334, 0.02)
  box(ink, [0, 0.699, -0.214], 0.105, 0.01, 0.29, 0.005)
  for (const side of sides) {
    for (let i = 0; i < 4; i++)
      box(
        i === 2 ? accent : 0x4c5865,
        [side * 0.022, 0.706, -0.197 - i * 0.034],
        0.032,
        0.007,
        0.022,
        0.002,
      )
    rod(
      silver,
      [side * 0.023, 0.704, -0.132],
      [side * 0.023, 0.722, -0.132],
      0.016,
      0.015,
      10,
    )
    rod(
      ink,
      [side * 0.023, 0.72, -0.132],
      [side * 0.023, 0.724, -0.132],
      0.013,
      0.012,
      10,
    )
  }
  for (const s of sides) {
    const x = 0.359 * s,
      z = s < 0 ? 0.166 : 0.268
    // The sides of the bucket flare around the hips, then tuck in
    // behind the shoulder belts and up to the padded head restraint.
    box(ink, [x, 0.881, z + 0.18], 0.381, 0.517, 0.105, 0.049).rotation.x =
      0.165
    for (const side of sides) {
      box(
        rubber,
        [x + side * 0.166, 1.033, z + 0.116],
        0.068,
        0.212,
        0.139,
        0.034,
      ).rotation.x = 0.145
      box(
        ink,
        [x + side * 0.167, 0.864, z + 0.084],
        0.095,
        0.167,
        0.124,
        0.045,
      ).rotation.x = 0.186
    }
    const rows = [
      [0.551, 0.136, 0.103, -0.06],
      [0.626, 0.154, 0.113, -0.049],
      [0.735, 0.159, 0.11, -0.045],
      [0.791, 0.171, 0.12, -0.032],
      [0.842, 0.194, 0.119, -0.021],
      [0.876, 0.189, 0.104, -0.013],
      [0.903, 0.151, 0.098, 0],
      [0.924, 0.089, 0.083, 0.001],
      [0.943, 0.083, 0.081, 0.001],
    ]
    loft(
      cloth,
      rows.map(([y, rx, rz, d]) =>
        Array.from({ length: 17 }, (_, j) => {
          const a = (TAU * j) / 16
          return [x + rx * Math.sin(a), y, z + d - rz * Math.cos(a)]
        }),
      ),
    )
    for (const hand of sides) {
      // Lap and thighs below the dash.
      orb(
        cloth,
        [x + hand * 0.084, 0.49, z - 0.24],
        0.094,
        0.082,
        0.248,
      ).rotation.x = 0.08
      const belts = [
        [0.116, 0.773, 0.03],
        [0.121, 0.904, 0.114],
        [0.104, 0.928, 0.025],
        [0.103, 0.917, -0.06],
        [0.098, 0.878, -0.111],
        [0.093, 0.83, -0.143],
        [0.083, 0.783, -0.158],
        [0.067, 0.716, -0.158],
        [0.036, 0.629, -0.183],
      ]
      const loop = (offset) =>
        belts.map(([u, y, d]) => [x + hand * (u + offset), y, z + d])
      loft(
        red,
        belts.map(([u, y, d]) =>
          [-0.025, -0.021, 0.021, 0.025].map((edge) => [
            x + hand * (u + edge),
            y,
            z + d + 0.011 * Math.abs(edge / 0.025) ** 3,
          ]),
        ),
      )
      for (const edge of [-0.02, 0.02]) path(0x97111d, loop(edge), 0.0019, 10)
      box(
        silver,
        [x + hand * 0.088, 0.806, z - 0.153],
        0.054,
        0.029,
        0.013,
        0.005,
      ).rotation.z = 0.1 * hand
      box(ink, [x + hand * 0.088, 0.806, z - 0.16], 0.04, 0.012, 0.006)
    }
    rod(ink, [x, 0.636, z - 0.165], [x, 0.636, z - 0.191], 0.057, 0.057, 14)
    rod(silver, [x, 0.636, z - 0.19], [x, 0.636, z - 0.194], 0.039, 0.037, 12)
    rod(red, [x, 0.636, z - 0.194], [x, 0.636, z - 0.198], 0.026, 0.024, 12)
    rod(ink, [x, 0.919, z], [x, 0.956, z], 0.086, 0.077)
    rod(0x454d58, [x, 0.921, z], [x, 0.931, z], 0.088, 0.086)
  }
}

// Separate visor opening, gasket, chin vent, mica brow and ear fasteners.
// The pivot is low in the helmet so the chin follows the neck in pitch.
function helmet({ loft, rod, box }, driver) {
  const white = driver ? 0xe6e6ea : 0x8d9bac,
    stripe = driver ? red : accent
  const rings = (levels, n = 20, span = Math.PI) =>
    levels.map(([dy, rx, rz, offset = 0]) =>
      Array.from({ length: n + 1 }, (_, i) => {
        const a = ((2 * i) / n - 1) * span
        return [rx * Math.sin(a), 0.082 + dy, offset - rz * Math.cos(a)]
      }),
    )
  loft(
    white,
    rings([
      [-0.127, 0.081, 0.106, -0.021],
      [-0.112, 0.11, 0.141, -0.017],
      [-0.071, 0.119, 0.146, -0.013],
      [-0.042, 0.122, 0.15, -0.004],
      [0.03, 0.123, 0.143],
      [0.069, 0.115, 0.135],
      [0.107, 0.088, 0.113],
      [0.133, 0.044, 0.063],
      [0.14, 0, 0],
    ]),
  )
  loft(
    ink,
    rings([
      [-0.126, 0.092, 0.116, -0.023],
      [-0.114, 0.111, 0.145, -0.019],
    ]),
  )
  loft(
    rubber,
    rings(
      [
        [-0.055, 0.124, 0.155, -0.012],
        [-0.043, 0.128, 0.158, -0.01],
        [0.04, 0.126, 0.153, -0.003],
      ],
      20,
      1.73,
    ),
  )
  loft(
    0x101b2c,
    rings(
      [
        [-0.044, 0.13, 0.161, -0.009],
        [-0.028, 0.131, 0.163, -0.008],
        [0.018, 0.132, 0.16, -0.004],
        [0.029, 0.129, 0.157, -0.005],
      ],
      20,
      1.67,
    ),
  )
  loft(
    stripe,
    rings(
      [
        [0.027, 0.131, 0.16, -0.005],
        [0.039, 0.128, 0.156, -0.004],
        [0.048, 0.126, 0.151, -0.001],
      ],
      20,
      1.8,
    ),
  )
  loft(
    white,
    rings(
      [
        [0.048, 0.126, 0.151, -0.001],
        [0.052, 0.123, 0.149, -0.001],
        [0.056, 0.11, 0.12],
      ],
      20,
      1.8,
    ),
  )
  loft(
    ink,
    rings(
      [
        [-0.055, 0.124, 0.155, -0.012],
        [-0.058, 0.118, 0.151, -0.008],
        [-0.059, 0.11, 0.134, -0.004],
      ],
      20,
      1.73,
    ),
  )
  loft(
    ink,
    rings(
      [
        [-0.099, 0.111, 0.153, -0.016],
        [-0.077, 0.121, 0.155, -0.014],
      ],
      10,
      0.68,
    ),
  )
  for (const s of sides) {
    rod(ink, [s * 0.122, 0.078, 0], [s * 0.139, 0.078, 0], 0.027, 0.023, 12)
    rod(silver, [s * 0.139, 0.078, 0], [s * 0.141, 0.078, 0], 0.014, 0.013, 10)
    rod(rubber, [s * 0.141, 0.078, 0], [s * 0.143, 0.078, 0], 0.007, 0.006, 6)
    for (let i = 0; i < 3; i++) {
      const x = s * (0.042 + 0.012 * i)
      const a = Math.asin(x / 0.118)
      box(
        0x525b67,
        [x, -0.006, -0.016 - 0.154 * Math.cos(a)],
        0.006,
        0.012,
        0.005,
      ).rotation.set(0, -s * a, s * 0.27)
    }
    // Crown stripes follow the arc instead of being planar stickers.
    const crown = [
      [0.056, -0.143],
      [0.077, -0.133],
      [0.108, -0.111],
      [0.131, -0.064],
      [0.141, 0],
      [0.13, 0.061],
      [0.108, 0.107],
      [0.079, 0.128],
    ]
    loft(
      stripe,
      crown.map(([y, z]) => [
        [s * 0.011, 0.085 + y, z],
        [s * 0.026, 0.082 + y, z],
      ]),
    )
  }
  box(ink, [0, 0.001, -0.168], 0.062, 0.028, 0.013, 0.006)
  for (let i = 0; i < 3; i++)
    box(0x858a90, [0, -0.007 + 0.007 * i, -0.175], 0.046, 0.002, 0.002)
}
function wheel({ add, box, rod, loft }) {
  add(ink, new T.TorusGeometry(rimRadius, gripRadius, 10, 52))
  add(accent, new T.TorusGeometry(rimRadius, 0.0167, 10, 4, 0.144)).rotation.z =
    Math.PI * 0.5 - 0.072
  for (const s of sides) {
    for (const a of [1.08, 2.053])
      add(
        silver,
        new T.TorusGeometry(rimRadius, 0.01645, 8, 2, 0.032),
      ).rotation.z = s * a
    loft(
      ink,
      [
        [0.02, 0.037, -0.03, -0.012],
        [0.087, 0.025, -0.02, -0.02],
        [0.115, 0.016, -0.012, -0.057],
        [0.135, 0.014, -0.008, -0.073],
      ].map(([x, y, z, d]) => [
        [s * x, -y + d, z],
        [s * x, y + d, z],
        [s * x, y + d, 0],
        [s * x, -y + d, 0],
        [s * x, -y + d, z],
      ]),
    )
    box(0x272e34, [s * 0.078, -0.021, 0.004], 0.053, 0.042, 0.012, 0.006)
    for (let j = 0; j < 2; j++) {
      const x = s * (0.068 + j * 0.019)
      rod(
        j ? silver : s < 0 ? red : accent,
        [x, -0.021, 0.009],
        [x, -0.021, 0.016],
        0.007,
        0.006,
        10,
      )
    }
    box(
      silver,
      [s * 0.094, 0.014, -0.038],
      0.028,
      0.103,
      0.008,
      0.004,
    ).rotation.z = -s * 0.13
  }
  box(ink, [0, -0.093, -0.008], 0.043, 0.115, 0.02, 0.009)
  box(silver, [0, -0.095, 0.002], 0.007, 0.068, 0.003)
  rod(cloth, [0, 0, -0.03], [0, 0, 0.014], 0.051, 0.046, 20)
  rod(ink, [0, 0, 0.014], [0, 0, 0.021], 0.032, 0.029, 20)
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6,
      x = 0.038 * Math.cos(a),
      y = 0.038 * Math.sin(a)
    rod(silver, [x, y, 0.014], [x, y, 0.018], 0.0038, 0.0032, 6)
  }
}

// Grip coordinates follow the wheel centreline. Fingers sweep round its
// actual cross-section, including the far side visible through the glass.
function drivingGloves({ loft, path, orb }) {
  for (const side of sides) {
    const point = (u, r, z) => [
      side * (rimRadius + r) * Math.cos(u / rimRadius),
      (rimRadius + r) * Math.sin(u / rimRadius),
      z,
    ]
    const palm = [
      [-0.05, 0.011, 0, 0.022],
      [-0.047, 0.011, 0.013, 0.023],
      [-0.038, 0.022, 0.029, 0.038],
      [-0.023, 0.024, 0.034, 0.042],
      [0.006, 0.023, 0.035, 0.045],
      [0.031, 0.021, 0.031, 0.041],
      [0.042, 0.018, 0.022, 0.034],
      [0.048, 0.016, 0.008, 0.026],
      [0.05, 0.016, 0, 0.022],
    ]
    loft(
      0x404c59,
      palm.map(([u, r, w, z]) =>
        Array.from({ length: 13 }, (_, i) => {
          const a = (i * TAU) / 12
          return point(
            u,
            r + w * Math.cos(a),
            0.0165 + z * (1 + (w ? Math.sin(a) : 0)) * 0.5,
          )
        }),
      ),
    )
    // Elliptic knuckles, four curled fingers, contrasting padded inserts.
    for (let finger = 0; finger < 4; finger++) {
      const u = 0.0325 - finger * 0.0215
      const loops = Array.from({ length: 16 }, (_, i) => {
        const a = 0.94 - i * 0.286
        const thickness =
          i === 15 ? 0.001 : i === 14 ? 0.008 : i === 0 ? 0.009 : 0.0106
        return Array.from({ length: 9 }, (_, k) => {
          const phi = (TAU * k) / 8
          const radius = 0.02715 + Math.sin(phi) * thickness
          return point(
            u + Math.cos(phi) * thickness,
            radius * Math.cos(a),
            radius * Math.sin(a),
          )
        })
      })
      for (const [from, to, col] of [
        [0, 4, 0x444954],
        [4, 7, ivory],
        [7, 8, red],
        [8, 12, 0xb9bec4],
        [12, 15, cloth],
      ])
        loft(col, loops.slice(from, to + 1))
    }
    // Thumb crosses the inside of the handle above the lateral spoke.
    path(
      0x424c58,
      [
        point(-0.021, 0.014, 0.051),
        point(0.001, -0.006, 0.042),
        point(0.023, -0.027, 0.032),
        point(0.034, -0.046, 0.018),
      ],
      0.015,
      9,
    )
    path(
      ivory,
      [
        point(0.034, -0.046, 0.018),
        point(0.037, -0.05, 0.011),
        point(0.037, -0.051, 0.004),
      ],
      0.012,
      5,
    )
    orb(0x404c59, point(0, 0.016, 0.055), 0.032, 0.035, 0.025)
    orb(ivory, point(0.037, -0.051, 0.004), 0.011, 0.012, 0.012)
    orb(0x424c58, point(0.034, -0.046, 0.018), 0.015, 0.015, 0.015)
    loft(
      red,
      palm
        .slice(2, -2)
        .map(([u, r, w, z]) => [
          point(u, r + 0.72 * w, 0.019 + z * 0.86),
          point(u, r + 0.96 * w, 0.019 + z * 0.64),
        ]),
    )
  }
}

// Both hands stay on the tablet as the observer lifts it to check race
// control, then lowers it into their lap.
function tablet({ box, rod, path, orb }) {
  box(ink, [0, 0, 0], 0.268, 0.177, 0.025, 0.012)
  box(0x304456, [0, 0, 0.013], 0.232, 0.146, 0.005, 0.002)
  box(0x78e2cf, [-0.054, 0.052, 0.017], 0.087, 0.008, 0.002)
  for (let i = 0; i < 5; i++) {
    const w = 0.078 + i * 0.019
    box(
      i === 1 ? accent : silver,
      [w * 0.5 - 0.098, 0.025 - i * 0.017, 0.017],
      w,
      0.005,
      0.002,
    )
    box(0x78e2cf, [0.081, 0.025 - i * 0.017, 0.017], 0.028, 0.005, 0.002)
  }
  for (const s of sides) {
    box(cloth, [s * 0.146, -0.034, -0.004], 0.05, 0.088, 0.067, 0.024)
    for (let i = 0; i < 4; i++) {
      const y = -0.001 - i * 0.021
      rod(
        i === 0 ? silver : 0x657182,
        [s * 0.145, y, -0.0225],
        [s * 0.091, y, -0.0225],
        0.011,
        0.009,
        8,
      )
    }
    path(
      0x77808a,
      [
        [s * 0.148, -0.042, 0.014],
        [s * 0.123, -0.03, 0.029],
        [s * 0.093, 0.005, 0.028],
      ],
      0.013,
      6,
    )
    orb(0x77808a, [s * 0.093, 0.005, 0.028], 0.013, 0.013, 0.013)
    box(ink, [s * 0.145, -0.053, 0.039], 0.068, 0.067, 0.055, 0.018)
  }
}

// A two-link reach solve with the pole directed down and away from the
// ribs. The steering column and the wrist target remain fixed in length.
function solve(arm, anchor) {
  const { wrist, local, shoulder, elbow, axis, pole, side } = arm
  wrist.copy(local).applyQuaternion(anchor.quaternion).add(anchor.position)
  axis.subVectors(wrist, shoulder)
  const span = axis.length()
  axis.multiplyScalar(1 / span)
  pole
    .set(0.28 * side, -1, 0.16)
    .addScaledVector(axis, -pole.dot(axis))
    .normalize()
  const along = (span * span + arm.upper ** 2 - arm.lower ** 2) / (2 * span)
  elbow
    .copy(shoulder)
    .addScaledVector(axis, along)
    .addScaledVector(pole, Math.sqrt(Math.max(0, arm.upper ** 2 - along ** 2)))
}

// One closed ring per section, with a soft turn over each elbow. Adjacent
// rows share normals so the cuff, fabric folds and shoulder deform together.
function sleeves(root, arms) {
  const count = 12,
    points = [],
    rgb = [],
    idx = []
  const rings = [
    // signed distance along the two straight portions, or the fraction
    // around the elbow arc (joint == 1). All radii are in metres.
    [0, 0, 0.026, ink],
    [0, 0.035, 0.038, rubber],
    [0, 0.086, 0.04, rubber],
    [0, 0.094, 0.041, ivory],
    [0, 0.125, 0.041, ivory],
    [0, 0.134, 0.044, red],
    [0, 0.202, 0.044, red],
    [0, 0.213, 0.046, ink],
    [0, 0.229, 0.049, cloth],
    [0, 0.297, 0.047, cloth],
    [0, 0.49, 0.054, cloth],
    [0, 0.594, 0.053, cloth],
    [0, 0.693, 0.059, cloth],
    [1, 0, 0.057, cloth],
    [1, 0.21, 0.061, cloth],
    [1, 0.45, 0.062, cloth],
    [1, 0.69, 0.063, cloth],
    [1, 1, 0.064, cloth],
    [2, 0.295, 0.065, cloth],
    [2, 0.369, 0.06, cloth],
    [2, 0.42, 0.066, cloth],
    [2, 0.597, 0.069, cloth],
    [2, 0.62, 0.072, 0xc4cbd0],
    [2, 0.682, 0.073, 0xc4cbd0],
    [2, 0.699, 0.074, cloth],
    [2, 0.828, 0.078, cloth],
    [2, 0.94, 0.074, cloth],
    [2, 1.056, 0.054, cloth],
    [2, 1.138, 0.009, cloth],
  ]
  for (const arm of arms) {
    arm.base = points.length / 3
    for (const [j, ring] of rings.entries()) {
      const color = new T.Color(ring[3])
      for (let i = 0; i < count; i++) {
        const n = points.length / 3
        const shade = j >= 8 && (i === 3 || i === 4) ? 0.55 : 1
        rgb.push(color.r * shade, color.g * shade, color.b * shade)
        points.push(0, 0, 0)
        const next = i === count - 1 ? n - count + 1 : n + 1
        if (j) idx.push(n - count, next - count, n, next - count, next, n)
      }
    }
  }
  const g = new T.BufferGeometry()
  const p = new T.Float32BufferAttribute(points, 3).setUsage(T.DynamicDrawUsage)
  g.setAttribute('position', p)
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  g.setIndex(idx)
  g.boundingSphere = new T.Sphere(V(0, 0.838, 0), 0.96)
  const mesh = new T.Mesh(
    g,
    new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.81,
      side: T.DoubleSide,
    }),
  )
  mesh.name = 'Safety sleeves'
  mesh.receiveShadow = true
  root.add(mesh)
  const start = V(),
    end = V(),
    center = V(),
    tangent = V(),
    a = V(),
    b = V()
  const cos = [],
    sin = [],
    radii = []
  for (let i = 0; i < count; i++) {
    cos.push(Math.cos((TAU * i) / count))
    sin.push(Math.sin((TAU * i) / count))
  }
  for (const [j, ring] of rings.entries())
    for (let i = 0; i < count; i++)
      radii.push(ring[2] * (1 + 0.024 * Math.sin(j * 2.2 + i * 1.57)))
  return () => {
    for (const { base, wrist, elbow, shoulder, side } of arms) {
      start.lerpVectors(elbow, wrist, 0.236)
      end.lerpVectors(elbow, shoulder, 0.219)
      for (let j = 0; j < rings.length; j++) {
        const [part, t] = rings[j]
        if (part === 0) {
          center.lerpVectors(wrist, elbow, t)
          tangent.subVectors(elbow, wrist)
        } else if (part === 1) {
          center
            .copy(start)
            .multiplyScalar((1 - t) ** 2)
            .addScaledVector(elbow, 2 * t * (1 - t))
            .addScaledVector(end, t * t)
          tangent
            .subVectors(elbow, start)
            .multiplyScalar(1 - t)
            .addScaledVector(end, t)
            .addScaledVector(elbow, -t)
        } else {
          center.lerpVectors(elbow, shoulder, t)
          tangent.subVectors(shoulder, elbow)
        }
        tangent.normalize()
        // Parallel transport the seam across the crook of the elbow.
        if (!j) a.set(side, 0, 0)
        a.addScaledVector(tangent, -a.dot(tangent)).normalize()
        b.crossVectors(tangent, a)
        for (let i = 0; i < count; i++) {
          const f = radii[j * count + i]
          const u = cos[i] * f,
            v = sin[i] * f
          p.setXYZ(
            base + j * count + i,
            center.x + a.x * u + b.x * v,
            center.y + a.y * u + b.y * v,
            center.z + a.z * u + b.z * v,
          )
        }
      }
    }
    p.needsUpdate = true
    g.computeVertexNormals()
  }
}

// Continuous, seekable cues. Only the two glance windows repeat. Steering,
// lean and the view into each bend come from the actual track and wheel pose.
function glance(t, period, start, duration) {
  const dt = (t % period) - start
  return smooth(dt, 0, 0.47) * (1 - smooth(dt, duration - 0.53, duration))
}
export function safetyCabin(car, batch) {
  const root = new T.Object3D()
  root.name = 'Safety cabin'
  car.add(root)
  const part = builder(batch, root)
  part('Safety seats', seats)
  const wheelPivot = part('Safety steering', wheel, 0.49, 0.21)
  wheelPivot.position.copy(column)
  part('Safety driver gloves', drivingGloves, 0.7, 0.02, wheelPivot)
  const pilot = part(
    'Safety driver helmet',
    (ops) => helmet(ops, true),
    0.29,
    0.35,
  )
  const spotter = part(
    'Safety observer helmet',
    (ops) => helmet(ops, false),
    0.32,
    0.3,
  )
  const display = part('Safety timing tablet', tablet, 0.6, 0.2)
  const arms = []
  for (const driver of [true, false])
    for (const side of sides)
      arms.push({
        driver,
        side,
        shoulder: V(
          (driver ? -0.359 : 0.359) + side * 0.171,
          0.852,
          driver ? 0.14 : 0.235,
        ),
        elbow: V(),
        wrist: V(),
        axis: V(),
        pole: V(),
        upper: 0.268,
        lower: 0.238,
        local: driver
          ? V(side * 0.168, 0, 0.065)
          : V(side * 0.145, -0.053, 0.044),
      })
  const deform = sleeves(root, arms)
  return (steer, r) => {
    const t = r.elapsed || 0
    const angle = clamp(steer * 14.5, -1.265, 1.265)
    wheelPivot.rotation.set(tilt, 0, angle, 'XYZ')
    const turn = angle / 1.265
    const roadAhead = clamp(-bend(r.scS + 11) * 6, -0.16, 0.16)
    const mirror = glance(t, 9.7, 2.2, 1.39) * (1 - Math.abs(turn))
    pilot.position.set(
      -0.359 + turn * 0.011,
      0.956 + 0.002 * Math.sin(t * 2.6),
      0.145,
    )
    pilot.rotation.set(
      0.085 * mirror - 0.036,
      turn * 0.18 + roadAhead - 0.29 * mirror,
      -0.078 * turn,
      'YXZ',
    )
    const check = glance(t, 8.61, 3.18, 2.86)
    const radio = glance(t, 11.3, 6.84, 1.93) * (1 - check)
    spotter.position.set(
      0.359 + turn * 0.014,
      0.97 - 0.01 * check,
      0.24 - 0.023 * check,
    )
    spotter.rotation.set(
      -0.044 - 0.474 * check + 0.012 * Math.sin(t * 2.2),
      0.018 + (roadAhead + 0.091 * turn) * (1 - check) + radio * 0.46,
      -turn * 0.056 + 0.069 * radio,
      'YXZ',
    )
    display.position.set(0.359, 0.742 + 0.108 * check, -0.145 - 0.057 * check)
    display.rotation.set(-0.89 + 0.41 * check, -0.035, 0.04 * check)
    for (const arm of arms) solve(arm, arm.driver ? wheelPivot : display)
    deform()
  }
}
