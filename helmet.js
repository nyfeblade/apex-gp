import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { V, paint, mesh, mix, clamp, PI } from './base.js'
import { colors, swatch, short } from './livery.js'

// Cross-sections in mm, measured in the same car space as the cockpit:
// height, half breadth, leading and trailing edges, lower jaw pinch.
const sections = [
  [593, 92, -120, 182, 0.19],
  [600, 111, -151, 208, 0.18],
  [608, 122, -161, 219, 0.18],
  [621, 129, -164, 224, 0.16],
  [657, 138, -158, 235, 0.13],
  [687, 144, -145, 240, 0.08],
  [703, 146, -138, 241, 0.045],
  [731, 149, -131, 242, 0.026],
  [765, 150, -130, 241, 0],
  [792, 149, -128, 238, 0],
  [811, 146, -121, 234, 0],
  [833, 140, -109, 225, 0],
  [853, 128, -92, 210, 0],
  [871, 110, -70, 192, 0],
  [888, 84, -40, 159, 0],
  [898, 57, -6, 125, 0],
  [904, 32, 23, 94, 0],
  [906, 0, 58, 58, 0],
]
const origin = V(0, 0.75, 0.05)
const local = (x, y, z) => V(x, y, z).multiplyScalar(0.001).sub(origin)
function skin(width, height, point) {
  const pos = [],
    uv = [],
    indices = []
  for (let j = 0; j <= height; j++)
    for (let i = 0; i <= width; i++) {
      const u = i / width,
        v = j / height
      const [p, y] = point(u, v, j)
      pos.push(p.x, p.y, p.z)
      uv.push(1 - u, y ?? v)
      if (i < width && j < height) {
        const a = j * (width + 1) + i,
          b = a + width + 1
        indices.push(a, b, a + 1, b, b + 1, a + 1)
      }
    }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}
function shell(segments) {
  return skin(segments, sections.length - 1, (u, v, j) => {
    const [y, w, f, b, pinch] = sections[j],
      a = (2 * u - 1) * PI,
      front = Math.cos(a)
    return [
      local(
        Math.sin(a) * w * (1 - pinch * Math.max(0, front)),
        y,
        (f + b - (b - f) * front) / 2,
      ),
      (y - 593) / 313,
    ]
  })
}
// A narrow aperture under a brow strip, wrapping into the recessed pivots.
function shield(u, v) {
  const a = (2 * u - 1) * 1.49,
    side = Math.abs(2 * u - 1)
  const low = 711 + 17 * side ** 2 + 18 * side ** 8
  const high = 815 - 10 * side ** 2 - 24 * side ** 8
  const bulge = 5 * Math.sin(v * PI)
  return local(
    (154 + bulge * 0.62 - v * 2) * Math.sin(a),
    low + v * (high - low),
    51 - (195 + bulge - 13 * v) * Math.cos(a),
  )
}
const shieldMesh = skin(64, 10, (u, v) => [shield(u, v)])
const lens = () =>
  paint(1024, 256, (c, w, h) => {
    const grad = c.createLinearGradient(0, 0, 0, h)
    for (const [p, col] of [
      [0, '#040608'],
      [0.24, '#141223'],
      [0.29, '#233348'],
      [0.39, '#52637f'],
      [0.49, '#efc278'],
      [0.53, '#ffea92'],
      [0.565, '#ad5724'],
      [0.59, '#20191e'],
      [0.65, '#64351c'],
      [0.85, '#2b1920'],
      [1, '#080c12'],
    ])
      grad.addColorStop(p, col)
    c.fillStyle = grad
    c.fillRect(0, 0, w, h)
    const edges = c.createLinearGradient(0, 0, w, 0)
    for (const [p, col] of [
      [0, '#05060b'],
      [0.17, '#190421af'],
      [0.41, '#33001800'],
      [0.64, '#30000a08'],
      [0.86, '#0909279c'],
      [1, '#05060b'],
    ])
      edges.addColorStop(p, col)
    c.fillStyle = edges
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#080b12'
    c.fillRect(0, 0, w, 71)
    c.fillRect(0, 242, w, 14)
    // Thin laminated tear-off edges. The curved shield itself reflects
    // the same track probe as the paint instead of baking a sky photograph.
    for (const y of [76, 229, 235]) {
      c.fillStyle = y === 76 ? '#98a9b973' : '#dabfc949'
      c.fillRect(10, y, 1004, 1.8)
    }
    for (const x of [115, 909]) {
      c.beginPath()
      c.ellipse(x, 163, 69, 25, 0, 0, 2 * PI)
      c.strokeStyle = '#cbc9cf45'
      c.lineWidth = 1.3
      c.stroke()
    }
    c.fillStyle = '#f3f5fa'
    c.fillRect(225, 64, 574, 2)
    c.textAlign = 'center'
    c.font = 'italic 900 49px Arial'
    c.fillText('A P E X   G P', w / 2, 51)
    for (const i of [-1, 1]) {
      c.fillStyle = '#d2dfef'
      c.fillRect(w / 2 + i * 207 - 39, 31, 78, 5)
      c.fillStyle = '#bc2530'
      c.fillRect(w / 2 + i * 207 - 39, 39, 78, 4)
    }
  })
function graphic(t, num, hero) {
  const w = hero ? 1536 : 384
  return paint(w, w / 2, (c) => {
    c.scale(w / 1536, w / 1536)
    const accent = [
        '#fff4e7',
        '#ffbe24',
        '#dafa21',
        '#3affdd',
        '#50caff',
        '#d8ff41',
      ][t],
      dark = '#0c101b',
      base = swatch[t],
      white = '#fafaf8'
    c.fillStyle = base
    c.fillRect(0, 0, 1536, 768)
    function decal(col, ...a) {
      c.fillStyle = col
      c.beginPath()
      for (let i = 0; i < a.length; i += 2) c.lineTo(a[i], a[i + 1])
      c.closePath()
      c.fill()
    }
    c.translate(768, 0)
    for (let s of [-1, 1]) {
      c.save()
      c.scale(s, 1)
      decal(dark, 0, 0, 258, 0, 371, 155, 768, 43, 768, 132, 515, 266, 0, 227)
      decal(colors[t], 37, 0, 164, 0, 275, 153, 390, 185, 140, 234)
      decal(accent, 50, 0, 74, 0, 173, 194, 137, 202)
      decal(white, 125, 0, 137, 0, 261, 174, 691, 60, 305, 224)
      decal(colors[t], 0, 158, 301, 209, 768, 74, 768, 275, 0, 234)
      decal(white, 0, 192, 356, 245, 768, 150, 768, 190, 380, 299, 0, 244)
      decal(dark, 0, 220, 366, 273, 768, 171, 768, 357, 0, 424)
      decal(accent, 314, 402, 768, 228, 768, 248, 355, 425)
      decal(white, 0, 450, 345, 401, 768, 256, 768, 435, 301, 481, 0, 498)
      decal(base, 0, 448, 362, 408, 768, 285, 768, 379, 277, 478, 0, 507)
      decal(dark, 0, 475, 423, 434, 768, 569, 768, 716, 0, 715)
      decal(accent, 0, 493, 271, 463, 700, 665, 591, 644, 232, 501)
      decal(colors[t], 0, 519, 250, 493, 534, 655, 0, 687)
      decal(white, 0, 642, 291, 617, 561, 667, 768, 625, 768, 723, 0, 723)
      decal(dark, 0, 670, 343, 652, 768, 684, 768, 770, 0, 770)
      c.fillStyle = accent
      c.fillRect(0, 688, 768, 7)
      c.fillStyle = '#2d3039'
      c.fillRect(0, 727, 768, 5)

      c.restore()
      c.save()
      c.translate(s * 505, 335)
      c.rotate(-s * 0.29)
      c.textAlign = 'center'
      c.font = 'italic 1000 127px Arial'
      c.lineJoin = 'round'
      c.lineWidth = 14
      c.strokeStyle = dark
      c.strokeText(num, 0, 42, 165)
      c.fillStyle = white
      c.fillText(num, 0, 42, 165)
      c.restore()
      c.save()
      c.translate(s * 339, 546)
      c.rotate(0.215 * s)
      c.textAlign = 'center'
      c.fillStyle = dark
      c.beginPath()
      c.roundRect(-99, -27, 198, 55, 10)
      c.fill()
      c.fillStyle = white
      c.font = 'italic bold 31px Arial'
      c.fillText(short[t] + '  /  ' + num, 0, 11, 164)
      c.restore()
    }
    c.fillStyle = dark
    c.beginPath()
    c.roundRect(-78, 520, 156, 76, 16)
    c.fill()
    c.fillStyle = '#c0bed0'
    c.fillRect(-60, 525, 120, 3)
    c.fillStyle = '#303139'
    for (let j = 0; j < 3; j++) c.fillRect(-60, 541 + j * 17, 120, 6)
  })
}
function fittings() {
  const pieces = []
  function part(g, p, color, rot = [0, 0, 0]) {
    const geo = g.index ? g.toNonIndexed() : g
    geo.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...rot)))
    geo.translate(p.x, p.y, p.z)
    const col = new T.Color(color),
      cs = new Float32Array(geo.attributes.position.count * 3)
    for (let i = 0; i < cs.length; i += 3) col.toArray(cs, i)
    geo.setAttribute('color', new T.BufferAttribute(cs, 3))
    pieces.push(geo)
  }
  const black = '#070911',
    silver = '#a8acb7'
  const edge = (points, r, col) =>
    part(
      new T.TubeGeometry(
        new T.CatmullRomCurve3(points),
        points.length * 2,
        r,
        6,
        false,
      ),
      V(),
      col,
    )
  // Form the lower gasket on the same pinched jaw stations as the shell.
  const ledge = (radius, height, front, back, amount) =>
    Array.from({ length: 57 }, (_, i) => {
      const a = (i * PI) / 28
      return local(
        radius * Math.sin(a) * (1 - amount * Math.max(0, Math.cos(a))),
        height,
        (front + back - (back - front) * Math.cos(a)) / 2,
      )
    })
  edge(ledge(113, 601, -153, 210, 0.18), 0.0048, black)
  edge(ledge(104, 596, -144, 199, 0.18), 0.0031, '#40424a')
  // Corrugated, inset chin intake. Follow the compound curve of the jaw.
  for (let j = 0; j < 4; j++) {
    const row = Array.from({ length: 12 }, (_, i) => {
      const x = (i / 11 - 0.5) * 54
      return local(x, 665 - j * 5.5, -155.7 - j * 1.4 + 0.0075 * x * x)
    })
    edge(row, 0.0018, '#0b0c10')
    edge(
      row.map((p) => p.clone().add(V(0, 0.0017, 0))),
      0.00066,
      '#848895',
    )
  }
  for (const row of [0, 1]) {
    const border = Array.from({ length: 49 }, (_, i) => shield(i / 48, row))
    edge(border, row ? 0.0038 : 0.003, black)
  }
  for (const s of [-1, 1]) {
    const pin = (p, r, d, col, a) =>
      part(new T.CylinderGeometry(r, r, d, 24), p, col, [0, a, (-s * PI) / 2])
    pin(local(s * 151, 762, 34), 0.022, 0.012, black, 0)
    pin(local(s * 158, 762, 34), 0.016, 0.003, silver, 0)
    pin(local(s * 160, 762, 34), 0.012, 0.003, '#272933', 0)
    pin(local(s * 162, 762, 34), 0.007, 0.002, '#a19677', 0)
    pin(local(s * 163, 762, 34), 0.0035, 0.002, black, 0)
    for (const u of [0.5 + s * 0.265, 0.5 + s * 0.345]) {
      const a = (s * PI) / 2 - (u * 2 - 1) * 1.49,
        p = shield(u, 0.37)
      pin(p, 0.006, 0.008, black, a)
      pin(p, 0.0032, 0.011, silver, a)
    }
    // Chin strap anchor and head-restraint tether eye behind the shield pivot.
    pin(local(s * 137, 682, 117), 0.012, 0.011, black, 0)
    pin(local(s * 143, 682, 117), 0.009, 0.004, silver, 0)
    pin(local(s * 146, 682, 117), 0.005, 0.003, '#3c3e42', 0)
    edge(
      [
        local(s * 145, 682, 118),
        local(s * 139, 681, 139),
        local(s * 124, 677, 161),
        local(s * 100, 669, 188),
      ],
      0.0032,
      black,
    )
    // Moulded air scoops with black mouths at the brow.
    const duct = new T.SphereGeometry(1, 16, 10).scale(0.016, 0.007, 0.03)
    part(duct, local(s * 65, 849, -69), '#30343c', [-0.82, -s * 0.34, 0])
    part(
      new T.SphereGeometry(1, 16, 8).scale(0.011, 0.005, 0.003),
      local(s * 72, 833, -88),
      black,
      [-0.45, -s * 0.25, 0],
    )
    for (let j = 0; j < 3; j++) {
      part(
        new T.BoxGeometry(0.044, 0.0035, 0.004),
        local(s * 73, 657 + j * 10, -121 + j * 2),
        black,
        [-0.26, -s * 0.72, s * 0.12],
      )
    }
  }
  part(new T.BoxGeometry(0.034, 0.011, 0.008), local(0, 710, -145), black)
  part(new T.BoxGeometry(0.018, 0.004, 0.003), local(0, 712, -150), silver)
  return mergeGeometries(pieces)
}
let shared
export function racingHelmet(parent, hero) {
  if (!shared) {
    shared = {
      high: shell(88),
      seal: new T.SphereGeometry(1, 26, 12).scale(0.106, 0.064, 0.12),
      padding: new T.MeshStandardMaterial({ color: 0x181922, roughness: 0.88 }),
      low: shell(24),
      fittings: fittings(),
      hardware: new T.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.35,
        metalness: 0.44,
      }),
      visor: new T.MeshPhysicalMaterial({
        map: lens(),
        roughness: 0.115,
        metalness: 0.54,
        iridescence: 0.26,
        iridescenceIOR: 1.37,
        iridescenceThicknessRange: [180, 355],
        clearcoat: 1,
        clearcoatRoughness: 0.09,
        envMapIntensity: 1.12,
      }),
    }
  }
  const group = new T.Group()
  group.position.copy(origin)
  group.name = 'Driver helmet'
  parent.add(group)
  const finish = new T.MeshPhysicalMaterial({
    roughness: 0.25,
    metalness: 0.16,
    clearcoat: 0.88,
    clearcoatRoughness: 0.15,
    envMapIntensity: 0.77,
  })
  const head = mesh(group, shared.high, finish)
  const glass = mesh(group, shieldMesh, shared.visor)
  const rig = mesh(group, shared.fittings, shared.hardware)
  head.castShadow = head.receiveShadow = glass.receiveShadow = true
  // Dark, padded neck seal closes the underside when seen from a low camera.
  const seal = mesh(group, shared.seal, shared.padding, V(0, -0.177, 0))
  seal.receiveShadow = true
  rig.receiveShadow = true
  let last = -1,
    age = 0
  group.pose = (team, num, p, dt, distance) => {
    if (last !== team) {
      last = team
      finish.map?.dispose()
      finish.map = graphic(team, num, hero)
    }
    head.geometry = distance > 19 ? shared.low : shared.high
    seal.visible = rig.visible = distance < 16
    age = p ? age + dt : 0
    const corner = clamp((p?.frontAngle || 0) * 2.7, -0.26, 0.26)
    const idle =
      p && p.v < 1 && !p.retired ? 0.048 * Math.sin(age * 1.87 + num) : 0
    const settle = p ? Math.min(0.9, dt * 10) : 1
    const r = group.rotation
    r.y = mix(r.y, -corner + idle, settle * 2)
    r.x = mix(
      r.x,
      clamp((p?.a || 0) * 0.0019, -0.069, 0.023) - (p?.retired ? 0.085 : 0),
      settle,
    )
    r.z = mix(r.z, clamp((p?.lateral || 0) * 0.0016, -0.075, 0.075), settle)
  }
  return group
}
