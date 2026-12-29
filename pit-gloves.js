import * as T from 'three'
import { V, paint, label, updateBatch } from './base.js'

// One deforming batch for both hands of all nineteen crew. Each finger
// has its own continuous, tapered surface from the knuckle to the pad.
const rows = 12,
  sectors = 10,
  stride = sectors + 1
function fabric() {
  const map = paint(512, 512, (c, w, h) => {
    // Palm and fingers share a material atlas. Back-of-hand panels,
    // leather patches and exterior thread follow the articulated mesh.
    c.fillStyle = '#191d28'
    c.fillRect(0, 0, w, h)
    for (const x of [0, 256]) {
      c.fillStyle = '#232733'
      c.fillRect(x + 58, 0, 140, h)
      for (const sign of [-1, 1]) {
        c.fillStyle = '#101119'
        c.fillRect(x + 126 + sign * 67, 0, 5, h)
        c.fillStyle = '#858990'
        for (let j = 0; j < 512; j += 11)
          c.fillRect(x + 127 + sign * 67, j, 2, 6)
      }
    }
    for (let i = 0; i < 512; i += 5) {
      c.fillStyle = '#ffffff0c'
      c.fillRect(i, 0, 1, 512)
      c.fillStyle = '#00000024'
      c.fillRect(0, i, 512, 1)
    }
    // Raised abrasion pads along the first and second knuckles.
    for (const [y, h] of [
      [44, 90],
      [160, 63],
      [260, 61],
      [338, 35],
    ]) {
      c.fillStyle = '#11141b'
      c.beginPath()
      c.roundRect(342, y, 84, h, 16)
      c.fill()
      c.fillStyle = '#3a414d'
      for (let j = y + 8; j < y + h - 8; j += 12) c.fillRect(354, j, 60, 5)
    }
    c.fillStyle = '#090b14'
    c.beginPath()
    c.roundRect(60, 190, 136, 123, 16)
    c.fill()
    label(c, 'PIT', 128, 235, 51, '#eaedf2', 'barlow', 103)
    c.fillStyle = '#a0a8ae'
    c.fillRect(85, 271, 86, 7)
    c.fillStyle = '#f0f5ec'
    c.fillRect(86, 282, 52, 3)
    for (let k = 0; k < 3; k++) {
      c.fillStyle = '#0c0e18'
      c.beginPath()
      c.roundRect(66 + k * 40, 99, 36, 66, 12)
      c.fill()
      c.fillStyle = '#484d56'
      c.fillRect(72 + k * 40, 112, 22, 29)
    }
    c.fillStyle = '#070a14'
    c.fillRect(0, 369, 256, 101)
    for (let j = 0; j < 256; j += 10) {
      c.fillStyle = '#bcc4d4'
      c.fillRect(j, 389, 5, 2)
    }

    // External seams, silicone grip pads and the elastic wrist tab.
    for (const side of [-1, 1]) {
      for (const [x, y, span] of [
        [128, 178, 157],
        [384, 44, 311],
      ]) {
        c.fillStyle = '#11151b'
        c.fillRect(x + side * 51, y, 7, span)
        for (let j = y; j < y + span - 3; j += 9) {
          c.fillStyle = '#a3a6a7'
          c.fillRect(x + side * 51 + 2, j, 2, 4)
        }
      }
      c.fillStyle = '#bac1bf'
      c.fillRect(384 + side * 38, 62, 4, 60)
      c.fillStyle = '#788384'
      c.fillRect(384 + side * 37, 172, 4, 37)
      c.fillStyle = '#7b808a'
      c.fillRect(384 + side * 36, 271, 4, 39)
    }
    for (let j = 0; j < 4; j++) {
      c.fillStyle = '#171a21'
      c.beginPath()
      c.roundRect(71 + j * 30, 107, 26, 55, 7)
      c.fill()
      c.fillStyle = '#747d8a'
      c.fillRect(74 + j * 30, 113, 20, 5)
      c.fillStyle = '#323d48'
      c.fillRect(75 + j * 30, 126, 19, 25)
    }
    c.fillStyle = '#0a0d11'
    c.fillRect(256, 4, 256, 25)
    for (let j = 0; j < 256; j += 9) {
      c.fillStyle = '#363a41'
      c.fillRect(256 + j, 9, 5, 3)
    }
    for (let y = 31; y < 457; y += 13)
      for (const x of [10, 211, 268, 470]) {
        c.fillStyle = '#56595e'
        c.fillRect(x + (y % 2 ? 4 : 0), y, 28, 3)
      }
    c.fillStyle = '#343849'
    c.fillRect(49, 398, 165, 55)
    c.fillStyle = '#0b0d15'
    c.fillRect(52, 401, 159, 48)
    c.fillStyle = '#d1d8d9'
    for (let j = 0; j < 3; j++) c.fillRect(80 + j * 12, 416, 6, 20)
    c.fillStyle = '#8a919f'
    c.fillRect(124, 422, 59, 6)
  })
  return new T.MeshStandardMaterial({
    map,
    roughness: 0.68,
    bumpMap: map,
    bumpScale: 0.38,
    vertexColors: true,
  })
}
export function gloves(root) {
  const size = 38 * 6 * (rows + 1) * stride
  const xyz = new T.BufferAttribute(new Float32Array(size * 3), 3).setUsage(
    T.DynamicDrawUsage,
  )
  const normals = new T.BufferAttribute(new Float32Array(size * 3), 3).setUsage(
    T.DynamicDrawUsage,
  )
  const colors = new T.BufferAttribute(new Float32Array(size * 3), 3)
  const palmJoints = [0, 0, 0, 0, 0, 0, 0, 0, 0.09, 0.09, 0, 0, 0]
  const fingerJoints = [
    0, 0.03, 0.09, 0.12, -0.07, 0.12, 0.1, -0.09, 0.05, 0.07, 0.04, 0.01, 0,
  ]
  const uv = new T.BufferAttribute(new Float32Array(size * 2), 2)
  const trig = Array.from({ length: stride }, (_, i) => [
    Math.sin((2 * Math.PI * i) / sectors),
    Math.cos((2 * Math.PI * i) / sectors),
  ])
  const ix = []
  for (let n = 0, k = 0; n < 38 * 6; n++)
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= sectors; i++, k++) {
        uv.setXY(k, (n % 6 ? 0.5 : 0) + (i / sectors) * 0.5, j / rows)
        // Shading follows the sewn panel, independent of the hand pose.
        const palm = n % 6 === 0
        const joint = (palm ? palmJoints : fingerJoints)[j]
        const cs = trig[i][1]
        const shade =
          (0.84 - 0.29 * cs) *
          (palm ? 1 : 0.57 + 0.43 * cs * cs) *
          (1 + joint * 0.7) *
          (palm && j === 2 ? 1.25 : 1) *
          (j === 0 ? 0.65 : 1)
        colors.setXYZ(k, shade, shade, shade)
        if (j < rows && i < sectors)
          ix.push(k, k + 1, k + stride, k + 1, k + 1 + stride, k + stride)
      }
  const g = new T.BufferGeometry()
  g.setAttribute('position', xyz)
  g.setAttribute('normal', normals)
  g.setAttribute('color', colors)
  g.setAttribute('uv', uv)
  g.setIndex(ix)
  const mesh = new T.Mesh(g, fabric())
  mesh.frustumCulled = false
  mesh.castShadow = mesh.receiveShadow = true
  root.add(mesh)
  const X = V(),
    Y = V(),
    Z = V()
  let k = 0
  function surfaceOf(points, across, palm = false) {
    for (let j = 0; j <= rows; j++) {
      const [centre, w, h] = points[j]
      Y.subVectors(
        points[Math.min(rows, j + 1)][0],
        points[Math.max(0, j - 1)][0],
      ).normalize()
      Z.crossVectors(across, Y).normalize()
      X.crossVectors(Y, Z)
      const end = j < 10 ? 0 : j === 10 ? 0.12 : j === 11 ? 0.53 : 1.75
      const joint = (palm ? palmJoints : fingerJoints)[j]
      const position = xyz.array,
        normal = normals.array
      const ratio = h / w
      for (let i = 0; i < stride; i++, k++) {
        const sn = trig[i][0],
          cs = trig[i][1]
        const x = sn * w,
          z = cs * h * (1 + joint * Math.max(0, -cs))
        const idx = k * 3
        position[idx] = centre.x + X.x * x + Z.x * z
        position[idx + 1] = centre.y + X.y * x + Z.y * z
        position[idx + 2] = centre.z + X.z * x + Z.z * z
        // X/Y/Z form an orthonormal basis. Normalize the coefficients
        // directly without temporary vectors for every glove vertex.
        const across = sn * ratio
        const inv = 1 / Math.sqrt(across * across + cs * cs + end * end)
        normal[idx] = (X.x * across + Z.x * cs + Y.x * end) * inv
        normal[idx + 1] = (X.y * across + Z.y * cs + Y.y * end) * inv
        normal[idx + 2] = (X.z * across + Z.z * cs + Y.z * end) * inv
      }
    }
  }
  const row = []
  function glove(at, skin, across, thumb, wrist, radius, flat) {
    const shape = [
      [-0.05, 0.033, 0.025],
      [-0.044, 0.036, 0.026],
      [-0.037, 0.038, 0.027],
      [-0.03, 0.039, 0.027],
      [-0.022, 0.041, 0.027],
      [-0.014, 0.043, 0.027],
      [-0.006, 0.045, 0.026],
      [0.003, 0.046, 0.026],
      [0.012, 0.046, 0.025],
      [0.021, 0.045, 0.023],
      [0.028, 0.044, 0.021],
      [0.034, 0.042, 0.016],
      [0.038, 0.039, 0.009],
    ]
    for (let j = 0; j <= rows; j++) {
      const [y, w, h] = shape[j]
      const centre = at(thumb * 0.002, y, -0.001)
      if (j < 5) centre.lerp(wrist, 0.7 * (1 - j * 0.2))
      row[j] = [centre, w, h]
    }
    surfaceOf(row, across, true)
    // Oppose the fingers around a tool. On a smooth body panel, let the
    // thumb spread forward from its root at the heel of the glove.
    for (let j = 0; j <= rows; j++) {
      const u = j / rows
      const p = flat
        ? skin(
            thumb * (0.027 + 0.047 * Math.sin(1.35 * u)),
            -0.033 + u * 0.064,
            0.018 - 0.005 * u,
          )
        : skin(
            thumb * (0.046 - 0.02 * Math.max(0, 2 * u - 1)),
            -0.026 - u * 0.041,
            0.012,
          )
      if (u < 0.5)
        p.lerp(
          flat ? at(0.025 * thumb, -0.031, 0) : at(0.026 * thumb, 0.002, 0.002),
          1 - 2 * u,
        )
      const width =
        (0.019 - 0.006 * u) * (j === 12 ? 0.025 : j === 11 ? 0.75 : 1)
      row[j] = [p, width, width * 0.96]
    }
    surfaceOf(row, across)
    for (let n = 0; n < 4; n++) {
      const x = (1.5 - n) * thumb * 0.0215,
        length = [0.084, 0.091, 0.085, 0.071][n]
      const base = at(x, 0.016, 0.004)
      for (let j = 0; j <= rows; j++) {
        const u = j / rows
        const d = 0.018 + u * (length - 0.018) + (j === 11 ? 0.0029 : 0)
        const p = skin(
          x * (1 + (flat ? 0.22 : radius ? 0.022 : 0.012) * u),
          d,
          radius ? 0.0084 : 0.0101,
        )
        if (j < 5) p.lerp(base, (1 - j / 5) ** 1.26)
        const radiusAt = [
          0.012, 0.012, 0.0119, 0.0115, 0.0102, 0.0113, 0.0108, 0.0097, 0.0105,
          0.0104, 0.0099, 0.0076, 0.0003,
        ][j]
        row[j] = [
          p,
          radiusAt * (1 - 0.073 * u * (n === 3 ? 1 : 0.18)),
          radiusAt * (1.15 - 0.17 * u),
        ]
      }
      surfaceOf(row, across)
    }
  }
  return {
    glove,
    begin() {
      k = 0
    },
    end() {
      if (k > size) throw new Error('Pit glove capacity exceeded')
      g.setDrawRange(0, (k / ((rows + 1) * stride)) * rows * sectors * 6)
      updateBatch(xyz, k)
      updateBatch(normals, k)
    },
  }
}
