// Ground-plane path and contact planner. All times are absolute scene seconds.
// Pose evaluation is independent of the previous frame, including after seeks.
import * as T from 'three'
import { captureStride, captureStep } from './story-body-capture.js'
const { lerp, smoothstep: ease, clamp } = T.MathUtils
const { sin, cos, PI, abs, max, min } = Math
const v = (...a) => new T.Vector3(...a)
const turn = (d) => Math.atan2(sin(d), cos(d))
const cache = new WeakMap()
const rest = [{ t: 0, x: 0, z: 0, yaw: 0 }]
function plan(path, driver) {
  if (!path?.length) path = rest
  if (!cache.has(path)) cache.set(path, [])
  const store = cache.get(path),
    id = driver ? 1 : 0
  if (store[id]) return store[id]
  const keys = [],
    groups = [],
    contacts = []
  for (const p of path) {
    const a = keys.at(-1),
      yaw = p.yaw || 0
    keys.push({ ...p, yaw: a ? a.yaw + turn(yaw - a.yaw) : yaw })
  }
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
  for (let j = 1; j < keys.length; j++) {
    const a = keys[j - 1],
      b = keys[j],
      d = dist(a, b)
    const kind =
      d > 0.0001 ? 'walk' : abs(b.yaw - a.yaw) > 0.0001 ? 'turn' : 'wait'
    let g = groups.at(-1)
    if (g?.kind !== kind || kind === 'turn')
      groups.push((g = { kind, knots: [a], length: 0, spin: 0 }))
    g.knots.push(b)
    g.length += d
    g.spin += abs(b.yaw - a.yaw)
  }
  let stance = keys[0]
  for (const g of groups) {
    const k = g.knots,
      a = k[0],
      b = k.at(-1),
      span = max(0.001, b.t - a.t)
    const walk = g.kind === 'walk',
      still = !walk && abs(b.yaw - stance.yaw) < 0.275
    const duration = walk || still ? span : min(span, 0.74 + 0.57 * g.spin)
    const n = still
      ? 0
      : max(
          2,
          Math.ceil(g.length / (driver ? 0.652 : 0.602)) + 1,
          Math.ceil(g.spin / 1.3) + 1,
          walk ? Math.round(duration * 1.59) : 2,
        )
    const first = walk
      ? (driver ? 1 : -1) * (n % 2 ? 1 : -1)
      : Math.sign(b.yaw - a.yaw) || 1
    const h = duration / (n || 1)
    function sample(q) {
      if (still || q <= 0) return a
      if (q >= n) return b
      // Integrate a half-cosine acceleration ramp for the first and last step.
      const ramp = (u) => (u - sin(PI * u) / PI) * 0.5
      const u =
        (q < 1 ? ramp(q) : q > n - 1 ? n - 1 - ramp(n - q) : q - 0.5) / (n - 1)
      const time = a.t + u * duration
      let i = 1
      while (i + 1 < k.length && k[i].t < time) i++
      const p = k[i - 1],
        r = k[i],
        l = k[i - 2] || p,
        s = k[i + 1] || r
      const dt = max(0.001, r.t - p.t),
        f = clamp((time - p.t) / dt, 0, 1)
      function curve(key) {
        const m = ((r[key] - l[key]) * dt) / max(0.001, r.t - l.t)
        const w = ((s[key] - p[key]) * dt) / max(0.001, s.t - p.t)
        return (
          lerp(p[key], r[key], f * f * (3 - 2 * f)) +
          f * (1 - f) * (m * (1 - f) - w * f)
        )
      }
      return { x: curve('x'), z: curve('z'), yaw: curve('yaw') }
    }
    function plant(side, p, atRest) {
      const width = atRest
        ? driver
          ? 0.144
          : 0.125
        : walk
          ? driver
            ? 0.08
            : 0.074
          : 0.13
      const forward = atRest ? side * (driver ? 0.048 : -0.026) : -0.012
      return {
        x: p.x + side * width * cos(p.yaw) + forward * sin(p.yaw),
        z: p.z - side * width * sin(p.yaw) + forward * cos(p.yaw),
        yaw: p.yaw + side * (atRest ? 0.135 : 0.055),
      }
    }
    const steps = { 1: [], '-1': [] }
    for (const side of [-1, 1]) {
      let from = plant(side, stance, true)
      for (let i = side === first ? 0 : 1; i < n; i += 2) {
        const end = i >= n - 2,
          to = plant(side, end ? b : sample(i + 1.418), end)
        steps[side].push({ i, from, to, d: dist(from, to) })
        contacts.push(a.t + h * (i + 0.925))
        from = to
      }
    }
    Object.assign(g, { n, h, a, b, first, steps, sample, stance, walk })
    if (!still) stance = b
  }
  return (store[id] = {
    groups,
    keys,
    contacts: contacts.sort((a, b) => a - b),
  })
}
export function footfalls(path, driver = false) {
  return plan(path, driver).contacts.slice()
}
function frame(path, t, driver) {
  const { groups, keys } = plan(path, driver)
  const g = groups.find((o) => t <= o.b.t) || groups.at(-1)
  if (!g) return { p: keys[0] }
  if (!g.n)
    return {
      g,
      q: 0,
      p: { ...g.a, yaw: lerp(g.a.yaw, g.b.yaw, ease(t, g.a.t, g.b.t)) },
    }
  const q = clamp((t - g.a.t) / g.h, 0, g.n)
  return { g, q, p: g.sample(q) }
}
export function samplePath(path, t, driver = false) {
  const {
    p: { x, z, yaw },
  } = frame(path, t, driver)
  return { x, z, yaw }
}

function foot(g, q, p, side, driver) {
  if (!g?.n) {
    p = g?.stance || p
    const w = side * (driver ? 0.144 : 0.125),
      f = side * (driver ? 0.048 : -0.026)
    return {
      x: p.x + w * cos(p.yaw) + f * sin(p.yaw),
      z: p.z - w * sin(p.yaw) + f * cos(p.yaw),
      yaw: p.yaw + side * 0.135,
      roll: 0,
      lift: 0,
    }
  }
  const list = g.steps[side]
  let planted = list[0].from
  for (const { i, from, to, d } of list) {
    const u = q - i
    if (u < -0.365) break
    if (u >= 1.14) {
      planted = to
      continue
    }
    const k = g.walk ? ease(d, 0, 1.03) : 0.06
    const flight = clamp((u - 0.05) / 0.875, 0, 1),
      source = captureStep(driver, side, u)
    // Match the recorded ankle trajectory to each directed footfall. Keep
    // strict floor locks outside the transfer window, including on a seek.
    const movement = g.walk
      ? ease(flight, 0, 0.1) * ease(1 - flight, 0, 0.1)
      : 0
    const reach = lerp(
      ease(flight ** 1.26, 0.01, 0.996),
      source.reach,
      movement * 0.82,
    )
    // Roll off a planted toe, clear the floor, then rock onto the heel.
    const push = ease(u, i === 0 ? 0 : -0.365, 0.16) * (1 - ease(u, 0.18, 0.78))
    const heel = ease(u, 0.55, 0.88) * (1 - ease(u, 0.925, 1.14))
    const land = i === g.n - 1 ? 0 : 0.18
    const captureWeight = g.walk ? ease(q, 0, 0.22) * ease(g.n - q, 0, 0.29) : 0
    const roll =
      k * lerp(push * 0.56 - land * heel, source.roll, captureWeight * 0.83)
    const lift = lerp(
      (0.019 + 0.033 * k) * sin(PI * flight) ** 1.75 * (1.14 - 0.13 * flight),
      source.lift * (0.44 + 0.56 * k),
      movement * 0.79,
    )
    const arc =
      (g.walk ? 0.012 : 0.04) * sin(PI * flight) ** 2 * side +
      movement * source.arc * 0.48
    return {
      x: lerp(from.x, to.x, reach) + arc * cos(p.yaw),
      z: lerp(from.z, to.z, reach) - arc * sin(p.yaw),
      yaw: lerp(from.yaw, to.yaw, reach),
      lift,
      roll,
    }
  }
  return { ...planted, roll: 0, lift: 0 }
}
const part = (parent, geometry, material) => {
  const o = new T.Mesh(geometry, material)
  o.castShadow = o.receiveShadow = true
  parent.add(o)
  return o
}
const group = (parent) => {
  const o = new T.Group()
  parent.add(o)
  return o
}
// Elliptical cross sections from the top of each hip to the instep. The side
// tapes are lofted on the same pattern as the fabric so they follow its folds.
function cut(
  parent,
  m,
  rows,
  { side = 1, folds = 0, shoe = false, from = 0, to = 2 * PI } = {},
) {
  const pos = [],
    idx = [],
    uv = [],
    n = to - from > 5 ? 36 : 6
  rows.forEach(([y, r, f, b], j) => {
    for (let i = 0; i <= n; i++) {
      const a = lerp(from, to, i / n),
        z = cos(a)
      const crease =
        folds *
        (0.65 * sin(74 * y + z * 2 + side * sin(a) * 4) +
          0.35 * sin(149 * y - 4 * z + side * sin(a)))
      const x = sin(a) * (r + crease) * (shoe ? 1 + 0.23 * z : 1)
      pos.push(x, y, z * ((f - b) * 0.5 + crease) + (f + b) * 0.5)
      uv.push(i / n, j / (rows.length - 1))
      const l = j * (n + 1) + i
      if (j && i) idx.push(l - n - 2, l - n - 1, l - 1, l - 1, l - n - 1, l)
    }
  })
  if (to - from > 5) {
    const end = (rows.length - 1) * (n + 1)
    for (let i = 1; i < n - 1; i++)
      idx.push(0, i + 1, i, end, end + i, end + i + 1)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return part(parent, geo, m)
}
function trouser(o, fabric, trim, piping, side, rows, driver) {
  const folds = driver ? 0.0038 : 0.0029
  const pattern = rows
    .slice(1)
    .flatMap((row, i) =>
      Array.from({ length: 6 }, (_, j) =>
        row.map((e, a) => lerp(rows[i][a], e, j / 6)),
      ),
    )
    .concat([rows.at(-1)])
  cut(o, fabric, pattern, { side, folds })
  for (const [width, offset, m, r] of [
    [0.219, 0.12, trim, 0.0009],
    [driver ? 0.07 : 0.035, 0.01, piping, 0.00155],
    [0.018, 0.19, piping, 0.0016],
  ]) {
    const center = side * (PI * 0.5 - offset)
    cut(
      o,
      m,
      pattern.slice(5, -5).map(([y, w, f, b]) => [y, w + r, f + r, b - r]),
      { side, folds, from: center - width, to: center + width },
    )
  }
}
const rubber = new T.MeshStandardMaterial({ color: 0x0a0c10, roughness: 0.81 })
const suede = new T.MeshStandardMaterial({ color: 0x212730, roughness: 0.71 })
const laces = new T.MeshStandardMaterial({ color: 0xd8d5c6, roughness: 0.78 })
const sole = [
  [0, 0.048, 0.185, -0.059],
  [0.008, 0.053, 0.207, -0.068],
  [0.022, 0.054, 0.214, -0.069],
  [0.029, 0.053, 0.21, -0.067],
]
function shoe(parent, driver, cloth, piping, side, scale) {
  const ankle = group(parent),
    boot = group(ankle)
  boot.scale.setScalar(scale)
  boot.position.y = -0.083 * scale
  cut(boot, rubber, sole, { shoe: true })
  cut(
    boot,
    driver ? piping : laces,
    [
      [0.018, 0.055, 0.214, -0.07],
      [0.026, 0.055, 0.214, -0.07],
    ],
    { shoe: true },
  )
  cut(
    boot,
    driver ? cloth : suede,
    [
      [0.024, 0.053, 0.211, -0.066],
      [0.042, 0.052, 0.208, -0.065],
      [0.055, 0.049, 0.193, -0.063],
      [0.062, 0.048, 0.158, -0.063],
      [0.073, 0.047, 0.103, -0.058],
      [0.101, 0.047, 0.068, -0.056],
      [0.145, 0.05, 0.051, -0.048],
      [0.154, 0.047, 0.046, -0.043],
    ],
    { shoe: true },
  )
  const seam = (m, pts, r) =>
    part(
      boot,
      new T.TubeGeometry(
        new T.CatmullRomCurve3(pts.map((p) => v(...p))),
        pts.length * 3,
        r,
        6,
      ),
      m,
    )
  seam(
    piping,
    [
      [side * 0.042, 0.084, -0.021],
      [side * 0.049, 0.071, 0.017],
      [side * 0.053, 0.05, 0.072],
      [side * 0.046, 0.049, 0.149],
    ],
    0.0043,
  )
  for (let i = 0; i < 5; i++) {
    const y = 0.065 + i * 0.009,
      z = [0.144, 0.113, 0.094, 0.083, 0.076][i]
    seam(
      driver ? rubber : laces,
      [
        [-0.024, y - 0.003, z - 0.005],
        [0, y + 0.002, z],
        [0.024, y, z - 0.007],
      ],
      0.0023,
    )
  }
  cut(
    boot,
    rubber,
    [
      [0.108, 0.049, 0.069, -0.057],
      [0.125, 0.052, 0.062, -0.053],
    ],
    { shoe: true },
  )
  cut(
    boot,
    piping,
    [
      [0.118, 0.052, 0.066, -0.056],
      [0.121, 0.052, 0.065, -0.056],
    ],
    { shoe: true },
  )
  return ankle
}
// Local contact occlusion remains visible when the scene shadows are disabled.
function contact(body, scale) {
  const p = [],
    rgba = [],
    index = []
  const n = 24
  for (let i = 0; i <= 6; i++) {
    const r = i / 6
    for (let j = 0; j < n; j++) {
      const a = (PI * 2 * j) / n
      p.push(0.128 * r * cos(a), 0, 0.072 + 0.216 * r * sin(a))
      rgba.push(0, 0, 0, 1 - ease(r, 0.24, 1))
      if (i) {
        const q = i * n + j,
          l = i * n + ((j + 1) % n)
        index.push(q - n, q, l, q - n, l, l - n)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(rgba, 4))
  g.setIndex(index)
  const m = new T.MeshBasicMaterial({
    transparent: true,
    opacity: 0.45,
    side: T.BackSide,
    depthWrite: false,
    vertexColors: true,
  })
  const o = new T.Mesh(g, m)
  body.add(o)
  o.scale.setScalar(scale)
  return o
}
function limb(body, side, driver, cloth, trim, piping) {
  const scale = driver ? 1 : 0.906
  const fabric = driver ? cloth : trim
  const upper = group(body),
    lower = group(body)
  const thigh = 0.451,
    calf = 0.426
  trouser(
    upper,
    fabric,
    trim,
    piping,
    side,
    [
      [-thigh - 0.052, 0.037, 0.042, -0.034],
      [-thigh - 0.026, 0.064, 0.074, -0.059],
      [-thigh, 0.077, 0.089, -0.075],
      [-0.385, 0.08, 0.088, -0.075],
      [-0.298, 0.084, 0.093, -0.085],
      [-0.19, 0.09, 0.105, -0.108],
      [-0.099, 0.098, 0.113, -0.117],
      [-0.033, 0.102, 0.11, -0.112],
      [0.016, 0.099, 0.101, -0.097],
      [0.07, 0.069, 0.076, -0.074],
      [0.097, 0.045, 0.048, -0.041],
    ],
    driver,
  )
  trouser(
    lower,
    fabric,
    trim,
    piping,
    side,
    [
      [-calf + 0.027, 0.044, 0.066, -0.052],
      [-calf + 0.04, 0.053, 0.067, -0.06],
      [-calf + 0.064, 0.061, 0.064, -0.062],
      [-0.315, 0.056, 0.06, -0.064],
      [-0.26, 0.058, 0.06, -0.07],
      [-0.193, 0.068, 0.064, -0.084],
      [-0.143, 0.072, 0.065, -0.09],
      [-0.076, 0.071, 0.072, -0.074],
      [-0.022, 0.076, 0.086, -0.067],
      [0.022, 0.064, 0.074, -0.063],
      [0.05, 0.035, 0.041, -0.033],
    ],
    driver,
  )
  cut(lower, trim, [
    [-0.395, 0.057, 0.071, -0.059],
    [-0.345, 0.059, 0.067, -0.063],
  ])
  cut(lower, piping, [
    [-0.356, 0.06, 0.07, -0.064],
    [-0.35, 0.06, 0.07, -0.064],
  ])
  const boot = shoe(body, driver, cloth, piping, side, scale)
  const shade = contact(body, scale)
  const hip = v(side * 0.093 * scale, -0.127 * scale, -0.016 * scale)
  const down = v(0, -1, 0)
  upper.scale.setScalar(scale)
  lower.scale.setScalar(scale)
  function position(f, x, z, yaw) {
    // Roll around the outsole's contact edge, not around the ankle.
    const c = cos(f.roll),
      s = sin(f.roll)
    const height = max(
      ...sole.map(([y, _, front, back]) => s * (s >= 0 ? front : back) - c * y),
    )
    const travel = scale * ((s >= 0 ? 0.204 : -0.067) * (1 - c) + 0.083 * s)
    const dx = f.x + travel * sin(f.yaw) - x,
      dz = f.z + travel * cos(f.yaw) - z
    const point = boot.position.set(
      dx * cos(yaw) - dz * sin(yaw),
      0.001 + scale * (0.083 * c + height + f.lift),
      dx * sin(yaw) + dz * cos(yaw),
    )
    boot.rotation.set(f.roll, f.yaw - yaw, 0, 'YXZ')
    shade.position.copy(point)
    shade.rotation.y = f.yaw - yaw
    shade.material.opacity = 0.41 - 0.3 * ease(point.y, 0.09, 0.21)
    const length = (thigh + calf - 0.001) * scale
    return (
      point.y -
      hip.y +
      Math.sqrt(
        max(
          0,
          length * length - (point.x - hip.x) ** 2 - (point.z - hip.z) ** 2,
        ),
      )
    )
  }
  function solve(y, kneeShift) {
    shade.position.y = 0.00025 - y
    boot.position.y -= y
    const ray = boot.position.clone().sub(hip),
      d = ray.length()
    const pole = v(0.19 * side + kneeShift, 0, 1)
    ray.normalize()
    pole.addScaledVector(ray, -pole.dot(ray)).normalize()
    const a = thigh * scale,
      b = calf * scale
    const along = (a * a - b * b + d * d) / (2 * d)
    const knee = hip
      .clone()
      .addScaledVector(ray, along)
      .addScaledVector(pole, Math.sqrt(max(0.0001, a * a - along * along)))
    for (const [part, start, end] of [
      [upper, hip, knee],
      [lower, knee, boot.position],
    ]) {
      part.position.copy(start)
      const dir = end.clone().sub(start)
      part.scale.y = dir.length() / (part === upper ? thigh : calf)
      part.quaternion.setFromUnitVectors(down, dir.normalize())
    }
  }
  return { side, position, solve }
}
export function walker(body, driver, cloth, trim, piping, skin) {
  const legs = [-1, 1].map((s) => limb(body, s, driver, cloth, trim, piping))
  const base = driver ? 1.077 : 0.976
  const start = [
    { t: 0, x: body.position.x, z: body.position.z, yaw: body.rotation.y },
  ]
  function place(g, q, p, t) {
    const n = g?.n || 0
    const alive = ease(q, 0, 0.77) * ease(n - q, 0, 0.79)
    const stride = g?.walk ? min(1, g.length / (n - 1) / 0.594) : 0.29
    const walk = alive * stride
    // Positive swing carries the left foot (+X) and right arm (-X) forward.
    const angle = PI * q,
      side = g?.first || 1
    // Sample measured pelvis, upper spine, arm sweep and knee trajectories
    // in gait phase. Turns retain the in-place step planner.
    const source = captureStride(driver, q, side)
    const cycle = g?.walk ? source.swing : -side * cos(angle)
    const swing = cycle * alive
    const twist =
      walk * (g?.walk ? -source.hip * (driver ? 0.65 : 0.78) : 0.078 * cycle)
    const yaw = p.yaw - twist
    const weight = -side * sin(angle) * alive
    const drift =
      (g?.walk ? source.drift * 0.95 * alive : 0.024 * weight) +
      0.006 * (1 - alive) * sin(1.59 * t + (driver ? 1 : -1))
    const x = p.x + drift * cos(p.yaw),
      z = p.z - drift * sin(p.yaw)
    const bounce = g?.walk
      ? source.heave * 0.83
      : -0.021 * cos(2 * (angle + 0.25))
    let y = base + walk * (-0.014 + bounce)
    for (const leg of legs) {
      const ceiling = leg.position(foot(g, q, p, leg.side, driver), x, z, yaw)
      // Smooth minimum avoids a kink when weight passes between legs.
      const r = max(0, 0.008 - abs(ceiling - y))
      y = min(ceiling, y) - (r * r) / 0.032
    }
    return {
      x,
      y,
      z,
      yaw,
      walk,
      source,
      swing,
      stride,
      angle,
      weight,
      twist,
      alive,
    }
  }
  return (path, t) => {
    const { g, q = 0, p } = frame(path?.length ? path : start, t, driver)
    // Anticipate leg extension on the way into heel strike. Evaluate
    // neighboring contacts in scene time, so a seek gives the identical pose.
    let ceiling = Infinity
    if (g?.walk && q > 0 && q < g.n) {
      for (const offset of [
        -0.24, -0.18, -0.12, -0.06, 0.06, 0.12, 0.18, 0.24,
      ]) {
        const at = clamp(q + offset, 0, g.n)
        const forecast = place(g, at, g.sample(at), t + g.h * offset)
        const penalty = 0.014 * (offset / 0.205) ** 2
        ceiling = min(ceiling, forecast.y + penalty)
      }
    }
    const {
      x,
      z,
      y: height,
      yaw,
      walk,
      source,
      swing,
      stride,
      angle,
      weight,
      twist,
      alive,
    } = place(g, q, p, t)
    const limit = max(0, 0.005 - abs(height - ceiling))
    const y = lerp(height, min(height, ceiling) - (limit * limit) / 0.02, alive)
    body.position.set(x, y, z)
    body.rotation.y = yaw
    for (const leg of legs)
      leg.solve(
        y,
        g?.walk ? walk * 0.61 * (leg.side < 0 ? source.right : source.left) : 0,
      )
    return {
      swing,
      walk,
      sway: g?.walk ? source.sway * 0.75 * alive : -weight * 0.029,
      lean:
        walk *
          (0.059 + (g?.walk ? source.lean * 0.8 : 0.009 * cos(2 * angle))) +
        0.024 * stride * (ease(q, 0, 0.43) - ease(q, 0.43, 0.98)),
      twist: g?.walk ? twist + walk * source.yaw * 0.84 : twist * 1.78,
    }
  }
}
