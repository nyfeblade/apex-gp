import * as T from 'three'
import {
  mergeVertices,
  mergeGeometries,
} from 'three/addons/utils/BufferGeometryUtils.js'
import { MeshBVH } from 'three-mesh-bvh'
import { writeFileSync, readFileSync } from 'node:fs'
import { deflateSync } from 'fflate'
import path from 'node:path'
const { blank, build } = await import(
  path.resolve(process.env.OPENWELD, 'src/engine.js')
)
const scene = blank()
scene.name = 'Apex GP • Veloce 27'
scene.materials = {}
function mat(id, color, roughness, metalness = 0, clearcoat = 0) {
  scene.materials[id] = {
    color,
    roughness,
    metalness,
    clearcoat,
    clearcoatRoughness: 0.14,
  }
}
for (let key of [
  'Scarlet',
  'Cowl',
  'Nose',
  'Pontoon',
  'Vane',
  'Blade',
  'Side',
  'Crown',
  'Pods',
  'Fin',
  'Keel',
  'Fore',
  'Flap',
])
  mat(key, '#e70b18', 0.249, 0.255, 0.59)
mat('Yoke', '#15161d', 0.49, 0.17)
mat('Hands', '#252631', 0.74, 0.06)
mat('Ink', '#090c12', 0.35, 0.35)
mat('Halo', '#15161a', 0.42, 0.43, 0.25)
mat('Aero', '#101119', 0.28, 0.48, 0.4)
mat('Carbon', '#1e1e23', 0.48, 0.4)
mat('Gold', '#feaf21', 0.3, 0.44)
mat('Alloy', '#828188', 0.29, 0.86)
mat('Magnesium', '#383b45', 0.32, 0.78)
mat('Pits', '#030306', 0.96)
mat('Rubber', '#1b1c1e', 0.68)
mat('Blue', '#1249b5', 0.34, 0.45, 0.8)
mat('Bone', '#fafafa', 0.32, 0.25, 0.8)
mat('Visor', '#ffaa28', 0.11, 0.95, 0.8)
mat('Titanium', '#aa8963', 0.28, 0.87)
mat('CarbonEdge', '#24272a', 0.43, 0.55)
mat('Tail', '#ff0c0a', 0.24)
mat('Indigo', '#372881', 0.21, 0.5)
let parent
function group(id, p) {
  scene.nodes.push({ id, kind: 'group', p })
  parent = id
}
function part(name, mat, geo, p, r, s) {
  scene.nodes.push({
    id: name + '_' + scene.nodes.length,
    kind: 'mesh',
    geo,
    mat,
    p,
    r,
    s,
    parent,
  })
}
const box = (name, m, p, size, rad = 0, r) =>
  part(
    name,
    m,
    rad
      ? { type: 'round', size, radius: rad, detail: 1 }
      : { type: 'box', size },
    p,
    r,
  )
const egg = (name, m, p, s, r, seg = 26) =>
  part(name, m, { type: 'sphere', radius: 1, segments: seg }, p, r, s)
function line(
  name,
  m,
  radius,
  points,
  segments = points.length > 2 ? 18 : 1,
  sides = 8,
) {
  part(name, m, {
    type: 'tube',
    radius,
    points,
    segments: Math.max(3, segments),
    sides,
  })
}
function cyl(name, m, p, radius, height, r, segments = 24) {
  part(name, m, { type: 'cylinder', height, radius, segments }, p, r)
}
function ring(name, m, p, radius, tube, r, segments = 52) {
  part(name, m, { type: 'torus', radius, tube, segments, sides: 6 }, p, r)
}
// Stations use distance from the axle datum, half beam, sill and crown.
function shell(name, m, power, stations, segments = 36) {
  let rings = stations.map(([z, xr, y1, y2, x = 0]) => [
    z,
    xr,
    (y2 - y1) / 2,
    x,
    -(y1 + y2) / 2,
  ])
  part(name, m, { type: 'loft', rings, power, segments }, [0, 0, 0], [90, 0, 0])
}
function plate(name, m, x, h, profile, bevel = 0.002) {
  part(
    name,
    m,
    {
      type: 'extrude',
      height: h,
      points: profile.map(([z, y]) => [-z, y]),
      bevel,
      detail: 1,
    },
    [x, 0, 0],
    [0, 90, 0],
  )
}
group('Monocoque')
shell('Undertray', 'Carbon', 7, [
  [-1.21, 0.195, 0.114, 0.16],
  [-0.77, 0.945, 0.064, 0.142],
  [-0.43, 0.975, 0.049, 0.095],
  [1.24, 0.969, 0.05, 0.089],
  [1.55, 0.634, 0.06, 0.107],
  [1.85, 0.572, 0.069, 0.12],
  [2.45, 0.485, 0.176, 0.222],
])
shell('Spine', 'Ink', 4, [
  [-2.5, 0.09, 0.124, 0.195],
  [-1.4, 0.17, 0.18, 0.38],
  [-0.62, 0.327, 0.104, 0.41],
  [1.53, 0.348, 0.105, 0.46],
  [2.11, 0.217, 0.16, 0.34],
  [2.29, 0.153, 0.209, 0.314],
])
shell(
  'CrashCone',
  'Nose',
  3.15,
  [
    [-2.785, 0.054, 0.19, 0.214],
    [-2.769, 0.087, 0.154, 0.236],
    [-2.691, 0.105, 0.145, 0.265],
    [-2.51, 0.11, 0.156, 0.288],
    [-2.19, 0.122, 0.194, 0.35],
    [-1.89, 0.149, 0.212, 0.427],
    [-1.64, 0.163, 0.232, 0.473],
    [-1.3, 0.213, 0.231, 0.541],
    [-0.975, 0.257, 0.17, 0.603],
    [-0.79, 0.282, 0.121, 0.622],
    [-0.66, 0.302, 0.115, 0.614],
    [-0.49, 0.317, 0.109, 0.565],
    [-0.31, 0.295, 0.135, 0.45],
    [0.6, 0.246, 0.129, 0.391],
  ],
  48,
)
shell('SurvivalCell', 'Scarlet', 3.5, [
  [-0.65, 0.29, 0.231, 0.54],
  [-0.36, 0.334, 0.158, 0.549],
  [-0.21, 0.346, 0.133, 0.522],
  [0.56, 0.365, 0.134, 0.564],
  [1.2, 0.237, 0.132, 0.497],
  [1.86, 0.177, 0.176, 0.416],
])
egg('Cockpit', 'Pits', [0, 0.525, -0.078], [0.29, 0.065, 0.579])
shell(
  'Airbox',
  'Cowl',
  2.24,
  [
    [0.224, 0.165, 0.38, 0.663],
    [0.251, 0.17, 0.47, 0.958],
    [0.29, 0.173, 0.477, 1.032],
    [0.372, 0.184, 0.462, 1.055],
    [0.579, 0.212, 0.354, 1.011],
    [0.836, 0.245, 0.228, 0.952],
    [1.202, 0.218, 0.195, 0.826],
    [1.546, 0.153, 0.202, 0.69],
    [1.885, 0.127, 0.211, 0.546],
    [2.039, 0.102, 0.241, 0.484],
    [2.103, 0.096, 0.292, 0.464],
  ],
  44,
)
plate(
  'Spur',
  'Cowl',
  0,
  0.018,
  [
    [0.42, 0.963],
    [0.43, 1.048],
    [0.753, 1.027],
    [1.435, 0.88],
    [1.914, 0.678],
    [1.915, 0.472],
    [1.45, 0.513],
  ],
  0.005,
)
shell('Rollhoop', 'Ink', 2.8, [
  [0.183, 0.12, 0.835, 1.019],
  [0.207, 0.146, 0.823, 1.043],
  [0.294, 0.166, 0.769, 1.027],
  [0.31, 0.147, 0.77, 0.99],
])
egg('Induction', 'Pits', [0, 0.925, 0.178], [0.116, 0.019, 0.08], [90, 0, 0])
line('Divider', 'Magnesium', 0.007, [
  [0, 0.837, 0.162],
  [0, 1.01, 0.164],
])
box('CameraMast', 'Ink', [0, 1.064, 0.34], [0.036, 0.085, 0.091], 0.012)
box('Camera', 'Gold', [0, 1.119, 0.34], [0.36, 0.045, 0.079], 0.019)
box('Telemetry', 'Ink', [0, 1.124, 0.34], [0.174, 0.047, 0.081], 0.014)
for (let x of [-0.043, 0.07])
  line('Aerial', 'Carbon', 0.003, [
    [x, 0.602, -0.912],
    [x, 0.793, -0.883],
  ])
for (let side of [-1, 1]) {
  const v = (x, y, z) => [side * x, y, z]
  shell(
    'Sill',
    'Side',
    3,
    [
      [-0.643, 0.033, 0.38, 0.578, 0.258],
      [-0.43, 0.053, 0.348, 0.614, 0.276],
      [-0.22, 0.061, 0.352, 0.62, 0.279],
      [0.14, 0.06, 0.311, 0.643, 0.271],
      [0.347, 0.093, 0.318, 0.671, 0.245],
      [0.57, 0.132, 0.32, 0.618, 0.18],
    ].map(([z, w, b, t, x]) => [z, w, b, t, x * side]),
  )
  shell(
    'Shoulder',
    'Pontoon',
    3.8,
    [
      [-0.529, 0.146, 0.406, 0.559, 0.57],
      [-0.485, 0.263, 0.31, 0.585, 0.564],
      [-0.359, 0.311, 0.245, 0.602, 0.553],
      [-0.156, 0.336, 0.184, 0.61, 0.544],
      [0.134, 0.34, 0.149, 0.59, 0.533],
      [0.459, 0.332, 0.127, 0.552, 0.509],
      [0.756, 0.296, 0.121, 0.484, 0.466],
      [1.011, 0.235, 0.119, 0.371, 0.411],
      [1.278, 0.167, 0.138, 0.274, 0.348],
      [1.588, 0.099, 0.16, 0.24, 0.272],
      [1.717, 0.083, 0.171, 0.218, 0.251],
    ].map(([z, w, b, t, x]) => [z, w, b, t, x * side]),
    44,
  )
  shell(
    'Radiator',
    'Pits',
    3,
    [
      [-0.558, 0.175, 0.362, 0.535, 0.567],
      [-0.529, 0.21, 0.33, 0.544, 0.568],
      [-0.43, 0.239, 0.296, 0.547, 0.567],
    ].map(([z, w, b, t, x]) => [z, w, b, t, x * side]),
  )
  line('Lip', 'Aero', 0.015, [
    v(0.34, 0.383, -0.555),
    v(0.423, 0.333, -0.558),
    v(0.711, 0.331, -0.55),
    v(0.812, 0.423, -0.49),
  ])
  line('Inlet', 'Scarlet', 0.018, [
    v(0.319, 0.552, -0.513),
    v(0.45, 0.566, -0.572),
    v(0.734, 0.561, -0.56),
    v(0.851, 0.521, -0.39),
  ])
  for (let j = 0; j < 9; j++)
    box(
      'Gill',
      'Ink',
      v(0.364, 0.618 - j * 0.009, 0.016 + j * 0.046),
      [0.134, 0.01, 0.023],
      0.004,
      [10, -side * 15, side * 10],
    )
  line('Flash', 'Carbon', 0.004, [
    v(0.84, 0.286, -0.361),
    v(0.869, 0.252, -0.16),
    v(0.856, 0.229, 0.228),
    v(0.784, 0.219, 0.621),
    v(0.63, 0.189, 1.03),
    v(0.486, 0.18, 1.295),
  ])
  for (let i = 0; i < 4; i++)
    plate(
      'Bargeboard',
      i === 0 ? 'Keel' : 'Aero',
      side * (0.881 - 0.136 * i),
      0.013,
      [
        [-0.979, 0.076],
        [-0.878, 0.266],
        [-0.775, 0.299],
        [-0.533, 0.203],
        [-0.423, 0.083],
      ],
    )
  line('FloorEdge', 'Aero', 0.014, [
    v(0.955, 0.118, -0.721),
    v(0.968, 0.126, -0.428),
    v(0.954, 0.078, 0.432),
    v(0.946, 0.099, 1.062),
    v(0.842, 0.093, 1.284),
  ])
  line('Stay', 'Magnesium', 0.005, [
    v(0.286, 0.364, 1.327),
    v(0.917, 0.096, 1.141),
  ])
  line('MirrorBrace', 'Aero', 0.011, [
    v(0.267, 0.567, -0.59),
    v(0.406, 0.651, -0.525),
    v(0.541, 0.705, -0.453),
  ])
  line('MirrorPost', 'Scarlet', 0.012, [
    v(0.625, 0.541, -0.402),
    v(0.61, 0.686, -0.434),
  ])
  box('Mirror', 'Pods', v(0.598, 0.71, -0.443), [0.212, 0.078, 0.097], 0.032, [
    0,
    side * -8,
    0,
  ])
  box('Glass', 'Alloy', v(0.596, 0.71, -0.399), [0.181, 0.055, 0.012], 0.005, [
    0,
    side * -8,
    0,
  ])
  line(
    'Halo',
    'Halo',
    0.029,
    [
      v(0, 0.752, -0.606),
      v(0.156, 0.768, -0.555),
      v(0.267, 0.78, -0.392),
      v(0.286, 0.778, -0.185),
      v(0.263, 0.763, 0.108),
      v(0.247, 0.716, 0.246),
      v(0.258, 0.636, 0.304),
    ],
    36,
    12,
  )
  line('HaloRidge', 'Carbon', 0.006, [
    v(0, 0.79, -0.614),
    v(0.165, 0.804, -0.552),
    v(0.274, 0.815, -0.393),
    v(0.29, 0.816, -0.184),
    v(0.273, 0.797, 0.105),
    v(0.257, 0.748, 0.249),
  ])
  line('Harness', 'Blue', 0.034, [
    v(0.147, 0.651, 0.206),
    v(0.147, 0.604, 0.043),
    v(0.136, 0.555, -0.101),
  ])
  for (let i = 0; i < 4; i++)
    plate('Venturi', 'Carbon', side * (0.142 + i * 0.114), 0.012, [
      [1.37, 0.059],
      [1.8, 0.077],
      [2.453, 0.216],
      [2.489, 0.07],
      [2.42, 0.042],
      [1.589, 0.036],
    ])
}
plate(
  'HaloPillar',
  'Aero',
  0,
  0.037,
  [
    [-0.686, 0.59],
    [-0.616, 0.754],
    [-0.56, 0.746],
    [-0.623, 0.585],
  ],
  0.009,
)
group('Pilot')
egg('Balaclava', 'Pits', [0, 0.611, 0.052], [0.136, 0.137, 0.144])
egg('Helmet', 'Bone', [0, 0.737, 0.014], [0.147, 0.153, 0.181])
egg(
  'HelmetTop',
  'Crown',
  [0, 0.781, 0.015],
  [0.148, 0.126, 0.177],
  undefined,
  48,
)

egg('Shield', 'Ink', [0, 0.752, -0.029], [0.154, 0.095, 0.17])
egg('Visor', 'Visor', [0, 0.745, -0.039], [0.156, 0.067, 0.169])
group('Steering')
box(
  'Wheel',
  'Yoke',
  [0, 0.641, -0.338],
  [0.302, 0.151, 0.049],
  0.019,
  [-13, 0, 0],
)
for (let side of [-1, 1]) {
  const at = (x, y, z) => [side * x, y, z]
  box('Grip', 'Yoke', at(0.144, 0.64, -0.332), [0.039, 0.173, 0.053], 0.016, [
    -13,
    0,
    side * 6,
  ])
  box(
    'Paddle',
    'Yoke',
    at(0.128, 0.631, -0.382),
    [0.076, 0.09, 0.016],
    0.006,
    [-13, 0, 0],
  )
  egg(
    'Glove',
    'Hands',
    at(0.154, 0.639, -0.32),
    [0.042, 0.059, 0.055],
    [-17, 0, side * 9],
    16,
  )
  egg(
    'Wrist',
    'Hands',
    at(0.158, 0.586, -0.23),
    [0.046, 0.052, 0.112],
    [26, 0, side * -6],
    16,
  )
  egg(
    'Thumb',
    'Hands',
    at(0.123, 0.658, -0.297),
    [0.024, 0.023, 0.048],
    [26, side * -19, 0],
    14,
  )
  for (let j = 0; j < 4; j++)
    egg(
      'Finger',
      'Hands',
      at(0.15, 0.604 + 0.02 * j, -0.355),
      [0.037, 0.012, 0.029],
      [0, 0, side * 12],
      10,
    )
  for (let j = 0; j < 3; j++)
    box(
      'KnuckleChannel',
      'Yoke',
      at(0.16, 0.628 + j * 0.018, -0.269),
      [0.041, 0.004, 0.004],
      0,
      [-13, 0, side * -14],
    )
}
group('Foreplane')
for (const s of [-1, 1]) {
  for (let i = 0; i < 4; i++) {
    let j = i * 0.104
    let stations = [
      [0.033, 0.079 + i * 0.053, -2.74 + j, 0.141],
      [0.144, 0.076 + i * 0.059, -2.719 + j, 0.133],
      [0.333, 0.082 + i * 0.065, -2.694 + j, 0.132],
      [0.582, 0.095 + i * 0.058, -2.659 + j, 0.127],
      [0.827, 0.101 + i * 0.045, -2.607 + j, 0.12],
      [0.967, 0.118 + i * 0.033, -2.593 + j, 0.11],
    ]
    part(
      'Wing',
      i === 2 ? 'Flap' : i === 1 ? 'Carbon' : 'Aero',
      {
        type: 'loft',
        power: 2.2,
        segments: 20,
        rings: stations
          .map(([x, y, z, w]) => [x * s, 0.019 - i * 0.0016, w, -y, z])
          .sort((a, b) => a[0] - b[0]),
      },
      [0, 0, 0],
      [0, 0, -90],
    )
    for (let t of [0.232, 0.58, 0.84])
      line('Fence', 'Carbon', 0.007, [
        [t * s, 0.088, -2.701 + t * 0.14],
        [t * s, 0.083 + (0.064 - t * 0.021) * i, -2.701 + t * 0.14 + j],
      ])
  }
  plate(
    'Endplate',
    'Vane',
    0.965 * s,
    0.023,
    [
      [-2.737, 0.072],
      [-2.704, 0.173],
      [-2.575, 0.233],
      [-2.257, 0.352],
      [-2.16, 0.341],
      [-2.11, 0.113],
      [-2.21, 0.062],
    ],
    0.006,
  )
  box('Foot', 'Carbon', [0.95 * s, 0.061, -2.42], [0.106, 0.019, 0.6], 0.008)
}
group('Tailplane')
for (const s of [-1, 1]) {
  plate(
    'Wingtip',
    'Vane',
    s * 0.541,
    0.021,
    [
      [2.022, 0.897],
      [2.069, 0.985],
      [2.404, 1.015],
      [2.539, 0.982],
      [2.554, 0.633],
      [2.429, 0.533],
      [2.363, 0.328],
      [2.224, 0.286],
      [2.239, 0.59],
      [2.199, 0.738],
    ],
    0.009,
  )
  plate(
    'SwanNeck',
    'Aero',
    s * 0.084,
    0.024,
    [
      [1.825, 0.244],
      [1.987, 0.551],
      [2.029, 0.802],
      [2.091, 0.866],
      [2.199, 0.889],
      [2.169, 0.78],
      [2.119, 0.519],
      [2.16, 0.271],
    ],
    0.006,
  )
  for (let i = 0; i < 3; i++)
    line('Slit', 'Aero', 0.009, [
      [s * 0.56, 0.859 + i * 0.041, 2.227],
      [s * 0.56, 0.888 + i * 0.03, 2.504],
    ])
}
plate(
  'Mainplane',
  'Aero',
  0,
  1.061,
  [
    [2.037, 0.837],
    [2.053, 0.886],
    [2.259, 0.895],
    [2.479, 0.867],
    [2.502, 0.816],
    [2.367, 0.792],
    [2.152, 0.794],
  ],
  0.008,
)
plate(
  'Beam',
  'Aero',
  0,
  1.044,
  [
    [2.131, 0.511],
    [2.44, 0.603],
    [2.469, 0.561],
    [2.346, 0.479],
    [2.144, 0.474],
  ],
  0.004,
)
box('DRS', 'Blade', [0, 0.93, 2.438], [1.062, 0.186, 0.054], 0.019, [22, 0, 0])
line('Actuator', 'Magnesium', 0.012, [
  [0, 0.914, 2.079],
  [0, 0.983, 2.443],
])
cyl('Pipe', 'Alloy', [0, 0.443, 2.189], 0.067, 0.228, [90, 0, 0])
cyl('Exhaust', 'Pits', [0, 0.443, 2.197], 0.058, 0.228, [90, 0, 0])
box('RainLight', 'Ink', [0, 0.272, 2.41], [0.139, 0.209, 0.086], 0.01)
for (let i = 0; i < 5; i++)
  box(
    'LED',
    'Tail',
    [0, 0.205 + i * 0.034, 2.458],
    [0.093, 0.019, 0.009],
    0.003,
  )
group('Wishbones')
for (let s of [-1, 1])
  for (let front of [true, false]) {
    let z = front ? -1.721 : 1.804,
      x = (front ? 0.835 : 0.808) * s
    for (let y of [0.187, 0.426]) {
      for (let u of [-1, 1])
        line('Arm', 'Aero', 0.019, [
          [
            s * 0.068,
            y + 0.015 - (front && y > 0.4 && u < 0 ? 0.14 : 0),
            z + 0.465 * u,
          ],
          [s * 0.505, y + 0.017, z + 0.227 * u],
          [x * 0.91, y, z + 0.017 * u],
        ])
    }
    line('Pushrod', 'Carbon', 0.021, [
      [s * 0.133, 0.48, z + 0.167],
      [x * 0.892, 0.142, z - 0.025],
    ])
    line('TieRod', 'Magnesium', 0.01, [
      [s * 0.15, 0.3, z - 0.094],
      [x * 0.863, 0.291, z - 0.091],
    ])
    if (!front)
      cyl('Axle', 'Magnesium', [s * 0.442, 0.338, z], 0.032, 0.77, [0, 0, 90])
    else {
      plate('BrakeScoop', 'Aero', s * 0.658, 0.036, [
        [z - 0.245, 0.392],
        [z - 0.162, 0.481],
        [z + 0.264, 0.389],
        [z + 0.208, 0.222],
        [z - 0.086, 0.178],
      ])
      line('Brow', 'Aero', 0.012, [
        [s * 0.656, 0.485, z - 0.12],
        [s * 0.652, 0.696, z - 0.124],
        [s * 0.719, 0.735, z - 0.094],
        [s * 0.832, 0.748, z - 0.093],
      ])
    }
    let h = front ? 0.154 : 0.197
    group((front ? 'Front' : 'Rear') + (s > 0 ? 'R' : 'L'), [x, 0.361, z])
    part(
      'Slick',
      'Rubber',
      {
        type: 'lathe',
        segments: 80,
        points: [
          [0.226, -h],
          [0.281, -h - 0.004],
          [0.315, -h],
          [0.344, -h + 0.008],
          [0.356, -h + 0.021],
          [0.361, -h + 0.041],
          [0.363, 0],
          [0.361, h - 0.041],
          [0.356, h - 0.021],
          [0.344, h - 0.008],
          [0.315, h],
          [0.281, h + 0.004],
          [0.226, h],
          [0.226, -h],
        ],
      },
      [0, 0, 0],
      [0, 0, -90],
    )
    const face = [0, 90, 0]
    cyl('Bell', 'Carbon', [0, 0, 0], 0.232, 2 * h, [0, 0, 90], 48)
    for (let j of [-1, 1]) {
      ring('Rim', 'Magnesium', [j * h, 0, 0], 0.229, 0.009, face)
      ring('Bead', 'Rubber', [j * (h + 0.004), 0, 0], 0.243, 0.003, face)
    }
    cyl('Disc', 'Ink', [s * h, 0, 0], 0.206, 0.006, [0, 0, 90], 56)
    for (let i = 0; i < 16; i++) {
      let a = (i * Math.PI) / 8
      box(
        'Rotor',
        'Magnesium',
        [s * (h + 0.004), 0.13 * Math.cos(a), 0.13 * Math.sin(a)],
        [0.004, 0.144, 0.008],
        0,
        [(a * 180) / Math.PI + 9, 0, 0],
      )
    }
    ring('Trim', 'Magnesium', [s * (h + 0.006), 0, 0], 0.216, 0.004, face)
    cyl(
      'CentreLock',
      'Alloy',
      [s * (h + 0.008), 0, 0],
      0.061,
      0.022,
      [0, 0, 90],
      12,
    )
    cyl('Hub', 'Ink', [s * (h + 0.019), 0, 0], 0.045, 0.012, [0, 0, 90], 12)
    ring('Safety', 'Gold', [s * (h + 0.028), 0, 0], 0.03, 0.005, face)
    parent = 'Wishbones'
  }
// Structural layers, aero detail and cockpit hardware.
group('Airflow')
for (let s of [-1, 1]) {
  const v = (x, y, z) => [x * s, y, z]
  // Curved sections following the front tyre crown
  plate('BrakeVane', 'Carbon', s * 0.649, 0.017, [
    [-1.98, 0.44],
    [-1.954, 0.519],
    [-1.875, 0.68],
    [-1.81, 0.746],
    [-1.701, 0.744],
    [-1.756, 0.704],
    [-1.83, 0.498],
    [-1.801, 0.42],
  ])
  plate('Deflector', 'Fin', s * 0.746, 0.204, [
    [-1.945, 0.672],
    [-1.878, 0.727],
    [-1.779, 0.753],
    [-1.694, 0.757],
    [-1.707, 0.744],
    [-1.812, 0.737],
    [-1.881, 0.709],
  ])
  for (let j = 0; j < 3; j++) {
    let x = 0.216 + j * 0.27,
      y = j === 0 ? 0.274 : j === 1 ? 0.261 : 0.238
    plate('FlapBrace', 'Carbon', s * x, 0.009, [
      [-2.583 + x * 0.16, 0.134],
      [-2.482 + x * 0.157, y],
      [-2.419 + x * 0.167, y + 0.015],
      [-2.48 + x * 0.167, 0.142],
    ])
    cyl(
      'Pivot',
      'Alloy',
      v(x, y - 0.012, -2.459 + x * 0.157),
      0.009,
      0.017,
      [0, 0, 90],
      8,
    )
  }
  plate('TipFlick', 'Aero', s * 1.005, 0.063, [
    [-2.502, 0.104],
    [-2.321, 0.143],
    [-2.212, 0.192],
    [-2.222, 0.167],
    [-2.272, 0.137],
  ])
  line('Gurney', 'CarbonEdge', 0.006, [
    v(0.113, 0.265, -2.295),
    v(0.321, 0.289, -2.254),
    v(0.579, 0.28, -2.22),
    v(0.824, 0.246, -2.176),
    v(0.955, 0.226, -2.17),
  ])
  // Shoulder cooling louvres on the high surface of the sidepods
  for (let j = 0; j < 9; j++) {
    let z = -0.121 + j * 0.063,
      y = 0.61 - 0.092 * (z + 0.121),
      x = 0.523 - z * 0.099
    box('Louvre', 'Ink', v(x, y, z), [0.228, 0.012, 0.031], 0.004, [
      6,
      s * -17,
      -s * 2,
    ])
    box(
      'LouvreLip',
      'CarbonEdge',
      v(x, y + 0.006, z + 0.014),
      [0.224, 0.005, 0.009],
      0,
      [6, s * -17, -s * 2],
    )
  }
  line('SidepodVortex', 'Aero', 0.012, [
    v(0.817, 0.488, -0.41),
    v(0.857, 0.547, -0.18),
    v(0.826, 0.518, 0.25),
    v(0.732, 0.438, 0.752),
  ])
  plate('Skate', 'Carbon', s * 0.932, 0.027, [
    [-0.766, 0.094],
    [-0.657, 0.16],
    [-0.602, 0.171],
    [-0.45, 0.129],
    [0.771, 0.105],
    [1.104, 0.179],
    [1.247, 0.179],
    [1.177, 0.088],
  ])
  line('FloorTether', 'Magnesium', 0.006, [
    v(0.42, 0.335, 1.07),
    v(0.943, 0.111, 1.228),
  ])
  for (let f of [false, true]) {
    let z = f ? -1.721 : 1.804,
      x = f ? 0.633 : 0.583
    cyl('RotorCover', 'Aero', v(x, 0.36, z), 0.18, 0.044, [0, 0, 90], 26)
    ring(
      'Collar',
      'CarbonEdge',
      v(x - 0.023, 0.36, z),
      0.162,
      0.007,
      [0, 90, 0],
      24,
    )
    if (f) {
      for (let side of [-1, 1]) {
        const y = side > 0 ? 0.441 : 0.304
        line('Tether', 'Carbon', 0.008, [
          v(0.089, y + 0.007, z + side * 0.425),
          v(0.315, 0.414 + (side > 0 ? 0.026 : -0.04), z + side * 0.308),
          v(0.619, 0.437, z + side * 0.107),
        ])
        line('RodFairing', 'CarbonEdge', 0.015, [
          v(0.089, y - 0.005, z + side * 0.49),
          v(0.505, 0.444, z + side * 0.253),
          v(0.652, 0.438, z + side * 0.137),
        ])
      }
    }
    line(
      'Hydraulics',
      'CarbonEdge',
      0.009,
      [
        v(0.113, 0.336, z + 0.241),
        v(0.244, 0.391, z + 0.224),
        v(0.446, 0.407, z + 0.172),
        v(x - 0.05, 0.396, z + 0.115),
        v(x, 0.386, z + 0.087),
      ],
      12,
      6,
    )
    line(
      'ControlLink',
      'Alloy',
      0.007,
      [v(0.096, 0.336, z - 0.24), v(x, 0.18, z)],
      3,
      6,
    )
    for (let a of [-1, 1]) {
      let u = f && a === -1 ? 0.127 : f ? 0.213 : 0.179
      egg(
        'Fairing',
        'Carbon',
        v(u, f && a === -1 ? 0.329 : 0.426, z + a * 0.417),
        [0.073, 0.034, 0.067],
        undefined,
        10,
      )
      line(
        'Joint',
        'Titanium',
        0.022,
        [v(0.502, 0.435, z + a * 0.225), v(0.537, 0.43, z + a * 0.197)],
        3,
        8,
      )
    }
  }
}
group('Powertrain')
ring('Tailpipe', 'Titanium', [0, 0.443, 2.305], 0.066, 0.006, undefined, 36)
ring('Burnish', 'Indigo', [0, 0.443, 2.269], 0.066, 0.005, undefined, 36)
box('Gearbox', 'Carbon', [0, 0.265, 2.263], [0.33, 0.178, 0.255], 0.034)
box(
  'ActuatorCasing',
  'Ink',
  [0, 0.943, 2.227],
  [0.07, 0.078, 0.28],
  0.023,
  [-9, 0, 0],
)
for (let s of [-1, 1]) {
  const v = (x, y, z) => [x * s, y, z]
  cyl('Wastegate', 'Titanium', v(0.117, 0.413, 2.177), 0.022, 0.21, [90, 0, 0])
  cyl('Outlet', 'Pits', v(0.117, 0.413, 2.183), 0.018, 0.204, [90, 0, 0])
  plate('Winglet', 'Carbon', s * 0.314, 0.428, [
    [2.195, 0.391],
    [2.521, 0.453],
    [2.52, 0.422],
    [2.311, 0.375],
    [2.188, 0.373],
  ])
  box(
    'TailChannel',
    'Carbon',
    v(0.542, 0.792, 2.549),
    [0.044, 0.35, 0.022],
    0.006,
  )
  for (let j = 0; j < 6; j++)
    box(
      'SafetyLamp',
      'Tail',
      v(0.542, 0.671 + j * 0.029, 2.562),
      [0.022, 0.018, 0.006],
    )
  for (let j = 0; j < 3; j++) {
    let x = 0.162 + 0.151 * j
    plate('DiffuserStrake', 'CarbonEdge', s * x, 0.009, [
      [2.227, 0.199],
      [2.321, 0.291],
      [2.477, 0.329],
      [2.498, 0.201],
    ])
    box(
      'WingSeal',
      'CarbonEdge',
      v(x, 0.866, 2.466),
      [0.012, 0.087, 0.065],
      0.004,
      [26, 0, 0],
    )
    cyl('Fastener', 'Alloy', v(x, 0.866, 2.499), 0.008, 0.009, [90, 0, 0], 8)
  }
  for (let j = 0; j < 2; j++)
    line('Stay', 'CarbonEdge', 0.011, [
      v(0.141, 0.298, 2.229),
      v(0.538, 0.47 + j * 0.23, 2.318),
    ])
}
group('Instrumentation')
for (let s of [-1, 1]) {
  const v = (x, y, z) => [x * s, y, z]
  box(
    'MirrorSplitter',
    'Carbon',
    v(0.602, 0.667, -0.42),
    [0.252, 0.011, 0.088],
    0.004,
    [0, -s * 8, 0],
  )
  box(
    'MirrorBlade',
    'Aero',
    v(0.718, 0.71, -0.437),
    [0.012, 0.093, 0.112],
    0.005,
    [0, -s * 8, 0],
  )
  line('HaloSeal', 'Carbon', 0.0027, [
    v(0.015, 0.781, -0.607),
    v(0.148, 0.795, -0.556),
    v(0.246, 0.807, -0.441),
    v(0.285, 0.81, -0.331),
    v(0.286, 0.808, -0.194),
  ])
  line('HelmetStripe', 'Bone', 0.007, [
    v(0.016, 0.863, -0.118),
    v(0.076, 0.851, -0.109),
    v(0.131, 0.812, -0.053),
    v(0.134, 0.811, 0.079),
  ])
  cyl(
    'VisorClamp',
    'Titanium',
    v(0.152, 0.749, -0.025),
    0.021,
    0.015,
    [0, 0, 90],
    12,
  )
  cyl('ClampCap', 'Ink', v(0.161, 0.749, -0.025), 0.011, 0.002, [0, 0, 90], 8)
  for (let x of [0.113, 0.158]) {
    cyl('Lens', 'Ink', v(x, 1.121, 0.301), 0.017, 0.012, [90, 0, 0], 12)
    cyl('LensGlass', 'Indigo', v(x, 1.121, 0.294), 0.012, 0.01, [90, 0, 0], 12)
  }
  for (let z of [-0.694, -0.855, -1.066]) {
    cyl(
      'QuarterTurn',
      'Magnesium',
      v(0.157, 0.607 - 0.195 * Math.abs(z + 0.793), z),
      0.011,
      0.007,
      [0, 0, 0],
      8,
    )
  }
}
group('OuterAero')
for (let side of [-1, 1]) {
  const v = (x, y, z) => [x * side, y, z]
  plate('Outwash', 'Aero', 0.92 * side, 0.012, [
    [-2.652, 0.101],
    [-2.443, 0.123],
    [-2.316, 0.216],
    [-2.213, 0.227],
    [-2.169, 0.099],
    [-2.423, 0.076],
  ])
  for (let j = 0; j < 3; j++) {
    const x = 0.824 + j * 0.048
    plate('Splitter', 'Carbon', side * x, 0.006, [
      [-0.86, 0.083],
      [-0.792, 0.176 + j * 0.042],
      [-0.68, 0.196 + j * 0.048],
      [-0.44, 0.087],
    ])
  }
  line('FrontArc', 'Aero', 0.007, [
    v(0.68, 0.727, -1.86),
    v(0.734, 0.735, -1.845),
    v(0.794, 0.742, -1.819),
    v(0.83, 0.746, -1.775),
  ])
  line('FloorFlap', 'Carbon', 0.012, [
    v(0.926, 0.081, -0.627),
    v(0.984, 0.127, -0.451),
    v(0.963, 0.101, 0.246),
    v(0.944, 0.093, 0.678),
    v(0.942, 0.18, 1.157),
  ])
  line('SideRail', 'Aero', 0.009, [
    v(0.886, 0.088, -0.524),
    v(0.953, 0.093, -0.352),
    v(0.945, 0.104, 0.027),
    v(0.87, 0.144, 0.814),
    v(0.807, 0.086, 1.036),
  ])
  line('AirboxTrim', 'Aero', 0.009, [
    v(0.007, 1.012, 0.177),
    v(0.091, 0.994, 0.175),
    v(0.134, 0.948, 0.181),
    v(0.112, 0.868, 0.174),
    v(0.021, 0.856, 0.17),
  ])
  line('ArmHydraulic', 'Magnesium', 0.004, [
    v(0.201, 0.406, -1.263),
    v(0.324, 0.433, -1.348),
    v(0.485, 0.433, -1.46),
    v(0.63, 0.426, -1.595),
  ])
  box(
    'UnderWing',
    'Aero',
    v(0.548, 0.733, 2.372),
    [0.043, 0.022, 0.249],
    0.007,
    [-8, 0, 0],
  )
  for (let j = 0; j < 4; j++) {
    plate('VortexGenerator', 'Ink', side * (0.207 + j * 0.071), 0.007, [
      [2.136, 0.51],
      [2.19, 0.552],
      [2.382, 0.61],
      [2.401, 0.52],
    ])
  }
}
// The helmet and gloves are distinct from the chassis, so the driver's
// viewpoint and the camera can be tuned independently of the nose.
for (const part of scene.nodes) {
  if (part.kind !== 'mesh' || !part.p) continue
  if (
    part.parent === 'Pilot' ||
    part.id.startsWith('VisorClamp') ||
    part.id.startsWith('ClampCap')
  )
    part.p[2] += 0.059
  if (part.parent === 'Steering') {
    part.p[1] += 0.021
    part.p[2] -= 0.026
  }
}
for (const part of scene.nodes) {
  if (part.id.startsWith('HelmetStripe'))
    for (const pt of part.geo.points) pt[2] += 0.059
}
group('ShoulderBadges')
for (let s of [-1, 1]) {
  shell('MonocoqueFlank', 'Fore', 3.8, [
    [-1.476, 0.018, 0.304, 0.456, 0.18 * s],
    [-1.28, 0.018, 0.281, 0.511, 0.207 * s],
    [-1.06, 0.019, 0.259, 0.563, 0.237 * s],
    [-0.803, 0.022, 0.258, 0.596, 0.27 * s],
    [-0.59, 0.024, 0.279, 0.575, 0.292 * s],
    [-0.47, 0.018, 0.294, 0.5, 0.303 * s],
  ])
}
const filename = 'Veloce 27.openweld.json'
if (process.argv[2])
  Object.assign(scene, JSON.parse(readFileSync(process.argv[2])))
else writeFileSync(filename, JSON.stringify(scene, null, 2))
// Bake both levels from the same editable assembly. Retain the full reference
// silhouette, simplify subpixel tubes, edge bevels and tyre rings in the distance.
function bake(scene) {
  const model = build(scene)
  model.root.updateMatrixWorld(true)
  let pieces = [],
    bins = {},
    nodes = {}
  for (let n of scene.nodes)
    if (n.kind === 'mesh') {
      let o = model.objects[n.id],
        g = o.geometry.clone().applyMatrix4(o.matrixWorld)
      for (let a of Object.keys(g.attributes))
        if (!['normal', 'position'].includes(a)) g.deleteAttribute(a)
      if (!g.index) g = mergeVertices(g, 1e-5)
      const wheel = /^(Front|Rear)[RL]$/.test(n.parent)
      // Preserve the three breakaway assemblies, including their carbon supports.
      // Positions remain in car space, so both LODs share the same pivots.
      let assembly = wheel ? n.parent : 'Body'
      if (
        n.parent === 'Foreplane' ||
        /^(FlapBrace|Pivot|Gurney|TipFlick|Outwash)_/.test(n.id)
      ) {
        g.computeBoundingBox()
        assembly =
          g.boundingBox.getCenter(new T.Vector3()).x < 0 ? 'WingL' : 'WingR'
      }
      if (
        (n.parent === 'Tailplane' &&
          !/^(Pipe|Exhaust|RainLight|LED)_/.test(n.id)) ||
        /^(UnderWing|TailChannel|SafetyLamp|ActuatorCasing|WingSeal|Fastener|VortexGenerator)_/.test(
          n.id,
        ) ||
        (n.id.startsWith('Stay_') && n.parent === 'Powertrain')
      )
        assembly = 'TailWing'
      // Locate the fixed uprights and links separately from the rotating rims.
      if (
        n.parent === 'Wishbones' ||
        /^(BrakeVane|Deflector|FrontArc|ArmHydraulic)_/.test(n.id)
      ) {
        g.computeBoundingBox()
        const mid = g.boundingBox.getCenter(new T.Vector3())
        assembly = 'Link' + (mid.z < 0 ? 'F' : 'R') + (mid.x < 0 ? 'L' : 'R')
      }
      let key = assembly + '_' + n.mat
      nodes[n.parent] = model.objects[n.parent]?.position.toArray()
      pieces.push(g)
      ;(bins[key] ??= []).push(g)
    }
  let full = mergeGeometries(pieces),
    bvh = new MeshBVH(full)
  console.log(scene.nodes.length, full.index.count / 3, 'triangles')
  const raw = {}
  const p = new T.Vector3(),
    up = new T.Vector3(),
    ray = new T.Ray(),
    offset = new T.Vector3()
  const dirs = Array.from({ length: 42 }, (_, i) => {
    let y = (i + 0.5) / 21 - 1,
      r = Math.sqrt(1 - y * y)
    return new T.Vector3(
      r * Math.cos(2.39996 * i),
      y,
      r * Math.sin(2.39996 * i),
    )
  })
  let enc = (x) => Buffer.from(x.buffer).toString('base64')
  for (let [key, arr] of Object.entries(bins)) {
    let g = mergeGeometries(arr),
      { position, normal } = g.attributes,
      count = position.count
    let o = new Int16Array(count * 3),
      no = new Int8Array(count * 3),
      ao = new Uint8Array(count)
    for (let i = 0; i < count; i++) {
      up.fromBufferAttribute(normal, i).normalize()
      p.fromBufferAttribute(position, i)
      ray.origin.copy(p).addScaledVector(up, 0.003)
      let total = 0,
        sum = 0
      for (let d of dirs) {
        let weight = up.dot(d)
        if (weight < 0.02) continue
        total += weight
        ray.direction.copy(d)
        let h = bvh.raycastFirst(ray, T.DoubleSide, 0.0005, 0.68)
        if (h) sum += weight * (1 - h.distance / 0.68) ** 2
      }
      ao[i] = Math.round(255 * (1 - (0.91 * sum) / (total || 1)))
      if (/^(Front|Rear)[RL]_/.test(key))
        p.sub(offset.fromArray(nodes[key.split('_')[0]]))
      for (let k = 0; k < 3; k++) {
        o[i * 3 + k] = Math.round(p.getComponent(k) * 10000)
        no[i * 3 + k] = Math.round(up.getComponent(k) * 127)
      }
    }
    raw[key] = [
      enc(o),
      enc(no),
      enc(ao),
      enc(g.index.array),
      g.index.array.BYTES_PER_ELEMENT,
    ]
  }
  return { raw, nodes, materials: scene.materials }
}
const hero = bake(scene)
const reduced = structuredClone(scene)
for (let node of reduced.nodes) {
  const g = node.geo
  if (!g) continue
  if (g.type === 'tube') {
    g.sides = 4
    g.segments = g.points.length === 2 ? 3 : Math.max(4, g.points.length * 2)
  }
  if (g.type === 'torus') {
    g.sides = 3
    g.segments = Math.min(g.segments, 22)
  }
  if (g.type === 'sphere') g.segments = 9
  if (g.type === 'cylinder') g.segments = Math.min(g.segments, 15)
  if (g.type === 'round') g.type = 'box'
  if (g.type === 'extrude') g.bevel = 0
  if (g.type === 'loft') g.segments = 14
  if (g.type === 'lathe') g.segments = 27
}
hero.coarse = bake(reduced).raw
writeFileSync('media/car.dat', deflateSync(Buffer.from(JSON.stringify(hero))))
