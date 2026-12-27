// Editable OpenWeld shells. Each row runs clockwise around the right-hand
// pod, starting at its inboard wall. All profiles share their mating edges.
// The top skin is open over the cooling cassette and the inlet is hollow.
const { sin, PI, round, max, min } = Math
const lerp = (a, b, t) => a + (b - a) * t
function ease(value) {
  const t = min(1, max(value, 0))
  return t * t * (3 - 2 * t)
}
const row = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n))
function mould(side) {
  const vertices = [],
    indices = []
  const vertex = (p) =>
    vertices.push(
      p.map((a, i) => round((i === 0 ? a * side : a) * 1e5) / 1e5),
    ) - 1
  const face = (a, b, c) =>
    side > 0 ? indices.push(a, b, c) : indices.push(a, c, b)
  function skin(rings, wrap = false, skip = () => false) {
    let prev
    for (const [j, ring] of rings.entries()) {
      const curr = ring.map(vertex)
      if (prev)
        for (let i = 0; i < curr.length - (wrap ? 0 : 1); i++) {
          if (skip(i, j - 1)) continue
          const next = (i + 1) % curr.length
          face(prev[i], curr[i], curr[next])
          face(prev[i], curr[next], prev[next])
        }
      prev = curr
    }
  }
  function lid(points, reverse = false) {
    const vs = points.map(vertex)
    const mid = vertex(
      [0, 1, 2].map(
        (k) => points.reduce((n, p) => n + p[k], 0) / points.length,
      ),
    )
    if (reverse) vs.reverse()
    for (let i = 0; i < vs.length; i++)
      face(mid, vs[i], vs[(i + 1) % vs.length])
  }
  function data() {
    // The cutout skips a run of vertices. Compact their indices before
    // OpenWeld computes normals so there are no zero-length normals.
    const used = new Set(indices),
      ids = new Map()
    const points = vertices.filter((_, i) => {
      if (!used.has(i)) return false
      ids.set(i, ids.size)
      return true
    })
    return {
      type: 'mesh',
      vertices: points,
      indices: indices.map((i) => ids.get(i)),
    }
  }
  return { skin, lid, data }
}
// Axial station, inboard and outboard edge, floor, crown, undercut.
// The lower lip runs ahead of the upper lip. The rear shoulders fall
// towards the gearbox while the outboard edge curls under the markings.
const shape = [
  [-0.546, 0.305, 0.809, 0.365, 0.57, 0.011],
  [-0.504, 0.275, 0.827, 0.341, 0.586, 0.039],
  [-0.424, 0.246, 0.851, 0.286, 0.601, 0.078],
  [-0.312, 0.222, 0.875, 0.237, 0.609, 0.13],
  [-0.184, 0.21, 0.888, 0.196, 0.614, 0.156],
  [0.042, 0.201, 0.885, 0.166, 0.609, 0.16],
  [0.26, 0.191, 0.87, 0.14, 0.591, 0.156],
  [0.44, 0.18, 0.847, 0.132, 0.563, 0.14],
  [0.631, 0.16, 0.811, 0.125, 0.531, 0.131],
  [0.84, 0.159, 0.748, 0.12, 0.482, 0.125],
  [1.021, 0.17, 0.667, 0.121, 0.394, 0.114],
  [1.204, 0.184, 0.561, 0.136, 0.302, 0.094],
  [1.421, 0.186, 0.435, 0.153, 0.253, 0.046],
  [1.645, 0.178, 0.339, 0.17, 0.218, 0.007],
  [1.733, 0.178, 0.298, 0.181, 0.207, 0.002],
]
function profile(z) {
  let j = 0
  while (j < shape.length - 2 && shape[j + 1][0] < z) j++
  const a = shape[max(0, j - 1)],
    b = shape[j],
    c = shape[j + 1],
    d = shape[min(j + 2, shape.length - 1)]
  const h = c[0] - b[0],
    t = (z - b[0]) / h
  return b.slice(1).map((v, i) => {
    const k = i + 1,
      m = (c[k] - a[k]) / (c[0] - a[0]),
      n = (d[k] - b[k]) / (d[0] - b[0])
    return lerp(v, c[k], ease(t)) + t * (1 - t) * h * ((1 - t) * m - t * n)
  })
}
const lo = -0.141,
  hi = 0.387
function skinPoint(z, u, v) {
  const [inside, outside, bottom, top, cut] = profile(z)
  const lip = 1 - ease((z + 0.546) / 0.234)
  const sweep = ease((z + 0.382) / 0.192) * (1 - ease((z - hi) / 0.333))
  const depth = ease((top - bottom - 0.078) / 0.259)
  const crest =
    (0.018 * sin((u - 0.53) * PI * 1.64) ** 2 - 0.014) * sweep * depth
  // Pull in the outer edge of the cooling blades as the shoulders narrow.
  const taper = ease((z - lo) / (hi - lo))
  const x =
    lerp(inside, outside, u) -
    0.046 *
      taper *
      ease((u - 0.32) / 0.305) *
      (1 - ease((u - 0.625) / 0.26)) *
      ease((v - 0.84) / 0.15) -
    cut * ease((0.72 - v) / 0.82) * ease(u)
  const y =
    lerp(bottom, top, v) +
    crest * ease((v - 0.73) / 0.27) +
    lip * (0.5 - u) * 0.018
  return [
    x,
    y,
    z +
      lip * (0.046 * (u - 0.55) ** 2 - 0.061 * (1 - v)) +
      0.286 * (u - 0.484) * sweep * ease((v - 0.69) / 0.31),
  ]
}
export function sidepod(side, low = false) {
  const cover = mould(side),
    inlet = mould(side),
    backing = mould(side),
    vanes = mould(side)
  const divisions = low ? 3 : 8
  const deck = row(divisions, (u) => [lerp(0.285, 0.626, u), 1])
  const inner = low
    ? [
        [0, 0.72],
        [0.081, 0.956],
      ]
    : [
        [0, 0.7],
        [0.011, 0.814],
        [0.033, 0.913],
        [0.078, 0.969],
        [0.134, 0.99],
        [0.2, 0.998],
      ]
  const outer = low
    ? [
        [0.87, 0.974],
        [0.976, 0.878],
        [1, 0.69],
        [0.994, 0.41],
        [0.929, 0.117],
        [0.76, 0.01],
        [0.18, 0.03],
        [0.023, 0.214],
      ]
    : [
        [0.702, 1],
        [0.784, 0.998],
        [0.854, 0.989],
        [0.91, 0.967],
        [0.948, 0.932],
        [0.974, 0.881],
        [0.991, 0.816],
        [0.998, 0.75],
        [1, 0.675],
        [0.999, 0.584],
        [0.996, 0.48],
        [0.989, 0.382],
        [0.979, 0.279],
        [0.959, 0.193],
        [0.93, 0.127],
        [0.893, 0.074],
        [0.841, 0.034],
        [0.767, 0.011],
        [0.657, 0],
        [0.423, 0],
        [0.243, 0.009],
        [0.122, 0.044],
        [0.051, 0.132],
        [0.015, 0.26],
        [0, 0.466],
      ]
  const outline = [...inner, ...deck, ...outer]
  const station = (z) => outline.map(([u, v]) => skinPoint(z, u, v))
  const mouth = (left, right, bottom, top, z, slope = 0) =>
    outline.map(([u, v]) => [
      lerp(left, right, u),
      lerp(bottom, top, v) + (0.5 - u) * 0.018,
      z + 0.046 * (u - 0.55) ** 2 - slope * (1 - v),
    ])
  // Double-return lip. Run the dark throat backwards into the chassis
  // so the fin matrix stays behind the opening from either viewing side.
  const join = mouth(0.339, 0.786, 0.404, 0.545, -0.555, 0.062)
  const rows = low
    ? [join, station(-0.546), station(-0.416)]
    : [
        join,
        mouth(0.328, 0.797, 0.393, 0.552, -0.562, 0.062),
        mouth(0.318, 0.805, 0.38, 0.562, -0.558, 0.061),
        station(-0.546),
        ...[-0.528, -0.504, -0.466, -0.424, -0.368, -0.312, -0.255].map(
          station,
        ),
      ]
  const vents = low ? 4 : 9
  const start = rows.length
  rows.push(...row(vents, (t) => station(lerp(lo, hi, t))))
  for (let j = 8; j < shape.length; j++) {
    if (!low) rows.push(station((shape[j][0] + shape[j - 1][0]) * 0.5))
    rows.push(station(shape[j][0]))
  }
  cover.skin(
    rows,
    true,
    (i, j) =>
      j >= start &&
      j < start + vents &&
      i >= inner.length &&
      i < inner.length + divisions,
  )
  cover.lid(rows.at(-1), true)
  const matrix = mouth(0.373, 0.743, 0.416, 0.51, -0.395, 0.012)
  const throat = [
    matrix,
    mouth(0.36, 0.758, 0.409, 0.516, -0.465, 0.027),
    mouth(0.351, 0.773, 0.4, 0.532, -0.533, 0.048),
    join,
  ]
  inlet.skin(low ? [matrix, join] : throat, true)
  backing.lid(matrix)
  // The openings share vertices with the outer skin at both ends.
  // Interior edges fold down into the recessed cassette, which has a
  // separate dark floor. The vane tips sit under the two rails.
  const rim = rows
    .slice(start, start + vents + 1)
    .map((r) => r.slice(inner.length, inner.length + divisions + 1))
  const drop = (p, h) => [p[0], p[1] - h, p[2]]
  const floor = rim.map((r) => r.map((p) => drop(p, 0.034)))
  backing.skin(floor)
  for (const line of [
    rim[0].slice().reverse(),
    rim.map((r) => r[0]),
    rim.at(-1),
    rim.map((r) => r.at(-1)).reverse(),
  ]) {
    inlet.skin([line.map((p) => drop(p, 0.034)), line])
  }
  // Recessed carbon returns under a painted, rear-facing scoop.
  for (let i = 0; i < vents; i++) {
    const blade = (f, h, overlap = 0) =>
      row(divisions, (t) => {
        const u = lerp(0.285 - overlap, 0.626 + overlap, t),
          z = lerp(lo, hi, (i + f) / vents)
        const p = skinPoint(z, u, 1)
        const arch = sin(t * PI)
        p[1] += h > 0 ? h * arch ** 0.58 - 0.0009 : h
        p[2] += 0.008 * arch * (h > 0 ? 1 : 0.55)
        return p
      })
    if (!low) {
      vanes.skin([
        blade(0.097, -0.008, 0.005),
        blade(0.17, -0.001, 0.004),
        blade(0.272, 0.002, 0.004),
        blade(0.515, 0.006, 0.004),
        blade(0.659, 0.0075, 0.004),
        blade(0.702, 0.007, 0.004),
        blade(0.723, 0.005, 0.004),
        blade(0.714, 0.003, 0.004),
        blade(0.678, 0.002, 0.004),
      ])
      inlet.skin([
        blade(0.678, 0.002, 0.004),
        blade(0.53, 0.0003, 0.004),
        blade(0.308, -0.005, 0.004),
        blade(0.182, -0.012, 0.004),
        blade(0.135, -0.035, 0.004),
      ])
      inlet.skin([
        blade(0.046, -0.035, 0.004),
        blade(0.068, -0.016, 0.004),
        blade(0.097, -0.008, 0.005),
      ])
    } else {
      vanes.skin([
        blade(0.07, -0.003, 0.004),
        blade(0.61, 0.006, 0.004),
        blade(0.62, -0.004, 0.004),
      ])
    }
  }
  return {
    Shoulder: cover.data(),
    Radiator: backing.data(),
    Inlet: inlet.data(),
    Louvres: vanes.data(),
  }
}
