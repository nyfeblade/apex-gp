// The service copies have to slide off the upright. Keep the outside of
// the wheel and all of its tyre graphics from the car currently in the box.
// Parts are modelled along +X from the wheel centre and mirrored by rotation.
import * as T from 'three'
import { mesh, PI, TAU, V } from './base.js'
import { batch } from './race-hardware.js'

const graphite = 0x23272e,
  black = 0x0b0c10,
  titanium = 0x8d8782,
  gunmetal = 0x4c5055,
  alloy = 0xb5b1a8,
  ceramic = 0x393534,
  heat = 0x80624a,
  brass = 0xdca543
const finish = new T.MeshStandardMaterial({
  vertexColors: true,
  metalness: 0.54,
  roughness: 0.41,
  envMapIntensity: 1.03,
})
function profile(rows, count, angle = 0, arc = TAU) {
  return new T.LatheGeometry(
    rows.map(([x, r]) => new T.Vector2(r, x)),
    count,
    angle,
    arc,
  ).rotateZ(-PI / 2)
}
const arcBand = (x, r, R, w, angle, span, n) =>
  profile(
    [
      [x - w, r],
      [x - w, R],
      [x, R],
      [x, r],
      [x - w, r],
    ],
    n,
    angle,
    span,
  )
function brake(half, detail) {
  const { add, bolt, ring, rod, geometry } = batch()
  const n = detail ? 64 : 32,
    axis = PI / 2
  const stop = half - 0.062,
    base = stop - 0.083,
    back = -half - 0.053
  // A wraparound carbon brake shroud with an inner throat, rolled lip
  // and a recessed annulus of radial vents behind the wheel drive flange.
  add(
    profile(
      [
        [back, 0.044],
        [back, 0.142],
        [back + 0.006, 0.17],
        [back + 0.021, 0.181],
        [back + 0.048, 0.186],
        [base - 0.027, 0.186],
        [base - 0.012, 0.192],
        [base - 0.005, 0.192],
        [base, 0.185],
        [base, 0.113],
        [base - 0.002, 0.106],
        [base - 0.002, 0.044],
        [back, 0.044],
      ],
      n,
    ),
    graphite,
  )
  add(
    profile(
      [
        [base - 0.009, 0.192],
        [base - 0.007, 0.194],
        [base, 0.194],
        [base + 0.003, 0.19],
        [base + 0.003, 0.178],
        [base, 0.176],
      ],
      n,
    ),
    gunmetal,
  )
  add(arcBand(base + 0.001, 0.115, 0.176, 0.003, 0, TAU, n), black)
  for (let j = 0; j < 20; j++) {
    const a = (j * TAU) / 20
    add(arcBand(base + 0.003, 0.121, 0.171, 0.005, a, 0.207, 4), ceramic)
    if (detail) {
      const y = Math.cos(a),
        z = Math.sin(a)
      bolt(base + 0.004, 0.182 * y, 0.182 * z, 0.0039, titanium, axis, 6)
      add(
        new T.BoxGeometry(0.002, 0.033, 0.004).rotateX(a + 0.29),
        gunmetal,
        base + 0.004,
        0.146 * y,
        0.146 * z,
      )
    }
  }
  // Inboard duct rim and metal temperature foil.
  for (const x of [back + 0.051, base - 0.03])
    ring(x, 0, 0, 0.186, 0.0029, gunmetal, axis, n)
  if (detail) {
    // Stagger the inspection paints and the cooling slots on the curved
    // upper part of the shroud. Both sides use the same unmirrored drum.
    const crown = 1.5 * PI
    for (const [i, c] of [0xd3cdb0, 0xd5a14a, 0xaa4a2d].entries()) {
      add(
        arcBand(
          base - 0.046,
          0.185,
          0.1872,
          0.009,
          crown - 0.14 + i * 0.086,
          0.064,
          3,
        ),
        c,
      )
    }
    for (const dir of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const a = crown + dir * 0.59
        const x = back + 0.08 + i * 0.013
        add(arcBand(x, 0.185, 0.1871, 0.007, a - 0.194, 0.388, 8), black)
        add(arcBand(x, 0.185, 0.188, 0.0017, a - 0.194, 0.388, 8), gunmetal)
      }
    }
  }
  // Bearing, flange and drive faces. The wheel seat rests at "stop".
  add(
    profile(
      [
        [base - 0.011, 0.025],
        [base - 0.011, 0.102],
        [base + 0.004, 0.107],
        [base + 0.014, 0.104],
        [base + 0.018, 0.097],
        [base + 0.018, 0.081],
        [base + 0.015, 0.077],
        [base + 0.011, 0.073],
        [base + 0.009, 0.025],
      ],
      n,
    ),
    ceramic,
  )
  add(
    profile(
      [
        [base + 0.007, 0.025],
        [base + 0.007, 0.074],
        [base + 0.014, 0.074],
        [base + 0.017, 0.07],
        [base + 0.023, 0.067],
        [stop - 0.014, 0.048],
        [stop - 0.011, 0.06],
        [stop - 0.003, 0.06],
        [stop, 0.057],
        [stop, 0.026],
      ],
      n,
    ),
    gunmetal,
  )
  for (const [x, r, c] of [
    [base + 0.003, 0.111, heat],
    [base + 0.018, 0.082, titanium],
    [base + 0.014, 0.072, black],
    [stop - 0.012, 0.056, heat],
    [stop - 0.0032, 0.057, titanium],
  ])
    ring(x, 0, 0, r, 0.0027, c, axis, n)
  for (let i = 0; i < 10; i++) {
    const a = (i * TAU) / 10,
      y = Math.cos(a),
      z = Math.sin(a)
    bolt(base + 0.02, 0.089 * y, 0.089 * z, 0.0067, titanium, axis, 6)
    if (detail) bolt(base + 0.022, 0.089 * y, 0.089 * z, 0.0031, black, axis, 6)
    add(arcBand(stop, 0.048, 0.061, 0.013, a, 0.24, 3), titanium)
    bolt(stop - 0.0017, 0.039 * y, 0.039 * z, 0.0056, black, axis, 8)
  }
  // The short hollow titanium spindle goes through the wheel centre.
  // A continuous helix catches the light as the camera tracks the socket.
  const tip = half - 0.007
  add(
    profile(
      [
        [stop - 0.013, 0.017],
        [stop - 0.013, 0.028],
        [stop + 0.004, 0.028],
        [stop + 0.008, 0.024],
        [tip - 0.013, 0.024],
        [tip - 0.012, 0.026],
        [tip - 0.005, 0.026],
        [tip, 0.022],
        [tip, 0.018],
        [tip - 0.003, 0.016],
        [tip - 0.039, 0.016],
        [tip - 0.039, 0.017],
      ],
      40,
    ),
    titanium,
  )
  add(
    profile(
      [
        [tip - 0.001, 0.017],
        [tip - 0.004, 0.015],
        [tip - 0.037, 0.015],
        [tip - 0.039, 0.0001],
      ],
      32,
    ),
    black,
  )
  ring(tip - 0.006, 0, 0, 0.0252, 0.0017, alloy, axis)
  if (detail) {
    const points = Array.from({ length: 121 }, (_, i) => {
      const a = (TAU * i) / 20
      return V(
        tip - 0.014 - i * 0.00025,
        0.024 * Math.cos(a),
        0.024 * Math.sin(a),
      )
    })
    add(
      new T.TubeGeometry(new T.CatmullRomCurve3(points), 120, 0.00155, 5),
      gunmetal,
    )
    for (const s of [-1, 1]) {
      add(
        new T.BoxGeometry(0.012, 0.008, 0.011),
        brass,
        tip - 0.009,
        0.023 * s,
        0,
      )
    }
    rod(
      [
        V(back + 0.034, 0.08, 0.11),
        V(back + 0.009, 0.111, 0.096),
        V(back - 0.016, 0.074, 0.077),
        V(back - 0.014, 0.038, 0.055),
      ],
      0.005,
      black,
    )
  }
  const g = geometry()
  g.name = 'Brake drum and spindle'
  return g
}
function barrel(half, detail) {
  const { add, ring, geometry } = batch()
  const seat = half - 0.062,
    n = detail ? 48 : 24
  add(
    profile(
      [
        [half - 0.004, 0.231],
        [half - 0.003, 0.212],
        [half - 0.034, 0.211],
        [-half + 0.023, 0.217],
        [-half, 0.22],
        [-half, 0.231],
      ],
      n,
    ),
    graphite,
  )
  add(
    profile(
      [
        [half - 0.005, 0.032],
        [seat, 0.032],
        [seat, 0.06],
        [seat + 0.009, 0.064],
        [half - 0.004, 0.064],
      ],
      n,
    ),
    gunmetal,
  )
  ring(seat + 0.003, 0, 0, 0.062, 0.0022, titanium, PI / 2, n)
  for (let i = 0; i < 10; i++) {
    const a = (i * TAU) / 10
    for (const s of [-1, 1]) {
      const bar = new T.BoxGeometry(0.017, 0.163, 0.012)
      bar.rotateZ(-0.146).rotateX(s * 0.11)
      bar.translate(seat + 0.031, 0.136, s * 0.02).rotateX(a)
      add(bar, gunmetal)
    }
  }
  const g = geometry()
  g.name = 'Open wheel barrel'
  return g
}
const open = new WeakMap()
function uncap(g, s, half) {
  if (open.has(g)) return open.get(g)
  const p = g.attributes.position,
    n = g.attributes.normal
  if (!n || !g.index) return g
  const end = (i) =>
    Math.abs(s * p.getX(i) + half) < 0.0001 && s * n.getX(i) < -0.999
  const ix = g.index.array,
    keep = []
  for (let i = 0; i < ix.length; i += 3) {
    if (end(ix[i]) && end(ix[i + 1]) && end(ix[i + 2])) continue
    keep.push(ix[i], ix[i + 1], ix[i + 2])
  }
  let result = g
  if (keep.length !== ix.length) {
    // Reuse the original vertex buffers, including batched rival colours.
    result = new T.BufferGeometry()
    result.attributes = { ...g.attributes }
    result.setIndex(keep)
  }
  open.set(g, result)
  return result
}
const shells = new Map()
export function pitCorner(root, front, s, detailed) {
  const half = front ? 0.154 : 0.197,
    key = Number(front) * 2 + Number(detailed)
  if (!shells.has(key))
    shells.set(key, [brake(half, detailed), barrel(half, detailed)])
  const [drum, rim] = shells.get(key)
  function fit(parent, g) {
    const o = mesh(parent, g, finish)
    if (s < 0) o.rotation.y = PI
    o.receiveShadow = true
    return o
  }
  const assembly = fit(root, drum)
  assembly.visible = false
  return {
    assembly,
    prepare(unit) {
      for (const obj of unit.children)
        if (obj.isMesh) obj.geometry = uncap(obj.geometry, s, half)
      fit(unit, rim)
    },
  }
}
