// Local, procedural finishes for the safety crew. Everything is in the
// helmet or wheel's rest frame so a replay seek never moves a decal.
import * as T from 'three'
import { V, TAU, paint, mesh, clamp, trackPts } from './base.js'

const ink = 0x0a0d14,
  alloy = 0x808b99,
  charcoal = 0x242832
const sides = [-1, 1]
const curve = (n, fn) => Array.from({ length: n + 1 }, (_, j) => fn(j / n))

function polygon(c, col, ...coords) {
  c.beginPath()
  for (let i = 0; i < coords.length; i += 2) c.lineTo(coords[i], coords[i + 1])
  c.closePath()
  c.fillStyle = col
  c.fill()
}
function print(c, txt, x, y, size, width, colour = '#fff') {
  c.fillStyle = colour
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = 'italic 900 ' + size + 'px Arial'
  c.fillText(txt, x, y, width)
}
function lacquer(driver) {
  return paint(1024, 512, (c) => {
    const base = driver ? '#e8e9e8' : '#7c8e9d',
      stripe = driver ? '#df172c' : '#ffae18'
    const carbon = '#171b24'
    c.translate(512, 0)
    c.fillStyle = base
    c.fillRect(-512, 0, 1024, 512)
    for (const s of sides) {
      c.save()
      c.scale(s, 1)
      // Twin crown flashes, pinstripes and a swept carbon chin spoiler.
      polygon(
        c,
        carbon,
        0,
        0,
        512,
        0,
        512,
        128,
        332,
        178,
        180,
        114,
        73,
        133,
        0,
        64,
      )
      polygon(
        c,
        stripe,
        8,
        0,
        70,
        0,
        116,
        104,
        269,
        160,
        450,
        69,
        512,
        83,
        512,
        117,
        265,
        215,
        78,
        127,
      )
      polygon(
        c,
        base,
        22,
        0,
        31,
        0,
        103,
        114,
        270,
        183,
        512,
        86,
        512,
        92,
        270,
        192,
        97,
        121,
      )
      polygon(
        c,
        carbon,
        102,
        344,
        203,
        304,
        332,
        288,
        512,
        190,
        512,
        351,
        363,
        391,
        182,
        402,
      )
      polygon(
        c,
        stripe,
        100,
        345,
        281,
        277,
        430,
        226,
        512,
        187,
        512,
        200,
        322,
        299,
        110,
        356,
      )
      polygon(c, base, 125, 358, 325, 310, 512, 218, 512, 223, 320, 318)
      polygon(
        c,
        carbon,
        0,
        459,
        138,
        453,
        236,
        408,
        426,
        367,
        512,
        320,
        512,
        512,
        0,
        512,
      )
      polygon(
        c,
        stripe,
        0,
        442,
        140,
        438,
        228,
        403,
        450,
        348,
        512,
        311,
        512,
        325,
        220,
        424,
        152,
        458,
        0,
        467,
      )
      polygon(c, '#fff', 0, 475, 147, 465, 270, 432, 243, 443, 151, 471, 0, 479)
      for (let i = 0; i < 11; i++)
        polygon(
          c,
          '#717585',
          354 + i * 11,
          305 - i * 5,
          360 + i * 11,
          302 - i * 5,
          354 + i * 11,
          319 - i * 5,
          348 + i * 11,
          322 - i * 5,
        )
      c.restore()
      c.save()
      c.translate(s * 337, 242)
      c.rotate(-s * 0.34)
      print(c, driver ? '01' : '02', 0, 0, 94, 112, carbon)
      c.restore()
      c.save()
      c.translate(s * 230, 367)
      c.rotate(-s * 0.23)
      print(c, 'SAFETY CAR', 0, 0, 18, 121)
      c.restore()
      c.fillStyle = carbon
      for (let j = 0; j < 3; j++) c.fillRect(s * (20 + 8 * j) - 2, 110, 4, 14)
    }
    print(c, 'APEX', 0, 141, 36, 116, carbon)
    print(c, 'R A C E   C O N T R O L', 0, 165, 8, 156, carbon)
  })
}
function iridium(driver) {
  return paint(768, 192, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 192)
    for (const [at, tint] of [
      [0, '#151b25'],
      [0.27, '#0b0f16'],
      [0.33, '#293248'],
      [0.45, driver ? '#596d84' : '#1c616f'],
      [0.51, driver ? '#b79b7f' : '#7596a6'],
      [0.537, driver ? '#edc280' : '#c5d6d4'],
      [0.57, driver ? '#794326' : '#255462'],
      [0.66, '#201d26'],
      [0.94, '#080c13'],
      [1, '#1d1920'],
    ])
      g.addColorStop(at, tint)
    c.fillStyle = g
    c.fillRect(0, 0, 768, 192)
    const side = c.createLinearGradient(0, 0, 768, 0)
    for (const [at, col] of [
      [0, '#060913'],
      [0.24, '#0c102d73'],
      [0.5, '#24183700'],
      [0.76, '#13162e73'],
      [1, '#080e1a'],
    ])
      side.addColorStop(at, col)
    c.fillStyle = side
    c.fillRect(0, 0, 768, 192)
    c.fillStyle = '#e8eff488'
    for (const y of [44, 176, 181]) c.fillRect(0, y, 768, 1.2)
    c.fillStyle = driver ? '#cf1026' : '#f1a707'
    c.fillRect(0, 0, 768, 38)
    c.fillStyle = '#10131c'
    c.fillRect(234, 0, 300, 38)
    print(c, 'A P E X   G P', 384, 21, 31, 244)
    for (const side of sides) {
      c.beginPath()
      c.ellipse(384 + side * 292, 101, 59, 29, 0, 0, TAU)
      c.lineWidth = 1.3
      c.strokeStyle = '#bfebf351'
      c.stroke()
    }
  })
}

// Cross sections follow the jaw, temple, rear clearance and brow taper.
// Columns are y, half-width, front and back of shell, and jaw pinch in mm.
const sections = [
  [-43, 76, -112, 57, 18],
  [-38, 96, -154, 84, 18],
  [-32, 106, -168, 100, 18],
  [-23, 111, -170, 109, 17],
  [-8, 115, -166, 118, 16],
  [14, 121, -160, 125, 13],
  [34, 124, -152, 130, 8],
  [60, 127, -147, 137, 4],
  [90, 127, -144, 139, 0],
  [115, 124, -140, 139, 0],
  [133, 119, -132, 136, 0],
  [153, 112, -121, 128, 0],
  [174, 99, -104, 115, 0],
  [194, 82, -81, 98, 0],
  [209, 59, -56, 76, 0],
  [218, 34, -27, 50, 0],
  [222, 12, 0, 25, 0],
  [223, 0, 13, 13, 0],
]
function dome(j, a, extra = 0) {
  const [y, w, front, back, pinch] = sections[j],
    cos = Math.cos(a)
  return [
    (w + extra) * Math.sin(a) * (1 - pinch * 0.01 * Math.max(0, cos)) * 0.001,
    y * 0.001,
    ((front + back) * 0.5 - ((back - front) * 0.5 + extra) * cos) * 0.001,
  ]
}
function lens(u, v, gap = 0) {
  const side = 2 * u - 1,
    a = side * 1.56
  const low = 0.037 + 0.016 * side ** 2 + 0.022 * side ** 8
  const high = 0.129 - 0.008 * side ** 2 - 0.027 * side ** 8
  const bow = 0.005 * Math.sin(v * Math.PI) + gap
  return [
    (0.131 + bow - 0.003 * v) * Math.sin(a),
    low + v * (high - low),
    -0.006 - (0.158 + bow - 0.013 * v) * Math.cos(a),
  ]
}

function panel(rows, map, roughness, metalness) {
  const g = new T.PlaneGeometry(1, 1, rows[0].length - 1, rows.length - 1)
  const { position: p, uv } = g.attributes
  let i = 0
  for (const row of rows)
    for (const [x, y, z, u, v] of row) {
      p.setXYZ(i, x, y, z)
      uv.setXY(i, 1 - u, v)
      i++
    }
  g.computeVertexNormals()
  return [
    g,
    new T.MeshPhysicalMaterial({
      map,
      roughness,
      metalness,
      side: T.DoubleSide,
      clearcoat: 0.68,
      clearcoatRoughness: 0.13,
      envMapIntensity: 1.18,
    }),
  ]
}

export function finishHelmet(pivot, driver) {
  const shell = mesh(
    pivot,
    ...panel(
      sections.map(([y], j) =>
        curve(40, (u) => [...dome(j, (u - 0.5) * TAU), u, (y + 43) / 266]),
      ),
      lacquer(driver),
      0.32,
      0.21,
    ),
  )
  shell.name = 'Painted helmet shell'
  const visor = mesh(
    pivot,
    ...panel(
      curve(8, (v) => curve(44, (u) => [...lens(u, v), u, v])),
      iridium(driver),
      0.125,
      0.39,
    ),
  )
  visor.name = 'Laminated visor'
  shell.receiveShadow = visor.receiveShadow = true
}

export function helmetTrim({ loft, rod, box, path }) {
  // Continuous rolled gasket and the lower rubber skirt.
  loft(
    ink,
    [0, 1, 2].map((j) => curve(32, (u) => dome(j, (u - 0.5) * TAU, 2))),
  )
  loft(
    ink,
    [-0.073, -0.023, 0.044, 0.951, 1.014, 1.062].map((v, i) =>
      curve(36, (u) => lens(u, v, i === 0 || i === 5 ? -0.006 : -0.0015)),
    ),
  )
  for (const v of [0, 1])
    path(
      charcoal,
      curve(15, (u) => lens(u, v)),
      0.00155,
      22,
    )
  for (const s of sides) {
    // Knurled hinge cap in a laminated retainer with a hex drive.
    for (const [x, r, depth, col, n] of [
      [0.121, 0.021, 0.01, ink, 20],
      [0.131, 0.016, 0.0018, alloy, 20],
      [0.133, 0.013, 0.002, charcoal, 20],
      [0.135, 0.009, 0.0018, alloy, 16],
      [0.1368, 0.005, 0.0009, ink, 6],
    ])
      rod(
        col,
        [s * x, 0.084, -0.004],
        [s * (x + depth), 0.084, -0.004],
        r,
        r * 0.93,
        n,
      )
    const post = lens(0.5 + s * 0.377, 0.52)
    const pin = V(s * 0.005, 0, -0.003)
    rod(
      ink,
      post,
      V(...post)
        .add(pin)
        .toArray(),
      0.008,
      0.006,
      12,
    )
    rod(
      alloy,
      V(...post)
        .add(pin)
        .toArray(),
      V(...post)
        .addScaledVector(pin, 1.24)
        .toArray(),
      0.0038,
      0.0034,
      8,
    )
    // HANS anchor and its retaining clip below the pivot.
    rod(
      ink,
      [s * 0.101, 0.006, 0.041],
      [s * 0.119, 0.006, 0.041],
      0.012,
      0.013,
      14,
    )
    rod(
      alloy,
      [s * 0.118, 0.006, 0.041],
      [s * 0.121, 0.006, 0.041],
      0.008,
      0.008,
      12,
    )
    rod(
      ink,
      [s * 0.121, 0.006, 0.041],
      [s * 0.122, 0.006, 0.041],
      0.004,
      0.004,
      6,
    )
    for (let j = 0; j < 4; j++) {
      const a = s * (0.387 + 0.094 * j)
      loft(
        ink,
        [3, 4, 5].map((k) => [dome(k, a, 1.3), dome(k, a + s * 0.052, 1.5)]),
      )
    }
    // Crown air intakes and the thin grille across their leading edges.
    const scoop = (j, offset, lift) => dome(j, s * (0.47 + offset), lift)
    loft(
      charcoal,
      [
        [11, 0.6],
        [12, 6.5],
        [13, 5],
        [14, 0.7],
      ].map(([j, h]) => [
        scoop(j, -0.12, 0.3),
        scoop(j, -0.087, h),
        scoop(j, 0.087, h),
        scoop(j, 0.12, 0.3),
      ]),
    )
    loft(
      ink,
      [
        [11, 0.5],
        [12, 6.7],
      ].map(([j, h]) => [scoop(j, -0.065, h), scoop(j, 0.065, h)]),
    )
  }
  loft(
    ink,
    [3, 4, 5].map((j) => curve(8, (u) => dome(j, (u - 0.5) * 0.57, 2.7))),
  )
  for (let i = 0; i < 4; i++) {
    const z = -0.169 + 0.0017 * i
    box(0x454e59, [0, -0.017 + i * 0.007, z], 0.05, 0.0026, 0.006).rotation.x =
      -0.21
  }
}

// Generate a repeatable dyed weave. Fine thread contrast disappears into
// mipmaps at a distance and never consumes the race's random sequence.
export function grain() {
  const n = 128,
    pixels = new Uint8Array(n * n * 4)
  let seed = 712
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      seed = (seed * 1664525 + 1013904223) >>> 0
      const warp = (Math.floor(x / 4) + Math.floor(y / 4)) % 4 < 2
      const yarn = (warp ? x : y) % 4
      const shade = clamp(
        209 +
          28 * Math.sin(yarn * 1.54) +
          (warp ? 7 : -7) +
          31 * (seed / 2147483648 - 1),
        124,
        255,
      )
      pixels.set([shade, shade, shade, 255], (y * n + x) * 4)
    }
  const tex = new T.DataTexture(pixels, n, n)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}

// Batching strips the primitive UVs. Project each finished triangle onto
// its least foreshortened plane in object space, so the weave stays put.
export function clothFinish(pivot, map, scale = 0.049) {
  const m = pivot.children[0],
    g = m.geometry,
    p = g.attributes.position
  const a = V(),
    b = V(),
    c = V(),
    uv = new T.BufferAttribute(new Float32Array(p.count * 2), 2)
  for (let i = 0; i < p.count; i += 3) {
    c.fromBufferAttribute(p, i)
    a.fromBufferAttribute(p, i + 1).sub(c)
    b.fromBufferAttribute(p, i + 2).sub(c)
    a.cross(b)
    const x = Math.abs(a.x),
      y = Math.abs(a.y),
      z = Math.abs(a.z)
    for (let k = i; k < i + 3; k++) {
      const u = (x > y && x > z ? p.getZ(k) : p.getX(k)) / scale
      const v = (y > x && y > z ? p.getZ(k) : p.getY(k)) / scale
      uv.setXY(k, u + 0.34 * v, v - 0.34 * u)
    }
  }
  g.setAttribute('uv', uv)
  Object.assign(m.material, { map, bumpMap: map, bumpScale: 0.00026 })
  m.material.color.setScalar(1.17)
}

export function badge(wheel) {
  const map = paint(256, 256, (c) => {
    c.fillStyle = '#0b1017'
    c.fillRect(0, 0, 256, 256)
    for (let k = 0; k < 3; k++)
      polygon(
        c,
        k === 2 ? '#fff' : '#ff172b',
        77 + k * 34,
        88,
        102 + k * 34,
        88,
        132 + k * 34,
        45,
        107 + k * 34,
        45,
      )
    print(c, 'APEX', 128, 130, 67, 195)
    print(c, 'R A C E', 128, 175, 21, 106, '#dedfea')
    print(c, 'CONTROL', 128, 198, 18, 107, '#dedfea')
  })
  const piece = mesh(
    wheel,
    new T.CircleGeometry(0.0247, 32),
    new T.MeshStandardMaterial({ map, roughness: 0.39, metalness: 0.22 }),
  )
  piece.position.z = 0.0227
  piece.name = 'Safety wheel medallion'
}

// A circuit briefing chart, drawn once from the active route. It contains
// no canned lap times or positions that could disagree with the race.
export function briefing(tablet) {
  const bounds = new T.Box2().setFromPoints(
    trackPts.map(([x, z]) => new T.Vector2(x, z)),
  )
  const center = bounds.getCenter(new T.Vector2()),
    size = bounds.getSize(new T.Vector2())
  const zoom = Math.min(383 / size.x, 210 / size.y)
  const map = paint(512, 320, (c) => {
    c.fillStyle = '#101824'
    c.fillRect(0, 0, 512, 320)
    c.fillStyle = '#182936'
    for (let i = 0; i < 512; i += 16) {
      c.fillRect(i, 41, 1, 279)
      c.fillRect(0, i, 512, 1)
    }
    c.fillStyle = '#fcb933'
    c.fillRect(0, 0, 66, 42)
    print(c, 'SC', 33, 22, 32, 56, '#141824')
    print(c, 'RACE CONTROL', 187, 22, 27, 221)
    print(c, 'TRACK MAP', 421, 22, 18, 150, '#62edda')
    c.save()
    c.translate(256, 172)
    c.beginPath()
    for (const [x, z] of trackPts)
      c.lineTo((x - center.x) * zoom, (z - center.y) * zoom)
    c.closePath()
    c.lineJoin = 'round'
    c.lineWidth = 15
    c.strokeStyle = '#07121a'
    c.stroke()
    c.lineWidth = 7
    c.strokeStyle = '#6decd3'
    c.stroke()
    const [x, z] = trackPts[0]
    c.fillStyle = '#fff'
    c.fillRect((x - center.x) * zoom - 7, (z - center.y) * zoom - 7, 14, 14)
    c.restore()
    c.fillStyle = '#fff'
    c.fillRect(172, 298, 8, 8)
    print(c, 'START / FINISH', 261, 303, 15, 159)
  })
  const display = mesh(
    tablet,
    new T.PlaneGeometry(0.232, 0.145),
    new T.MeshStandardMaterial({
      map,
      emissiveMap: map,
      emissive: 0xffffff,
      emissiveIntensity: 0.58,
      roughness: 0.32,
    }),
  )
  display.position.z = 0.013
  display.name = 'Safety track chart'
}
