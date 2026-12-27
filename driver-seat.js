// Fitted suit and restraints in the same millimetre frame as the helmet.
// One static batch and one shared textile sheet for all twelve drivers.
// A car changing livery only switches the vertex tints on the fabric.
import * as T from 'three'
import { V, mesh, paint, label, TAU } from './base.js'
import { swatch } from './livery.js'

const textile = [3, 4, 248, 504],
  strap = [259, 4, 120, 504],
  carbon = [387, 4, 88, 245],
  pad = [387, 262, 88, 244],
  zipper = [481, 4, 23, 490],
  blank = [509, 252, 1, 4]
function upholstery() {
  return paint(512, 512, (c) => {
    const fill = (color, x, y, w, h) => {
      c.fillStyle = color
      c.fillRect(x, y, w, h)
    }
    fill('#fff', 0, 0, 512, 512)
    fill('#fdfdfd', 0, 0, 256, 512)
    for (let i = 0; i < 256; i += 3) {
      fill('#d9d9d9', i, 0, 1, 512)
      for (let y = i % 2; y < 512; y += 6) fill('#eee', i + 1, y, 2, 2)
    }
    // Padded HANS backing, woven composite skirt and the perforated
    // energy-absorbing foam above the cockpit insert.
    fill('#34353a', 384, 0, 96, 256)
    for (let y = 0; y < 256; y += 6)
      for (let x = 0; x < 96; x += 6) {
        const s = ((x + y) / 6) % 3
        fill(s === 0 ? '#202329' : '#2a2c33', 384 + x, y, 5, 5)
        if (s === 0) fill('#44464c', 384 + x, y, 5, 1)
      }
    fill('#303238', 384, 256, 96, 256)
    for (let y = 256; y < 512; y += 6)
      for (let x = (((y / 6) | 0) % 2) * 3; x < 94; x += 6) {
        fill('#41434a', 384 + x, y + 1, 2, 2)
        fill('#15171b', 384 + x, y, 2, 2)
      }
    // Staggered zipper teeth and a row of edge stitching under the tab.
    fill('#20242b', 480, 0, 25, 512)
    for (let i = 0; i < 510; i += 8) {
      fill('#8e9398', 488, i, 6, 4)
      fill('#6e7983', 491, i + 4, 6, 4)
      fill('#c5c9c9', 488, i, 6, 1)
      fill('#a3a7a7', 491, i + 4, 6, 1)
      fill('#7a7b82', 483, i, 1, 5)
      fill('#7a7b82', 501, i, 1, 5)
    }
    // A bound edge, two lock-stitched tracer lines and a sewn-on tab.
    fill('#131720', 256, 0, 128, 512)
    fill('#313642', 264, 0, 112, 512)
    for (let x = 264; x < 376; x += 3) {
      fill('#1d2027', x, 0, 1, 512)
      for (let y = x % 2; y < 512; y += 4) fill('#3c4049', x + 1, y, 2, 2)
    }
    for (const x of [267, 370]) {
      fill('#141822', x - 2, 0, 6, 512)
      for (let k = 1; k < 512; k += 6) fill('#a5a4a0', x, k, 2, 4)
    }
    for (const x of [259, 377]) fill('#4d4f59', x, 0, 2, 512)
    c.save()
    c.translate(0, 18)
    for (let y of [78, 81, 86, 89, 133, 136]) fill('#989da570', 275, y, 90, 1)
    fill('#0a0b0f', 270, 91, 100, 40)
    fill('#d52e27', 272, 92, 96, 36)
    c.save()
    c.translate(640, 0)
    c.scale(-1, 1)
    label(c, 'APEX', 320, 109, 27, '#ffefe6', 'barlow', 79)
    c.restore()
    for (let x = 274; x < 366; x += 6)
      for (let y of [94, 124]) fill('#f8c394', x, y, 4, 1)
    c.restore()
    // Cross stitching at the pulled-through end of the adjuster.
    c.lineWidth = 1.5
    c.strokeStyle = '#a6a7aa88'
    for (let y of [281, 338, 395]) {
      c.strokeRect(278, y, 84, 52)
      c.beginPath()
      c.moveTo(278, y)
      c.lineTo(362, y + 52)
      c.moveTo(278, y + 52)
      c.lineTo(362, y)
      c.stroke()
    }
  })
}

const black = 0x121419,
  white = 0xffffff
const suit = -1
const signed = (x, p) => Math.sign(x) * Math.pow(Math.abs(x), p)
// One sewn edge for the articulated sleeve and the shoulder panel.
// Place the seam in car space. Both sleeve detail levels trace the same
// twelve edges, with the additional close-up samples on those exact chords.
export const sleeveJoin = { x: 144, y: 491, z: -61 }
export function armhole(u) {
  const k = u * 12,
    a = Math.floor(k)
  const t = (a / 12 - 0.5) * TAU,
    b = t + TAU / 12
  return V(
    53 * T.MathUtils.lerp(Math.sin(t), Math.sin(b), k - a),
    53 * T.MathUtils.lerp(Math.cos(t), Math.cos(b), k - a),
    0,
  )
}
function tailor() {
  const positions = [],
    tex = [],
    indices = [],
    shading = [],
    tinted = []
  // Keep seams split so each strip can use its own piece of the atlas.
  function grid(w, h, sheet, make) {
    const base = positions.length / 3
    for (let j = 0; j <= h; j++)
      for (let k = 0; k <= w; k++) {
        const u = k / w,
          v = j / h
        const [p, color = white, ao = 1, s = u, t = v] = make(u, v, j, k)
        const i = base + j * (w + 1) + k
        positions.push(p.x * 0.001, p.y * 0.001, p.z * 0.001)
        tex.push(
          (sheet[0] + s * sheet[2]) / 512,
          1 - (sheet[1] + t * sheet[3]) / 512,
        )
        const tone = new T.Color(color === suit ? white : color).multiplyScalar(
          ao,
        )
        shading.push(tone.r, tone.g, tone.b)
        if (color === suit) tinted.push(i)
        if (j < h && k < w)
          indices.push(i, i + 1, i + w + 1, i + 1, i + w + 2, i + w + 1)
      }
  }
  // Horizontal body stations follow the inclined seat back and narrow
  // beneath the helmet seal. Keep the centre front free for the zipper.
  const body = [
    [290, 124, -168, 47],
    [338, 135, -156, 92],
    [378, 137, -141, 127],
    [401, 139, -110, 148],
    [417, 143, -97, 163],
    [444, 148, -84, 178],
    [466, 154, -72, 183],
    [493, 159, -66, 193],
    [508, 164, -62, 199],
    [522, 174, -61, 203],
    [538, 178, -61, 204],
    [554, 173, -59, 199],
    [562, 166, -59, 196],
    [568, 149, -59, 190],
    [571, 120, -57, 178],
    [574, 99, -56, 164],
    [583, 95, -52, 156],
    [588, 95, -54, 158],
    [591, 92, -53, 156],
    [594, 91, -51, 154],
    [615, 88, -41, 141],
  ]
  grid(32, body.length - 1, textile, (u, v, i) => {
    const [y, w, f, b] = body[i]
    const a = (u - 0.5) * TAU,
      x = signed(Math.sin(a), 0.93)
    const rib =
      i < 13
        ? 1.9 * Math.cos(31 * v + 11 * x) + 1.6 * Math.cos(79 * v + 3 * x)
        : 0
    const z = (b + f - (b - f) * signed(Math.cos(a), 0.83)) * 0.5 + rib
    const shade = (0.48 + 0.39 * Math.cos(a)) * (i >= 14 ? 0.52 : 0.93)
    const c = i >= 19 ? 0x252730 : i >= 16 ? black : suit
    return [V(x * w, y + rib * 0.71, z), c, shade]
  })
  // Fireproof placket, twin piping and zipper under the chin.
  const zip = [[430, 143, -91], ...body.slice(5, 14)]
  grid(8, zip.length - 1, zipper, (u, v, j) => {
    const [y, , z] = zip[j]
    const x = 6 * (2 * u - 1)
    return [V(x, y, z - 4.6 - 1.15 * Math.cos(x / 4)), white, 0.67]
  })

  for (const side of [-1, 1]) {
    // A sewn shoulder cap replaces the loose overlap under the belts.
    // Z, centre X/Y and lateral/vertical radii in millimetres.
    const shoulder = [
      [sleeveJoin.z, sleeveJoin.x, sleeveJoin.y, 53, 53],
      [-58, 144, 492, 54, 54],
      [-55, 144, 493, 55, 55],
      [-52, 144, 495, 55, 59],
      [-41, 143, 503, 60, 64],
      [-34, 143, 508, 60, 68],
      [-24, 144, 511, 58, 72],
      [-12, 144, 516, 57, 76],
      [5, 145, 526, 56, 80],
      [24, 145, 535, 56, 83],
      [42, 146, 540, 55, 84],
      [62, 145, 544, 55, 82],
      [78, 144, 544, 55, 84],
      [108, 142, 544, 56, 82],
      [154, 139, 539, 55, 78],
      [200, 122, 513, 52, 64],
    ]
    grid(24, shoulder.length - 1, textile, (u, v, j) => {
      const [z, x, y, w, h] = shoulder[j]
      if (!j) return [armhole(u).add(V(side * x, y, z)), suit, 0.52]
      const t = (u - 0.5) * TAU
      const fold =
        (1.9 * Math.cos(z * 0.183 + 3 * t) +
          0.97 * Math.sin(z * 0.361 + 6 * t)) *
        (0.98 - v * 0.78)
      const ax = side * x + (w + fold) * signed(Math.sin(t), 0.85)
      const ay = y + (h + fold) * signed(Math.cos(t), 0.83)
      const shadow =
        (0.69 + 0.3 * Math.cos(t)) * (0.64 + 0.36 * Math.abs(Math.sin(t)))
      return [
        V(ax, ay, z),
        j === 1 ? black : suit,
        shadow * (v > 0.88 ? 0.54 : 1),
        u,
        v,
      ]
    })
    // High side padding curves forward underneath the cockpit lip.
    // The upper face has a narrow rolled seam before it meets the shell.
    const cheek = [
      [-87, 222, 551, 9, 22],
      [-44, 221, 565, 10, 36],
      [-2, 220, 581, 14, 44],
      [36, 220, 589, 14, 48],
      [73, 219, 594, 14, 53],
      [116, 218, 599, 13, 60],
      [147, 218, 602, 14, 62],
      [184, 212, 605, 13, 59],
      [209, 206, 608, 12, 57],
      [236, 193, 608, 12, 51],
      [251, 176, 609, 14, 39],
    ]
    grid(12, cheek.length - 1, pad, (u, v, j) => {
      const [z, x, y, w, h] = cheek[j],
        a = (u - 0.5) * TAU
      const tone =
        1 - 0.42 * Math.abs(Math.sin(a)) - 0.41 * Math.max(0, -Math.cos(a))
      return [
        V(
          side * (x + w * signed(Math.sin(a), 0.64)),
          y + h * signed(Math.cos(a), 0.64),
          z,
        ),
        white,
        tone,
      ]
    })
    grid(4, cheek.length - 1, blank, (u, v, j, k) => {
      const [z, x, y, w, h] = cheek[j]
      return [
        V(
          side * (x - w * 0.11 + 4.2 * (u - 0.5)),
          y + h + (k === 2 ? 0.96 : -1.4) - (j === cheek.length - 1 ? 2 : 0),
          z,
        ),
        k === 2 ? 0x64666a : black,
      ]
    })

    // The restraint yoke is moulded over the shoulder and ends on the
    // chest. Sweep the belt and adjuster along this very same section.
    const points = [
      [149, 583, 241],
      [165, 615, 200],
      [173, 635, 164],
      [179, 644, 113],
      [179, 645, 79],
      [178, 645, 43],
      [173, 638, 9],
      [163, 626, -18],
      [145, 616, -49],
      [112, 588, -82],
      [75, 561, -86],
      [52, 526, -76],
      [37, 484, -76],
      [28, 443, -91],
      [18, 404, -123],
    ]
    const curve = new T.CatmullRomCurve3(
      points.map(([x, y, z]) => V(side * x, y, z)),
    )
    function frame(t) {
      const center = curve.getPointAt(t),
        axis = curve.getTangentAt(t)
      const normal = axis
        .clone()
        .cross(V(-1, 0, 0))
        .normalize()
      const across = axis.clone().cross(normal).normalize()
      const tilt =
        T.MathUtils.smoothstep(t, 0.42, 0.56) *
        (1 - T.MathUtils.smoothstep(t, 0.64, 0.73))
      return (x, y, z = 0) =>
        center
          .clone()
          .addScaledVector(across, x)
          .addScaledVector(normal, y + tilt * 0.72 * side * x)
          .addScaledVector(axis, z)
    }
    grid(8, 20, carbon, (u, v, j, k) => {
      const x = 2 * u - 1
      const dy = [-9, -3, -1, 0, 0, 0, -1, -3, -9][k]
      const w = 25 - 7 * T.MathUtils.smoothstep(v, 0.58, 0.82)
      return [frame(0.024 + 0.74 * v)(w * x, dy), white, 1 - 0.39 * x * x]
    })
    grid(8, 34, strap, (u, v, j, k) => {
      const x = 2 * u - 1
      const w =
        21 +
        0.8 * Math.sin(Math.PI * v) -
        2.8 * T.MathUtils.smoothstep(v, 0.46, 0.66)
      const y = [-4, 2, 3.4, 4, 4.3, 4, 3.4, 2, -4][k]
      return [
        frame(v)(w * x, y),
        white,
        1 - 0.28 * x * x,
        [0, 0.039, 0.124, 0.32, 0.5, 0.68, 0.876, 0.961, 1][k],
        v,
      ]
    })
    // Metal adjusters in the local frame. The webbing folds over the
    // central bar. Round the corners so the catch reads in glancing light.
    const at = frame(0.354)
    const metal = 0x959da1
    const rail = (x, y, z, w, h, d, c) => {
      const path = [
        [-0.5, -0.42],
        [-0.42, -0.5],
        [0.42, -0.5],
        [0.5, -0.42],
        [0.5, 0.42],
        [0.42, 0.5],
        [-0.42, 0.5],
        [-0.5, 0.42],
        [-0.5, -0.42],
      ]
      const section = [
        [-0.51, 0.01],
        [-0.5, 0.79],
        [-0.34, 1],
        [0.34, 1],
        [0.5, 0.79],
        [0.51, 0.01],
      ]
      grid(8, 5, blank, (u, v, j, k) => {
        const [b, q] = section[j],
          [a, f] = path[k]
        return [at(x + w * q * a, y + h * b, z + d * q * f), c, 0.48 + v * 0.69]
      })
    }
    for (const d of [-1, 1]) {
      rail(d * 22, 5, 0, 5.6, 9.4, 38, metal)
      rail(0, 4, d * 15.5, 45, 8, 5.5, 0x767c83)
    }
    rail(0, 6, 0, 45, 9, 7, 0x464d55)
    grid(6, 8, strap, (u, v) => {
      const a = 2 * v - 1
      return [
        at((u - 0.5) * 39, 6 + 6 * Math.cos(1.56 * a), 13 * a),
        white,
        0.95,
        u,
        0.5 + 0.051 * v,
      ]
    })
  }
  // Lap webbing and anti-submarine straps run down between the
  // thighs. Their upper ends disappear into the metal cam housing.
  for (const side of [-1, 1]) {
    grid(6, 6, strap, (u, v) => {
      const a = 2 * u - 1
      const x = side * (13 + 128 * v)
      const z = -126 - 61 * v + 131 * v ** 3
      return [
        V(x, 402 - 43 * v + a * 17, z + 12 * a + 2 * a * a),
        white,
        0.73 - 0.38 * v,
        u,
        0.31 * v + 0.58,
      ]
    })
    grid(6, 5, strap, (u, v) => {
      const a = 2 * u - 1
      return [
        V(side * 15 + 14 * a, 398 - 66 * v, -131 - 54 * v + 2 * a * a),
        white,
        0.56 - 0.35 * v,
        u,
        0.25 * v + 0.6,
      ]
    })
  }
  const back = [
    [505, 175, 241, 25],
    [555, 172, 242, 24],
    [611, 178, 244, 24],
    [648, 173, 253, 18],
    [674, 154, 266, 15],
    [681, 133, 272, 14],
    [683, 128, 274, 1],
  ]
  grid(24, back.length - 1, pad, (u, v, j) => {
    const a = (u - 0.5) * TAU
    const [y, w, z, d] = back[j]
    return [
      V(w * signed(Math.sin(a), 0.8), y, z - d * signed(Math.cos(a), 0.58)),
      white,
      0.5 + 0.4 * v,
    ]
  })
  // Low central cam lock and the pull lever. Both are below the
  // crossing sleeves even at maximum steering travel.
  const lock = [
    [28, -203, 0x24272e],
    [29, -212, 0x25272d],
    [26, -215, 0x86888a],
    [22, -218, black],
    [16, -219, 0x3d4048],
    [15, -221, 0x9a9e9e],
    [0.1, -222, 0x64676c],
  ]
  grid(20, lock.length - 1, blank, (u, v, j) => {
    const a = TAU * u,
      [r, z, c] = lock[j]
    return [
      V(
        r * Math.cos(a),
        402 + 0.76 * r * Math.sin(a) - (z + 207) * 0.62,
        z + 79 + 0.69 * r * Math.sin(a),
      ),
      c,
      0.69,
    ]
  })
  grid(8, 3, blank, (u, v) => {
    const a = TAU * u
    return [
      V(
        -18 + 36 * v,
        411 + 3.2 * Math.sin(a) - 1.7 * Math.cos(a),
        -144 + 2.6 * Math.sin(a) + 1.9 * Math.cos(a),
      ),
      0xd12527,
    ]
  })
  const g = new T.BufferGeometry()
  g.setIndex(indices)
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(tex, 2))
  g.computeVertexNormals()
  g.computeBoundingSphere()
  const fabric = new T.MeshStandardMaterial({
    map: upholstery(),
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.666,
    metalness: 0.071,
  })
  const variants = swatch.map((color) => {
    const t = new T.Color(color)
    const colors = new Float32Array(shading)
    for (const i of tinted) {
      colors[3 * i] *= t.r
      colors[3 * i + 1] *= t.g
      colors[3 * i + 2] *= t.b
    }
    // Share all buffers but the vertex tints between team appearances.
    const suit = new T.BufferGeometry()
    suit.setIndex(g.index)
    for (const [key, attribute] of Object.entries(g.attributes))
      suit.setAttribute(key, attribute)
    suit.setAttribute('color', new T.BufferAttribute(colors, 3))
    suit.boundingSphere = g.boundingSphere
    return suit
  })
  return { variants, fabric }
}
let shared
export function driverSeat(car, team) {
  shared ??= tailor()
  const { variants, fabric } = shared
  const root = new T.Group()
  car.add(root)
  const seat = mesh(root, variants[team], fabric)
  seat.name = 'Driver and restraints'
  seat.receiveShadow = true
  root.pose = (i, distance) => {
    seat.visible = distance < 15
    if (seat.visible) seat.geometry = variants[i]
  }
  return root
}
