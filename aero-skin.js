// The aerodynamic skins are formed around the same spar lines used for the
// service fittings. No extra materials or objects are needed on the cars.
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { V, lerp, TAU } from './base.js'
const smooth = T.MathUtils.smoothstep

// Loft closed rings with shared normals around the leading edge. Cap the
// ends of the mould separately, visible after one wing half is torn away.
export function skin(side, rows, steps, point, carrier = false) {
  const pos = [],
    normals = [],
    uv = [],
    colours = [],
    triangles = []
  const indices = (a, b, c) =>
    triangles.push(a, side > 0 ? b : c, side > 0 ? c : b)
  const rings = rows.map((x) =>
    Array.from({ length: steps }, (_, j) => point(x, (TAU * j) / steps)),
  )
  const emit = ([p, u, v, c], n) => {
    pos.push(...p)
    uv.push(u, v)
    colours.push(c, c, c)
    normals.push(...n.toArray().map((x) => Math.round(x * 127)))
  }
  for (let i = 0; i < rows.length; i++)
    for (let j = 0; j < steps; j++) {
      const a = i * steps + j,
        b = i * steps + ((j + 1) % steps)
      const span = rings[Math.min(i + 1, rows.length - 1)][j][0]
        .clone()
        .sub(rings[Math.max(0, i - 1)][j][0])
      const ring = rings[i]
      const arc = ring[(j + 1) % steps][0]
        .clone()
        .sub(ring[(j + steps - 1) % steps][0])
      const n = arc.cross(span).multiplyScalar(side)
      if (rows[i] === 0 && ring[j][0].x === 0) n.x = 0
      emit(ring[j], n.normalize())
      if (i + 1 < rows.length) {
        indices(a, b, a + steps)
        indices(b, b + steps, a + steps)
      }
    }
  for (const first of [true, false]) {
    const start = pos.length / 3,
      ring = first ? rings[0] : rings.at(-1)
    const n = V(first ? -side : side, 0, 0)
    for (const [p, u, v, c] of ring) emit([p, u, v, c * 0.36], n)
    for (let j = 0; j < steps / 2; j++) {
      const a = start + j,
        b = start + ((steps - j) % steps)
      if (j) indices(a, first ? b : a + 1, first ? a + 1 : b)
      const d = start + steps - j - 1
      if (j + 1 < steps / 2) indices(b, first ? d : a + 1, first ? a + 1 : d)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute(
    'normal',
    new T.BufferAttribute(Int8Array.from(normals), 3, true),
  )
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new T.Float32BufferAttribute(colours, 3))
  if (carrier)
    g.setAttribute(
      'carrier',
      new T.BufferAttribute(new Float32Array(pos.length / 3).fill(1), 1),
    )
  g.setIndex(triangles)
  return g
}

// Form a curved deflector concentric with the tyre around its own axle.
// The underside follows the unloaded crown even with the steering wound
// to full lock. Roll the tip and sweep it back across the shoulder.
export function brow(level, side, coarse) {
  const link = side === 1 ? 'LinkFR_' : 'LinkFL_'
  const stations = coarse
    ? [0, 0.88, 1]
    : [0, 0.06, 0.2, 0.53, 0.805, 0.91, 0.964, 0.99, 1]
  const steps = coarse ? 12 : 28
  level[link + 'Fin'] = skin(
    side,
    stations,
    steps,
    (x, t) => {
      const u = 0.5 - 0.5 * Math.cos(t)
      const edge = 1 - Math.sqrt(1 - smooth(x, 0.79, 1) ** 2)
      const sweep = 0.082 * x * x + 0.071 * edge
      const theta = lerp(-0.653 + sweep, 0.092 - 0.11 * edge - 0.036 * x, u)
      const radius =
        0.392 -
        0.004 * x +
        0.0083 * Math.sin(t) * (1 - 0.63 * edge) -
        0.005 * Math.cos(t) * Math.cos(t)
      const p = V(
        side * (0.64 + 0.208 * x),
        0.361 + radius * Math.cos(theta),
        -1.721 + radius * Math.sin(theta),
      )
      const shade =
        (0.78 + 0.22 * smooth(x, 0, 0.16)) *
        (0.16 + 0.84 * smooth(Math.sin(t), -0.28, 0.36))
      return [p, 0.5 + (p.x - side * 0.746) / 0.218, 1 - u, shade]
    },
    true,
  )
  // Recess the carbon bracket under the paint at the forward shoulder.
  for (const name of ['Carbon', 'Aero']) {
    const { position: p, carrier, uv } = level[link + name].attributes
    for (let i = 0; i < p.count; i++) {
      if (carrier.getX(i) !== 1) continue
      if (
        name === 'Carbon' &&
        p.getY(i) > 0.41 &&
        p.getZ(i) < -1.67 &&
        Math.abs(p.getX(i)) > 0.62
      )
        uv.setXY(i, p.getZ(i), p.getY(i))
      if (p.getY(i) < 0.655) continue
      const r = Math.hypot(p.getY(i) - 0.361, p.getZ(i) + 1.721)
      // Sink the twin reinforcing arcs into the new underside. Leave
      // clearance for the 363 mm tread from the shoulder outwards.
      const radial =
        name === 'Carbon'
          ? Math.min(0.391, r)
          : lerp(
              r,
              0.383 + (r - 0.38) * 0.16,
              smooth(Math.abs(p.getX(i)), 0.644, 0.682),
            )
      p.setY(i, p.getY(i) + radial - r)
    }
  }
  if (coarse) return
  // Flush top fasteners on the carbon upright. Sample the painted ring
  // itself so the collars meet the lacquer on the rolled surface.
  const { position, normal } = level[link + 'Fin'].attributes
  const collars = [6, 9].map((i) => {
    const p = V().fromBufferAttribute(position, steps + i)
    const n = V()
      .fromBufferAttribute(normal, steps + i)
      .normalize()
    return retainingRing(p, n)
  })
  const key = link + 'Magnesium'
  level[key] = mergeGeometries([level[key], ...collars])
}

// One recessed dark gasket and satin shoulder. The stepped head shares
// the existing upright batch, carrier weights and finish.
function retainingRing(p, axis) {
  const rings = [
    [0.0057, -0.0017, 0.03],
    [0.00545, 0.0003, 0.03],
    [0.004, 0.0006, 0.08],
    [0.00355, 0.00075, 0.79],
    [0.0016, 0.00075, 0.68],
    [0.00135, 0.00056, 0.022],
  ]
  const m = new T.LatheGeometry(
    rings.map(([x, y]) => new T.Vector2(x, y)),
    8,
  )
  m.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), axis))
  m.translate(...p)
  const { position, normal } = m.attributes
  const color = Array.from(
    { length: position.count * 3 },
    (_, i) => rings[Math.floor(i / 3) % rings.length][2],
  )
  m.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  m.setAttribute(
    'carrier',
    new T.BufferAttribute(new Float32Array(position.count).fill(1), 1),
  )
  m.setAttribute(
    'normal',
    new T.BufferAttribute(
      Int8Array.from(normal.array, (x) => Math.round(127 * x)),
      3,
      true,
    ),
  )
  return m
}

// The outboard turning vane curls up from the skid and tapers smoothly
// into a knife edge. Its root still penetrates the outer endplate skin.
export function flick(side, coarse) {
  return skin(
    side,
    coarse ? [0, 0.65, 1] : [0, 0.19, 0.51, 0.86, 0.973, 1],
    coarse ? 8 : 14,
    (x, t) => {
      const u = 0.5 - 0.5 * Math.cos(t),
        tip = smooth(x, 0.75, 1)
      const leading = 0.017 * x + 0.023 * x * x + 0.034 * tip
      const z = lerp(-2.514 + leading, -2.21 - 0.012 * x - 0.019 * tip, u)
      const y =
        0.098 +
        0.022 * u +
        0.072 * u * u +
        0.014 * x * x +
        0.28 * leading * (1 - u) +
        0.008 * Math.sin(t) * (1 - 0.7 * tip) * (1.24 - 0.8 * u)
      const p = V(side * (0.97 + 0.066 * x), y, z)
      return [p, p.x + 0.51 * z, y + z, 0.62 + 0.22 * x]
    },
  )
}
