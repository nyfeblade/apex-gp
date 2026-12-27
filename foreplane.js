// The packaged front wing uses the same six span stations in both meshes.
// Work in chassis space before paint batching so all cars share the mould.
// The nose cone stays with the chassis. Every detachable fitting belongs to
// exactly one side of the wing, including the spare the pit crew bring out.
import * as T from 'three'
import { skin, brow, flick } from './aero-skin.js'
import {
  mergeGeometries,
  mergeVertices,
} from 'three/addons/utils/BufferGeometryUtils.js'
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
// Fair the original six spar stations with a cubic. Mirror the tangent at
// the centre joint so the lacquer catches a continuous reflection.
function station(x) {
  const i = Math.max(
    1,
    spans.findIndex((s) => s[0] >= x),
  )
  const a = spans[i - 1],
    b = spans[i],
    prev = spans[i - 2],
    next = spans[i + 1]
  const dx = b[0] - a[0],
    u = (x - a[0]) / dx
  return a.map((v, k) => {
    if (!k) return x
    const m = prev ? ((b[k] - prev[k]) * dx) / (b[0] - prev[0]) : 0
    const n = next ? ((next[k] - a[k]) * dx) / (next[0] - a[0]) : b[k] - v
    return (
      lerp(v, b[k], u * u * (3 - 2 * u)) + u * (1 - u) * ((1 - u) * m - u * n)
    )
  })
}
const ribs = [
  0, 0.055, 0.144, 0.216, 0.288, 0.333, 0.415, 0.486, 0.582, 0.691, 0.756,
  0.827, 0.891, 0.937, 0.967,
]
const distant = spans.map(([x]) => x)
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
// Generalised elliptical thickness, shared by the actual foil and every
// bonded foot. Keep a fine laminate aft of the crest of each flap.
function gauge(blade, u) {
  const r = 0.019 - blade * 0.0016
  return (
    r *
    Math.max(0, 1 - Math.abs(2 * u - 1) ** 2.2) ** (1 / 2.2) *
    (1 - 0.33 * smooth(u, 0.43, 0.96))
  )
}
function foil(side, blade, coarse) {
  return skin(side, coarse ? distant : ribs, coarse ? 10 : 18, (x, t) => {
    const u = 0.5 - 0.5 * Math.cos(t)
    const span = station(x)
    const v = section(span, blade, u, gauge(blade, u) * Math.sign(Math.sin(t)))
    v.x *= side
    // Shadow from the overlapping element, centre saddle and endplate.
    const gap = 1 - (blade === 3 ? 0 : 0.65) * smooth(u, 0.21, 0.71)
    const ao =
      gap *
      (0.33 + 0.67 * smooth(Math.sin(t), -0.42, 0.42)) *
      (0.36 + 0.64 * smooth(0.961 - x, 0, 0.081)) *
      (0.47 + 0.53 * smooth(x, 0.056, 0.19))
    if (blade === 2) return [v, 0.5 - v.x / 2, 1.82 * u, ao]
    // Run the weave along the spar. Span and arc coordinates keep the
    // fibre scale steady across the pitched elements and curved returns.
    const chord = (2 * span[4] - (blade === 3 ? 0.038 : 0)) * u
    return [v, (v.x + chord) * 0.77, (chord - v.x) * 0.77, ao * 0.87]
  })
}
// Keep structural tabs and outwash fences from the baked car in their
// original assembly. Remove obsolete wire stubs, skids and flat vanes.
function fittings(g, carbon) {
  const { position: p, uv } = g.attributes
  const keep = []
  const ix = g.index.array
  const tab = (x) => [0.216, 0.486, 0.756].some((t) => Math.abs(x - t) < 0.007)
  for (let j = 0; j < ix.length; j += 3) {
    const x = Math.abs(p.getX(ix[j]))
    if (carbon ? tab(x) : Math.abs(x - 0.92) < 0.01)
      keep.push(ix[j], ix[j + 1], ix[j + 2])
  }
  g.setIndex(keep)
  for (const i of new Set(keep)) {
    if (Math.abs(Math.abs(p.getX(i)) - 0.216) < 0.007 && p.getY(i) > 0.274)
      p.setY(i, 0.274)
    uv.setXY(i, p.getZ(i), p.getY(i))
  }
  return mergeVertices(g)
}
// Rolled edges on the grounded foot. The inboard section extends beneath
// the existing outwash fence and the outer lip seats the titanium skids.
function foot(side, coarse) {
  return skin(
    side,
    coarse ? [0, 0.11, 0.92, 1] : [0, 0.055, 0.23, 0.58, 0.86, 0.955, 1],
    coarse ? 8 : 16,
    (x, t) => {
      const u = 0.5 - 0.5 * Math.cos(t)
      const roll =
        0.015 * (1 - smooth(x, 0, 0.19)) + 0.014 * smooth(x, 0.878, 1)
      const z = lerp(-2.724 + roll, -2.124 - roll, u)
      const y =
        0.061 +
        0.0095 * power(Math.sin(t), 3) * (1 - (0.53 * roll) / 0.015) +
        0.011 * Math.max(0, 2 * u - 1) ** 6
      const p = V(side * (0.898 + 0.107 * x), y, z)
      return [p, p.x + 0.47 * z, y + z, 0.45 + 0.42 * x]
    },
  )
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
      curveSegments: 6,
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
    // Continue the team paint through the hinge recess without drawing
    // a second, partially obscured logo through the slots.
    const inside = g.attributes.normal.getX(i) * side < -0.9
    const u = 0.5 - (side * (z + 2.375)) / 0.667
    uv.setXY(i, inside ? 0.12 + u * 0.1 : u, 0.5 + (y - 0.01) / 0.886)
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
function tab(side, coarse) {
  const spans = (coarse ? distant : ribs).map(station)
  const g = new T.PlaneGeometry(1, 1, spans.length - 1, 3)
  const { position: p, uv } = g.attributes,
    rgb = []
  const profile = [
    [-0.003, -0.0005],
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
      uv.setXY(k, v.x * side + y, y - v.x * side)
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
    const coarse = level[prefix + 'Flap'].attributes.position.count < 100
    const mould = (i) => foil(side, i, coarse)
    level[prefix + 'Aero'] = mergeGeometries([
      mould(0),
      mould(3),
      fittings(level[prefix + 'Aero'], false),
      flick(side, coarse),
    ])
    level[prefix + 'Carbon'] = mergeGeometries([
      mould(1),
      fittings(level[prefix + 'Carbon'], true),
      foot(side, coarse),
    ])
    level[prefix + 'Flap'] = mould(2)
    if (!coarse) level[prefix + 'Vane'] = packNormals(plate(side))
    level[prefix + 'CarbonEdge'] = packNormals(tab(side, coarse))
    brow(level, side, coarse)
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
  const band = (radius, depth, color, count = 9) => {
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
  const p = section(station(x), blade, u, gauge(blade, u))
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
  ])
    socket(kit, V(s * 0.977, y, z), outward, r)
  // Graduated slot for trimming flap incidence. Recessed centre and
  // fastener sit on the same endplate as the adjacent turning vane.
  for (const [h, w, depth, tint] of [
    [0.035, 0.014, 0.002, 0x45474d],
    [0.03, 0.01, 0.0028, black],
  ]) {
    const slot = new T.CylinderGeometry(0.84, 1, depth + 0.0006, 14)
      .rotateZ((-s * PI) / 2)
      .scale(1, h, w)
      .rotateX(-0.145)
    add(slot, tint, s * (0.977 + (0.5 * depth - 0.0003)), 0.292, -2.194)
  }
  socket(kit, V(s * 0.98, 0.292, -2.194), outward, 0.009, 0xaeb3b5)
  for (let i = -3; i <= 3; i++) {
    const h = 0.006 * i
    add(
      new T.PlaneGeometry(i === 0 ? 0.01 : 0.005, 0.00145)
        .rotateY((s * PI) / 2)
        .rotateX(-0.145),
      0x939598,
      s * 0.97755,
      0.289 + h,
      -2.213 - 0.15 * h,
    )
  }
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
        blade === 2 ? 0x373e46 : 0x171a21,
      )
      add(
        strip(
          [0.19, 0.225, 0.265, 0.32, 0.382, 0.418].map((u) => {
            const p = surface(x, blade, u)
            const h = u < 0.22 || u > 0.41 ? -0.002 : 0.0035
            const w = 0.012 * Math.sqrt(1 - ((u - 0.304) / 0.119) ** 2)
            return [
              [-w, -0.004],
              [-w * 0.71, h - 0.0008],
              [0, h],
              [w * 0.71, h - 0.0008],
              [w, -0.004],
            ].map(([dx, dy]) => [s * (x + dx), p.y + dy, p.z])
          }),
        ),
        carbon,
      )
      const fix = surface(x, blade, 0.241, 0.00365)
      add(
        new T.CylinderGeometry(0.0031, 0.0038, 0.0018, 6).rotateX(-0.17),
        0x62676c,
        s * x,
        fix.y,
        fix.z,
      )
    }
  }
  // Inset wear indicators. The small plates sit on the rounded skid
  // instead of hanging over its ends.
  for (const z of [-2.65, -2.422, -2.211]) {
    const h = z > -2.3 ? 0.072 : 0.0703
    add(
      new T.CapsuleGeometry(0.005, 0.029, 2, 8)
        .rotateX(PI / 2)
        .scale(1.3, 0.36, 1),
      0x525764,
      s * 0.99,
      h,
      z,
    )
    socket(kit, V(s * 0.99, h + 0.0014, z), up, 0.0045)
  }
  // A short crank links the trim slider through the carbon plate to
  // the top flap. Its lower clevis is seated in the upper surface.
  const inner = V(-s, 0, 0)
  const top = V(s * 0.95, 0.292, -2.194)
  const pin = surface(0.95, 3, 0.819, -0.002)
  pin.x *= s
  const lower = pin.clone().lerp(top, 0.22)
  const length = pin.distanceTo(top)
  const arm = new T.CapsuleGeometry(0.009, length - 0.012, 2, 8)
  arm.scale(0.56, 1, 1).rotateX(Math.atan2(top.z - pin.z, top.y - pin.y))
  const mid = pin.clone().lerp(top, 0.5)
  add(arm, 0x49505a, ...mid)
  for (const pt of [top, lower]) {
    add(
      new T.CylinderGeometry(0.01, 0.011, 0.015, 12).rotateZ(PI / 2),
      carbon,
      ...pt,
    )
    socket(
      kit,
      pt.clone().addScaledVector(inner, 0.007),
      inner,
      0.006,
      0x878e95,
    )
  }
  // A return on each blade shields the leading carbon edge. Split it
  // along the mould stations so it crushes coherently with the laminate.
  for (const blade of [0, 1, 3]) {
    const rows = ribs.map((x) =>
      [-0.018, 0, 0.018].map((t) => {
        const u = Math.abs(t)
        const v = section(station(x), blade, u, Math.sign(t) * gauge(blade, u))
        return [s * x, v.y + t * 0.027, v.z - 0.00091]
      }),
    )
    add(strip(rows), blade === 0 ? 0x1c2027 : 0x10141c)
  }
  return geometry()
}
