import {
  finishHelmet,
  helmetTrim,
  grain,
  clothFinish,
  badge,
  briefing,
} from './cabin-trim.js'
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
// draw, including trim, on both sides of its mesh. Shells and displays use separate finishes.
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
      // A padded strap rounded over the shoulder. Derive piping, selvedge
      // and adjuster from the same spline so the trim follows the webbing.
      const belt = new T.CatmullRomCurve3(
        [
          [0.116, 0.773, 0.03],
          [0.121, 0.904, 0.114],
          [0.104, 0.933, 0.025],
          [0.103, 0.922, -0.06],
          [0.098, 0.884, -0.111],
          [0.093, 0.83, -0.143],
          [0.083, 0.783, -0.158],
          [0.067, 0.716, -0.158],
          [0.036, 0.629, -0.183],
        ].map(([u, y, d]) => V(x + hand * u, y, z + d)),
      )
      const strap = (t, edge, lift = 0) => {
        const p = belt.getPoint(t),
          normal = belt
            .getTangent(t)
            .cross(V(-1, 0, 0))
            .normalize()
        p.x += edge * hand
        return p.addScaledVector(normal, lift).toArray()
      }
      const web = (c, profile, from = 0, to = 1, n = 23) =>
        loft(
          c,
          Array.from({ length: n + 1 }, (_, i) =>
            profile.map(([u, h]) => strap(from + (i * (to - from)) / n, u, h)),
          ),
        )
      web(
        0x350b12,
        [
          [-0.029, -0.015],
          [-0.029, 0.001],
          [-0.02, 0.003],
          [0.02, 0.003],
          [0.029, 0.001],
          [0.029, -0.015],
        ],
        0.1,
        0.76,
        17,
      )
      web(red, [
        [-0.025, -0.003],
        [-0.025, 0.004],
        [-0.021, 0.006],
        [0, 0.007],
        [0.021, 0.006],
        [0.025, 0.004],
        [0.025, -0.003],
      ])
      for (const edge of sides) {
        web(0x961423, [
          [edge * 0.02, 0.0063],
          [edge * 0.022, 0.0069],
        ])
        web(0xfb8376, [
          [edge * 0.018, 0.0074],
          [edge * 0.0188, 0.0074],
        ])
      }
      web(
        ink,
        [
          [-0.017, 0.0075],
          [0.017, 0.0075],
        ],
        0.31,
        0.567,
        8,
      )
      web(
        0xd5d9df,
        [
          [-0.016, 0.008],
          [0.016, 0.008],
        ],
        0.49,
        0.502,
        1,
      )
      web(
        red,
        [
          [-0.016, 0.008],
          [0.016, 0.008],
        ],
        0.506,
        0.518,
        1,
      )
      for (let j = 0; j < 3; j++)
        web(
          j === 2 ? ivory : red,
          [
            [-0.009 + j * 0.007, 0.008],
            [-0.004 + j * 0.007, 0.008],
          ],
          0.396,
          0.462,
          4,
        )
      const adjust = (c, t, lift, w, h, d, r = 0) => {
        const o = box(c, strap(t, 0, lift), w, h, d, r)
        o.rotation.set(0.3, 0, -0.18 * hand)
      }
      adjust(0x939ca8, 0.686, 0.008, 0.059, 0.035, 0.015, 0.005)
      adjust(ink, 0.686, 0.015, 0.05, 0.027, 0.003)
      adjust(0x8f0a1d, 0.686, 0.017, 0.044, 0.017, 0.003)
      adjust(silver, 0.686, 0.019, 0.047, 0.005, 0.004)
      web(
        0xc11926,
        [
          [-0.021, 0.018],
          [0.021, 0.018],
        ],
        0.699,
        0.794,
        4,
      )
      web(
        ink,
        [
          [-0.021, 0.019],
          [0.021, 0.019],
        ],
        0.761,
        0.777,
        1,
      )
    }
    const seam = rows
      .slice(1, -1)
      .map(([y, rx, rz, d]) => [x, y, z + d - rz - 0.002])
    path(ink, seam, 0.007, 14)
    path(
      0x727b82,
      seam.map(([u, y, w]) => [u, y, w - 0.006]),
      0.0016,
      14,
    )
    box(silver, [x, 0.865, z - 0.143], 0.01, 0.024, 0.004).rotation.x = 0.48
    rod(ink, [x, 0.636, z - 0.165], [x, 0.636, z - 0.191], 0.057, 0.057, 14)
    rod(silver, [x, 0.636, z - 0.19], [x, 0.636, z - 0.194], 0.039, 0.037, 12)
    rod(red, [x, 0.636, z - 0.194], [x, 0.636, z - 0.198], 0.026, 0.024, 12)
    rod(ink, [x, 0.919, z], [x, 0.956, z], 0.086, 0.077)
    rod(0x454d58, [x, 0.921, z], [x, 0.931, z], 0.088, 0.086)
  }
}

function wheel({ add, box, rod, loft, path }) {
  const rim = new T.TorusGeometry(rimRadius, gripRadius, 14, 84)
  const p = rim.attributes.position
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i)
    if (y < -0.112) p.setY(i, -0.112 + (y + 0.112) * 0.66)
  }
  rim.computeVertexNormals()
  add(0x1a1b1e, rim)
  for (const [a, span, col] of [
    [-0.066, 0.132, accent],
    [-0.097, 0.015, ivory],
    [0.082, 0.015, ivory],
  ])
    add(col, new T.TorusGeometry(rimRadius, 0.0167, 14, 4, span)).rotation.z =
      Math.PI * 0.5 + a
  const stud = (col, x, y, z, r, h, n = 12) =>
    rod(col, [x, y, z], [x, y, z + h], r, r * 0.96, n)
  for (const s of sides) {
    // Top-stitched seam on the inner face of the wheel.
    const edge = (a, r) => [s * r * Math.cos(a), r * Math.sin(a), 0.0116]
    path(
      0x862c32,
      Array.from({ length: 21 }, (_, i) => edge(0.292 + 0.059 * i, 0.1406)),
      0.00092,
      24,
    )
    for (let j = 0; j < 18; j++) {
      const a = 0.353 + 0.061 * j
      rod(
        0xe36160,
        edge(a, 0.1404),
        edge(a + 0.024, 0.1408),
        0.00075,
        0.0007,
        4,
      )
    }
    // A dished three-spoke wheel. The grip side of the spoke is recessed
    // to leave room for the lower finger joints.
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
    box(0x444c57, [s * 0.076, -0.021, 0.003], 0.057, 0.045, 0.012, 0.005)
    box(ink, [s * 0.076, -0.021, 0.007], 0.054, 0.042, 0.008, 0.003)
    for (let j = 0; j < 2; j++) {
      const x = s * (0.065 + j * 0.022),
        y = -0.02
      stud(0x73808c, x, y, 0.011, 0.0094, 0.002)
      stud(ink, x, y, 0.013, 0.0082, 0.002)
      stud(
        j ? (s > 0 ? 0x2089d5 : ivory) : s > 0 ? accent : red,
        x,
        y,
        0.015,
        0.006,
        0.0035,
      )
      box(j && s < 0 ? ink : ivory, [x, y, 0.0185], 0.005, 0.001, 0.0007)
      if (j) box(s < 0 ? ink : ivory, [x, y, 0.0185], 0.001, 0.005, 0.0007)
      stud(silver, x, -0.036, 0.011, 0.0016, 0.0007, 6)
      box(
        j ? silver : s < 0 ? red : accent,
        [x, -0.006, 0.0113],
        0.011,
        0.0011,
        0.001,
      )
    }
    // Bent paddle arms attach to the steering boss on the dash side.
    rod(
      0x4c5158,
      [s * 0.026, 0, -0.029],
      [s * 0.091, 0.002, -0.042],
      0.006,
      0.008,
      8,
    )
    const paddle = (c, z, w, h, d) => {
      box(c, [s * 0.094, 0.014, z], w, h, d, 0.002).rotation.z = -s * 0.13
    }
    paddle(0x808c9c, -0.038, 0.028, 0.103, 0.008)
    paddle(ink, -0.034, 0.025, 0.097, 0.003)
    paddle(0x31343f, -0.042, 0.025, 0.097, 0.003)
    for (const z of [-0.044, -0.032]) {
      box(ivory, [s * 0.098, 0.047, z], 0.013, 0.002, 0.001)
      if (s > 0) box(ivory, [s * 0.098, 0.047, z], 0.002, 0.013, 0.001)
      stud(0x747e85, s * 0.093, 0.003, z, 0.004, 0.001, 8)
    }
    for (let i = 0; i < 3; i++)
      box(
        0x666d73,
        [s * (0.09 + i * 0.0006), -0.023 + i * 0.005, -0.032],
        0.014,
        0.0017,
        0.001,
      )
  }
  box(ink, [0, -0.083, -0.008], 0.041, 0.101, 0.02, 0.006)
  box(0x49535c, [0, -0.09, 0.002], 0.03, 0.075, 0.003)
  box(ink, [0, -0.089, 0.004], 0.026, 0.068, 0.002)
  for (const y of [-0.07, -0.105]) {
    stud(0x636e7a, 0, y, 0.005, 0.011, 0.002, 20)
    stud(ink, 0, y, 0.007, 0.008, 0.006, 16)
    box(
      y === -0.07 ? red : accent,
      [0, y, 0.014],
      0.004,
      0.016,
      0.004,
      0.001,
    ).rotation.z = y === -0.07 ? 0.42 : -0.9
    for (let i = 0; i < 7; i++) {
      const a = (i - 3) * 0.63
      box(
        ivory,
        [0.012 * Math.sin(a), y + 0.012 * Math.cos(a), 0.006],
        0.001,
        0.003,
        0.001,
      ).rotation.z = -a
    }
  }
  stud(ink, 0, 0, -0.035, 0.05, 0.043, 36)
  stud(0x373e46, 0, 0, 0.008, 0.047, 0.006, 36)
  stud(ink, 0, 0, 0.014, 0.031, 0.005, 36)
  stud(silver, 0, 0, 0.019, 0.027, 0.002, 32)
  stud(ink, 0, 0, 0.021, 0.026, 0.0015, 32)
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6,
      x = 0.038 * Math.cos(a),
      y = 0.038 * Math.sin(a)
    stud(ink, x, y, 0.014, 0.005, 0.001)
    stud(silver, x, y, 0.015, 0.004, 0.0016)
    stud(ink, x, y, 0.0166, 0.002, 0.0002, 6)
  }
}

// Local u is distance around the rim, r across it and z toward the driver.
// Each finger follows the same cross-section the rim is built around.
function drivingGloves({ loft, path }) {
  for (const side of sides) {
    const point = (u, r, z) => [
      side * (rimRadius + r) * Math.cos(u / rimRadius),
      (rimRadius + r) * Math.sin(u / rimRadius),
      z,
    ]
    // Wrist, thenar pad and knuckles form one tapered shell.
    const rows = [
      [0.095, 0.016, 0, 0, 0],
      [0.091, 0.016, 0.021, 0.021, -0.001],
      [0.084, 0.016, 0.029, 0.029, -0.001],
      [0.072, 0.016, 0.032, 0.032, 0],
      [0.057, 0.018, 0.033, 0.038, 0.002],
      [0.042, 0.022, 0.032, 0.042, 0.002],
      [0.031, 0.023, 0.029, 0.043, 0.001],
      [0.022, 0.023, 0.023, 0.043, 0],
      [0.017, 0.021, 0.016, 0.039, -0.002],
      [0.0167, 0.022, 0, 0, 0],
    ]
    const pad = ([z, r, w, h, u], a, f = 0) =>
      point(u + (h + f) * Math.sin(a), r + (w + f) * Math.cos(a), z)
    loft(
      0x353e4b,
      rows.map((row) =>
        Array.from({ length: 17 }, (_, k) => pad(row, (TAU * k) / 16)),
      ),
    )
    const back = rows.slice(3, 8)
    loft(
      ink,
      back.map((row) =>
        Array.from({ length: 9 }, (_, i) => pad(row, -1.15 + i * 0.288, 0.001)),
      ),
    )
    for (const s of sides) {
      path(
        red,
        back.map((row) => pad(row, s * 1.11, 0.00053)),
        0.0017,
        7,
      )
      path(
        silver,
        back.map((row) => pad(row, s * 1.27, 0.00018)),
        0.00062,
        7,
      )
    }
    for (let k = 0; k < 4; k++) {
      const a = (k - 1.5) * 0.495
      loft(
        k === 3 ? red : ivory,
        back
          .slice(1)
          .map((row, j) =>
            [-1, 0, 1].map((s) =>
              pad(row, a + s * (j === 0 ? 0.058 : 0.16), s ? 0.0012 : 0.0037),
            ),
          ),
      )
    }
    // Curled fingers with grippy palms and contrasting outer knuckle pads.
    for (let finger = 0; finger < 4; finger++) {
      const u = 0.0325 - finger * 0.0215
      const loops = Array.from({ length: 17 }, (_, i) => {
        const a = 1.014 - i * (finger === 3 ? 0.253 : 0.271)
        const size =
          (finger === 3 ? 0.00965 : 0.0106) *
          (i === 16
            ? 0.08
            : i === 15
              ? 0.68
              : i === 14
                ? 0.9
                : i === 0
                  ? 0.86
                  : 1)
        return Array.from({ length: 11 }, (_, k) => {
          const phi = (TAU * k) / 10
          const r =
            0.01655 +
            size * (1 + Math.sin(phi)) +
            0.0005 * Math.max(0, 1 - Math.abs(i - 5) / 2)
          return point(
            u + Math.cos(phi) * size,
            r * Math.cos(a),
            r * Math.sin(a),
          )
        })
      })
      for (const [from, to, col] of [
        [0, 4, cloth],
        [4, 6, 0x747982],
        [6, 7, red],
        [7, 10, 0xd9dee2],
        [10, 11, rubber],
        [11, 13, 0x68707b],
        [13, 16, cloth],
      ])
        loft(col, loops.slice(from, to + 1))
      loft(
        ink,
        loops
          .slice(3, 12)
          .map((r) =>
            r
              .slice(2, 5)
              .map(([x, y, z]) => [x + side * 0.0005, y, z - 0.0006]),
          ),
      )
    }
    // Continuous thumb web and distal pad, bending over the inner spoke.
    const thumb = [
      [-0.018, 0.012, 0.059, 0.018],
      [-0.004, 0.002, 0.053, 0.021],
      [0.01, -0.013, 0.044, 0.019],
      [0.021, -0.026, 0.034, 0.015],
      [0.03, -0.038, 0.027, 0.015],
      [0.034, -0.045, 0.021, 0.014],
      [0.036, -0.049, 0.014, 0.0125],
      [0.037, -0.051, 0.004, 0.011],
      [0.037, -0.051, -0.002, 0.009],
      [0.037, -0.051, -0.006, 0.004],
      [0.037, -0.051, -0.007, 0],
    ]
    const centres = thumb.map(([u, r, z]) => V(...point(u, r, z)))
    const shape = thumb.map(([, , , r], i) => {
      const dir = centres[Math.min(i + 1, thumb.length - 1)]
        .clone()
        .sub(centres[Math.max(i - 1, 0)])
        .normalize()
      const a = V(0, side, 0).cross(dir).normalize(),
        b = dir.clone().cross(a).multiplyScalar(side)
      return Array.from({ length: 13 }, (_, k) => {
        const phi = (k * TAU) / 12
        return centres[i]
          .clone()
          .addScaledVector(a, Math.cos(phi) * r)
          .addScaledVector(b, Math.sin(phi) * r)
          .toArray()
      })
    })
    for (const [from, to, col] of [
      [0, 3, 0x353e4b],
      [3, 4, cloth],
      [4, 5, red],
      [5, 7, ivory],
      [7, 11, 0x747982],
    ])
      loft(col, shape.slice(from, to + 1))
    for (const j of [2, 7])
      path(
        ink,
        shape.slice(1, 9).map((r) => r[j]),
        0.00073,
        9,
      )
    // Ribbed insert on the side facing the driver's thumb.
    const insert = rows.slice(3, 7)
    loft(
      0x1c2430,
      insert.map((row, i) =>
        Array.from({ length: 6 }, (_, k) => pad(row, 1.26 + k * 0.15, 0.00095)),
      ),
    )
    for (let k = 0; k < 3; k++)
      loft(
        k === 2 ? ivory : 0xc22330,
        insert
          .slice(0, 3)
          .map((row, j) =>
            [0, 1].map((q) =>
              pad(row, 1.36 + k * 0.205 + j * 0.05 + 0.091 * q, 0.00148),
            ),
          ),
      )
  }
}

// Both hands stay on the tablet as the observer lifts it to check race
// control, then lowers it into their lap.
function tablet({ box, loft }) {
  box(ink, [0, 0, 0], 0.268, 0.177, 0.025, 0.012)
  for (const s of sides) {
    // Fingers curl around the edge of the 25 mm rugged tablet, staying
    // against its back while the thumb braces the other side of the bezel.
    const palm = [
      [0.145, -0.053, 0.065, 0, 0],
      [0.145, -0.053, 0.054, 0.027, 0.031],
      [0.147, -0.047, 0.037, 0.029, 0.034],
      [0.152, -0.039, 0.026, 0.021, 0.041],
      [0.157, -0.034, 0.013, 0.02, 0.043],
      [0.158, -0.034, 0, 0.02, 0.042],
      [0.156, -0.034, -0.015, 0.018, 0.042],
      [0.149, -0.034, -0.023, 0.014, 0.038],
      [0.144, -0.034, -0.027, 0, 0],
    ]
    const hand = ([x, y, z, w, h], a, lift = 0) => [
      s * (x + (w + lift) * Math.cos(a)),
      y + (h + lift) * Math.sin(a),
      z,
    ]
    loft(
      cloth,
      palm.map((r) =>
        Array.from({ length: 13 }, (_, i) => hand(r, (TAU * i) / 12)),
      ),
    )
    for (const j of [-1, 1]) {
      loft(
        j > 0 ? red : ivory,
        palm
          .slice(2, -1)
          .map((r) =>
            [-1, 0, 1].map((k) =>
              hand(r, 0.51 * j + 0.16 * k, k ? 0.0009 : 0.0018),
            ),
          ),
      )
    }
    for (let i = 0; i < 4; i++) {
      const y = -0.002 - i * 0.021,
        reach = [0.058, 0.063, 0.057, 0.047][i]
      const loops = [0, 0.18, 0.36, 0.42, 0.59, 0.78, 0.89, 0.964, 1].map(
        (u, k) => {
          const r = k === 8 ? 0 : k === 7 ? 0.006 : k === 6 ? 0.009 : 0.0102
          const x = 0.156 - reach * u
          return Array.from({ length: 9 }, (_, j) => {
            const a = (TAU * j) / 8
            return [
              s * x,
              y + Math.cos(a) * r + 0.006 * (1 - i * 0.48) * u,
              -0.013 -
                r * (1 + Math.sin(a)) +
                0.012 * (1 - Math.min(1, u * 2.9)) ** 2,
            ]
          })
        },
      )
      for (const [from, to, col] of [
        [0, 1, cloth],
        [1, 2, 0x848d99],
        [2, 3, red],
        [3, 5, 0xc3ccce],
        [5, 6, rubber],
        [6, 8, cloth],
      ])
        loft(col, loops.slice(from, to + 1))
    }
    const web = [
      [0.15, -0.047, 0.037, 0.018],
      [0.139, -0.041, 0.034, 0.019],
      [0.121, -0.024, 0.033, 0.015],
      [0.11, -0.012, 0.031, 0.014],
      [0.103, -0.005, 0.031, 0.013],
      [0.095, 0.003, 0.031, 0.012],
      [0.089, 0.008, 0.031, 0.01],
      [0.085, 0.012, 0.031, 0.005],
      [0.084, 0.013, 0.031, 0],
    ].map(([x, y, z, r]) =>
      Array.from({ length: 11 }, (_, k) => {
        const a = (TAU * k) / 10,
          v = Math.cos(a) * r * 0.707
        return [s * (x + v), y + v, z + Math.sin(a) * r]
      }),
    )
    for (const [from, to, col] of [
      [0, 3, 0x353e4b],
      [3, 4, red],
      [4, 5, ivory],
      [5, 8, 0x859098],
    ])
      loft(col, web.slice(from, to + 1))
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
function sleeves(root, arms, tex) {
  const count = 12,
    points = [],
    rgb = [],
    uv = [],
    idx = []
  const rings = [
    // signed distance along the two straight portions, or the fraction
    // around the elbow arc (joint == 1). All radii are in metres.
    [0, 0, 0.013, ink],
    [0, 0.009, 0.028, ink],
    [0, 0.025, 0.036, rubber],
    [0, 0.042, 0.038, 0x343a45],
    [0, 0.05, 0.039, ink],
    [0, 0.066, 0.037, rubber],
    [0, 0.086, 0.04, rubber],
    [0, 0.094, 0.041, ivory],
    [0, 0.125, 0.041, ivory],
    [0, 0.134, 0.044, red],
    [0, 0.15, 0.044, red],
    [0, 0.157, 0.044, 0x7c1726],
    [0, 0.169, 0.044, red],
    [0, 0.202, 0.044, red],
    [0, 0.213, 0.046, ink],
    [0, 0.229, 0.049, cloth],
    [0, 0.297, 0.047, cloth],
    [0, 0.371, 0.052, cloth],
    [0, 0.391, 0.05, 0x1e2633],
    [0, 0.41, 0.051, cloth],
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
        const shade =
          ring[3] === cloth
            ? i === 3 || i === 4
              ? 0.57
              : i === 9
                ? 1.34
                : 1
            : 1
        uv.push(i * 0.5, j * 0.33)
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
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.boundingSphere = new T.Sphere(V(0, 0.838, 0), 0.96)
  const mesh = new T.Mesh(
    g,
    new T.MeshStandardMaterial({
      vertexColors: true,
      map: tex,
      bumpMap: tex,
      bumpScale: 0.00023,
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
      radii.push(
        ring[2] *
          (1 +
            (ring[3] === cloth ? 0.052 : 0.014) * Math.sin(j * 2.2 + i * 1.57)),
      )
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
  const tex = grain()
  clothFinish(part('Safety seats', seats), tex)
  const wheelPivot = part('Safety steering', wheel, 0.49, 0.21)
  wheelPivot.position.copy(column)
  clothFinish(wheelPivot, tex, 0.034)
  badge(wheelPivot)
  clothFinish(
    part('Safety driver gloves', drivingGloves, 0.7, 0.02, wheelPivot),
    tex,
    0.038,
  )
  const pilot = part('Safety driver helmet', helmetTrim, 0.29, 0.35)
  const spotter = part('Safety observer helmet', helmetTrim, 0.32, 0.3)
  finishHelmet(pilot, true)
  finishHelmet(spotter, false)
  const display = part('Safety timing tablet', tablet, 0.6, 0.2)
  clothFinish(display, tex, 0.04)
  briefing(display)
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
  const deform = sleeves(root, arms, tex)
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
