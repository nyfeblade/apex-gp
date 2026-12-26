// A station is seen from the track and from both sides in replays.
// Units are metres. Each part is batched once and shared by all posts.
import * as T from 'three'

const tau = Math.PI * 2
const sides = [-1, 1]

// Profiles specify height, lateral and depth radii, offset and a shade
// for the valley of a fold. Connect whole rings to keep continuous normals.
function stitch(b, m, rows, along = false, count = 18, ripple = 0.0) {
  const pos = [],
    color = [],
    indices = []
  for (let j = 0; j < rows.length; j++) {
    const [h, w, d, x = 0, z = 0, tone = 1] = rows[j]
    for (let k = 0; k < count; k++) {
      const a = (k / count) * tau
      const s = Math.sin(a),
        c = Math.cos(a)
      const fold =
        0.47 * Math.sin(3 * a + h * 17) +
        0.32 * Math.cos(7 * a - 6 * h) +
        0.21 * Math.cos(11 * a + 10 * h)
      const swell = 1 + fold * ripple
      const y = h + ripple * Math.min(0.06, w * 0.7) * Math.sin(a * 2 + h * 7)
      if (along) pos.push(y, x - s * w * swell, z + c * d * swell)
      else pos.push(x + s * w * swell, y, z + c * d * swell)
      const f = tone * (1 + fold * ripple * 2.8) * (0.87 + 0.13 * c)
      color.push(m.color.r * f, m.color.g * f, m.color.b * f)
      if (j === 0) continue
      const i = (j - 1) * count + k,
        next = (j - 1) * count + ((k + 1) % count)
      indices.push(i, next, next + count, i, next + count, i + count)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  if (m.roughness > 0.35)
    g.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return b.add(m, g)
}

export function official(batch, surface) {
  const legs = new T.Group(),
    jacket = new T.Group(),
    head = new T.Group(),
    upper = new T.Group(),
    fore = new T.Group(),
    grip = new T.Group()
  const orange = surface(0xd83b08, 0.85, 0),
    tape = surface(0xd1d5cb, 0.44, 0.2),
    piping = surface(0x72230e, 0.75, 0.02),
    edge = surface(0xf04a0e, 0.78, 0),
    black = surface(0x111520, 0.7, 0.01),
    grey = surface(0x33363b, 0.66, 0.05),
    shell = surface(0xf3f0e5, 0.31, 0.14),
    glass = surface(0x3a4d5c, 0.09, 0.87),
    metal = surface(0x787778, 0.41, 0.3),
    skin = surface(0x925139, 0.74, 0)
  const lower = batch(legs)
  for (const sign of sides) {
    // One boot slightly forward, plantar contact at zero, reinforced toes.
    const x = sign * 0.115,
      z = sign * 0.064
    const boot = (h, w, d, lead = 0, shade = 1) => [h, w, d, x, lead + z, shade]
    stitch(
      lower,
      black,
      [
        boot(0, 0.064, 0.137, 0.049),
        boot(0.018, 0.073, 0.151, 0.049),
        boot(0.036, 0.073, 0.15, 0.049),
        boot(0.044, 0.068, 0.146, 0.049),
        boot(0.073, 0.069, 0.141, 0.045),
        boot(0.089, 0.064, 0.122, 0.026),
        boot(0.101, 0.06, 0.084, 0.01),
        boot(0.142, 0.061, 0.071),
        boot(0.174, 0.058, 0.06),
      ],
      false,
      16,
    )
    for (let j = 0; j < 5; j++)
      lower.box(grey, [x, 0.019, z + 0.184 - 0.056 * j], 0.131, 0.036, 0.033)
    for (let j = 0; j < 4; j++)
      lower.rod(
        grey,
        [x - 0.032, 0.093 + j * 0.01, z + 0.122 - j * 0.016],
        [x + 0.032, 0.093 + j * 0.01, z + 0.122 - j * 0.016],
        0.0045,
        0.0045,
        6,
      )
    const at = (h) => [
      x - sign * Math.max(0, h - 0.43) * 0.036,
      z * (1 - h) + 0.064 * Math.sin(h * 3.53),
    ]
    const trouser = (h, w, d, f) => [h, w, d, ...at(h), f]
    stitch(
      lower,
      orange,
      [
        trouser(0.113, 0.065, 0.073, 0.38),
        trouser(0.137, 0.083, 0.085, 0.81),
        trouser(0.158, 0.079, 0.078, 0.84),
        trouser(0.177, 0.073, 0.081, 0.68),
        trouser(0.193, 0.081, 0.082),
        trouser(0.268, 0.078, 0.078),
        trouser(0.283, 0.074, 0.074, 0.75),
        trouser(0.312, 0.081, 0.078),
        trouser(0.364, 0.079, 0.076, 0.94),
        trouser(0.401, 0.075, 0.071, 0.7),
        trouser(0.424, 0.083, 0.083, 1.06),
        trouser(0.45, 0.075, 0.074, 0.6),
        trouser(0.481, 0.092, 0.084, 0.89),
        trouser(0.527, 0.081, 0.096),
        trouser(0.545, 0.08, 0.083, 0.72),
        trouser(0.58, 0.088, 0.096),
        trouser(0.651, 0.094, 0.098),
        trouser(0.76, 0.101, 0.115),
        trouser(0.824, 0.105, 0.12, 0.86),
        trouser(0.872, 0.094, 0.112, 0.56),
        trouser(0.92, 0.075, 0.089, 0.68),
      ],
      false,
      18,
      0.073,
    )
    stitch(
      lower,
      tape,
      [trouser(0.203, 0.083, 0.085), trouser(0.249, 0.082, 0.083)],
      false,
      18,
      0.06,
    )
    const [cx, cz] = at(0.659)
    lower.box(piping, [cx, 0.655, cz + 0.098], 0.126, 0.134, 0.029, 0.011)
    lower.box(orange, [cx, 0.653, cz + 0.106], 0.119, 0.126, 0.026, 0.01)
    lower.box(edge, [cx, 0.704, cz + 0.119], 0.122, 0.035, 0.019, 0.005)
    lower.rod(
      grey,
      [cx + 0.04 * sign, 0.704, cz + 0.126],
      [cx + 0.04 * sign, 0.704, cz + 0.132],
      0.007,
    )
    lower.path(
      piping,
      [0.25, 0.39, 0.45, 0.52, 0.67, 0.78].map((h) => {
        const [u, v] = at(h)
        return [u + sign * (0.076 + h * 0.023), h, v]
      }),
      0.0038,
      9,
    )
  }
  stitch(
    lower,
    orange,
    [
      [0.753, 0.132, 0.085],
      [0.79, 0.166, 0.12],
      [0.86, 0.192, 0.145, 0, 0, 0.84],
      [0.922, 0.175, 0.128, 0, 0, 0.62],
      [0.95, 0.144, 0.112],
    ],
    false,
    20,
    0.06,
  )
  stitch(lower, black, [
    [0.883, 0.195, 0.15],
    [0.926, 0.187, 0.145],
    [0.938, 0.18, 0.139],
  ])
  lower.box(grey, [0, 0.91, 0.153], 0.078, 0.044, 0.024, 0.004)
  lower.box(metal, [0, 0.91, 0.168], 0.046, 0.025, 0.006)
  for (const sign of sides) {
    lower.box(black, [sign * 0.135, 0.889, 0.109], 0.087, 0.131, 0.058, 0.011)
    lower.box(grey, [sign * 0.135, 0.923, 0.135], 0.085, 0.047, 0.022, 0.005)
  }
  lower.finish(false, true)
  const b = batch(jacket)
  // Cinched waist, ease above the belt, underarm darts and high collar.
  stitch(
    b,
    orange,
    [
      [0.911, 0.168, 0.128, 0, 0, 0.44],
      [0.939, 0.168, 0.135, 0, 0, 0.76],
      [0.956, 0.182, 0.14],
      [0.971, 0.169, 0.128, 0, 0, 0.68],
      [1.012, 0.184, 0.139, 0, 0.005],
      [1.048, 0.164, 0.129, 0, 0.007, 0.74],
      [1.096, 0.176, 0.137, 0, 0.008],
      [1.168, 0.196, 0.151, 0, 0.012],
      [1.231, 0.2, 0.157, 0, 0.017],
      [1.308, 0.196, 0.159, 0, 0.021],
      [1.356, 0.208, 0.143, 0, 0.027, 0.83],
      [1.387, 0.192, 0.123, 0, 0.03, 0.73],
      [1.413, 0.148, 0.099, 0, 0.037, 0.77],
      [1.432, 0.112, 0.087, 0, 0.036, 0.5],
    ],
    false,
    24,
    0.065,
  )
  stitch(
    b,
    tape,
    [
      [1.15, 0.198, 0.155, 0, 0.013],
      [1.198, 0.204, 0.161, 0, 0.015],
    ],
    false,
    24,
    0.067,
  )
  stitch(b, black, [
    [1.397, 0.111, 0.093, 0, 0.036],
    [1.477, 0.088, 0.089, 0, 0.048],
    [1.54, 0.078, 0.08, 0, 0.05],
  ])
  stitch(
    b,
    piping,
    [
      [1.38, 0.147, 0.124, 0, 0.036],
      [1.424, 0.12, 0.108, 0, 0.037],
      [1.458, 0.117, 0.104, 0, 0.041],
      [1.457, 0.094, 0.091, 0, 0.043],
    ],
    false,
    24,
    0.043,
  )
  const zip = [
    [0, 0.928, 0.145],
    [0, 0.965, 0.142],
    [0, 1.05, 0.147],
    [0, 1.18, 0.18],
    [0, 1.325, 0.187],
    [0, 1.4, 0.159],
    [0, 1.451, 0.145],
  ]
  b.path(piping, zip, 0.011, 18)
  b.path(
    grey,
    zip.map(([x, y, z]) => [x, y, z + 0.009]),
    0.004,
    17,
  )
  b.box(metal, [0, 1.385, 0.174], 0.011, 0.031, 0.013)
  for (const sign of sides) {
    b.box(
      piping,
      [sign * 0.086, 1.082, 0.133],
      0.118,
      0.095,
      0.033,
      0.01,
    ).rotation.y = sign * 0.36
    b.box(
      orange,
      [sign * 0.09, 1.082, 0.138],
      0.111,
      0.09,
      0.03,
      0.011,
    ).rotation.y = sign * 0.36
    b.box(
      edge,
      [sign * 0.09, 1.115, 0.15],
      0.114,
      0.022,
      0.019,
      0.006,
    ).rotation.y = sign * 0.36
    b.path(
      tape,
      [
        [sign * 0.139, 1.193, 0.132],
        [sign * 0.14, 1.282, 0.139],
        [sign * 0.145, 1.361, 0.147],
        [sign * 0.145, 1.389, 0.116],
        [sign * 0.142, 1.42, 0.038],
        [sign * 0.139, 1.384, -0.047],
        [sign * 0.14, 1.31, -0.102],
        [sign * 0.14, 1.193, -0.111],
      ],
      0.0145,
      15,
    )
  }
  // Two-way radio, cable run, pocket ID and stitched chest flap.
  b.box(black, [-0.088, 1.269, 0.17], 0.072, 0.113, 0.051, 0.01).rotation.y =
    -0.22
  for (let i = 0; i < 6; i++)
    b.box(
      grey,
      [-0.088, 1.238 + 0.009 * i, 0.197],
      0.047,
      0.004,
      0.005,
    ).rotation.y = -0.22
  b.rod(black, [-0.105, 1.32, 0.165], [-0.127, 1.413, 0.157], 0.006)
  b.path(
    black,
    [
      [-0.09, 1.323, 0.177],
      [-0.124, 1.381, 0.156],
      [-0.139, 1.427, 0.066],
      [-0.13, 1.472, 0.042],
    ],
    0.005,
    9,
  )
  b.box(tape, [0.077, 1.292, 0.174], 0.086, 0.047, 0.009, 0.004).rotation.y =
    0.33
  b.box(black, [0.078, 1.297, 0.179], 0.065, 0.012, 0.006).rotation.y = 0.33
  b.box(piping, [0.081, 1.241, 0.17], 0.096, 0.021, 0.011).rotation.y = 0.33
  // The free hand braces the radio at the sternum. The elbow points out
  // while the forearm crosses the abdomen in front of the zipper.
  const left = (from, to, m, rows, noise = 0.074) => {
    const arm = stitch(b, m, rows, true, 16, noise)
    arm.position.set(...from)
    arm.quaternion.setFromUnitVectors(
      new T.Vector3(1, 0, 0),
      new T.Vector3(...to).sub(arm.position).normalize(),
    )
  }
  const shoulder = [-0.174, 1.331, 0.032],
    elbow = [-0.268, 1.077, 0.135],
    wrist = [-0.13, 1.168, 0.236]
  left(shoulder, elbow, orange, [
    [-0.057, 0.023, 0.024],
    [-0.034, 0.068, 0.066],
    [0.012, 0.093, 0.087],
    [0.054, 0.093, 0.091],
    [0.071, 0.081, 0.08, 0, 0, 0.75],
    [0.087, 0.088, 0.087],
    [0.141, 0.083, 0.082],
    [0.193, 0.076, 0.076],
    [0.216, 0.073, 0.069, 0, 0, 0.53],
    [0.24, 0.084, 0.079],
    [0.261, 0.071, 0.073, 0, 0, 0.67],
    [0.284, 0.08, 0.077],
    [0.312, 0.064, 0.061],
    [0.331, 0.021, 0.021],
  ])
  left(shoulder, elbow, tape, [
    [0.133, 0.088, 0.087],
    [0.182, 0.083, 0.082],
  ])
  left(elbow, wrist, orange, [
    [-0.066, 0.017, 0.02],
    [-0.056, 0.047, 0.045],
    [-0.032, 0.067, 0.068],
    [0.009, 0.077, 0.074],
    [0.039, 0.076, 0.073],
    [0.051, 0.061, 0.062, 0, 0, 0.64],
    [0.082, 0.07, 0.072],
    [0.099, 0.06, 0.066, 0, 0, 0.6],
    [0.123, 0.065, 0.067],
    [0.137, 0.058, 0.058],
    [0.153, 0.051, 0.055],
    [0.165, 0.046, 0.05],
  ])
  left(
    elbow,
    wrist,
    black,
    [
      [0.135, 0.062, 0.062],
      [0.148, 0.062, 0.061],
      [0.172, 0.051, 0.055],
      [0.203, 0.044, 0.044],
    ],
    0.018,
  )
  left(
    elbow,
    wrist,
    grey,
    [
      [0.144, 0.063, 0.064],
      [0.158, 0.059, 0.061],
    ],
    0.018,
  )
  b.orb(black, [-0.105, 1.205, 0.225], 0.05, 0.054, 0.034)
  b.path(
    grey,
    [
      [-0.074, 1.186, 0.227],
      [-0.054, 1.216, 0.231],
      [-0.051, 1.251, 0.212],
    ],
    0.014,
    8,
  )
  for (let j = 0; j < 4; j++) {
    const x = -0.139 + 0.018 * j,
      top = 1.263 + 0.014 * Math.sin(j)
    b.path(
      black,
      [
        [x, 1.205, 0.235],
        [x + 0.005, 1.229, 0.249],
        [x + 0.013, top - 0.015, 0.232],
        [x + 0.018, top, 0.203],
      ],
      0.0118,
      8,
    )
    b.rod(grey, [x, 1.219, 0.253], [x + 0.008, 1.235, 0.255], 0.0085, 0.009, 7)
  }
  b.finish(false, true)
  const helmet = batch(head)
  // The helmet pivots about the base of the neck. Visor lenses wrap
  // around the temples and share the bridge, leaving the cheek exposed.
  stitch(
    helmet,
    skin,
    [
      [0.011, 0.045, 0.041, 0, 0.062, 0.51],
      [0.034, 0.071, 0.077, 0, 0.053, 0.6],
      [0.083, 0.094, 0.098, 0, 0.04],
      [0.135, 0.108, 0.114, 0, 0.014, 0.87],
      [0.206, 0.105, 0.118, 0, 0.002, 0.62],
      [0.26, 0.07, 0.083, 0, 0, 0.44],
    ],
    false,
    22,
  )
  stitch(
    helmet,
    grey,
    [
      [0.006, 0.051, 0.043, 0, 0.059, 0.35],
      [0.019, 0.067, 0.082, 0, 0.047, 0.7],
      [0.052, 0.091, 0.095, 0, 0.057],
      [0.072, 0.097, 0.091, 0, 0.062, 0.67],
      [0.092, 0.1, 0.092, 0, 0.053],
      [0.099, 0.094, 0.091, 0, 0.05, 0.54],
    ],
    false,
    20,
  )
  for (let k = 0; k < 3; k++)
    helmet.path(
      black,
      [
        [-0.075, 0.051 + k * 0.014, 0.107],
        [-0.036, 0.044 + k * 0.014, 0.143],
        [0.004, 0.04 + k * 0.014, 0.153],
        [0.036, 0.044 + k * 0.014, 0.143],
        [0.075, 0.051 + k * 0.014, 0.107],
      ],
      0.0034,
      9,
    )
  // Nose seam is a continuous gusset from the bridge to the front panel.
  helmet.loft(grey, [
    [
      [-0.062, 0.077, 0.127],
      [0, 0.069, 0.155],
      [0.062, 0.077, 0.127],
    ],
    [
      [-0.046, 0.089, 0.138],
      [0, 0.087, 0.167],
      [0.046, 0.089, 0.138],
    ],
    [
      [-0.032, 0.1, 0.135],
      [0, 0.108, 0.16],
      [0.032, 0.1, 0.135],
    ],
    [
      [-0.012, 0.105, 0.127],
      [0, 0.126, 0.141],
      [0.012, 0.105, 0.127],
    ],
  ])
  helmet.path(
    black,
    [
      [-0.018, 0.125, 0.143],
      [0, 0.135, 0.159],
      [0.018, 0.125, 0.143],
    ],
    0.007,
    7,
  )
  helmet.path(
    black,
    [
      [-0.11, 0.157, 0.082],
      [0, 0.16, 0.154],
      [0.11, 0.157, 0.082],
    ],
    0.009,
    10,
  )
  for (const sign of sides) {
    // Moulded goggles, brow trim, hinged ear defenders and adjustment band.
    const arc = (m, top, bottom, depth) => {
      const grid = []
      for (let j = 0; j < 5; j++) {
        const v = j / 4,
          row = []
        for (let i = 0; i < 10; i++) {
          const u = i / 9,
            a = 0.061 + u * 1.216
          row.push([
            sign * 0.121 * Math.sin(a),
            bottom +
              (top - bottom) * v +
              0.009 * Math.cos(a) -
              0.008 * Math.sin(u * Math.PI) * (1 - v),
            depth + 0.121 * Math.cos(a) + 0.007 * Math.sin(Math.PI * v),
          ])
        }
        grid.push(row)
      }
      helmet.loft(m, grid)
    }
    arc(black, 0.17, 0.104, 0.024)
    arc(glass, 0.163, 0.111, 0.028)
    helmet.path(
      grey,
      [
        [sign * 0.007, 0.115, 0.147],
        [sign * 0.031, 0.109, 0.143],
        [sign * 0.076, 0.11, 0.123],
        [sign * 0.112, 0.112, 0.076],
      ],
      0.003,
      8,
    )
    helmet.path(
      black,
      [
        [sign * 0.112, 0.151, 0.063],
        [sign * 0.121, 0.145, 0.022],
        [sign * 0.111, 0.145, -0.047],
      ],
      0.009,
      8,
    )
    helmet.orb(black, [sign * 0.117, 0.106, 0.011], 0.036, 0.076, 0.056)
    helmet.orb(grey, [sign * 0.141, 0.108, 0.01], 0.029, 0.064, 0.05)
    helmet.orb(edge, [sign * 0.158, 0.108, 0.01], 0.014, 0.05, 0.036)
    helmet.rod(
      black,
      [sign * 0.15, 0.114, 0.007],
      [sign * 0.145, 0.222, 0.01],
      0.009,
    )
    helmet.rod(
      metal,
      [sign * 0.172, 0.105, 0.01],
      [sign * 0.177, 0.105, 0.01],
      0.01,
    )
    helmet.path(
      grey,
      [
        [sign * 0.096, 0.11, 0.076],
        [sign * 0.086, 0.06, 0.061],
        [sign * 0.055, 0.016, 0.077],
        [0, 0.008, 0.093],
      ],
      0.0067,
      7,
    )
  }
  stitch(
    helmet,
    shell,
    [
      [0.152, 0.118, 0.134, 0, -0.012],
      [0.167, 0.136, 0.164, 0, 0.023],
      [0.178, 0.138, 0.164, 0, 0.023],
      [0.184, 0.13, 0.14],
      [0.207, 0.129, 0.141],
      [0.244, 0.12, 0.126],
      [0.278, 0.096, 0.099],
      [0.299, 0.058, 0.069],
      [0.309, 0.014, 0.014],
      [0.31, 0.001, 0.001],
    ],
    false,
    28,
  )
  stitch(
    helmet,
    black,
    [
      [0.162, 0.133, 0.163, 0, 0.022],
      [0.167, 0.137, 0.167, 0, 0.023],
    ],
    false,
    28,
  )
  for (const sign of sides) {
    helmet.path(
      shell,
      [
        [sign * 0.038, 0.21, 0.132],
        [sign * 0.043, 0.275, 0.095],
        [sign * 0.04, 0.305, 0.04],
        [sign * 0.04, 0.305, -0.047],
        [sign * 0.047, 0.273, -0.097],
      ],
      0.0084,
      13,
    )
    for (let i = 0; i < 3; i++)
      helmet.box(
        grey,
        [sign * 0.121, 0.233, 0.043 - 0.028 * i],
        0.008,
        0.009,
        0.021,
        0.003,
      ).rotation.z = -sign * 0.33
  }
  helmet.box(edge, [0, 0.22, 0.135], 0.067, 0.03, 0.009, 0.004).rotation.x =
    -0.39
  for (const x of [-0.019, -0.009, 0.001, 0.011])
    helmet
      .box(shell, [x, 0.22, 0.141], 0.005, 0.018, 0.003)
      .rotation.set(-0.39, 0, -0.34)
  helmet.path(
    black,
    [
      [-0.155, 0.095, 0.047],
      [-0.144, 0.026, 0.082],
      [-0.087, 0.014, 0.131],
      [-0.026, 0.028, 0.159],
    ],
    0.0057,
    11,
  )
  helmet.orb(black, [-0.026, 0.031, 0.159], 0.024, 0.014, 0.013)
  helmet.finish(false, true)
  const arm = batch(upper)
  stitch(
    arm,
    orange,
    [
      [-0.067, 0.019, 0.024],
      [-0.054, 0.059, 0.053],
      [-0.025, 0.079, 0.08],
      [0.031, 0.086, 0.087],
      [0.09, 0.085, 0.081],
      [0.107, 0.079, 0.077, 0, 0, 0.79],
      [0.126, 0.082, 0.081],
      [0.214, 0.075, 0.076],
      [0.225, 0.07, 0.066, 0, 0, 0.66],
      [0.239, 0.077, 0.075],
      [0.256, 0.07, 0.071],
      [0.283, 0.076, 0.073],
      [0.31, 0.065, 0.062],
      [0.33, 0.046, 0.048],
    ],
    true,
    16,
    0.069,
  )
  stitch(
    arm,
    tape,
    [
      [0.142, 0.084, 0.084],
      [0.192, 0.081, 0.081],
    ],
    true,
    16,
    0.071,
  )
  arm.path(
    piping,
    [
      [0.019, 0.008, 0.087],
      [0.094, 0.005, 0.084],
      [0.139, 0.003, 0.08],
    ],
    0.0031,
    8,
  )
  arm.path(
    piping,
    [
      [0.196, 0, 0.075],
      [0.244, 0, 0.079],
      [0.296, 0.002, 0.073],
    ],
    0.0031,
    7,
  )
  arm.finish(false, true)
  const sleeve = batch(fore)
  stitch(
    sleeve,
    orange,
    [
      [-0.059, 0.022, 0.023],
      [-0.036, 0.061, 0.058],
      [-0.01, 0.074, 0.073],
      [0.023, 0.074, 0.073],
      [0.041, 0.069, 0.068, 0, 0, 0.68],
      [0.059, 0.079, 0.078],
      [0.108, 0.072, 0.073],
      [0.16, 0.069, 0.064],
      [0.196, 0.057, 0.06, 0, 0, 0.63],
      [0.215, 0.066, 0.064],
      [0.224, 0.06, 0.06],
      [0.237, 0.053, 0.054],
    ],
    true,
    16,
    0.075,
  )
  stitch(
    sleeve,
    tape,
    [
      [0.123, 0.075, 0.073],
      [0.169, 0.069, 0.067],
    ],
    true,
    16,
    0.069,
  )
  stitch(
    sleeve,
    black,
    [
      [0.217, 0.066, 0.066],
      [0.227, 0.066, 0.066],
      [0.238, 0.056, 0.061],
      [0.247, 0.048, 0.047],
      [0.258, 0.04, 0.044, -0.003, -0.008],
      [0.258, 0.028, 0.036, -0.002, -0.011],
    ],
    true,
    16,
  )
  stitch(
    sleeve,
    grey,
    [
      [0.228, 0.066, 0.066],
      [0.242, 0.054, 0.057],
    ],
    true,
    16,
  )
  sleeve.finish(false, true)
  // Curled fingers around a 29 mm wrapped grip. The palm, wrist and
  // shaft share a pivot so the staff cannot slide out as it turns.
  const glove = batch(grip)
  stitch(
    glove,
    black,
    [
      [-0.086, 0.025, 0.03, 0, -0.01],
      [-0.065, 0.042, 0.039, 0, -0.016],
      [-0.05, 0.043, 0.027, 0, -0.03],
      [-0.035, 0.043, 0.022, 0, -0.0365],
      [0.01, 0.04, 0.022, 0, -0.0365],
      [0.036, 0.032, 0.018, 0, -0.0325],
      [0.045, 0.023, 0.013, 0, -0.028],
      [0.046, 0.002, 0.002, 0, -0.026],
    ],
    true,
    16,
  )
  for (let j = 0; j < 4; j++) {
    const x = j * 0.0215 - 0.022
    glove.path(
      black,
      [
        [x, -0.019, -0.029],
        [x, -0.035, 0.008],
        [x, -0.023, 0.033],
        [x, 0.006, 0.036],
        [x, 0.025, 0.018],
      ],
      0.0121,
      9,
    )
    glove.rod(grey, [x, -0.018, 0.034], [x, 0.002, 0.037], 0.009, 0.009, 7)
  }
  glove.path(
    black,
    [
      [-0.044, 0.022, -0.034],
      [-0.029, 0.039, 0.003],
      [-0.005, 0.035, 0.026],
      [0.009, 0.025, 0.035],
    ],
    0.016,
    10,
  )
  glove.rod(
    grey,
    [-0.031, 0.044, 0.009],
    [-0.009, 0.041, 0.022],
    0.011,
    0.011,
    7,
  )
  glove.finish(false, true)
  // Local-space weave stays still on each bent sleeve. Suppress it
  // below pixel scale so threads do not flicker between frames.
  const twill = (shader) => {
    shader.vertexShader =
      'varying vec3 garment;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n garment=position;',
      )
    shader.fragmentShader =
      'varying vec3 garment;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
    float strand=(garment.x+.46*garment.y+.84*garment.z)*1435.;
    float shade=(garment.y-.61*garment.x+.41*garment.z)*1242.;
    float yarn=.075*sin(strand)*sin(shade);
    float close=1.-smoothstep(.54,4.4,max(fwidth(strand),fwidth(shade)));
    diffuseColor.rgb*=1.+close*yarn;
  `,
      )
  }
  for (const group of [legs, jacket, head, upper, fore, grip])
    for (const part of group.children) {
      if (part.material.vertexColors) part.material.onBeforeCompile = twill
      part.castShadow = true
    }
  return { legs, jacket, head, upper, fore, grip }
}
