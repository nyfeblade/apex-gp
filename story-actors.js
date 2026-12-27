import { performancePose } from './story-body-capture.js'
import { walker } from './story-walk.js'
// Dimensions in metres. Faces pivot at the ear, sleeves run from the
// acromion to the wrist, with a two-link arm solving for each hand target.
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { V, mesh, paint, tile, clamp, lerp } from './base.js'
import { face } from './story-faces.js'
const pi = Math.PI,
  tau = pi * 2
const sat = (x) => clamp(x, 0, 1),
  smooth = (x, a, b) => T.MathUtils.smoothstep(x, a, b)
const group = (parent, x = 0, y = 0, z = 0) => {
  const g = new T.Group()
  parent.add(g)
  g.position.set(x, y, z)
  return g
}
const standard = (color, opt = {}) =>
  new T.MeshStandardMaterial({ color, ...opt })
const part = (parent, g, material, p) => {
  const o = mesh(parent, g, material, p)
  o.castShadow = o.receiveShadow = true
  return o
}
const rounded = (parent, m, w, h, d, r, x, y, z) =>
  part(parent, new RoundedBoxGeometry(w, h, d, 3, r), m, V(x, y, z))
function cord(parent, m, points, r = 0.002) {
  return part(
    parent,
    new T.TubeGeometry(
      new T.CatmullRomCurve3(points.map((p) => V(...p))),
      Math.max(8, points.length * 3),
      r,
      6,
      false,
    ),
    m,
  )
}
const unitBall = new T.SphereGeometry(1, 18, 12)
function ball(parent, m, x, y, z, w, h, d) {
  const o = part(parent, unitBall, m, V(x, y, z))
  o.scale.set(w, h, d)
  return o
}
function fabricPattern() {
  return tile(
    paint(
      256,
      256,
      (c, w, h) => {
        c.fillStyle = '#444'
        c.fillRect(0, 0, w, h)
        for (let y = 0; y < h; y += 4)
          for (let x = 0; x < w; x += 4) {
            const q = Math.sin(x * 249 + y * 234.67)
            c.fillStyle = 'rgba(255,255,255,' + (0.54 + 0.14 * q) + ')'
            c.fillRect(x + (y % 8 ? 1 : 0), y, 2, 3)
          }
      },
      true,
    ),
    3,
    3,
  )
}
// Closed rings are shared around the circumference. Hand-placed section
// changes build the silhouette and shallow diagonal compression folds.
function loft(parent, m, rows, options = {}) {
  const points = [],
    uv = [],
    idx = [],
    n = options.n || 48
  const folds = options.folds || 0
  const panel = options.sleeve || options.front
  const ring = panel || options.band ? n + 1 : n
  // Put the UV seam under the arm. Each sleeve and both sides of the
  // jacket can then carry their own lettering without a mirrored copy.
  const pleats = []
  const pull = [[], []]
  const ridge = (x) => Math.exp(-x * x)
  const occlusion = []
  for (let j = 0; j < rows.length; j++) {
    const [h, w, d, z = 0, offset = 0] = rows[j]
    // A rolled collar reverses direction at the top. Its cross-section
    // follows the ring order rather than the distance between endpoints.
    const v = options.rolled
      ? j / (rows.length - 1)
      : (h - rows[0][0]) / (rows.at(-1)[0] - rows[0][0])
    for (let i = 0; i < ring; i++) {
      const a =
          (tau * i) / n -
          (panel ? ((options.sleeve || 1) * pi) / 2 : options.band ? pi : 0),
        x = Math.sin(a),
        f = Math.cos(a)
      const elbow =
        options.sleeve && !options.upper
          ? smooth(v, 0.36, 0.86) * (1 - smooth(v, 0.91, 1))
          : 0
      const pinch = options.front
        ? 0.18 + 0.92 * (1 - smooth(h, 0.04, 0.3))
        : 0.38 + elbow
      const k = folds * Math.max(0, Math.sin(pi * v)) ** 0.6
      let wrinkle =
        k *
        (0.52 * Math.sin(v * 42 + x * 6 + f * 3) +
          0.42 * Math.sin(v * 24 + f * 4 - x * 3) +
          0.33 * Math.sin(v * 76 + 5 * x + 2 * f) +
          pinch * 0.69 * Math.sin(v * 96 + 7 * f + 2 * Math.cos(v * 8 + x * 3)))
      if (options.front) {
        // Diagonal tension from each armpit, and slack fabric compressed
        // above the waistband. Keep the zipper tape straight through both.
        const side = Math.abs(x),
          edge = smooth(side, 0.18, 0.88),
          front = smooth(f, 0.18, 0.78)
        const line = h - 0.303 + 0.13 * (0.72 - side) + 0.021 * x
        const armFold =
          edge *
          (ridge((line + 0.019) / 0.021) -
            1.19 * ridge(line / 0.012) +
            0.83 * ridge((line - 0.032) / 0.024))
        const seam =
          h - 0.038 + 0.027 * x + 0.035 * x * x + 0.007 * Math.sin(x * 7 + f)
        const gather =
          1.02 * ridge((seam - 0.012) / 0.019) -
          ridge((seam - 0.038) / 0.012) +
          0.7 * ridge((seam - 0.061) / 0.025)
        const zip = ridge(x / 0.066)
        const chest = ridge((h - 0.304) / 0.087) * ridge((side - 0.43) / 0.27)
        wrinkle =
          wrinkle * (1 - 0.82 * zip) +
          front * (0.006 * chest + 0.002 * zip) +
          0.0046 * armFold +
          (0.0019 + 0.0041 * edge) * gather * smooth(h, 0.008, 0.035)
        wrinkle *= 0.35 + 0.65 * smooth(Math.abs(h + 0.026), 0.028, 0.052)
        const lungs = ridge((h - 0.255) / 0.101)
        pleats.push(
          0.002 * x * lungs,
          0.0019 * front * lungs,
          0.0045 * f * front * lungs,
        )
        for (let k = 0; k < 2; k++) {
          const reach = smooth((2 * k - 1) * x, 0.04, 0.71)
          const sling = line - 0.051 + 0.095 * (1 - side)
          const draw =
            0.005 *
            reach *
            (ridge(sling / 0.017) - ridge((sling + 0.024) / 0.013))
          pull[k].push(
            draw * x,
            0.011 * reach * ridge((h - 0.293) / 0.096),
            draw * f,
          )
        }
      } else if (options.sleeve) {
        const at = options.upper ? h + 0.232 : h + 0.062
        const crease = at + 0.024 * x - 0.021 * f + 0.012 * Math.sin(x * 4 - f)
        wrinkle +=
          (options.upper ? 0.0031 : 0.0046) *
          (ridge((crease + 0.006) / 0.017) -
            ridge((crease - 0.017) / 0.012) +
            0.66 * ridge((crease - 0.042) / 0.018))
      }
      const px = offset + x * (w + wrinkle),
        pz = z + f * (d + wrinkle)
      // Give the nape a little more height, then scoop the front clear of the chin.
      const rise =
        options.band || options.rolled ? -0.004 * f + 0.001 * (1 - f * f) : 0
      points.push(px, h + rise, pz)
      if (options.front) {
        const s = 0.76 * x + 0.24 * x ** 9
        uv.push(
          i <= n / 2 ? 0.25 + 0.25 * s : 0.75 - 0.25 * s,
          0.5 + (h - 0.2) / 0.56,
        )
      } else uv.push(i / n, v)
      if (panel) {
        const inner = options.sleeve
          ? smooth(-options.sleeve * x, 0.14, 0.83)
          : smooth(Math.abs(x), 0.6, 0.97)
        const ao = Math.max(
          0.23,
          1 -
            0.42 * inner -
            0.24 * Math.max(0, -wrinkle / 0.005) -
            0.085 * elbow -
            (options.front
              ? 0.36 * ridge((h - 0.457) / 0.033) * ridge(x / 0.63) +
                0.22 * ridge(h / 0.029)
              : 0.105 * ridge((h + 0.263) / 0.031)),
        )
        occlusion.push(ao, ao, ao)
      }
      if (options.sleeve && !options.upper) {
        const r = elbow * (0.001 + 0.004 * Math.sin(v * 53 + 4 * x + f))
        pleats.push(r * x, 0, r * f)
      }
      const a0 = j * ring + i,
        a1 = j * ring + ((i + 1) % ring)
      if (j && i < n) idx.push(a0 - ring, a1 - ring, a0, a0, a1 - ring, a1)
    }
  }
  for (let i = 1; i < n - 1; i++) {
    let last = ring * (rows.length - 1)
    idx.push(0, i + 1, i, last, last + i, last + i + 1)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  if (panel) g.setAttribute('color', new T.Float32BufferAttribute(occlusion, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  if (pleats.length) {
    // Recompute normal deltas once, then drive the cloth directly from
    // the actor's breath and the current arm solution, including in shadows.
    const bent = g.clone()
    g.morphTargetsRelative = true
    g.morphAttributes.position = []
    g.morphAttributes.normal = []
    for (const delta of options.front ? [pleats, ...pull] : [pleats]) {
      const dp = new T.Float32BufferAttribute(delta, 3)
      const pos = bent.attributes.position.array
      for (let i = 0; i < pos.length; i++)
        pos[i] = g.attributes.position.array[i] + dp.array[i]
      bent.computeVertexNormals()
      const dn = bent.attributes.normal.clone()
      for (let i = 0; i < pos.length; i++)
        dn.array[i] -= g.attributes.normal.array[i]
      g.morphAttributes.position.push(dp)
      g.morphAttributes.normal.push(dn)
    }
  }
  return part(parent, g, m)
}
// Monotone cross-section splines avoid hard changes at the shoulder and
// bicep. Sample the larger panels finely enough for the compression folds.
function sections(rows, steps = 4) {
  const slope = (j, i) =>
    (rows[j + 1][i] - rows[j][i]) / (rows[j + 1][0] - rows[j][0])
  const tangent = (j, i) => {
    if (j === 0 || j === rows.length - 1) return 0
    const a = slope(j - 1, i),
      b = slope(j, i)
    return a * b > 0 ? (2 * a * b) / (a + b) : 0
  }
  const result = []
  for (let j = 0; j < rows.length - 1; j++) {
    const a = rows[j],
      b = rows[j + 1],
      span = b[0] - a[0]
    const n = Math.max(steps, Math.ceil(span / 0.008))
    for (let k = 0; k < n; k++) {
      const t = k / n
      result.push(
        a.map((x, i) =>
          i === 0
            ? x + t * span
            : lerp(x, b[i], t * t * (3 - 2 * t)) +
              span *
                t *
                (1 - t) *
                ((1 - t) * tangent(j, i) - t * tangent(j + 1, i)),
        ),
      )
    }
  }
  return result.concat([rows.at(-1)])
}
function uniform(driver) {
  return paint(2560, 1280, (c) => {
    c.scale(1.25, 1.25)
    const red = '#bc1528',
      navy = '#202733',
      main = driver ? red : navy
    c.fillStyle = main
    c.fillRect(0, 0, 2048, 1024)
    function line(color, pts, thick, dash = []) {
      c.strokeStyle = color
      c.lineWidth = thick
      c.setLineDash(dash)
      c.beginPath()
      pts.forEach(([x, y]) => c.lineTo(x, y))
      c.stroke()
      c.setLineDash([])
    }
    function word(s, x, y, font, color, limit, family = 'barlow') {
      c.fillStyle = color
      c.textAlign = 'center'
      c.font = font + 'px ' + family
      c.fillText(s, x, y, limit)
    }
    for (const side of [-1, 1]) {
      c.save()
      c.translate(512, 0)
      c.scale(side, 1)
      const seam = [
        [127, 38],
        [203, 114],
        [260, 135],
        [370, 172],
        [411, 212],
        [396, 282],
        [369, 351],
        [301, 507],
        [279, 650],
        [268, 788],
        [365, 1000],
      ]
      // A contrasting side gusset follows the underarm panel. The lower
      // edge returns into the belt rather than ending on the stomach.
      c.fillStyle = driver ? '#810c23' : '#121824'
      c.beginPath()
      seam.slice(4).forEach(([x, y]) => c.lineTo(x, y))
      c.lineTo(512, 1024)
      c.lineTo(512, 196)
      c.fill()
      line('#05091855', seam, 59)
      line('#10141e', seam, 48)
      line(driver ? '#f9e9d1' : '#df1935', seam, 26)
      line('#070b14', seam, 5)
      line(
        '#ffffff5e',
        seam.map(([x, y]) => [x - 39, y]),
        2,
        [6, 3],
      )
      line(
        '#050a14af',
        [
          [60, 54],
          [175, 196],
          [206, 215],
          [359, 260],
        ],
        6,
      )
      line(
        '#ffffff48',
        [
          [60, 58],
          [175, 200],
          [206, 219],
          [359, 264],
        ],
        2,
        [6, 3],
      )
      // Armpit gusset and double stitching under the shoulder panel.
      const yoke = [
        [331, -6],
        [304, 56],
        [274, 117],
        [272, 186],
        [291, 262],
        [354, 342],
        [425, 393],
      ]
      line('#080a135e', yoke, 7)
      line(
        '#ffe7c355',
        yoke.map(([x, y]) => [x - 5, y]),
        2,
        [6, 4],
      )
      line(
        '#ffe7c333',
        yoke.map(([x, y]) => [x + 5, y]),
        2,
        [6, 4],
      )
      if (driver)
        for (let j = 0; j < 8; j++)
          line(
            '#63071b55',
            [
              [15, 494 + j * 59],
              [257, 537 + j * 59],
            ],
            2,
            [6, 2],
          )
      c.restore()
    }
    // Continue the yoke and side panels onto the rear, before adding
    // front-only details such as the zip, chest emblems and name tape.
    c.drawImage(c.canvas, 0, 0, 1280, 1280, 1024, 0, 1024, 1024)
    word('VELOCE', 1536, 278, 108, 'white', 490)
    word('R A C I N G', 1536, 330, 38, '#f4e8da', 290, 'tall')
    word(
      driver ? '92' : 'ENGINEERING',
      1536,
      driver ? 635 : 518,
      driver ? 300 : 58,
      '#ece9e6',
      405,
    )
    c.fillStyle = '#050912'
    c.fillRect(501, 0, 22, 1024)
    for (let k = 0; k < 140; k++) {
      c.fillStyle = '#888b96'
      c.fillRect(505, k * 8, 9, 4)
      c.fillRect(512, k * 8 + 4, 7, 4)
    }
    for (let i of [-1, 1])
      line(
        '#ffffff4d',
        [
          [512 + i * 18, 0],
          [512 + i * 18, 1024],
        ],
        1.7,
        [5, 4],
      )
    // Stitched name patch and an inner facing along the zip.
    for (const x of [487, 531]) {
      c.fillStyle = '#0003154a'
      c.fillRect(x, 0, 5, 1024)
      c.fillStyle = '#ffeece42'
      c.fillRect(x + 5, 0, 2, 1024)
    }
    c.beginPath()
    c.roundRect(248, 244, 204, 134, 10)
    c.fillStyle = driver ? '#900f2470' : '#080e1c74'
    c.fill()
    c.strokeStyle = '#ffecd95e'
    c.lineWidth = 1.8
    c.setLineDash([5, 3])
    c.stroke()
    c.setLineDash([])
    word('VELOCE', 669, 330, 55, '#fff', 213)
    word('R  A  C  I  N  G', 669, 358, 22, '#fff2d8', 185, 'inter')
    word(
      driver ? '92' : 'V / 27',
      350,
      317,
      driver ? 83 : 51,
      driver ? '#fff6cd' : '#f2384f',
      152,
    )
    word(driver ? 'N. REYES' : 'M. VALE', 350, 355, 28, '#fff', 164, 'tall')
    if (driver) {
      word('VECTOR', 512, 503, 131, 'white', 505)
      word(
        'A   E   R   O   S   P   A   C   E',
        512,
        545,
        22,
        '#ffefdc',
        440,
        'inter',
      )
      word('A Z U R', 371, 651, 41, '#fff', 174)
      word('PULSE', 645, 651, 42, '#fff', 174)
    } else {
      line(
        '#e6364b',
        [
          [208, 401],
          [425, 401],
          [461, 438],
        ],
        6,
      )
      word('ENGINEERING', 351, 440, 23, '#e5e5ee', 174, 'inter')
      word('VECTOR', 676, 428, 33, '#cccfd7', 183)
    }
  })
}
function tablet(parent, carbon, alloy) {
  const g = group(parent)
  rounded(g, carbon, 0.308, 0.201, 0.017, 0.008, 0, 0, 0)
  rounded(g, alloy, 0.298, 0.19, 0.003, 0.001, 0, 0, 0.009)
  rounded(g, carbon, 0.293, 0.186, 0.004, 0.002, 0, 0, 0.011)
  const decal = paint(512, 256, (c) => {
    c.fillStyle = '#242937'
    c.fillRect(0, 0, 512, 256)
    c.fillStyle = '#ec2340'
    c.fillRect(0, 10, 13, 236)
    c.fillStyle = '#d4d6dd'
    c.font = '63px barlow'
    c.fillText('VELOCE', 48, 108)
    c.font = '25px tall'
    c.fillText('TELEMETRY     /     027', 52, 151)
    for (let j = 0; j < 62; j++) c.fillRect(52 + j * 4, 190, 1 + (j % 3), 24)
  })
  mesh(
    g,
    new T.PlaneGeometry(0.21, 0.103),
    standard(0xffffff, { map: decal }),
    V(0, 0, 0.0134),
  )
  const display = paint(768, 480, (c, w, h) => {
    c.fillStyle = '#091622'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#fe223b'
    c.fillRect(0, 0, w, 12)
    c.fillStyle = '#f5ffff'
    c.font = '40px barlow'
    c.fillText('27   /   TELEMETRY', 26, 70)
    c.font = '25px inter'
    c.fillStyle = '#5cf4d7'
    c.fillText('●   LIVE', 602, 63)
    for (let i = 0; i < 12; i++) {
      c.fillStyle = '#203243'
      c.fillRect(25 + 64 * i, 96, 1, 300)
      c.fillRect(25, 96 + i * 25, 710, 1)
    }
    for (const [j, col] of ['#f63d5c', '#7ff4df'].entries()) {
      c.strokeStyle = col
      c.lineWidth = 5
      c.beginPath()
      for (let x = 0; x < 701; x++)
        c.lineTo(
          27 + x,
          128 +
            Math.pow(0.5 + 0.5 * Math.cos((x + j * 9) * 0.027), 3) * 151 +
            (j ? 0 : 30) +
            Math.sin(x * 0.054) * 24 +
            25 * Math.cos(x * 0.019),
        )
      c.stroke()
    }
    c.fillStyle = '#cde3e5'
    c.fillText('SPEED        BRAKE        THROTTLE         ERS', 32, 435)
  })
  const screen = mesh(
    g,
    new T.PlaneGeometry(0.288, 0.179),
    new T.MeshBasicMaterial({ map: display }),
    V(0, 0, -0.0095),
  )
  screen.rotation.x = pi
  for (let s of [-1, 1])
    for (let k of [-1, 1])
      ball(g, alloy, s * 0.133, k * 0.08, 0.013, 0.0028, 0.0028, 0.001)
  return g
}
// The back, palm and finger webs share the same vertices. Cross-sections
// follow the flexion of the joints so a half-closed hand has no knuckle caps.
function palm(parent, side, driver) {
  const g = group(parent)
  g.scale.setScalar(driver ? 1 : 0.9)
  const geometry = new T.BufferGeometry()
  const xyz = [],
    shades = [],
    indices = [],
    marks = [],
    profileUV = []
  const bell = (x) => Math.exp(-x * x)
  const add = (
    x,
    y,
    z,
    light,
    flush = 0,
    u = 0,
    v = -3,
    b = x * 1000,
    h = y * 1000,
    angular = 0,
    dist = 40,
  ) => {
    const i = xyz.length / 3
    xyz.push(x, y, z)
    shades.push(
      light * (1 + 0.11 * flush),
      light * (1 - 0.16 * flush),
      light * (1 - 0.17 * flush),
    )
    marks.push(u, v)
    profileUV.push(b, h, angular, dist)
    return i
  }
  const join = (a, b) => {
    for (let j = 0; j < b.length; j++) {
      const k = (j + 1) % b.length
      indices.push(a[j], b[j], a[k], a[k], b[j], b[k])
    }
  }
  const origin = [0.079, 0.081, 0.078, 0.071]
  const byColumn = (i) => (side === 1 ? 3 - i : i)
  let last, front, back, walls
  // Wrist, heel and thenar pad. Use a flatter palm than an elliptical
  // sleeve, with four knuckle heads on an arc and tendons towards the wrist.
  for (let j = 0; j <= 16; j++) {
    const t = j / 16
    const flare = smooth(t, 0.17, 0.64)
    const heads = smooth(t, 0.68, 0.96)
    const rim = Math.sqrt(1 - (0.97 * Math.max(0, 1 - t / 0.22)) ** 2)
    const w =
      (0.027 +
        0.0155 * flare -
        0.0018 * heads +
        0.001 * bell((t - 0.24) / 0.12)) *
      rim
    const r = (0.0199 + 0.001 * bell((t - 0.47) / 0.2) - 0.0066 * heads) * rim
    front = []
    back = []
    for (let i = 0; i <= 32; i++) {
      const l = i / 16 - 1,
        a = l * side
      const h =
        0.08 - 0.011 * smooth(-a, 0.32, 0.99) - 0.0015 * smooth(a, 0.25, 1)
      const y = 0.026 - (h + 0.026) * t
      const m = Math.sin((pi * i) / 8) ** 2
      const web = bell((i % 8) / 1.7) + bell((8 - (i % 8)) / 1.7)
      const x =
        l * w + 0.0028 * side * bell((t - 0.54) / 0.16) * smooth(a, 0.22, 1)
      const depth = r * (0.38 + 0.62 * (1 - Math.abs(l) ** 3) ** 0.52)
      const muscle =
        0.0085 * bell((a - 0.51) / 0.38) * bell((t - 0.59) / 0.24) +
        0.003 * bell((a + 0.6) / 0.32) * bell((t - 0.59) / 0.27)
      const tendon = m * (0.00103 * flare + 0.00157 * heads)
      const hollow = web * heads
      const ao = 0.49 + 0.51 * smooth(t, 0.17, 0.43) - 0.16 * hollow
      const crease = 0.0012 * bell((t - 0.76 - 0.075 * a) / 0.036)
      front.push(
        add(
          x,
          y - 0.001 * heads,
          depth + muscle - crease - 0.002 * hollow - 0.003 * smooth(t, 0.88, 1),
          ao * (1.11 - 85 * crease),
          0.34,
        ),
      )
      back.push(
        add(
          x,
          y,
          -depth - tendon + 0.002 * hollow + 0.0013 * smooth(t, 0.84, 1),
          ao,
          0.63 * heads + 0.15 * m,
        ),
      )
    }
    walls = []
    for (let k = 0; k <= 4; k++) {
      if (k > 0 && k < 4 && j !== 16) continue
      const a = front[k * 8] * 3,
        b = back[k * 8] * 3
      const edge = k === 0 || k === 4
      walls[k] = [1, 2, 3].map((m) => {
        const l = m / 4
        const u = Math.sin(pi * l)
        return add(
          xyz[a] + (edge ? (k === 0 ? -1 : 1) * 0.002 * u : 0),
          lerp(xyz[a + 1], xyz[b + 1], l) - (edge ? 0 : 0.0047 * u),
          lerp(xyz[a + 2], xyz[b + 2], l),
          edge ? 0.82 : 0.46,
          0.31,
        )
      })
    }
    const ring = [
      ...front,
      ...walls[4],
      ...back.slice().reverse(),
      ...walls[0].slice().reverse(),
    ]
    if (last) join(last, ring)
    else
      for (let i = 1; i < ring.length - 1; i++)
        indices.push(ring[0], ring[i], ring[i + 1])
    last = ring
  }

  const digits = []
  for (let k = 0; k < 5; k++) {
    const thumb = k === 4
    const i = thumb ? 4 : byColumn(k)
    const len = [0.079, 0.085, 0.077, 0.061, 0.073][i]
    const r = [0.0104, 0.0106, 0.0097, 0.0083, 0.0127][i]
    const x = thumb ? side * 0.02 : (k - 1.5) * 0.0205
    const y = thumb ? -0.023 : -origin[i]
    // A ring uses eight samples per side and three on each web.
    let previous = thumb
      ? null
      : [
          ...front.slice(k * 8, k * 8 + 9),
          ...walls[k + 1],
          ...back.slice(k * 8, k * 8 + 9).reverse(),
          ...walls[k].slice().reverse(),
        ]
    const sections = []
    const steps = thumb ? 17 : 21
    const a = thumb ? 0.044 : len * 0.45 - 0.001,
      b = thumb ? 1 : len * 0.76 - 0.002
    for (let j = 0; j <= steps + 3; j++) {
      const s =
        j <= steps
          ? lerp(thumb ? -0.008 : 0.0095, len, j / steps)
          : len + r * [0.24, 0.46, 0.54][j - steps - 1]
      const u = s / len
      const bend = smooth(s, a - r * 1.15, a + r * 1.15)
      const distal = smooth(s, b - r * 0.84, b + r * 0.84)
      const pip = bell((s - a) / (r * 0.59)),
        dip = bell((s - b) / (r * 0.51))
      const bed = smooth(u, 0.695, 0.86)
      const end = j <= steps ? 1 : [0.87, 0.55, 0.13][j - steps - 1]
      const radius =
        r *
        end *
        (1.01 -
          0.245 * u +
          0.074 * pip +
          0.055 * dip +
          0.042 * bed +
          (thumb ? 0.26 * bell((u - 0.07) / 0.27) : 0))
      const ring = [],
        profile = []
      for (let l = 0; l < 24; l++) {
        const theta = ((l - 4) * tau) / 24
        const sn = Math.sin(theta),
          cs = Math.cos(theta)
        const crease = Math.max(0, cs) * (pip + dip)
        const nailX = sn * 1.45,
          nailY = cs < 0 ? (s - len + r * 0.635) / (r * 0.79) : -3
        const pad = Math.max(0, cs) * (0.09 * bed - 0.098 * crease)
        const z =
          radius * cs * (1 + pad - 0.037 * bed) -
          (thumb ? 0 : 0.0028 * (1 - smooth(u, 0.09, 0.39)))
        const tint = 0.45 * bed + 0.71 * (pip + dip)
        const ao =
          0.89 + 0.11 * smooth(u, 0, 0.22) - 0.28 * crease - 0.085 * sn ** 2
        ring.push(
          add(
            0,
            0,
            0,
            ao,
            tint,
            nailX,
            nailY,
            r * sn * 1000,
            s * 1000,
            cs,
            (s - (Math.abs(s - a) < Math.abs(s - b) ? a : b)) * 1000,
          ),
        )
        profile.push(radius * sn, z)
      }
      if (previous) join(previous, ring)
      previous = ring
      sections.push({ s, bend, distal, profile, start: ring[0] })
    }
    for (let j = 1; j < 23; j++)
      indices.push(previous[0], previous[j + 1], previous[j])
    digits.push({ thumb, x, y, i, sections })
  }
  const p = new T.Float32BufferAttribute(xyz, 3)
  geometry.setAttribute('position', p.setUsage(T.DynamicDrawUsage))
  geometry.setAttribute('color', new T.Float32BufferAttribute(shades, 3))
  geometry.setAttribute('relief', new T.Float32BufferAttribute(profileUV, 4))
  geometry.setAttribute('plate', new T.Float32BufferAttribute(marks, 2))
  geometry.setIndex(indices)
  geometry.boundingSphere = new T.Sphere(V(0, -0.065, 0.01), 0.14)
  const material = standard(driver ? 0xad7359 : 0xc48c72, {
    roughness: 0.61,
    vertexColors: true,
  })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute vec2 plate; attribute vec4 relief; varying vec4 vRelief; varying vec2 vPlate;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvPlate=plate; vRelief=relief;',
      )
    shader.fragmentShader =
      'varying vec4 vRelief; varying vec2 vPlate;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
    #include <color_fragment>
    // Fine palmar creases gather on the inside of each joint. They are
    // attached to the skin in millimetres, and filtered at portrait scale.
    vec2 mm=vRelief.xy;
    float depth=abs(vRelief.w+.027*mm.x*mm.x+.136*sin(mm.x*1.56));
    float filt=1.-smoothstep(.29,1.24,length(fwidth(mm)));
    float line=(1.-smoothstep(.02,.44,min(depth,abs(depth-1.35))))*filt;
    float joint=(1.-smoothstep(.44,3.9,depth))*abs(vRelief.z);
    float freckle=sin(mm.x*.97+.41*sin(mm.y*2.1))+sin(mm.x*.38+mm.y*.43)+
      sin(mm.y*.56+.2*sin(mm.x*3.9));
    diffuseColor.rgb*=1.+.022*freckle*filt-joint*(.052+.15*line);
    // A slightly squared cuticle, translucent nail and narrow free edge.
    vec2 p=abs(vPlate);
    float bed=length(p*p);
    float aa=clamp(fwidth(bed),.03,.44);
    float plateMask=1.-smoothstep(.79-aa,.79+aa,bed);
    float rim=1.-smoothstep(.02,.27+aa,abs(bed-.88));
    vec3 shell=diffuseColor.rgb*vec3(1.08,.95,.98)+vec3(.065,.048,.053);
    shell+=smoothstep(.62,.87,vPlate.y)*vec3(.105,.106,.093);
    diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.175*rim),shell,plateMask);
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor-=.25*plateMask;',
        )
        .replace(
          '#include <opaque_fragment>',
          `
    outgoingLight+=diffuseColor.rgb*vec3(.102,.061,.049);
    #include <opaque_fragment>`,
        )
  }
  part(g, geometry, material)
  // A prop or gesture can override the idle pose later in the same frame.
  // Resolve only the last request and skip stationary grips entirely.
  let lastCurl,
    lastPoint,
    f = 0,
    point = 0
  const curl = (bend, index = 0) => {
    f = bend
    point = index
  }
  function resolve() {
    if (f === lastCurl && point === lastPoint) return
    lastCurl = f
    lastPoint = point
    for (const { i, thumb, x, y, sections } of digits) {
      const bend = i === 0 ? f * (1 - point) : f
      const knuckle = thumb
        ? 0.48 + f * 0.34
        : 0.105 + bend * (0.6 + i * 0.054) + 0.014 * i
      const middle = thumb ? 0.09 + 0.24 * f : 0.08 + bend * 1.13
      const tip = 0.12 + bend * 0.75
      const spread = thumb
        ? side * (0.71 - f * 0.16)
        : -side * (i - 1.5) * (0.072 - 0.056 * f)
      let cx = x,
        cy = y,
        cz = thumb ? 0.009 : 0,
        dist = 0
      let dx = 0,
        dy = 0,
        dz = 0
      for (const q of sections) {
        const angle = knuckle + middle * q.bend + tip * q.distal
        const fan = thumb ? spread - side * (0.415 + 0.94 * f) * q.bend : spread
        const sa = Math.sin(angle),
          ca = Math.cos(angle)
        const sf = Math.sin(fan),
          cf = Math.cos(fan)
        const ds = q.s - dist
        const vx = ca * sf,
          vy = -ca * cf,
          vz = sa
        if (dist === 0) {
          dx = vx
          dy = vy
          dz = vz
        }
        cx += 0.5 * ds * (dx + vx)
        cy += 0.5 * ds * (dy + vy)
        cz += 0.5 * ds * (dz + vz)
        dx = vx
        dy = vy
        dz = vz
        dist = q.s
        for (let i = 0; i < 24; i++) {
          const x = q.profile[2 * i],
            z = q.profile[2 * i + 1]
          p.setXYZ(
            q.start + i,
            cx + x * cf - z * sa * sf,
            cy + x * sf + z * sa * cf,
            cz + z * ca,
          )
        }
      }
    }
    p.needsUpdate = true
    geometry.computeVertexNormals()
  }
  resolve()
  geometry.attributes.normal.setUsage(T.DynamicDrawUsage)
  return { g, curl, resolve }
}
function sleeves(driver, fabric) {
  const make = (upper) =>
    standard(0xffffff, {
      ...fabric,
      vertexColors: true,
      map: paint(768, 640, (c, w, h) => {
        const red = '#b91528',
          ink = '#202734',
          ivory = '#fff3df'
        c.fillStyle = driver ? red : ink
        c.fillRect(0, 0, w, h)
        const seam = (x0, y0, x1, y1) => {
          for (const [shift, stroke, col] of [
            [0, 5, '#04061288'],
            [4, 2, '#fff4d770'],
            [-5, 2, '#fff4d744'],
          ]) {
            c.beginPath()
            c.setLineDash(shift ? [5, 3] : [])
            c.strokeStyle = col
            c.lineWidth = stroke
            c.moveTo(x0 + shift, y0 + shift)
            c.lineTo(x1 + shift, y1 + shift)
            c.stroke()
          }
          c.setLineDash([])
        }
        for (let i = 0; i < 2; i++) {
          c.save()
          if (i) {
            c.translate(w, 0)
            c.scale(-1, 1)
          }
          c.fillStyle = driver ? '#711324' : '#080e16'
          c.beginPath()
          c.moveTo(0, 0)
          c.lineTo(88, 0)
          c.lineTo(150, h)
          c.lineTo(0, h)
          c.fill()
          seam(88, 0, 150, h)
          if (upper) {
            seam(107, 5, 307, 132)
            seam(307, 132, 384, 132)
          }
          c.restore()
        }
        if (upper) {
          // Embroidery and reinforcement band follow the sleeve folds.
          c.fillStyle = ink
          c.fillRect(0, 414, w, 49)
          c.fillStyle = driver ? ivory : red
          c.fillRect(0, 419, w, 7)
          seam(0, 409, w, 409)
          seam(0, 462, w, 462)
          c.fillStyle = '#0b1120'
          c.beginPath()
          c.roundRect(250, 181, 268, 107, 14)
          c.fill()
          c.strokeStyle = '#ffffff74'
          c.lineWidth = 1.8
          c.setLineDash([5, 3])
          c.stroke()
          c.fillStyle = driver ? ivory : red
          c.font = '63px barlow'
          c.textAlign = 'center'
          c.fillText('VELOCE', 384, 242, 225)
          c.font = '26px tall'
          c.fillStyle = '#fff2e2'
          c.fillText(
            driver ? 'R A C I N G' : 'E N G I N E E R I N G',
            384,
            274,
            220,
          )
          c.font = '48px barlow'
          c.fillText(driver ? 'PULSE' : 'VECTOR', 384, 363, 175)
        } else {
          for (let i = 0; i < 11; i++) seam(110, 63 + i * 12, 650, 63 + i * 12)
          c.save()
          c.translate(384, 355)
          c.rotate(-pi / 2)
          c.font = '69px barlow'
          c.textAlign = 'center'
          c.fillStyle = driver ? ivory : '#de243a'
          c.fillText(driver ? 'A Z U R' : 'V / 27', 0, 23, 201)
          c.restore()
          seam(0, 550, w, 550)
        }
      }),
    })
  return { upper: make(true), lower: make(false), pull: [0, 0], fit: [] }
}
// Use the same arm solution for gestures and gripping props, but keep the
// upper seam of the sleeve sewn to the yoke as the arm turns underneath.
// Blend progressively down the sleeve. Use only the rotation of the joint,
// so neither the fabric nor its normals shrink on large arm raises.
function fitShoulder(cap, side) {
  const { position, normal } = cap.geometry.attributes
  const bins = 80
  const groups = Array.from({ length: bins + 1 }, () => [])
  for (let i = 0; i < position.count; i++) {
    const local = V().fromBufferAttribute(position, i)
    const y = local.y
    if (y < -0.116) continue
    const inside = smooth(-side * local.x, -0.05, 0.05)
    const w = smooth(y + 0.033 * inside, -0.08, 0.042)
    if (w > 0)
      groups[Math.round(w * bins)].push({
        i,
        local,
        n: V().fromBufferAttribute(normal, i),
      })
  }
  const inv = new T.Quaternion(),
    zero = new T.Quaternion(),
    q = new T.Quaternion(),
    v = V()
  position.setUsage(T.DynamicDrawUsage)
  normal.setUsage(T.DynamicDrawUsage)
  return (rotation) => {
    inv.copy(rotation).invert()
    for (let j = 1; j < groups.length; j++) {
      if (!groups[j].length) continue
      q.slerpQuaternions(zero, inv, j / bins)
      for (const { i, local, n } of groups[j]) {
        v.copy(local).applyQuaternion(q)
        position.setXYZ(i, v.x, v.y, v.z)
        v.copy(n).applyQuaternion(q)
        normal.setXYZ(i, v.x, v.y, v.z)
      }
    }
    position.needsUpdate = normal.needsUpdate = true
  }
}
// Keep the ribbed opening against the wrist as the hand turns onto the
// glass or reaches up. Only flex the edge, leaving the forearm seam fixed.
function cuffFit(cuff, lower, hand, fore) {
  const { position, normal } = cuff.geometry.attributes
  position.setUsage(T.DynamicDrawUsage)
  normal.setUsage(T.DynamicDrawUsage)
  const rest = position.array.slice()
  const axis = V(),
    q = new T.Quaternion(),
    v = V()
  return () => {
    q.copy(lower.quaternion).invert().multiply(hand.g.quaternion)
    v.set(0, -1, 0).applyQuaternion(q)
    axis.set(-v.z, 0, v.x)
    // Limit the tilt so the stretched side stays above the cuff seam.
    const angle =
      0.45 *
      Math.min(1, Math.acos(clamp(-v.y, -1, 1))) *
      smooth(axis.length(), 0, 0.23)
    q.setFromAxisAngle(axis.normalize(), angle)
    for (let i = 0; i < position.count; i++) {
      v.fromArray(rest, i * 3)
      const w = 1 - smooth(v.y + fore, -0.009, 0.044)
      if (!w) continue
      v.y += fore
      v.applyQuaternion(q)
      position.setXYZ(
        i,
        lerp(rest[i * 3], v.x, w),
        lerp(rest[i * 3 + 1], v.y - fore, w),
        lerp(rest[i * 3 + 2], v.z, w),
      )
    }
    position.needsUpdate = true
    cuff.geometry.computeVertexNormals()
  }
}

function arm(parent, side, driver, sleeve) {
  const upper = group(parent),
    lower = group(parent)
  const shoulder = V(side * (driver ? 0.197 : 0.173), 0.398, 0)
  const fore = 0.251,
    bicep = 0.278
  const b = driver ? 0.064 : 0.06
  const cap = loft(
    upper,
    sleeve.upper,
    sections(
      [
        [-bicep - 0.025, 0.031, 0.031, 0, 0],
        [-bicep, 0.048, 0.055, 0, 0],
        [-0.22, 0.056, 0.056, 0, 0],
        [-0.149, b, 0.066, 0, 0],
        [-0.061, b + 0.008, 0.077, -0.001, 0],
        [-0.022, b + 0.008, 0.078, -0.002, -side * 0.002],
        [0.008, b + 0.004, 0.071, -0.004, -side * 0.005],
        [0.029, b * 0.94, 0.06, -0.005, -side * 0.012],
        [0.043, b * 0.75, 0.046, -0.008, -side * 0.021],
        [0.054, 0.035, 0.029, -0.009, -side * 0.029],
        [0.059, 0.013, 0.015, -0.009, -side * 0.04],
      ],
      6,
    ),
    { folds: 0.0024, sleeve: side, upper: true },
  )
  const fit = fitShoulder(cap, side)
  const forearm = loft(
    lower,
    sleeve.lower,
    sections(
      [
        [-fore + 0.018, 0.033, 0.033],
        [-0.19, 0.043, 0.042],
        [-0.123, 0.048, 0.05],
        [-0.082, 0.055, 0.056],
        [-0.026, 0.057, 0.057],
        [0.014, 0.049, 0.047],
        [0.038, 0.021, 0.021],
      ],
      6,
    ),
    { folds: 0.0027, sleeve: side },
  )
  const cuff = loft(
    lower,
    sleeve.binding,
    [
      [-fore - 0.012, 0.027, 0.023],
      [-fore - 0.011, 0.032, 0.027],
      [-fore - 0.007, 0.034, 0.031],
      [-fore + 0.005, 0.035, 0.032],
      [-fore + 0.028, 0.04, 0.038],
      [-fore + 0.037, 0.041, 0.041],
      [-fore + 0.043, 0.042, 0.043],
      [-fore + 0.046, 0.041, 0.041],
      [-fore + 0.047, 0.037, 0.038],
    ],
    { band: true, n: 52 },
  )
  const hand = palm(parent, side, driver)
  sleeve.fit.push(hand.resolve, cuffFit(cuff, lower, hand, fore))
  const down = V(0, -1, 0)
  return (target, pole, curl, gesture, holding) => {
    const dir = target.clone().sub(shoulder)
    const span = clamp(dir.length(), 0.075, fore + bicep - 0.002)
    dir.normalize()
    const axis = pole.addScaledVector(dir, -pole.dot(dir)).normalize()
    const at = (bicep * bicep - fore * fore + span * span) / (2 * span)
    const elbow = shoulder
      .clone()
      .addScaledVector(dir, at)
      .addScaledVector(axis, Math.sqrt(Math.max(0, bicep * bicep - at * at)))
    target.copy(shoulder).addScaledVector(dir, span)
    upper.position.copy(shoulder)
    upper.quaternion.setFromUnitVectors(
      down,
      elbow.clone().sub(shoulder).normalize(),
    )
    fit(upper.quaternion)
    sleeve.pull[side > 0 ? 1 : 0] = smooth(elbow.y - shoulder.y, -0.272, -0.011)
    lower.position.copy(elbow)
    lower.quaternion.setFromUnitVectors(
      down,
      target.clone().sub(elbow).normalize(),
    )
    forearm.morphTargetInfluences[0] = smooth(
      (fore + bicep - span) / 0.23,
      0.02,
      0.9,
    )
    hand.g.position.copy(target)
    hand.g.quaternion.copy(lower.quaternion)
    hand.g.rotateY(-side * (1.54 + gesture * 0.36))
    if (driver && side === 1) {
      // Palm on the outside of the hip. Lead with the thumb and slide the
      // fingertips across the front seam while the elbow settles.
      hand.g.rotation.set(-0.06, -2.13, 0.48, 'YZX')
      if (gesture > 0) {
        const relaxed = new T.Quaternion().copy(lower.quaternion)
        relaxed.multiply(
          new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -1.55),
        )
        hand.g.quaternion.slerp(relaxed, gesture)
      }
    } else if (!holding) {
      const relaxed = driver ? 0.96 - 0.94 * gesture : 0.51 - 0.41 * gesture
      hand.g.quaternion.slerp(
        new T.Quaternion().setFromEuler(
          new T.Euler(-0.08, -side * 1.51, -side * 0.06),
        ),
        relaxed,
      )
    }
    if (holding) hand.g.rotation.set(-2.28, side * 1.3, -side * 0.35, 'ZXY')
    hand.curl(curl)
    return hand
  }
}
// Rib-knit cuffs roll in towards the wrist. The binding and the webbing
// use the same stitch spacing in metres, including the seam at the back.
function binding(driver, fabric, cuff = false) {
  const map = paint(cuff ? 768 : 2048, 128, (c, w, h) => {
    c.fillStyle = cuff ? '#161b26' : '#111722'
    c.fillRect(0, 0, w, h)
    for (let x = 0; x < w; x += cuff ? 6 : 3) {
      c.fillStyle = cuff ? '#deeaff17' : '#deefff09'
      c.fillRect(x, 0, cuff ? 2 : 1, h)
      c.fillStyle = '#0306197e'
      c.fillRect(x + 1, 0, 2, h)
    }
    const edge = cuff ? 27 : 93
    c.fillStyle = '#030614'
    c.fillRect(0, edge - 5, w, 17)
    c.fillStyle = driver ? '#fff0d9' : '#e9283d'
    c.fillRect(0, edge, w, 7)
    for (const y of [12, edge - 10, edge + 15, 116]) {
      c.fillStyle = '#030719'
      c.fillRect(0, y, w, 3)
      c.fillStyle = '#fbf0e255'
      for (let x = 0; x < w; x += 11) c.fillRect(x, y + 1, 6, 1.65)
    }
    if (!cuff && driver) {
      c.fillStyle = '#850b1c'
      c.fillRect(872, 11, 305, 106)
      c.fillStyle = '#b71228'
      c.fillRect(881, 15, 281, 98)
      c.lineWidth = 1.8
      c.setLineDash([6, 4])
      c.strokeStyle = '#ffe9ccae'
      c.strokeRect(885, 19, 273, 90)
      c.fillStyle = '#fff3e5'
      c.font = '49px barlow'
      c.textAlign = 'center'
      c.fillText('N. REYES', 1024, 81, 234)
    }
  })
  return standard(0xffffff, { ...fabric, map })
}

function lanyard(trunk, fabric, alloy) {
  const tape = paint(128, 2048, (c, w, h) => {
    c.fillStyle = '#111823'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#d71f32'
    c.fillRect(5, 0, 10, h)
    c.fillRect(w - 15, 0, 10, h)
    c.fillStyle = '#ede4d6'
    c.font = '54px barlow'
    c.rotate(pi / 2)
    for (let j = 0; j < 5; j++) c.fillText('VELOCE', j * 414 + 70, -45, 274)
  })
  const material = standard(0xffffff, {
    ...fabric,
    map: tape,
    side: T.DoubleSide,
  })
  // Lay both lengths over the jacket and taper in to the pass clip.
  for (const side of [-1, 1]) {
    const path = new T.CatmullRomCurve3([
      V(0.091 * side, 0.492, -0.024),
      V(0.088 * side, 0.457, 0.048),
      V(0.082 * side, 0.407, 0.099),
      V(0.072 * side, 0.359, 0.129),
      V(0.061 * side, 0.299, 0.154),
      V(0.043 * side + 0.008, 0.232, 0.155),
      V(0.021 + side * 0.006, 0.151, 0.141),
    ])
    const points = [],
      uv = [],
      index = []
    for (let i = 0; i <= 48; i++) {
      const t = i / 48,
        p = path.getPoint(t)
      const slope = path.getTangent(t)
      const across = V(1, 0, -side * 0.32)
      across
        .addScaledVector(slope, -across.dot(slope))
        .normalize()
        .multiplyScalar(0.008)
      for (const edge of [-1, 1]) {
        const q = p.clone().addScaledVector(across, edge)
        points.push(q.x, q.y, q.z)
        uv.push(edge < 0 ? 0 : 1, 1 - t)
      }
      const a = i * 2
      if (i) index.push(a - 2, a, a - 1, a - 1, a, a + 1)
    }
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geometry.setIndex(index)
    geometry.computeVertexNormals()
    part(trunk, geometry, material)
  }
  rounded(trunk, alloy, 0.027, 0.017, 0.007, 0.003, 0.021, 0.148, 0.141)
}

function standCollar(trunk, driver, fabric) {
  // The outer band, seam allowances and label share a continuous unwrap
  // round the neck. The folded lining is separate so it can turn inwards.
  const ribbon = paint(1536, 192, (c, w, h) => {
    c.fillStyle = '#0e131e'
    c.fillRect(0, 0, w, h)
    const grad = c.createLinearGradient(0, 46, 0, 161)
    grad.addColorStop(0, '#790e20')
    grad.addColorStop(0.06, driver ? '#bb1125' : '#d21e36')
    grad.addColorStop(0.24, driver ? '#cf182d' : '#df2334')
    grad.addColorStop(0.81, driver ? '#bb1224' : '#cf192e')
    grad.addColorStop(1, '#780e21')
    c.fillStyle = grad
    c.fillRect(0, 46, w, 115)
    for (let j = 0; j < w; j += 6) {
      c.fillStyle = '#ffffff19'
      c.fillRect(j, 0, 2, 36)
      c.fillStyle = '#08080d36'
      c.fillRect(j + 2, 0, 2, 38)
    }
    for (const y of [35, 55, 151, 170]) {
      c.fillStyle = '#0a061248'
      c.fillRect(0, y, w, 4)
      c.fillStyle = '#fff7dd88'
      for (let x = 0; x < w; x += 11) c.fillRect(x, y - 1, 7, 2.6)
    }
    for (const x of [557, 979]) {
      c.fillStyle = '#0c1421'
      c.fillRect(x - 82, 63, 164, 55)
      c.strokeStyle = '#f6dfbe45'
      c.lineWidth = 1.6
      c.setLineDash([5, 3])
      c.strokeRect(x - 78, 66, 156, 49)
      c.fillStyle = '#f6efe2'
      c.font = '36px barlow'
      c.textAlign = 'center'
      c.fillText('VELOCE', x, 103, 134)
    }
  })
  loft(
    trunk,
    standard(0xffffff, { ...fabric, map: ribbon }),
    [
      [0.446, 0.096, 0.087, -0.012],
      [0.453, 0.099, 0.087, -0.012],
      [0.459, 0.099, 0.088, -0.012],
      [0.468, 0.096, 0.086, -0.013],
      [0.483, 0.091, 0.082, -0.014],
      [0.491, 0.084, 0.078, -0.014],
      [0.499, 0.079, 0.074, -0.014],
      [0.503, 0.073, 0.068, -0.014],
      [0.505, 0.064, 0.063, -0.014],
      [0.502, 0.055, 0.051, -0.014],
    ],
    { band: true, rolled: true, n: 84, folds: 0.0008 },
  )
}
export function actor(scene, who) {
  const driver = who === 'nico',
    side = driver ? 1 : -1
  const body = group(scene, side * 0.61, driver ? 1.077 : 0.976, 0)
  const trunk = group(body),
    head = face(who)
  trunk.add(head.root)
  const weave = fabricPattern()
  const shirt = driver ? 0xb81528 : 0x202734
  const fabric = {
    bumpMap: weave,
    bumpScale: 0.0062,
    roughness: 0.84,
    onBeforeCompile(shader) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      // Soft grazing reflection and woven variation on the fireproof cloth.
      float fuzz=pow(clamp(1.-dot(normal,normalize(vViewPosition)),0.,1.),3.);
      float thread=texture2D(bumpMap,vBumpMapUv).g;
      vec2 fiber=vBumpMapUv*131.;
      float filterYarn=1.-smoothstep(.25,1.3,length(fwidth(fiber)));
      float loop=sin(6.283*(fiber.x+.14*cos(fiber.y*3.14159)));
      float grain=sin(dot(fiber,vec2(18.26,25.19))+sin(dot(fiber,vec2(7.85,8.62))));
      outgoingLight*=.88+thread*.31+filterYarn*(.04*grain+.046*loop);
      outgoingLight+=fuzz*(.023+.092*diffuseColor.rgb)+diffuseColor.rgb*.046;
      #include <opaque_fragment>`,
      )
    },
  }
  const cloth = standard(shirt, fabric)
  const sleeve = sleeves(driver, fabric)
  sleeve.binding = binding(driver, fabric, true)
  const suit = standard(0xffffff, {
    ...fabric,
    vertexColors: true,
    map: uniform(driver),
  })
  const trim = standard(0x141923, { ...fabric, roughness: 0.78 })
  const piping = standard(driver ? 0xfff1db : 0xed253a, fabric)
  const alloy = standard(0xaeb4c1, { metalness: 0.73, roughness: 0.3 })
  const skin = standard(driver ? 0xaf7053 : 0xc58e73, { roughness: 0.65 })
  const k = driver ? 1 : 0.9
  const rows = [
    [-0.21, 0.097, 0.087, -0.015],
    [-0.17, 0.176, 0.124, -0.02],
    [-0.113, 0.197, 0.129, -0.018],
    [-0.05, 0.183, 0.13, -0.007],
    [0, 0.17, 0.123, 0],
    [0.08, 0.157, 0.114, 0.004],
    [0.174, 0.162, 0.12, 0.008],
    [0.242, 0.178, 0.135, 0.011],
    [0.293, 0.188, 0.138, 0.01],
    [0.359, 0.202, 0.124, 0.002],
    [0.405, 0.213, 0.11, -0.008],
    [0.436, 0.201, 0.103, -0.014],
    [0.451, 0.165, 0.093, -0.015],
    [0.487, 0.077, 0.069, -0.017],
    [0.49, 0.067, 0.06, -0.017],
  ]
  const tunic = loft(
    trunk,
    suit,
    sections(
      rows.map(([h, w, d, z]) => [h, k * w, k * d, z]),
      5,
    ),
    { folds: 0.0032, front: true, n: 112 },
  )
  standCollar(trunk, driver, fabric)
  // A soft inner facing sits under the chin and hides the shirt opening
  // on low-angle shots as the head turns.
  loft(
    trunk,
    trim,
    [
      [0.493, 0.074, 0.07, -0.014],
      [0.503, 0.071, 0.065, -0.014],
      [0.508, 0.065, 0.063, -0.014],
      [0.509, 0.06, 0.058, -0.014],
      [0.505, 0.052, 0.053, -0.014],
      [0.495, 0.047, 0.05, -0.014],
    ],
    { rolled: true },
  )
  loft(trunk, skin, [
    [0.445, 0.071 * k, 0.06, -0.012],
    [0.51, 0.049 * k, 0.044, -0.015],
    [0.56, 0.04 * k, 0.036, -0.009],
    [0.617, 0.034 * k, 0.037, -0.016],
  ])
  for (const side of [-1, 1]) {
    const strap = rounded(
      trunk,
      driver ? cloth : trim,
      0.104 * k,
      0.012,
      0.078,
      0.005,
      side * 0.142 * k,
      0.464,
      -0.006,
    )
    strap.rotation.z = -side * 0.224
    const seam = rounded(
      strap,
      piping,
      0.01,
      0.0015,
      0.078,
      0.0005,
      side * 0.022,
      0.0064,
      0,
    )
    // Wrap the webbing over the shoulder, instead of bridging the two
    // curved panels with a flat plate.
    for (const layer of [strap, seam]) {
      const attr = layer.geometry.attributes.position
      for (let j = 0; j < attr.count; j++) {
        const z = attr.getZ(j)
        attr.setY(j, attr.getY(j) - 0.005 * (z / 0.039) ** 2)
      }
      layer.geometry.computeVertexNormals()
    }
  }
  // The pull lies along the chest slope and tilts a little with posture.
  const tab = group(trunk, 0, 0.429, 0.101 * k)
  rounded(tab, alloy, 0.013, 0.018, 0.007, 0.002, 0, 0, 0)
  rounded(tab, trim, 0.012, 0.037, 0.005, 0.002, 0, -0.025, 0.002)
  rounded(tab, piping, 0.006, 0.002, 0.001, 0.0004, 0, -0.037, 0.0047)
  const badge = driver ? null : group(trunk, 0.021, 0.144, 0.142)
  if (!driver) {
    cord(
      trunk,
      trim,
      [
        [-0.088, 0.54, -0.018],
        [-0.117, 0.479, 0.022],
        [-0.127, 0.398, 0.081],
        [-0.084, 0.32, 0.133],
        [-0.091, 0.18, 0.137],
        [-0.116, 0, 0.1],
      ],
      0.0027,
    )
    lanyard(trunk, fabric, alloy)
    const pass = rounded(
      badge,
      trim,
      0.072,
      0.102,
      0.005,
      0.002,
      0.001,
      -0.048,
      0.002,
    )
    pass.rotation.x = 0.13
    const map = paint(172, 264, (c, w, h) => {
      c.fillStyle = '#f4eee6'
      c.fillRect(0, 0, w, h)
      c.fillStyle = '#ee1736'
      c.fillRect(0, 0, w, 56)
      c.fillStyle = 'white'
      c.font = '29px barlow'
      c.fillText('PADDOCK', 13, 37)
      c.fillStyle = '#131928'
      c.font = '30px tall'
      c.fillText('MARA VALE', 15, 123)
      c.font = '21px tall'
      c.fillText('ENGINEERING', 19, 152)
      for (let i = 0; i < 44; i++) c.fillRect(20 + i * 3, 188, 1 + (i % 3), 49)
    })
    mesh(
      pass,
      new T.PlaneGeometry(0.065, 0.095),
      standard(0xffffff, { map }),
      V(0, 0, 0.0036),
    )
  }
  // Overlapping placket, stitched collar edge and textile waist strap.
  rounded(trunk, trim, 0.036, 0.033, 0.012, 0.004, 0.006, 0.473, 0.069)
  rounded(
    trunk,
    driver ? cloth : trim,
    0.038,
    0.024,
    0.009,
    0.003,
    0.008,
    0.475,
    0.076,
  )
  rounded(trunk, piping, 0.019, 0.004, 0.002, 0.001, 0.012, 0.476, 0.081)
  loft(
    trunk,
    binding(driver, fabric),
    [
      [-0.051, 0.187 * k, 0.138, -0.006],
      [-0.048, 0.193 * k, 0.141, -0.006],
      [-0.038, 0.193 * k, 0.141, -0.006],
      [-0.019, 0.189 * k, 0.139, -0.005],
      [0.001, 0.184 * k, 0.135, -0.005],
      [0.006, 0.181 * k, 0.134, -0.005],
      [0.008, 0.176 * k, 0.13, -0.005],
    ],
    { band: true, n: 96 },
  )
  if (!driver) {
    rounded(trunk, trim, 0.078, 0.047, 0.016, 0.005, 0, -0.023, 0.137)
    rounded(trunk, alloy, 0.047, 0.017, 0.007, 0.003, 0, -0.023, 0.146)
  }
  const step = walker(body, driver, cloth, trim, piping, skin)
  const left = arm(trunk, -1, driver, sleeve)
  const right = arm(trunk, 1, driver, sleeve)
  const pad = driver ? null : tablet(trunk, trim, alloy)
  const eyes = V(),
    state = {
      yaw: 0,
      pitch: 0,
      attention: 0,
      gesture: 0,
      read: 0,
      speech: 0,
      accent: 0,
      turn: 0,
      hip: 0,
    }
  return {
    eyes,
    step,
    body,
    head,
    pose(t, cue, dt) {
      const {
        line,
        index,
        speaking,
        other,
        phoneme,
        performance,
        listen,
        timeLeft,
        local,
        phase,
        chapter,
      } = cue
      const n = t + (driver ? 7.79 : 0),
        seed = chapter * 17 + index * 7 + (driver ? 1 : 0)
      const approach = (name, value, k = 9) =>
        (state[name] =
          dt === 1 ? value : lerp(state[name], value, 1 - Math.exp(-dt * k)))
      const speech = approach('speech', cue.delivery, 7)
      const recorded = performancePose(t, driver, cue.delivery, chapter, index)
      const { gait, actions, partner, props } = cue
      const { walk, sway, lean, twist } = gait
      const swing = gait.swing * Math.min(1, walk * 1.4)
      const {
        block,
        show,
        tap,
        touch,
        carry,
        lift,
        place,
        cuff,
        radio,
        inspect,
      } = actions
      const anticipation =
        index > 0 && local < 0.36 && speaking && phase === 'scene'
      const toOther =
        phase !== 'debrief' &&
        (other ||
          anticipation ||
          /Nico,|you called|you heard|promise|Who else|we listen/i.test(
            line.text,
          ))
      const attention = approach('attention', toOther ? 1 : 0, 5.2)
      const consult =
        !driver &&
        (tap > 0.1 || (!index && phase === 'scene' && local < -0.56 && !radio))
      const read = approach('read', consult ? 1 : 0, 6.6)
      const work = driver
        ? Math.max(inspect, cuff * 0.83, carry * lift * (0.36 + 0.56 * place))
        : Math.max(tap, show * 0.42)
      const grave =
        /tape|quiet|coward|call home|contract|rough|lost|never did|what they cost/i.test(
          line.text,
        )
      // Direct the eye first. The chest starts to turn after the head,
      // while the pelvis follows the independently planted feet.
      const target = partner.position
      const yawTo = (x, z) =>
        Math.atan2(x - body.position.x, z - body.position.z) - body.rotation.y
      const player = yawTo(0, Math.max(3.27, body.position.z + 1.32))
      const colleague = yawTo(target.x, target.z)
      const look = lerp(player, colleague, attention)
      const want = lerp(
        look,
        driver ? (inspect ? -0.84 : cuff ? 0.14 : 0.35) : -0.22,
        work,
      )
      const gaze = clamp(want, -1.41, 1.41) * (1 - 0.58 * walk)
      const move = Math.sin(n * 1.23 + chapter) + 0.37 * Math.sin(n * 2.05)
      const pause = 1 - walk
      const breathe = 0.0039 * Math.sin(n * 2.21)
      const accent = approach('accent', speaking ? phoneme.open - 0.22 : 0, 6)
      const turn = approach('turn', clamp(gaze * 0.31, -0.36, 0.36), 4.4)
      trunk.rotation.set(
        0.018 +
          lean +
          0.016 * speech +
          0.005 * move +
          recorded.x * (1 - 0.84 * walk) +
          0.054 * read +
          (driver
            ? 0.061 * inspect + 0.066 * place * carry + 0.034 * cuff
            : 0.016 * radio) +
          0.044 * accent,
        turn + twist + pause * recorded.y,
        sway +
          pause * (recorded.z - side * (0.031 * attention + 0.009 * speech)) +
          (driver ? 0.038 * inspect : -0.052 * radio),
        'YXZ',
      )
      trunk.position.y = breathe
      tab.rotation.set(
        -0.58 - Math.max(0, trunk.rotation.x) * 0.45,
        0,
        0.09 * move - 0.24 * trunk.rotation.z,
      )
      if (badge) {
        badge.rotation.z = 0.038 * move - 0.33 * swing - 0.25 * sway
        badge.rotation.x =
          -0.085 -
          Math.max(0, trunk.rotation.x) * 0.82 -
          0.11 * walk * Math.abs(swing)
      }
      const neckY = approach(
        'yaw',
        clamp(0.91 * gaze - turn - recorded.y * pause * 0.54, -0.98, 0.98),
        9.6,
      )
      const nod = listen * -0.057
      const pitch = approach(
        'pitch',
        read * 0.46 +
          nod +
          (grave ? 0.046 : 0) -
          trunk.rotation.x * 0.76 +
          (driver ? work * 0.42 : show * 0.12 - radio * 0.03) +
          side * 0.059 * attention +
          0.006 * Math.cos(n * 2.71),
        10,
      )
      head.root.position.set(
        0.006 * move,
        0.609 + breathe * 0.4,
        0.001 + speech * 0.011,
      )
      const loose = 1 - Math.max(work * 0.68, read * 0.62, radio * 0.63)
      const turnHead = neckY + performance.yaw * loose
      head.root.rotation.set(
        pitch + performance.pitch * loose,
        turnHead,
        performance.roll * loose +
          side * (grave ? 0.031 : -0.009) +
          0.025 * listen,
        'YXZ',
      )
      const lookSide = (toOther ? 1 : 0) - attention
      head.act({
        t: n,
        capture: performance.capture,
        eyeX: clamp(
          (gaze - trunk.rotation.y - turnHead) * 3.35 -
            side * 0.53 * lookSide +
            performance.lookX * loose,
          -1,
          1,
        ),
        eyeY: clamp(
          -0.63 * read -
            0.44 * work +
            side * -0.17 * attention +
            (performance.lookY + performance.pitch * 2.6) * loose,
          -1,
          1,
        ),
      })
      // Phrase gestures start slightly before stressed words and settle
      // independently. A held object takes precedence over gesticulation.
      const beat = approach(
        'gesture',
        speaking
          ? (Math.exp(-(((local - 0.67) / 0.56) ** 2)) +
              0.7 * Math.exp(-(((timeLeft - 0.92) / 0.47) ** 2))) *
              (1 - smooth(-timeLeft, -0.52, 0)) *
              (0.68 + 0.13 * Math.sin(seed))
          : 0,
        6.1,
      )
      const pulse = sat(beat + speech * 0.078) * (1 - 0.47 * walk)
      if (!driver) {
        const h =
          0.119 +
          0.116 * read +
          0.009 * move +
          0.123 * show +
          0.026 * speech -
          0.022 * radio
        pad.position.set(
          -0.044 - 0.021 * radio,
          h,
          0.317 + 0.038 * show + 0.019 * read,
        )
        pad.rotation.set(
          0.94 + 0.11 * read + 1.56 * show,
          -0.09 - 0.13 * show,
          0.052 + 0.03 * move,
          'ZXY',
        )
        // Calculate the wrist from the edge in tablet coordinates. Keep the
        // thumb on the glass while the other fingers curl around the case.
        const grip = (side) => {
          const x = V(0, side, 0),
            y = V(side * 0.16, 0, -1).normalize(),
            z = V().crossVectors(x, y)
          const basis = new T.Matrix4().makeBasis(x, y, z)
          const gripFrame = new T.Quaternion().setFromEuler(
            new T.Euler(
              0.83 + 0.07 * read - 0.28 * show,
              -0.09 - 0.13 * show,
              0.052 + 0.03 * move,
              'ZXY',
            ),
          )
          const q = gripFrame
            .clone()
            .multiply(new T.Quaternion().setFromRotationMatrix(basis))
          const p = V(0.174 * side, -0.033, -0.068)
            .applyQuaternion(gripFrame)
            .add(pad.position)
          return { p, q }
        }
        const fixed = grip(-1)
        const anchor = left(fixed.p, V(-0.53, -1, -0.38), 0.57, 0, true)
        anchor.g.quaternion.copy(fixed.q)
        const brace = grip(1)
        const free = smooth(pulse, 0.07, 0.49)
        const wrist = brace.p
          .clone()
          .lerp(
            V(
              0.211 + 0.042 * accent,
              h + 0.174 + 0.03 * move,
              0.361 + 0.041 * speech,
            ),
            free,
          )
        // The tablet occupies the space in front of her. Keep free gestures
        // outside its edge, then give the hand-off and headset precedence.
        recorded.left.x = Math.max(0.19, recorded.left.x)
        wrist.lerp(recorded.left, 0.48 * free * speech * pause)
        const pole = V(1, -1, -0.44)
        const turnHand = new T.Quaternion()
        if (tap) {
          const spot = V(0.054 - 0.039 * touch, 0.017, -0.019)
            .applyQuaternion(pad.quaternion)
            .add(pad.position)
          const aim = V(-0.81, -0.52 + 0.13 * touch, 0.19).normalize()
          const pen = new T.Quaternion().setFromUnitVectors(V(0, -1, 0), aim)
          pen.multiply(new T.Quaternion().setFromAxisAngle(V(0, 1, 0), -1.45))
          const finger = V(0.038, -0.14, 0.013).applyQuaternion(pen)
          wrist.lerp(
            spot
              .sub(finger)
              .add(V(0, 0.052 * (1 - touch), -0.026 * (1 - touch))),
            tap,
          )
          turnHand.copy(pen)
        }
        if (radio) {
          // Headset and fingertips share the same moving head transform.
          const ear = V(0.136, -0.06, 0.022)
            .applyQuaternion(head.root.quaternion)
            .add(head.root.position)
          const handRotation = new T.Quaternion().setFromEuler(
            new T.Euler(2.77, -1.45, 0.05, 'XYZ'),
          )
          wrist.lerp(ear.add(V(0.014, 0.002 * move, 0.014)), radio)
          turnHand.copy(head.root.quaternion).multiply(handRotation)
          pole.lerp(V(1, -0.65, 0.24), radio)
        }
        if (show) {
          wrist.lerp(brace.p, show)
          turnHand.copy(brace.q)
        }
        const hand = right(wrist, pole, 0.37 - 0.29 * pulse, pulse, false)
        hand.g.quaternion.slerp(brace.q, 1 - free)
        hand.g.quaternion.slerp(turnHand, Math.max(tap, radio, show))
        hand.curl(
          lerp(lerp(0.57, 0.11, free * (1 - show)), 0.16, radio) + tap * 0.095,
          tap,
        )
      } else {
        const leftWrist = V(
          -0.229 - 0.026 * pulse,
          -0.11 + 0.437 * pulse + 0.059 * Math.abs(swing),
          0.078 + 0.318 * pulse + 0.184 * swing,
        )
        const pole = V(-0.74, -0.86, -0.54)
        const hip = approach(
          'hip',
          !walk && !cuff && !carry && (other || grave) ? 1 : 0,
          3.9,
        )
        const rightWrist = V(
          0.237 - 0.031 * hip,
          -0.113 + 0.13 * hip + 0.055 * Math.abs(swing),
          0.076 - 0.17 * swing,
        )
        // The rig names hands from camera left to right, the recording
        // names them from the performer's point of view.
        const gesturing = (0.21 + 0.54 * speech) * pause
        leftWrist.lerp(recorded.right, gesturing)
        rightWrist.lerp(recorded.left, gesturing * (1 - carry))
        const rightPole = V(1, -0.55, -0.86)
        let gloveRotation = null
        if (cuff) {
          // A tug at the cuff or the chest patch, depending on the line.
          const jacket = chapter === 5
          if (!jacket) leftWrist.lerp(V(0.024, 0.139, 0.267), cuff)
          rightWrist.lerp(
            jacket
              ? V(0.161, 0.211 + 0.013 * Math.sin(t * 8), 0.174)
              : V(0.136, 0.222 + 0.013 * Math.sin(11 * t), 0.306),
            cuff,
          )
        }
        if (inspect) {
          const theta = 0.47 + 0.68 * Math.sin((t - block.inspect[0]) * 1.34)
          const local = V(
            block.cart[0] + 0.035 + 0.392 * Math.cos(theta),
            1.31 + 0.392 * Math.sin(theta),
            block.cart[1] - 0.087,
          )
          const resting = trunk.worldToLocal(local)
          leftWrist.lerp(resting, inspect)
          pole.lerp(V(-1, -1, 0.06), inspect)
        }
        if (block.grip) {
          const { boots } = props
          const { cart } = block
          // Carry at the outside leg. The strap swings under gravity on
          // the approach, then comes to rest on the work surface.
          const down = smooth(t, block.grip[1] - 0.92, block.grip[1])
          const carryPoint = V(
            0.374 - 0.097 * lift,
            -0.121 + 0.427 * lift,
            0.064 - 0.047 * swing + 0.349 * smooth(lift, 0.57, 1),
          )
          const world = trunk.localToWorld(carryPoint)
          const rest = V(cart[0] + 0.11, 1.258, cart[1] - 0.07)
          world.lerp(rest, down)
          boots.position.copy(world)
          boots.rotation.set(
            -0.137 * swing * (1 - lift),
            lerp(body.rotation.y + 0.13, -0.47, down),
            0.067 * move * (1 - lift),
            'YXZ',
          )
          if (carry) {
            // Follow the actual handle, including its swing during the walk.
            // Both anchors are solved in the chest frame before the arm IK.
            const chest = trunk.getWorldQuaternion(new T.Quaternion()).invert()
            const localHandle = chest.multiply(boots.quaternion)
            gloveRotation = localHandle
              .clone()
              .multiply(
                new T.Quaternion().setFromEuler(
                  new T.Euler(0.31, pi, 0, 'YXZ'),
                ),
              )
            const gripCenter = V(0, -0.089, 0.031)
              .applyQuaternion(gloveRotation)
              .add(V(0, 0.008, 0).applyQuaternion(localHandle))
            rightWrist.lerp(
              trunk
                .worldToLocal(world)
                .sub(gripCenter)
                .add(
                  V(
                    0.082 * (1 - carry),
                    0.34 * (1 - carry),
                    -0.15 * (1 - carry),
                  ),
                ),
              carry,
            )
            rightPole.lerp(V(1, -1, -0.21), carry)
          }
        }
        const lhand = left(leftWrist, pole, 0.32 - 0.25 * pulse, pulse, false)
        const rhand = right(
          rightWrist,
          rightPole,
          0.34 - 0.215 * hip,
          1 - hip,
          false,
        )
        if (inspect) {
          const theta = 0.47 + 0.68 * Math.sin((t - block.inspect[0]) * 1.34)
          const worldQ = new T.Quaternion().setFromEuler(
            new T.Euler(-Math.PI / 2, Math.PI / 2, Math.PI + theta, 'ZXY'),
          )
          const localQ = trunk
            .getWorldQuaternion(new T.Quaternion())
            .invert()
            .multiply(worldQ)
          lhand.g.quaternion.slerp(localQ, inspect)
          lhand.curl(0.025)
        }
        if (cuff) {
          if (chapter !== 5)
            lhand.g.quaternion.slerp(
              new T.Quaternion().setFromEuler(
                new T.Euler(-0.4, 1.48, 1.69, 'ZXY'),
              ),
              cuff,
            )
          rhand.g.quaternion.slerp(
            new T.Quaternion().setFromEuler(
              new T.Euler(
                0.19,
                chapter === 5 ? 3.03 : -1.57,
                chapter === 5 ? -2.36 : -1.05,
                'ZXY',
              ),
            ),
            cuff,
          )
          rhand.curl(chapter === 5 ? 0.095 : 0.41 + 0.12 * Math.sin(t * 11))
        }
        if (gloveRotation) {
          rhand.g.quaternion.slerp(gloveRotation, carry)
          rhand.curl(0.19 + 0.77 * carry)
          if (carry === 1)
            props.boots.position.copy(rhand.g.localToWorld(V(0, -0.087, 0.032)))
        }
      }
      for (const fit of sleeve.fit) fit()
      const fabricMotion = tunic.morphTargetInfluences
      fabricMotion[0] = 0.5 + breathe * 112
      fabricMotion[1] = sleeve.pull[0]
      fabricMotion[2] = sleeve.pull[1]
      head.root.localToWorld(eyes.set(0, 0.017, driver ? 0.095 : 0.086))
    },
  }
}
