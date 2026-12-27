// The packaged front wing uses the same six span stations in both meshes.
// Work in chassis space before paint batching so all cars share the mould.
// The nose cone stays with the chassis. Every detachable fitting belongs to
// exactly one side of the wing, including the spare the pit crew bring out.
import * as T from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { V, PI, TAU, clamp, lerp } from './base.js'

// Span, mainplane centre, vertical step, longitudinal centre, half chord.
const spans = [
  [0, 0.079, 0.053, -2.74, 0.141],
  [0.144, 0.076, 0.059, -2.719, 0.133],
  [0.333, 0.082, 0.065, -2.694, 0.132],
  [0.582, 0.095, 0.058, -2.659, 0.127],
  [0.827, 0.101, 0.045, -2.607, 0.12],
  [0.967, 0.118, 0.033, -2.593, 0.11],
]
const stations = new Map(spans.map((s) => [s[0], s]))
const smooth = T.MathUtils.smoothstep
const carbon = 0x131822,
  lip = 0x353c49,
  steel = 0xa7aebb,
  black = 0x08090c

// Derive both surfaces from a common camber line. Round the leading
// edge and taper the trailing edge down to the separator strip.
function section(span, blade, u, thickness = 0) {
  const [x, y, d, z, w] = span
  const rise =
    [0.028, 0.033, 0.037, 0.048][blade] * (1 - 0.47 * smooth(x, 0.53, 0.967))
  return V(
    x,
    y +
      blade * d +
      rise * (u - 0.32 - 0.74 * u * (1 - u)) +
      thickness * (1.06 - 0.72 * u),
    z + 0.104 * blade + (2 * u - 1) * w + (blade === 3 ? 0.038 * (1 - u) : 0),
  )
}
// The car library packs normals in signed bytes. Accumulate triangle
// normals in floats before quantising so small parts keep valid normals.
function packNormals(g) {
  const n = g.attributes.normal
  g.setAttribute(
    'normal',
    new T.BufferAttribute(
      Int8Array.from(n.array, (x) => Math.round(clamp(x, -1, 1) * 127)),
      3,
      true,
    ),
  )
  return g
}
function remould(g, isCarbon) {
  const { position: p, uv, normal: old } = g.attributes
  const shaped = new Set()
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const span = stations.get(Math.round(Math.abs(x) * 10000) / 10000)
    if (!span) continue
    const blade = Math.round((y - span[1]) / span[2])
    if (blade < 0 || blade > 3) continue
    const u = clamp(0.5 + ((z - span[3] - 0.104 * blade) / span[4]) * 0.5, 0, 1)
    const v = section(span, blade, u, y - span[1] - span[2] * blade)
    p.setXYZ(i, x, v.y, v.z)
    shaped.add(i)
    // Fit the original painted strip between the first exposed edge
    // and the overlapping flap above it, including the tapered tips.
    if (blade === 2) uv.setXY(i, 0.5 - x / 2, 1.82 * u)
  }
  // The old slot supports cross the new camber line and end in midair.
  // Retain the moulded structural tabs but remove those wire triangles.
  if (isCarbon) {
    const keep = [],
      ix = g.index.array
    const wire = (i) =>
      !shaped.has(i) &&
      [0.232, 0.58, 0.84].some(
        (x) => Math.abs(Math.abs(p.getX(i)) - x) < 0.0072,
      )
    for (let j = 0; j < ix.length; j += 3) {
      const a = ix[j],
        b = ix[j + 1],
        c = ix[j + 2]
      if (!wire(a) || !wire(b) || !wire(c)) keep.push(a, b, c)
    }
    g.setIndex(keep)
    for (let i = 0; i < p.count; i++)
      if (Math.abs(Math.abs(p.getX(i)) - 0.216) < 0.007 && p.getY(i) > 0.274)
        p.setY(i, 0.274)
  }
  g.deleteAttribute('normal')
  g.computeVertexNormals()
  const n = g.attributes.normal,
    normal = V()
  for (let i = 0; i < p.count; i++)
    if (Math.abs(p.getX(i)) < 0.0001) {
      normal.fromBufferAttribute(n, i)
      normal.x = 0
      normal.normalize()
      n.setXYZ(i, 0, normal.y, normal.z)
    }
  for (let i = 0; i < p.count; i++)
    if (!shaped.has(i)) n.setXYZ(i, old.getX(i), old.getY(i), old.getZ(i))
  packNormals(g)
  // Discard the unreferenced wire vertices so a damage pass never
  // deforms a row of orphaned coordinates.
  return isCarbon ? mergeVertices(g) : g
}
// Radiused leading corner and swept shoulder. The exposed laminate is
// narrower than the old slab. The face retains the original livery UVs.
const outline = [
  [-2.737, 0.068],
  [-2.699, 0.177],
  [-2.565, 0.237],
  [-2.273, 0.347],
  [-2.168, 0.339],
  [-2.12, 0.123],
  [-2.213, 0.064],
]
function plate(side) {
  const profile = new T.Shape()
  for (let i = 0; i < outline.length; i++) {
    const [z, y] = outline[i],
      prev = outline[(i + 6) % 7],
      next = outline[(i + 1) % 7]
    const radius = [0.019, 0.046, 0.043, 0.061, 0.046, 0.037, 0.043][i]
    const arc = ([vz, vy]) => {
      const t = Math.min(0.46, radius / Math.hypot(z - vz, y - vy))
      return [-lerp(z, vz, t), lerp(y, vy, t)]
    }
    if (!i) profile.moveTo(...arc(prev))
    else profile.lineTo(...arc(prev))
    profile.quadraticCurveTo(-z, y, ...arc(next))
  }
  profile.closePath()
  const g = mergeVertices(
    new T.ExtrudeGeometry(profile, {
      depth: 0.016,
      bevelEnabled: true,
      bevelSize: 0.003,
      bevelThickness: 0.003,
      curveSegments: 4,
      bevelSegments: 1,
    })
      .rotateY(PI / 2)
      .translate(side * 0.966 - 0.008, 0, 0),
  )
  const { position: p, uv } = g.attributes,
    rgb = []
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i),
      y = p.getY(i)
    const face = g.attributes.normal.getX(i) * side < -0.9 ? -side : side
    uv.setXY(i, 0.5 - (face * (z + 2.375)) / 0.667, 0.5 + (y - 0.01) / 0.886)
    const ao =
      (Math.abs(p.getX(i)) < 0.966 ? 0.69 : 1) *
      (0.38 + 0.62 * smooth(y, 0.059, 0.154))
    rgb.push(ao, ao, ao)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  return g
}
// The trim tab follows the actual aft edge right up to the endplate.
// A floating tube here is especially noticeable from a low front camera.
function tab(side) {
  const g = new T.PlaneGeometry(1, 1, spans.length - 1, 3)
  const { position: p, uv } = g.attributes,
    rgb = []
  const profile = [
    [-0.005, -0.002],
    [0, 0.001],
    [0.003, 0.009],
    [0.006, 0.01],
  ]
  for (let j = 0; j < profile.length; j++) {
    for (let i = 0; i < spans.length; i++) {
      const v = section(spans[i], 3, 1)
      const k = spans.length * j + i
      const [z, y] = profile[j]
      p.setXYZ(k, v.x * side, v.y + y, v.z + z)
      uv.setXY(k, v.x, v.z)
      rgb.push(0.83, 0.83, 0.83)
    }
  }
  if (side < 0) g.index.array.reverse()
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  g.computeVertexNormals()
  return g
}
export function bindFrontWing(level) {
  for (const side of [-1, 1]) {
    const prefix = side < 0 ? 'WingL_' : 'WingR_'
    for (const material of ['Aero', 'Carbon', 'Flap']) {
      const key = prefix + material
      level[key] = remould(level[key], material === 'Carbon')
    }
    const coarse = level[prefix + 'Flap'].attributes.position.count < 100
    if (!coarse) level[prefix + 'Vane'] = packNormals(plate(side))
    level[prefix + 'CarbonEdge'] = packNormals(tab(side))
  }
}

// Each strip shares its section vertices. The hardware batch supplies a
// vertex colour and combines these surfaces into a single mesh per wing.
function strip(rows) {
  const g = new T.PlaneGeometry(1, 1, rows[0].length - 1, rows.length - 1)
  const p = g.attributes.position
  let i = 0
  for (const row of rows) for (const pt of row) p.setXYZ(i++, ...pt)
  g.computeVertexNormals()
  return g
}
const along = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n))
const power = (v, p) => Math.sign(v) * Math.abs(v) ** (2 / p)
const front = V(0, 0, -1)
const up = V(0, 1, 0)
// Countersunk shoulder, satin retaining washer and a dark hex recess.
function socket({ add }, p, n, r, shade = steel) {
  const q = new T.Quaternion().setFromUnitVectors(up, n)
  const band = (radius, depth, color, count = 10) => {
    const v = p.clone().addScaledVector(n, depth * r)
    // Only the exposed shoulder and head are visible. No buried caps.
    const face = new T.CylinderGeometry(
      radius * r,
      radius * r * 1.07,
      r * 0.17,
      count,
    )
    const first = face.groups[2].start
    face.setIndex(new T.BufferAttribute(face.index.array.slice(0, first), 1))
    face.clearGroups()
    add(face.applyQuaternion(q), color, v.x, v.y, v.z)
  }
  band(1, 0.005, black)
  band(0.74, 0.127, shade)
  band(0.38, 0.225, black, 6)
}
// The cone retains its original painted surface. Ring stations match the
// actual superellipse on the crash structure, including its lower half.
export function nose(kit) {
  const { add } = kit
  // Carbon lip, inner rebate and narrow slats of the driver cooling duct.
  const throat = (w, h, z) =>
    along(32, (u) => [
      -w * power(Math.sin(u * TAU), 3.1),
      0.201 + h * power(Math.cos(u * TAU), 3.1),
      z,
    ])
  add(
    strip([
      throat(0.058, 0.016, -2.781),
      throat(0.053, 0.013, -2.788),
      throat(0.049, 0.011, -2.79),
    ]),
    carbon,
  )
  add(strip([throat(0.049, 0.011, -2.79), throat(0.046, 0.008, -2.791)]), lip)
  add(
    strip([
      throat(0.046, 0.008, -2.791),
      throat(0.044, 0.0066, -2.787),
      throat(0, 0, -2.787),
    ]),
    0x030405,
  )
  for (let j = -5; j <= 5; j++)
    add(
      new T.BoxGeometry(0.001, 0.012, 0.001),
      0x505462,
      j * 0.0075,
      0.201,
      -2.788,
    )
  socket(kit, V(0, 0.201, -2.788), front, 0.0057)
  const seam = (z, w, low, high) => {
    const edge = (dz, r) =>
      along(48, (u) => [
        (w + r) * power(Math.sin(TAU * u), 3.15),
        0.5 * (high + low) -
          (0.5 * (high - low) + r) * power(Math.cos(TAU * u), 3.15),
        z + dz,
      ])
    add(
      strip([
        edge(-0.0015, -0.001),
        edge(-0.0008, 0.00065),
        edge(0.0009, 0.0009),
        edge(0.0015, -0.0008),
      ]),
      0x242126,
    )
  }
  seam(-2.51, 0.11, 0.156, 0.288)
  seam(-2.19, 0.122, 0.194, 0.35)
  for (const s of [-1, 1]) {
    const normal = V(0.152 * s, 0.962, -0.187).normalize()
    socket(kit, V(0.057 * s, 0.2889, -2.491), normal, 0.0069)
    socket(kit, V(0.063 * s, 0.3437, -2.209), normal, 0.0069)
    socket(
      kit,
      V(0.111 * s, 0.219, -2.473),
      V(s, 0, -0.04).normalize(),
      0.0085,
      0x656d77,
    )
  }
}

// Interpolate the actual blade surface at the mounting centreline.
function surface(x, blade, u, h = 0) {
  const i = Math.max(
    1,
    spans.findIndex((span) => span[0] >= x),
  )
  const a = spans[i - 1],
    b = spans[i]
  const y =
    (0.019 - blade * 0.0016) *
    Math.max(0, 1 - Math.abs(2 * u - 1) ** 2.2) ** (1 / 2.2)
  const p = section(a, blade, u, y).lerp(
    section(b, blade, u, y),
    (x - a[0]) / (b[0] - a[0]),
  )
  p.y += h
  return p
}
export function foreplane(kit, s) {
  const { add, geometry } = kit
  const outward = V(s, 0, 0)
  // Replaceable carbon shoe below the painted side of the endplate.
  const shoe = [
    [-2.726, 0.07, 0.086],
    [-2.687, 0.067, 0.104],
    [-2.604, 0.067, 0.111],
    [-2.496, 0.065, 0.114],
    [-2.372, 0.064, 0.113],
    [-2.242, 0.064, 0.126],
    [-2.183, 0.077, 0.137],
    [-2.147, 0.096, 0.153],
    [-2.123, 0.12, 0.15],
  ]
  add(
    strip(
      shoe.map(([z, y, h]) => [
        [s * 0.9773, h, z],
        [s * 0.979, h - 0.008, z],
        [s * 0.9794, y, z],
        [s * 0.973, y - 0.002, z],
      ]),
    ),
    carbon,
  )
  add(
    strip(
      shoe.map(([z, y, h]) => [
        [s * 0.979, h - 0.007, z],
        [s * 0.98, h - 0.01, z],
      ]),
    ),
    lip,
  )
  for (const [z, y, r] of [
    [-2.674, 0.129, 0.008],
    [-2.557, 0.146, 0.006],
    [-2.512, 0.171, 0.006],
    [-2.257, 0.235, 0.006],
    [-2.194, 0.292, 0.009],
  ])
    socket(kit, V(s * 0.977, y, z), outward, r)
  // Two halves of the quick-release saddle. Its locating pillars sit
  // either side of the pit cradle rails and leave room for the front jack.
  const bridge = [
    [-2.803, 0.082, 0.073, 0.008, 0.006],
    [-2.79, 0.098, 0.073, 0.032, 0.017],
    [-2.747, 0.118, 0.072, 0.058, 0.021],
    [-2.695, 0.148, 0.079, 0.065, 0.023],
    [-2.626, 0.15, 0.08, 0.072, 0.022],
    [-2.55, 0.155, 0.096, 0.05, 0.016],
    [-2.47, 0.166, 0.13, 0.009, 0.006],
  ]
  add(
    strip(
      bridge.map(([z, top, base, x, w]) => [
        [s * x, base, z],
        [s * (x + w), base, z],
        [s * (x + w), top - 0.007, z],
        [s * (x + w * 0.8), top, z],
        [s * x, top, z],
        [s * x, base, z],
      ]),
    ),
    carbon,
  )
  add(
    strip(
      bridge.map(([z, top, base, x, w]) => [
        [s * (x + w) + s * 0.0006, top - 0.007, z],
        [s * (x + w * 0.8), top + 0.0005, z],
      ]),
    ),
    lip,
  )
  // Bridge the centre joint with a carbon tongue on each half. Match
  // the curve of the mainplane rather than projecting a flat overlay.
  add(
    strip(
      [0, 0.04, 0.081, 0.123, 0.145].map((x) =>
        [0, 0.024, 0.071, 0.142, 0.226].map((u) =>
          surface(x, 0, u, 0.0012)
            .multiply(V(s, 1, 1))
            .toArray(),
        ),
      ),
    ),
    carbon,
  )
  for (const x of [0.047, 0.115]) {
    const at = surface(x, 0, 0.124, 0.0012)
    at.x *= s
    socket(kit, at, V(0, 0.99, -0.146).normalize(), 0.0062, 0x737986)
  }
  // Each adjustment pivot sits on its own tapered saddle. The crown
  // wraps the structural tabs that previously poked through the flap.
  for (const x of [0.216, 0.486, 0.756]) {
    const u = x < 0.3 ? 0.298 : 0.433
    const h = x < 0.3 ? 0.022 : 0.011
    const peak = surface(x, 3, u)
    const hood = [
      [-0.252, -0.004, 0.002],
      [-0.19, 0.004, 0.014],
      [-0.09, h * 0.95, 0.019],
      [0, h, 0.019],
      [0.15, h * 0.76, 0.015],
      [0.245, 0.003, 0.009],
      [0.305, -0.005, 0.003],
    ]
    add(
      strip(
        hood.map(([d, r, w]) => {
          const p = surface(x, 3, u + d)
          const top = Math.max(p.y - 0.004, lerp(p.y, peak.y, 0.35) + r)
          return [
            [-w, -0.008],
            [-w * 0.92, top - p.y - 0.004],
            [-w * 0.55, top - p.y],
            [w * 0.55, top - p.y],
            [w * 0.92, top - p.y - 0.004],
            [w, -0.008],
          ].map(([dx, dy]) => [s * (x + dx), p.y + dy, p.z])
        }),
      ),
      0x252c36,
    )
    const p = V(s * x, peak.y + h, peak.z)
    socket(kit, p, V(0, 0.998, -0.065).normalize(), 0.009, 0x898c90)
    if (x < 0.3)
      socket(kit, V(s * (x + 0.018), peak.y + 0.011, peak.z), outward, 0.007)
  }
  // Short slot-gap separators with their bonded feet. Space them on
  // the outer foils away from the four pit crew hand positions.
  for (const x of [0.164, 0.862]) {
    for (let blade = 0; blade < 3; blade++) {
      const start = surface(x, blade, 0.318, -0.005)
      const end = surface(x, blade + 1, 0.141, -0.015)
      add(
        strip(
          [0, 0.3, 0.8, 1].map((u) => {
            const p = start.clone().lerp(end, u)
            return [
              [-0.003, -0.014],
              [-0.004, 0.005],
              [0, 0.027],
              [0.004, 0.005],
              [0.003, -0.014],
              [-0.003, -0.014],
            ].map(([dx, dz]) => [s * (x + dx), p.y, p.z + dz])
          }),
        ),
        blade === 2 ? 0x4e5259 : 0x242a34,
      )
      add(
        strip(
          [0.198, 0.257, 0.366, 0.415].map((u) => {
            const p = surface(x, blade, u)
            const h = u < 0.22 || u > 0.39 ? -0.002 : 0.003
            return [
              [-0.011, -0.003],
              [-0.007, h],
              [0.007, h],
              [0.011, -0.003],
            ].map(([dx, dy]) => [s * (x + dx), p.y + dy, p.z])
          }),
        ),
        carbon,
      )
    }
  }
  // Thin shadow line and polished wear strip along the inboard edge
  // of each skid. The forward face has an exposed sacrificial cap.
  add(
    strip(
      [
        [-2.708, 0.062],
        [-2.692, 0.07],
        [-2.464, 0.07],
        [-2.208, 0.07],
        [-2.134, 0.07],
      ].map(([z, y]) => [
        [s * 0.986, y - 0.002, z],
        [s * 0.997, y + 0.002, z],
        [s * 1.002, y + 0.001, z],
        [s * 1.004, y - 0.008, z],
      ]),
    ),
    0x474d58,
  )
  for (const z of [-2.65, -2.183])
    socket(kit, V(s * 0.994, 0.072, z), up, 0.005)
  // Separate heel and toe pads on the inboard wall. These shrouds
  // take the exposed end of the adjusting link at the last flap.
  for (const [z, y] of [
    [-2.64, 0.118],
    [-2.308, 0.227],
  ]) {
    add(
      new T.BoxGeometry(0.016, 0.024, 0.056).rotateX(-0.33),
      carbon,
      s * 0.951,
      y,
      z,
    )
    socket(kit, V(s * 0.944, y, z), V(-s, 0, 0), 0.006, 0x656e7d)
  }
  // A return on each blade shields the leading carbon edge. Split it
  // along the mould stations so it crushes coherently with the laminate.
  for (const blade of [0, 1, 3]) {
    const rows = spans.map((span) =>
      [-0.48, 0, 0.47].map((t) => {
        const v = section(
          span,
          blade,
          0.045 * Math.abs(t),
          (0.019 - blade * 0.0016) * t * 0.82,
        )
        return [s * v.x, v.y, v.z - 0.0011]
      }),
    )
    add(strip(rows), blade === 0 ? 0x353941 : 0x202530)
  }
  return geometry()
}
