// Local moulds for the crew. All dimensions in metres. These meshes are
// shared by every mechanic and instanced once per pit crew.
import * as T from 'three'
import { V, paint, label } from './base.js'
const PI = Math.PI

function sheet(n, m, sample) {
  const xyz = [],
    uv = [],
    indices = []
  for (let j = 0; j <= m; j++)
    for (let i = 0; i <= n; i++) {
      const k = xyz.length / 3
      const [x, y, z, u = i / n, v = j / m] = sample(i / n, j / m, j)
      xyz.push(x, y, z)
      uv.push(u, v)
      if (i < n && j < m)
        indices.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

// The jaw rolls back at the ears. A slight flattening across the chin
// accommodates the grille. The rear of the shell rises above the Nomex collar.
const shellRows = [
  [-0.143, 0.091, 0.115, 0.037],
  [-0.141, 0.107, 0.137, 0.034],
  [-0.136, 0.117, 0.148, 0.033],
  [-0.126, 0.121, 0.155, 0.032],
  [-0.109, 0.125, 0.16, 0.03],
  [-0.082, 0.13, 0.163, 0.024],
  [-0.065, 0.132, 0.165, 0.018],
  [-0.056, 0.134, 0.163, 0.015],
  [-0.043, 0.134, 0.161, 0.011],
  [-0.014, 0.135, 0.155, 0.005],
  [0.02, 0.136, 0.154, -0.001],
  [0.047, 0.132, 0.149, -0.004],
  [0.059, 0.13, 0.146, -0.005],
  [0.08, 0.123, 0.134, -0.008],
  [0.099, 0.111, 0.12, -0.008],
  [0.117, 0.094, 0.102, -0.008],
  [0.131, 0.074, 0.082, -0.008],
  [0.142, 0.052, 0.059, -0.008],
  [0.149, 0.029, 0.033, -0.007],
  [0.152, 0.008, 0.009, -0.007],
  [0.1525, 0, 0, -0.007],
]
export const helmet = sheet(56, shellRows.length - 1, (u, v, j) => {
  const [y, w, d, z] = shellRows[j]
  const a = u * 2 * PI - PI * 0.5,
    s = Math.sin(a),
    c = Math.cos(a)
  const jaw = Math.max(0, Math.min(1, -y * 12))
  const bevel = Math.max(0, (-0.035 - y) / 0.108)
  return [
    s * w * (1 + 0.065 * jaw * c),
    y + bevel * bevel * 0.047 * (1 - c) * 0.5,
    z + c * d + 0.004 * jaw * s * s,
    u,
    (y + 0.143) / 0.296,
  ]
})

// Wind the perimeter of the visor back into the shell. Keep the gasket
// visible around the opening and above the projecting lower jaw.
function visorFrame(lens) {
  return sheet(48, 14, (u, v) => {
    const t = 2 * u - 1,
      h = v * 2 - 1,
      edge = Math.abs(t)
    const a = t * (lens ? 1.395 : 1.438) * (1 - 0.035 * h ** 6)
    const side = Math.abs(Math.sin(a))
    const y =
      0.0005 +
      0.004 * side +
      (lens ? 0.052 : 0.058) * h * (1 - 0.41 * edge ** 3 - 0.092 * edge ** 9)
    const r = 1 - (lens ? 0.009 : 0.016) * (edge ** 10 + h ** 10)
    const w = (lens ? 0.144 : 0.1415) - 0.004 * h * h
    const d = (lens ? 0.1825 : 0.178) - 0.021 * h - 0.007 * h * h
    return [w * r * Math.sin(a), y, 0.005 + d * r * Math.cos(a)]
  })
}
export const shield = visorFrame(true),
  gasket = visorFrame(false)
export function opticalCoating() {
  const map = paint(1024, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h)
    for (const [t, col] of [
      [0, '#090d14'],
      [0.16, '#080e18'],
      [0.18, '#8398b5'],
      [0.21, '#29476b'],
      [0.39, '#89b6d3'],
      [0.44, '#c6d7dc'],
      [0.48, '#6d7781'],
      [0.51, '#1d2a3e'],
      [0.62, '#283546'],
      [0.87, '#0a1320'],
      [1, '#4c6479'],
    ])
      g.addColorStop(t, col)
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
    // Reflected pit canopy and timing strip. The scene environment supplies
    // the moving reflections, this layer supplies the local garage detail.
    for (let i = 0; i < 30; i++) {
      const x = i * 37 - 20
      const y = 90 + Math.cos(i * 0.22) * 11
      const span = i % 7 === 0 ? 41 : 17 + 8 * Math.sin(i * 3.5)
      c.fillStyle = '#111725ac'
      c.fillRect(x, 127 - span, 36, span + 3)
      c.fillStyle = '#e5f9ffac'
      c.fillRect(x, y, 35, 2)
      c.fillStyle = '#effaff87'
      c.fillRect(x, 132, 2, 6)
      if (i % 4 === 1) {
        c.fillStyle = '#556471'
        c.fillRect(x, 145, 63, 1.5)
      }
    }
    const tint = c.createLinearGradient(0, 0, w, 0)
    for (const [t, color] of [
      [0, '#09172de6'],
      [0.16, '#255c9010'],
      [0.31, '#88d3e414'],
      [0.6, '#ede5bc1a'],
      [0.84, '#926bd411'],
      [1, '#19132ee6'],
    ])
      tint.addColorStop(t, color)
    c.fillStyle = tint
    c.fillRect(0, 0, w, h)
    label(c, 'P I T    /    C R E W', 512, 23, 24, '#dce2e9', 'cond')
    for (const x of [214, 654]) {
      c.fillStyle = '#d4e0e9'
      c.fillRect(x, 20, 146, 2)
      for (let i = 0; i < 10; i++) {
        c.fillStyle = '#e2f0fc65'
        c.fillRect(x + i * 4, 32, 2, 5)
      }
    }
  })
  return new T.MeshPhysicalMaterial({
    map,
    metalness: 0.43,
    clearcoat: 1,
    clearcoatRoughness: 0.047,
    roughness: 0.063,
    envMapIntensity: 1.24,
  })
}

// A common Y-axis drum profile for the magnetic socket, gearbox and rear
// exhaust. The origin remains on the wheel nut for accurate alignment.
function lathe(rows, n = 40) {
  const len = rows.at(-1)[0] - rows[0][0]
  return sheet(n, rows.length - 1, (u, v, j) => {
    const [y, r] = rows[j],
      a = u * PI * 2
    return [Math.sin(a) * r, y, Math.cos(a) * r, u, (y - rows[0][0]) / len]
  })
}
export const socket = lathe(
  [
    [0.017, 0.022],
    [0, 0.022],
    [0, 0.037],
    [0.004, 0.041],
    [0.009, 0.041],
    [0.011, 0.04],
    [0.064, 0.04],
    [0.068, 0.038],
    [0.072, 0.032],
    [0.087, 0.031],
    [0.09, 0.035],
    [0.102, 0.035],
    [0.109, 0.04],
    [0.115, 0.039],
  ],
  48,
)
export const housing = lathe(
  [
    [0.094, 0.031],
    [0.096, 0.047],
    [0.1, 0.053],
    [0.108, 0.058],
    [0.113, 0.063],
    [0.124, 0.063],
    [0.13, 0.061],
    [0.14, 0.066],
    [0.149, 0.071],
    [0.152, 0.0725],
    [0.248, 0.0725],
    [0.252, 0.071],
    [0.26, 0.069],
    [0.3, 0.066],
    [0.311, 0.063],
    [0.317, 0.058],
    [0.321, 0.044],
    [0.321, 0.029],
  ],
  48,
)
export const muffler = lathe(
  [
    [0.313, 0.032],
    [0.321, 0.042],
    [0.328, 0.042],
    [0.331, 0.037],
    [0.338, 0.036],
    [0.343, 0.033],
    [0.37, 0.033],
    [0.379, 0.037],
    [0.393, 0.037],
    [0.398, 0.03],
    [0.399, 0.004],
  ],
  32,
)
export const hinge = lathe(
  [
    [0, 0.029],
    [0.004, 0.031],
    [0.008, 0.031],
    [0.011, 0.026],
    [0.011, 0.017],
    [0.013, 0.015],
    [0.014, 0.01],
    [0.014, 0.004],
  ],
  28,
)

export function toolFinish() {
  const map = paint(1024, 768, (c, w, h) => {
    // Wrap fine machining marks, lacquer wear and paired serial plates
    // continuously around the tool. Layout is relative to the barrel axis.
    const stripe = (y, height, col) => {
      c.fillStyle = col
      c.fillRect(0, y, w, height)
    }
    stripe(0, h, '#1f2530')
    stripe(50, 6, '#5a616d')
    stripe(99, 10, '#0c1018')
    for (let i = 0; i < 6; i++) {
      stripe(30 * i + 39, 17, '#090c15')
      stripe(30 * i + 56, 4, '#656b78')
    }
    stripe(208, 3, '#b8bec7')
    stripe(219, 324, '#353d49')
    stripe(225, 310, '#131922')
    for (let x = 0; x < w; x += 6) {
      c.fillStyle = '#ffffff12'
      c.beginPath()
      c.moveTo(x, 225)
      c.lineTo(x + 55, 535)
      c.lineTo(x + 56, 535)
      c.lineTo(x + 1, 225)
      c.fill()
    }
    stripe(542, 6, '#c2c7ca')
    stripe(574, 26, '#888e95')
    stripe(618, 4, '#c4d1d8')
    stripe(659, 10, '#151820')
    stripe(700, 5, '#888f99')
    for (let x = 0; x < w; x += 64) {
      c.fillStyle = '#03070c'
      c.fillRect(x, 566, 37, 58)
      c.fillStyle = '#b3b8ba'
      c.fillRect(x, 565, 37, 3)
    }
  })
  return new T.MeshStandardMaterial({
    map,
    metalness: 0.58,
    roughness: 0.29,
    bumpMap: map,
    bumpScale: 0.00031,
  })
}
export function alloy() {
  const map = paint(512, 256, (c, w, h) => {
    const grad = c.createLinearGradient(0, 0, w, 0)
    for (let i = 0; i <= 24; i++)
      grad.addColorStop(
        i / 24,
        ['#c0c9d2', '#ecf1f5', '#b3b9c2', '#eaf0fa'][i % 4],
      )
    c.fillStyle = grad
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 256; i++) {
      c.fillStyle = 'rgba(29,30,34,' + (0.07 + 0.06 * Math.sin(i * 34.19)) + ')'
      c.fillRect(0, i, w, 0.63)
    }
    for (let i = 0; i < 11; i++) {
      c.fillStyle = '#0004'
      c.fillRect(0, 103 + i * 11, w, 3)
    }
  })
  return new T.MeshStandardMaterial({
    map,
    metalness: 0.79,
    roughness: 0.225,
    envMapIntensity: 1.34,
  })
}
