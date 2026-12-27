import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { V, paint } from './base.js'

const pi = Math.PI
const red = 0xbd1529,
  dark = 0x151922,
  black = 0x080c11,
  silver = 0xafbbc5
const ivory = 0xcabfa4,
  brass = 0x99704c,
  crimson = 0x8c2229
const up = V(0, 1, 0)
const plastic = () =>
  new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.74 })

// Work in millimetres for the little hardware and stitching. Bake each
// rigid prop down to one mesh per finish and animate only the outer group.
function assembly() {
  const root = new T.Group()
  const matte = plastic()
  const metal = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.71,
    roughness: 0.32,
  })
  const coat = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.24,
    roughness: 0.34,
  })
  function add(g, color, m = matte, at = V()) {
    const obj = new T.Mesh(g, m)
    obj.userData.tint = color
    obj.position.copy(at)
    root.add(obj)
    return obj
  }
  const box = (x, y, z, w, h, d, r, c, m) =>
    add(
      r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d),
      c,
      m,
      V(x, y, z),
    )
  const bar = (a, b, r, c, m = metal, n = 12) => {
    const dir = b.clone().sub(a)
    const obj = add(
      new T.CylinderGeometry(r, r, dir.length(), n),
      c,
      m,
      a.clone().lerp(b, 0.5),
    )
    obj.quaternion.setFromUnitVectors(up, dir.normalize())
    return obj
  }
  const cord = (points, r, c, m = matte, n = points.length * 2) =>
    add(
      new T.TubeGeometry(new T.CatmullRomCurve3(points), n, r, 5, false),
      c,
      m,
    )
  function finish(scene, name, offset = 0) {
    root.updateMatrixWorld(true)
    const grouped = new Map()
    root.traverse((o) => {
      if (!o.isMesh) return
      const g = o.geometry,
        m = o.material
      g.applyMatrix4(o.matrixWorld)
      g.scale(0.001, 0.001, 0.001)
      g.translate(0, offset, 0)
      const count = g.attributes.position.count
      if (!g.index) g.setIndex(Array.from({ length: count }, (_, i) => i))
      const color = new T.Color(o.userData.tint)
      const attr = new T.BufferAttribute(new Float32Array(count * 3), 3)
      for (let i = 0; i < count; i++) attr.setXYZ(i, color.r, color.g, color.b)
      g.setAttribute('color', attr)
      if (!grouped.has(m)) grouped.set(m, [])
      grouped.get(m).push(g)
    })
    const prop = new T.Group()
    prop.name = name
    for (const [material, parts] of grouped) {
      const mesh = new T.Mesh(mergeGeometries(parts), material)
      mesh.castShadow = mesh.receiveShadow = true
      prop.add(mesh)
    }
    scene.add(prop)
    return prop
  }
  return { root, matte, metal, coat, box, add, bar, cord, finish }
}

function toolCart(scene) {
  const { matte, metal, coat, box, add, bar, finish } = assembly()
  // Swivelling forks, brake tabs, polyurethane treads and recessed hubs.
  for (const x of [-464, 464])
    for (const z of [-193, 193]) {
      const s = Math.sign(z)
      box(x, 139, z, 125, 10, 98, 3, black)
      bar(V(x, 111, z), V(x, 137, z), 34, silver)
      const axle = (dx, width, r, c, m) =>
        bar(
          V(x + dx - width / 2, 58, z),
          V(x + dx + width / 2, 58, z),
          r,
          c,
          m,
          24,
        )
      axle(0, 52, 58, 0x21232a, matte)
      axle(0, 54, 44, black, matte)
      axle(0, 56, 32, 0x555c67, metal)
      for (const k of [-1, 1]) {
        box(x + 33 * k, 83, z, 8, 70, 45, 3, 0x7c8690, metal)
        axle(39 * k, 11, 12, silver, metal)
      }
      box(x, 112, z, 78, 6, 46, 1, silver, metal)
      box(x, 96, z + 53 * s, 52, 7, 47, 1, red, coat).rotation.x = 0.37 * s
    }
  box(0, 169, 0, 1087, 50, 504, 10, dark, metal)
  box(0, 509, 0, 1090, 666, 491, 13, dark, metal)
  box(0, 852, 0, 1098, 92, 498, 10, 0x1c2029, coat)
  for (const s of [-1, 1]) {
    for (const k of [-1, 1]) {
      box(528 * s, 532, 231 * k, 45, 726, 56, 10, 0x272d39, matte)
      box(527 * s, 534, 260 * k, 18, 688, 2, 0, 0x6a7583, metal)
      for (const y of [195, 865])
        bar(V(528 * s, y, 259 * k), V(528 * s, y, 265 * k), 5, silver, metal, 6)
    }
    box(547 * s, 540, 0, 12, 605, 406, 6, red, coat)
    box(554 * s, 591, 0, 5, 408, 373, 1, 0x151b25, coat)
    for (let j = 0; j < 9; j++)
      box(554 * s, 259 + j * 12, 0, 4, 6, 312, 1, black)
    for (const z of [-167, 167]) {
      box(548 * s, 852, z, 27, 33, 32, 4, black)
      bar(V(548 * s, 852, z), V(560 * s, 852, z), 8, silver)
    }
    bar(V(560 * s, 852, -167), V(560 * s, 852, 167), 9, silver)
    bar(V(560 * s, 852, -130), V(560 * s, 852, 130), 10, 0x2c3037, matte)
  }
  const side = plastic()
  side.map = paint(512, 512, (c) => {
    c.fillStyle = '#151b25'
    c.fillRect(0, 0, 512, 512)
    c.fillStyle = '#c6172a'
    for (let i = 0; i < 3; i++) {
      c.beginPath()
      c.moveTo(159 + i * 56, 169)
      c.lineTo(203 + i * 56, 169)
      c.lineTo(238 + i * 56, 64)
      c.lineTo(194 + i * 56, 64)
      c.fill()
    }
    c.textAlign = 'center'
    c.fillStyle = '#fff'
    c.font = '109px barlow'
    c.fillText('VELOCE', 256, 280, 446)
    c.font = '35px tall'
    c.fillStyle = '#b0bfcc'
    c.fillText('RACING    /    DIVISION', 256, 329)
    c.fillStyle = '#a59c6c'
    c.fillRect(42, 365, 428, 4)
    c.fillStyle = '#fff'
    c.font = '51px barlow'
    c.fillText('27  /  92', 256, 440)
  })
  for (const s of [-1, 1])
    add(
      new T.PlaneGeometry(348, 348),
      0xffffff,
      side,
      V(557 * s, 592, 0),
    ).rotation.y = (s * pi) / 2
  let y = 195
  for (const [i, h] of [157, 114, 87, 78, 73, 73].entries()) {
    const mid = y + h / 2
    box(0, mid, 254, 981, h - 4, 21, 4, i < 2 ? 0x95202c : red, coat)
    box(0, y + h - 25, 266, 932, 33, 6, 2, 0x4c1019)
    box(0, y + h - 19, 271, 931, 13, 14, 2, 0x191e27, metal)
    box(0, y + h - 12, 272, 913, 4, 15, 1, silver, metal)
    box(-403, mid - 13, 266, 93, 17, 3, 0, 0x262d36)
    box(-437, mid - 13, 268, 13, 12, 2, 0, i < 2 ? 0xe4ad49 : 0xd3deea)
    for (let j = 0; j <= i; j++)
      box(-420 + j * 9, mid - 13, 268, 4, 8, 2, 0, silver, metal)
    y += h + 4
  }
  const lcd = new T.MeshBasicMaterial({ vertexColors: true })
  lcd.map = paint(1536, 96, (c) => {
    c.fillStyle = '#080f19'
    c.fillRect(0, 0, 1536, 96)
    c.fillStyle = '#df1c30'
    c.fillRect(0, 0, 312, 96)
    c.fillStyle = 'white'
    c.font = '68px barlow'
    c.fillText('VELOCE', 21, 73, 262)
    c.fillStyle = '#94a6b7'
    c.font = '34px tall'
    c.fillText('SYSTEMS   /   27', 357, 60)
    c.lineWidth = 3.5
    c.strokeStyle = '#59cfc5'
    c.beginPath()
    for (let i = 0; i < 96; i++) {
      const y =
        50 +
        Math.sin(i * 0.41) * 7 -
        (i % 21 === 4 ? 25 : i % 21 === 5 ? -10 : 0)
      c.lineTo(593 + i * 4, y)
    }
    c.stroke()
    c.fillStyle = '#afe7d8'
    c.fillText('POWER', 1042, 60)
    for (let i = 0; i < 14; i++) {
      c.fillStyle = i === 13 ? '#526170' : i > 10 ? '#f7db96' : '#63e2cb'
      c.fillRect(1152 + i * 16, 35, 11, 28)
    }
    c.font = '44px tall'
    c.fillStyle = '#fff'
    c.fillText('24 V', 1408, 65)
  })
  box(0, 853, 253, 1001, 80, 19, 5, black)
  add(new T.PlaneGeometry(943, 59), 0xffffff, lcd, V(0, 853, 263))
  for (const x of [-485, 485])
    bar(V(x, 853, 262), V(x, 853, 266), 6, silver, metal, 6)
  // Raised edge outside the landing area. The central work surface is
  // exactly 940 mm above the ground, including its non-slip rubber mat.
  box(0, 909, 0, 1138, 29, 560, 9, 0x4c5663, metal)
  box(0, 928, 0, 1140, 19, 557, 7, dark, coat)
  box(0, 936.7, 0, 1090, 6, 523, 2, 0x30333a)
  // A debossed rubber insert with a worn edge and an embossed alignment
  // scale. The edge sits flush with the cart's steel return.
  const pad = plastic()
  pad.map = paint(1024, 512, (c) => {
    c.fillStyle = '#282d33'
    c.fillRect(0, 0, 1024, 512)
    for (let y = 0; y < 512; y += 8)
      for (let x = y % 16 === 0 ? 0 : 4; x < 1024; x += 8) {
        c.fillStyle = '#1b2027'
        c.fillRect(x, y, 5, 4)
        c.fillStyle = '#3f4144'
        c.fillRect(x, y, 5, 1.4)
        c.fillStyle = '#33353a'
        c.fillRect(x, y + 1, 5, 2)
      }
    let seed = 615
    const random = () =>
      ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
    for (let j = 0; j < 312; j++) {
      const x = random() * 1024,
        y = random() * 512
      c.strokeStyle = j % 3 ? '#171d2437' : '#e9ceb720'
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + 80 * (random() - 0.5), y + 13 * (random() - 0.5))
      c.stroke()
    }
    c.strokeStyle = '#131820'
    c.lineWidth = 6
    c.strokeRect(5, 4, 1014, 504)
    c.fillStyle = '#aea687'
    c.font = '10px tall'
    c.textAlign = 'center'
    for (let j = 0; j <= 100; j++) {
      const x = 42 + 9.4 * j
      c.fillRect(x, 488, 1.1, j % 10 ? (j % 5 ? 6 : 10) : 14)
      if (!(j % 10)) c.fillText(j * 10, x, 484)
    }
    c.fillStyle = '#1a1b20'
    c.fillRect(18, 43, 267, 116)
  })
  add(new T.PlaneGeometry(1089, 522), 0xffffff, pad, V(0, 940, 0)).rotation.x =
    -pi / 2
  // A thumb ratchet and its reversing lever in the magnetic tray.
  box(-389, 944, 38, 256, 8, 106, 4, 0x161a1f)
  bar(V(-489, 948, 38), V(-489, 963, 38), 19, silver)
  bar(V(-489, 963, 38), V(-489, 965, 38), 14, 0x30323a)
  bar(V(-489, 965, 38), V(-489, 970, 38), 6, silver)
  box(-468, 964, 38, 16, 4, 9, 2, 0x15191e)
  box(-383, 955, 38, 192, 10, 17, 4, 0x929fa9, metal)
  bar(V(-407, 956, 38), V(-287, 956, 38), 11, dark, matte)
  for (let i = 0; i < 3; i++) {
    const x = -394 + i * 42
    bar(V(x, 956, 38), V(x + 5, 956, 38), 11.3, red, coat)
  }

  for (const s of [-1, 1]) {
    box(555 * s, 945, 0, 17, 23, 538, 5, black)
    box(0, 944, 270 * s, 1123, 16, 13, 3, black)
  }
  box(-391, 947, -137, 250, 13, 84, 4, dark, metal)
  for (let i = 0; i < 7; i++) {
    const x = -489 + i * 32,
      r = 9 + i * 0.88
    bar(V(x, 953, -132), V(x, 978 + i * 2, -132), r, silver)
    bar(
      V(x, 978 + i * 2, -132),
      V(x, 979 + i * 2, -132),
      r - 2,
      black,
      matte,
      6,
    )
    bar(V(x, 957, -132), V(x, 961, -132), r + 0.1, i < 4 ? red : 0x245e95, coat)
  }
  return finish(scene, 'Veloce • tool chest')
}

// The upper is unwrapped around the ankle, with the seam at the heel.
// A pair shares the original pattern, but wear and repairs are asymmetric.
function leather(side) {
  let seed = 471 + side
  const rnd = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296
  const m = plastic()
  m.roughness = 0.69
  m.map = paint(1024, 512, (c) => {
    const panel = (pts, color, stitch = true) => {
      c.beginPath()
      for (const [x, y] of pts) c.lineTo(x, y)
      c.closePath()
      c.fillStyle = color
      c.fill()
      if (stitch) {
        c.strokeStyle = '#0c0e15'
        c.lineWidth = 7
        c.stroke()
        c.strokeStyle = '#b3a493'
        c.lineWidth = 1.6
        c.setLineDash([5, 4])
        c.stroke()
        c.setLineDash([])
      }
    }
    c.fillStyle = '#353640'
    c.fillRect(0, 0, 1024, 512)
    panel(
      [
        [0, 0],
        [1024, 0],
        [1024, 115],
        [0, 115],
      ],
      '#661d22',
      false,
    )
    panel(
      [
        [348, 0],
        [676, 0],
        [624, 375],
        [400, 375],
      ],
      '#22252a',
    )
    panel(
      [
        [376, 337],
        [648, 337],
        [735, 512],
        [284, 512],
      ],
      '#1f222b',
    )
    for (const k of [-1, 1]) {
      c.save()
      if (k < 0) {
        c.translate(1024, 0)
        c.scale(-1, 1)
      }
      panel(
        [
          [0, 130],
          [228, 159],
          [351, 245],
          [327, 317],
          [194, 245],
          [0, 223],
        ],
        '#a9262c',
      )
      panel(
        [
          [26, 173],
          [211, 192],
          [384, 316],
          [332, 396],
          [230, 312],
          [82, 267],
          [177, 255],
        ],
        '#cbbf9e',
      )
      panel(
        [
          [0, 275],
          [124, 344],
          [325, 429],
          [407, 512],
          [0, 512],
        ],
        '#211f23',
      )
      panel(
        [
          [357, 73],
          [402, 51],
          [451, 355],
          [410, 360],
          [364, 221],
        ],
        '#191d28',
      )
      panel(
        [
          [5, 20],
          [393, 20],
          [393, 124],
          [1, 124],
        ],
        '#481a24',
      )
      c.restore()
    }
    c.textAlign = 'center'
    for (const x of [223, 801]) {
      c.fillStyle = '#f5dbad'
      c.font = '113px barlow'
      c.fillText('27', x, 116)
      c.fillStyle = '#b29d75'
      c.font = '32px tall'
      c.fillText('KARTING', x, 162)
    }
    panel(
      [
        [415, 14],
        [609, 14],
        [609, 90],
        [415, 90],
      ],
      '#b9b291',
    )
    c.fillStyle = '#2a2626'
    c.font = '49px barlow'
    c.fillText('VEL', 512, 71)
    // The upper creases where the driver flexes the ankle. Each crease
    // has a dark trough and a sliver of polished hide at its edge.
    for (const k of [-1, 1])
      for (let i = 0; i < 13; i++) {
        const x = 512 + k * (95 + rnd() * 55),
          y = 161 + rnd() * 197,
          r = rnd() * 112
        for (const pass of [0, 1]) {
          c.strokeStyle = pass ? '#dfc7a31c' : '#15101751'
          c.lineWidth = pass ? 1.6 : 4.5
          c.beginPath()
          c.moveTo(x, y + 3 * pass)
          c.quadraticCurveTo(
            x + k * r * 0.5,
            y + 22 + 3 * pass,
            x + k * r,
            y + 10 + 3 * pass,
          )
          c.stroke()
        }
      }
    // The finish is rubbed through on the rolled toe and on the seam.
    for (let i = 0; i < 2100; i++) {
      const x = rnd() * 1024,
        y = 340 + 172 * rnd()
      c.fillStyle = rnd() < 0.55 ? '#cba67340' : '#11131859'
      c.fillRect(x, y, 1 + 7 * rnd(), rnd() * 1.8)
    }
    if (side === 1) {
      for (let i = 0; i < 1180; i++) {
        const r = rnd(),
          a = rnd() * pi * 2
        c.fillStyle =
          r > 0.84
            ? '#c6925a40'
            : r > 0.71
              ? '#593724b0'
              : rnd() > 0.5
                ? '#080608ce'
                : '#1e1919c7'
        c.beginPath()
        c.ellipse(
          886 + r * 146 * Math.cos(a),
          392 + r * 109 * Math.sin(a),
          5 + rnd() * 27,
          3 + rnd() * 8,
          a * 0.7,
          0,
          pi * 2,
        )
        c.fill()
      }
      for (let i = 0; i < 65; i++) {
        let x = 793 + 180 * rnd(),
          y = 339 + 100 * rnd()
        c.beginPath()
        c.moveTo(x, y)
        for (let j = 0; j < 5; j++)
          c.lineTo((x += 16 * rnd() - 8), (y += 6 * rnd()))
        c.strokeStyle = i % 4 ? '#0e0b0799' : '#bca08352'
        c.lineWidth = 1 + rnd()
        c.stroke()
      }
    }
    const data = c.getImageData(0, 0, 1024, 512),
      pixels = data.data
    for (let i = 0; i < pixels.length; i += 4) {
      const n = 34 * (rnd() - 0.5)
      for (let k = 0; k < 3; k++) pixels[i + k] += n
    }
    c.putImageData(data, 0, 0)
  })
  return m
}

// From a narrow rounded heel through the instep to the toe box. The last
// rings fold back into the padded opening, leaving the boot empty.
const rows = [
  [0, 129, -128, 44],
  [2, 136, -133, 47],
  [6, 140, -137, 49],
  [13, 141, -138, 50],
  [16, 140, -137, 49],
  [21, 139, -136, 49],
  [31, 137, -136, 49],
  [37, 133, -136, 48],
  [43, 124, -136, 48],
  [47, 110, -137, 48],
  [52, 74, -138, 49],
  [60, 49, -138, 48],
  [69, 30, -137, 47],
  [81, 12, -135, 46],
  [94, -1, -132, 45],
  [106, -11, -129, 44],
  [119, -17, -130, 44],
  [131, -20, -133, 45],
  [144, -21, -133, 46],
  [161, -21, -133, 46],
  [166, -23, -133, 45],
  [169, -27, -129, 42],
  [168, -32, -124, 37],
  [161, -36, -121, 33],
  [116, -39, -116, 31],
  [107, -79, -79, 0],
]
const pow = (a, n) => Math.sign(a) * Math.abs(a) ** n
function last(row, u, side) {
  const [h, f, b, w] = rows[row]
  const a = 2 * pi * (u - 0.5)
  const z = (f + b + (f - b) * pow(Math.cos(a), 0.82)) * 0.5
  const taper =
    1 -
    0.16 *
      Math.exp(-(((z + 41) / 43) ** 2)) *
      (1 - T.MathUtils.smoothstep(h, 41, 126))
  const flex = Math.exp(-(((h - 87) / 39) ** 2))
  const fold = 1.9 * flex * Math.sin(0.28 * h + 0.12 * z + side * a)
  const x =
    (w + fold) * pow(Math.sin(a), 0.86) * taper - side * Math.max(0, z) * 0.042
  const y =
    h +
    9 * T.MathUtils.smoothstep(z, 81, 142) +
    2 * T.MathUtils.smoothstep(-z, 102, 139) +
    T.MathUtils.smoothstep(h, 119, 169) *
      (5 * Math.cos(a) - 2 * Math.sin(a * side))
  return V(x, y, z)
}
function skin(part, start, end, side, color, material) {
  const p = [],
    uv = [],
    index = [],
    steps = 48
  for (let row = start; row <= end; row++)
    for (let j = 0; j <= steps; j++) {
      const u = j / steps
      p.push(...last(row, u, side).toArray())
      uv.push(u, rows[row][0] / 170)
      const k = p.length / 3 - 1
      if (row > start && j)
        index.push(k - steps - 2, k - steps - 1, k, k - steps - 2, k, k - 1)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  part.add(g, color, material)
}
function racingBoots(scene) {
  const pair = assembly()
  const { box, matte, metal, add, cord, bar } = pair
  const sides = [-1, 1]
  for (const side of sides) {
    const first = pair.root.children.length
    skin(pair, 0, 4, side, 0x242329, matte)
    skin(pair, 4, 21, side, 0xffffff, leather(side))
    skin(pair, 21, 25, side, 0x16161d, matte)
    // Cap the bottom in the same outline. It is visible when lifted.
    const bottom = new T.Shape(
      Array.from({ length: 48 }, (_, i) => {
        const p = last(0, i / 48, side)
        return new T.Vector2(p.x, p.z)
      }),
    )
    add(new T.ShapeGeometry(bottom), 0x191921).rotation.x = pi / 2
    for (let j = -5; j <= 5; j++) {
      const width = Math.abs(j) < 2 ? 52 : 62
      for (const k of sides)
        box(
          width * 0.25 * k,
          0.6,
          j * 19,
          width * 0.51,
          1.1,
          4,
          0,
          0x29282e,
        ).rotation.y = 0.32 * k
    }
    for (const [r, thick, tint] of [
      [3, 1.6, 0x986b47],
      [5, 1, 0x59504b],
      [20, 1.2, 0xb29275],
    ]) {
      const pts = Array.from({ length: 49 }, (_, i) => last(r, i / 48, side))
      cord(pts, thick, tint, matte, 48)
    }
    const eye = (row, k) =>
      last(row, 0.5 + k * 0.071, side).add(V(1.1 * k, 1.3, 1.6))
    const safety = (k) => last(17, 0.5 + 0.061 * k, side).add(V(k * 2, 3, 4))
    for (const k of sides) {
      const rim = []
      for (let i = 10; i <= 17; i++) {
        const a = eye(i, k)
        rim.push(eye(i, k * 1.4))
        if (i === 17) break
        const b = eye(i + 1, -k)
        const eyelet = add(
          new T.TorusGeometry(2.84, 0.82, 5, 12),
          brass,
          metal,
          a,
        )
        const normal = V(
          0.39 * k,
          i <= 10 ? 1 : i < 14 ? 0.7 : 0.17,
          i <= 10 ? 0.43 : 1,
        ).normalize()
        eyelet.quaternion.setFromUnitVectors(V(0, 0, 1), normal)
        cord(
          [
            a,
            a
              .clone()
              .lerp(b, 0.22)
              .add(V(0, 3, 5)),
            a
              .clone()
              .lerp(b, 0.5)
              .add(V(0, k > 0 ? 6 : 4, k > 0 ? 10 : 7)),
            a
              .clone()
              .lerp(b, 0.78)
              .add(V(0, 3, 6)),
            b,
          ],
          1.55,
          ivory,
          matte,
          7,
        )
      }
      cord(rim, 1.18, crimson)
      const knot = V(0, 140, -11)
      cord(
        [
          eye(17, k),
          knot,
          V(k * 19, 152 + 3 * k * side, -7),
          V(k * 32 + side * 4, 145 + 6 * k * side, -5),
          V(k * 15, 140, -4),
          knot,
        ],
        1.55,
        ivory,
        matte,
        16,
      )
      const tail = V(32 * k, 107 + side * k * 8, 4)
      cord([knot, V(k * 23, 130, -6), V(k * 28, 124, -3), tail], 1.42, ivory)
      bar(tail, V(28 * k, tail.y - 7, 6), 1.55, 0x6e513b, matte)
      cord([safety(k), V(15 * k, 153, -15), V(0, 178, -12)], 3.7, 0x272931)
    }
    const shoe = new T.Group()
    shoe.add(...pair.root.children.slice(first))
    shoe.rotation.y = side * 0.094
    shoe.position.set(side * 67, 0, side * 4)
    pair.root.add(shoe)
    // Webbing runs through both tongue loops and doubles back on itself.
    const start = V(side * 66, 173, -12 + side * 4)
    bar(
      start.clone().add(V(-11, 0, 0)),
      start.clone().add(V(11, 0, 0)),
      2.7,
      brass,
    )
    const slope = V(side * 52, 303, 0).sub(start)
    const rib = box(
      59 * side,
      238,
      start.z / 2,
      16,
      slope.length() + 7,
      4,
      1,
      0x302f32,
    )
    rib.quaternion.setFromUnitVectors(up, slope.normalize())
    for (const ss of sides)
      cord(
        [
          start.clone().add(V(ss * 6, 0, 2.4)),
          V(side * 59 + ss * 6, 238, start.z / 2 + 2.4),
          V(side * 52 + ss * 6, 304, 2.4),
        ],
        0.64,
        0x897258,
      )
    box(65 * side, 192, start.z + 1, 19, 11, 8, 2, 0x685442, metal)
  }
  // The top of this horizontal grip is the animation anchor.
  box(0, 310, 0, 122, 16, 19, 6, 0x252932)
  box(0, 310, 0, 94, 16, 20, 5, 0x343139)
  for (let i = -5; i <= 5; i++) box(i * 8, 310, 9.6, 1.3, 11, 1, 0, 0x1a1921)
  for (const k of sides) box(k * 51, 310, 0, 6, 16, 19, 2, crimson)
  return pair.finish(scene, 'Old karting boots', -0.318)
}

// The wheel centre is 370 mm above the mat. Its 363 mm crown rests on
// a pair of 26 mm rollers with axles 34 mm above the mat. The bearing
// blocks sit clear of Nico's inspection hand and the tyre shoulder.
function cradle(cart) {
  const { matte, metal, coat, box, bar, finish } = assembly()
  const center = Math.sqrt((363 + 26) ** 2 - (370 - 34) ** 2)
  for (const s of [-1, 1]) {
    const x = s * center
    box(x, 3, 0, 131, 6, 406, 3, black)
    box(x, 7, 0, 124, 2, 396, 1, 0x737b85, metal)
    // The roller's two rubber sleeves leave the axle visible in the centre.
    bar(V(x, 34, -188), V(x, 34, 188), 19, 0x888e95, metal, 20)
    for (const end of [-1, 1]) {
      bar(V(x, 34, end * 6), V(x, 34, end * 151), 26, 0x323841, matte, 24)
      bar(V(x, 34, end * 147), V(x, 34, end * 154), 26, 0xc6c9ca, metal, 24)
      const z = end * 180
      box(x, 28, z, 105, 39, 18, 5, 0x303742, coat)
      bar(V(x, 34, z - 10), V(x, 34, z + 10), 30, 0x303742, coat, 24)
      const pin = (a, b, r, c, m, n) =>
        bar(V(x, 34, z + a * end), V(x, 34, z + b * end), r, c, m, n)
      pin(10, 12, 22, black, matte, 22)
      pin(12, 14, 16, silver, metal, 22)
      pin(14, 19, 11, 0x646a72, metal, 6)
      pin(19, 20, 6, black, matte, 6)
      for (const k of [-1, 1]) {
        const u = x + k * 42
        bar(V(u, 47, z), V(u, 50, z), 5, silver, metal, 6)
        box(u, 29, z + 10 * end, 7, 19, 3, 1, k === s ? red : 0xa9b0b7, coat)
      }
    }
    box(x + 56 * s, 18, 0, 8, 16, 338, 3, 0x8d969b, metal)
    for (let k = 0; k < 4; k++)
      box(
        x + 56 * s,
        26,
        114 - k * 78,
        9,
        2,
        51,
        0,
        k % 2 ? 0xc74a38 : 0x151a20,
        matte,
      )
  }
  for (const s of [-1, 1]) {
    box(0, 5.5, s * 179, 263, 11, 31, 3, 0x363b42, metal)
    box(0, 12, s * 179, 160, 2, 22, 1, black)
    box(0, 13, s * 179, 94, 2, 6, 1, 0x991524, coat)
  }
  const rig = finish(cart, 'Inspection cradle')
  rig.position.set(0.035, 0.94, 0)
  return rig
}

// Each soft shadow stands in for the ambient occlusion lost at this
// scale in the stage shadow map, including when shadows are disabled.
function grounding(cart, boots) {
  const shade = paint(512, 256, (c) => {
    function contact(x, y, sx, sy, opacity) {
      c.save()
      c.translate(x, y)
      c.scale(sx, sy)
      const fade = c.createRadialGradient(0, 0, 0, 0, 0, 1)
      fade.addColorStop(0, 'rgba(3,5,9,' + opacity + ')')
      fade.addColorStop(1, 'rgba(3,5,9,0)')
      c.fillStyle = fade
      c.fillRect(-1, -1, 2, 2)
      c.restore()
    }
    contact(256, 128, 255, 127, 0.72)
    for (const x of [97, 415])
      for (const y of [62, 194]) contact(x, y, 36, 35, 1)
  })
  const mat = new T.MeshBasicMaterial({
    map: shade,
    transparent: true,
    depthWrite: false,
  })
  const ground = new T.Mesh(new T.PlaneGeometry(1.5, 0.75), mat)
  ground.rotation.x = -pi / 2
  ground.position.y = 0.0002
  cart.add(ground)
  const foot = new T.Mesh(
    new T.PlaneGeometry(0.358, 0.367),
    new T.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      map: paint(256, 256, (c) => {
        for (const side of [-1, 1]) {
          c.save()
          c.translate(128 + 48 * side, 132)
          c.scale(63, 120)
          const fade = c.createRadialGradient(0, 0, 0, 0.04, 0, 1)
          fade.addColorStop(0.21, '#030409ef')
          fade.addColorStop(0.62, '#03050bbb')
          fade.addColorStop(1, '#02040d00')
          c.fillStyle = fade
          c.fillRect(-1, -1, 2, 2)
          c.restore()
        }
      }),
    }),
  )
  foot.rotation.set(-pi / 2, -0.47, 0, 'YXZ')
  foot.position.set(0.11, 0.9404, -0.07)
  cart.add(foot)
  return () => {
    const p = boots.position
    const gap = Math.hypot(
      p.x - cart.position.x - foot.position.x,
      p.y - 1.258,
      p.z - cart.position.z - foot.position.z,
    )
    foot.visible = boots.visible && gap < 0.061
    foot.material.opacity = 1 - T.MathUtils.smoothstep(gap, 0, 0.061)
  }
}

export function storyProps(scene) {
  const cart = toolCart(scene),
    boots = racingBoots(scene)
  return { cart, boots, station: cradle(cart), update: grounding(cart, boots) }
}
