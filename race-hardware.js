import { mirrorFittings } from './mirrors.js'
// Small assemblies on the close-detail cars. All dimensions are in metres.
// Keep each set of fasteners in its owner's coordinate frame for replays,
// suspension damage and the tyre hand-off in the box.
import * as T from 'three'
import { foreplane, nose } from './foreplane.js'
export { bindFrontWing } from './foreplane.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { V, mesh, PI, TAU } from './base.js'

const dark = 0x11151b,
  edge = 0x393e47,
  steel = 0x9599a2
export function batch() {
  const pieces = []
  function add(g, shade, x = 0, y = 0, z = 0) {
    g.translate(x, y, z)
    const color = new T.Color(shade)
    const count = g.attributes.position.count
    const data = new Float32Array(count * 3)
    for (let j = 0; j < count; j++) color.toArray(data, 3 * j)
    g.setAttribute('color', new T.BufferAttribute(data, 3))
    pieces.push(
      g.index ? g : g.setIndex(Array.from({ length: count }, (_, i) => i)),
    )
  }
  const ring = (x, y, z, r, t, c, axis = 0, n = 40) =>
    add(new T.TorusGeometry(r, t, 5, n).rotateY(axis), c, x, y, z)
  const rod = (points, r, c) =>
    add(
      new T.TubeGeometry(
        new T.CatmullRomCurve3(points),
        points.length * 3,
        r,
        6,
      ),
      c,
    )
  const bolt = (x, y, z, r, c, axis = 0, n = 8) =>
    add(
      new T.CylinderGeometry(r * 0.85, r, r * 0.58, n)
        .rotateX(PI / 2)
        .rotateY(axis),
      c,
      x,
      y,
      z,
    )
  return { add, ring, rod, bolt, geometry: () => mergeGeometries(pieces) }
}

// Recessed wheel nut, locking dogs, retaining collar and rim air inlets.
function hub(side, half) {
  const { add, ring, bolt, geometry } = batch()
  const x = (depth) => side * (half + depth)
  const axis = (side * PI) / 2
  ring(x(0.021), 0, 0, 0.056, 0.0028, edge, axis, 12)
  ring(x(0.026), 0, 0, 0.039, 0.0016, steel, axis, 24)
  ring(x(0.028), 0, 0, 0.0245, 0.0029, 0x363231, axis)
  bolt(x(0.026), 0, 0, 0.0215, 0x050608, axis, 24)
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12,
      y = Math.cos(a),
      z = Math.sin(a)
    bolt(x(0.02), 0.051 * y, 0.051 * z, 0.0048, dark, axis, 6)
    add(
      new T.BoxGeometry(0.005, 0.008, 0.007).rotateX(a),
      i % 3 ? edge : steel,
      x(0.027),
      0.037 * y,
      0.037 * z,
    )
  }
  for (let i = 0; i < 20; i++) {
    const a = ((i + 0.5) * TAU) / 20
    bolt(
      x(0.008),
      0.207 * Math.cos(a),
      0.207 * Math.sin(a),
      0.0034,
      0x626169,
      axis,
      6,
    )
  }
  ring(x(0.009), 0, 0, 0.212, 0.0016, 0x535662, axis, 72)
  ring(x(0.007), 0, 0, 0.223, 0.002, 0x24262c, axis, 72)
  return geometry()
}

// Form a rolled leading edge and a separate recessed induction throat
// around the existing central splitter. Dimensions follow the roll hoop.
function induction(kit) {
  const { add, bolt, ring } = kit
  const strip = (sections, shade) => {
    const g = new T.BufferGeometry()
    const vertices = [],
      uv = [],
      indices = []
    const power = (n) => Math.sign(n) * Math.abs(n) ** 0.84
    for (const [row, [rx, ry, z]] of sections.entries()) {
      for (let i = 0; i <= 48; i++) {
        const a = (TAU * i) / 48
        const y = power(Math.sin(a))
        const x = power(Math.cos(a))
        vertices.push(rx * x * (1 - 0.047 * y), 0.925 + ry * y, z + 0.004 * y)
        uv.push(i / 48, row)
        if (i && row) {
          const b = 49 * row + i
          indices.push(b - 50, b - 49, b, b - 50, b, b - 1)
        }
      }
    }
    g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setIndex(indices)
    g.computeVertexNormals()
    add(g, shade)
  }
  strip(
    [
      [0.111, 0.07, 0.167],
      [0.114, 0.071, 0.154],
      [0.12, 0.074, 0.152],
      [0.126, 0.077, 0.157],
      [0.128, 0.08, 0.175],
    ],
    0x292f3a,
  )
  strip(
    [
      [0.101, 0.062, 0.176],
      [0.107, 0.066, 0.161],
      [0.111, 0.07, 0.167],
    ],
    0x0b0d11,
  )
  strip(
    [
      [0.126, 0.079, 0.169],
      [0.132, 0.087, 0.177],
      [0.138, 0.091, 0.192],
      [0.143, 0.098, 0.213],
    ],
    0x111521,
  )
  add(new T.BoxGeometry(0.006, 0.165, 0.011), 0x313846, 0, 0.925, 0.159)
  // Capture both ends of the carbon piping under a short metal saddle.
  add(
    new T.CylinderGeometry(0.0117, 0.0117, 0.024, 16).rotateZ(PI / 2),
    0x1f2632,
    0,
    1.011,
    0.174,
  )
  bolt(0, 1.011, 0.161, 0.0044, steel, PI)
  bolt(0, 1.011, 0.159, 0.0024, dark, PI, 6)
  for (const s of [-1, 1]) {
    for (const x of [0.113, 0.158]) {
      ring(s * x, 1.121, 0.29, 0.012, 0.0015, edge, 0, 18)
      bolt(s * x, 1.121, 0.288, 0.0096, 0x101727, PI, 14)
      bolt(s * x - 0.002, 1.124, 0.285, 0.0025, 0x66819c, PI, 8)
    }
  }
}

function chassis() {
  const kit = batch()
  const { add, ring, bolt, rod, geometry } = kit
  nose(kit)
  induction(kit)
  // Rubber gland, crimp collar and capped ends of the two radio masts.
  for (const x of [-0.043, 0.07]) {
    add(new T.CylinderGeometry(0.011, 0.014, 0.01, 14), dark, x, 0.609, -0.911)
    add(new T.CylinderGeometry(0.006, 0.009, 0.008, 12), edge, x, 0.617, -0.91)
    add(
      new T.CylinderGeometry(0.005, 0.005, 0.003, 12),
      steel,
      x,
      0.622,
      -0.909,
    )
    add(new T.SphereGeometry(0.0032, 8, 6), dark, x, 0.793, -0.883)
  }
  // Rolled heat-stained edges of the exhaust and two wastegates.
  for (const [z, r, c] of [
    [2.31, 0.064, 0x866952],
    [2.313, 0.061, 0x524748],
    [2.314, 0.058, edge],
  ])
    ring(0, 0.443, z, r, 0.002, c, 0, 56)
  for (const s of [-1, 1]) {
    ring(s * 0.117, 0.413, 2.289, 0.021, 0.002, 0x987d6b)
    // The rear rain light has a recessed matrix, not five luminous stripes.
    for (let j = 0; j < 5; j++)
      bolt(s * 0.058, 0.205 + j * 0.034, 2.453, 0.0034, steel)
    // Carbon inlet margin and radiator vanes are fitted to the lip of the
    // actual intake, not the wider footprint at the back of the sidepod.
    const intake = (a) => {
      const power = (x) => Math.sign(x) * Math.abs(x) ** (2 / 3)
      return V(
        s * (0.567 + 0.177 * power(Math.cos(a))),
        0.4485 + 0.087 * power(Math.sin(a)),
        -0.5584,
      )
    }
    rod(
      Array.from({ length: 33 }, (_, i) => intake((TAU * i) / 32)),
      0.0037,
      edge,
    )
    for (let i = -19; i <= 19; i++) {
      const height = 0.162 * Math.cbrt(1 - Math.abs(i / 20) ** 3)
      add(
        new T.BoxGeometry(0.0015, height, 0.0012),
        0x20242a,
        s * (0.567 + i * 0.0085),
        0.4485,
        -0.559,
      )
    }
    for (let j = -3; j <= 3; j++)
      add(
        new T.BoxGeometry(0.329 - 0.0016 * Math.abs(j) ** 3, 0.0019, 0.0012),
        0x191a20,
        s * 0.567,
        0.4485 + j * 0.022,
        -0.5605,
      )
    mirrorFittings(kit, s)
    for (const z of [0.303, 0.376])
      bolt(s * 0.066, 1.125, z, 0.0045, steel, z > 0.34 ? 0 : PI)
    // Thin strengthening rim at the top of the side impact structure.
    rod(
      [
        V(0.348 * s, 0.382, -0.563),
        V(0.442 * s, 0.338, -0.562),
        V(0.666 * s, 0.336, -0.559),
        V(0.746 * s, 0.354, -0.535),
      ],
      0.0023,
      0x50535c,
    )
  }
  for (let j = 0; j < 5; j++)
    for (let i = -3; i <= 3; i++)
      add(
        new T.BoxGeometry(0.0019, 0.0194, 0.0012),
        0x440e12,
        0.012 * i,
        0.205 + j * 0.034,
        2.463,
      )
  // Camera glass, bezel and recessed optical aperture, front and back.
  for (const s of [-1, 1]) {
    const z = 0.34 + s * 0.041
    bolt(0, 1.124, z, 0.019, dark, s < 0 ? PI : 0, 28)
    ring(0, 1.124, z + s * 0.005, 0.014, 0.002, 0x444d58)
    bolt(0, 1.124, z + s * 0.006, 0.011, 0x122b41, s < 0 ? PI : 0, 24)
    bolt(0.003, 1.128, z + s * 0.009, 0.003, 0x819cae)
  }
  return geometry()
}

export function racingHardware() {
  const metal = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.43,
    metalness: 0.49,
    envMapIntensity: 1.15,
  })
  // A 6 mm tube can be narrower than a pixel in the garage or a
  // broadcast shot. A depth-tested centreline fills the missed samples,
  // naturally disappearing behind the physical tube in close-ups.
  const aerials = new T.BufferGeometry().setFromPoints(
    [-0.043, 0.07].flatMap((x) => [V(x, 0.614, -0.91), V(x, 0.793, -0.883)]),
  )
  const carbon = new T.LineBasicMaterial({ color: 0x22252a })
  const body = chassis()
  const belts = restraint()
  const webbing = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.74,
    metalness: 0.07,
    side: T.DoubleSide,
  })
  const hubs = new Map()
  // Build the fittings once per garage and share the two indexed
  // batches across liveries. Attach before the clean pit/debris snapshot.
  const foreplanes = [-1, 1].map((side) => foreplane(batch(), side))
  const composite = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.44,
    metalness: 0.33,
    side: T.DoubleSide,
  })
  return function fit(car, wheels, parts) {
    const core = new T.LineSegments(aerials, carbon)
    core.name = 'Antenna cores'
    car.add(core)
    const detail = [mesh(car, body, metal), mesh(car, belts, webbing)]
    for (const [i, name] of ['WingL', 'WingR'].entries()) {
      const mount = mesh(parts[name], foreplanes[i], composite)
      mount.name = 'Wing fittings'
      mount.castShadow = true
      detail.push(mount)
    }
    for (const [name, wheel] of Object.entries(wheels)) {
      if (!hubs.has(name))
        hubs.set(
          name,
          hub(
            name.endsWith('L') ? -1 : 1,
            name.startsWith('Front') ? 0.154 : 0.197,
          ),
        )
      detail.push(mesh(wheel, hubs.get(name), metal))
    }
    for (const o of detail) o.receiveShadow = true
    return (distance) => {
      core.visible = distance < 15
      for (const o of detail) o.visible = distance < 15
    }
  }
}

// Fold the belts over a padded shoulder support and return them under the
// cockpit rim. Piping and hardware follow the same path as the webbing.
function restraint() {
  const { add, rod, geometry } = batch()
  for (const s of [-1, 1]) {
    const path = new T.CatmullRomCurve3([
      V(s * 0.147, 0.599, 0.277),
      V(s * 0.165, 0.632, 0.184),
      V(s * 0.17, 0.62, 0.093),
      V(s * 0.163, 0.587, -0.005),
      V(s * 0.138, 0.537, -0.083),
      V(s * 0.108, 0.442, -0.133),
    ])
    const section = (u, offset = 0, height = 0) => {
      const mid = path.getPointAt(u),
        tangent = path.getTangentAt(u)
      const normal = tangent.cross(V(-1, 0, 0)).normalize()
      return mid.add(V(offset, 0, 0)).addScaledVector(normal, height)
    }
    function band(w, y, c) {
      const g = new T.PlaneGeometry(1, 1, 8, 24)
      const p = g.attributes.position
      for (let j = 0; j <= 24; j++)
        for (let i = 0; i <= 8; i++) {
          const x = (i - 4) / 4
          const v = section(j / 24, w * x, y * (1 - 0.33 * x * x))
          p.setXYZ(j * 9 + i, v.x, v.y, v.z)
        }
      g.computeVertexNormals()
      add(g, c)
    }
    band(0.061, 0.002, 0x14161a)
    band(0.033, 0.009, 0x202939)
    for (const side of [-1, 1]) {
      const line = Array.from({ length: 19 }, (_, i) =>
        section(i / 18, side * 0.029, 0.007),
      )
      rod(line, 0.0011, 0x77797c)
      rod(
        Array.from({ length: 17 }, (_, i) =>
          section(i / 16, side * 0.033, 0.005),
        ),
        0.0021,
        0x0b0e12,
      )
    }
    const frame = section(0.48, 0, 0.012)
    const a = path.getTangentAt(0.48)
    const tilt = -Math.atan2(-a.y, -a.z)
    for (const side of [-1, 1]) {
      add(
        new T.BoxGeometry(0.007, 0.008, 0.036).rotateX(tilt),
        steel,
        frame.x + side * 0.034,
        frame.y,
        frame.z,
      )
      const p = frame.clone().addScaledVector(a, side * 0.014)
      add(
        new T.BoxGeometry(0.066, 0.006, 0.006).rotateX(tilt),
        edge,
        p.x,
        p.y,
        p.z,
      )
    }
    add(
      new T.SphereGeometry(1, 24, 15).scale(0.113, 0.095, 0.206).rotateX(-0.32),
      0x171a22,
      s * 0.128,
      0.512,
      0.085,
    )
  }
  return geometry()
}
