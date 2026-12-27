// Wrap fabric, seams and team artwork on continuous sections of the suit.
// A single dynamic mesh per crew deforms around the knees and elbows.
import * as T from 'three'
import { V, paint, label, clamp, updateBatch } from './base.js'
import { names, swatch, short } from './livery.js'
const cloths = new Map(),
  dark = '#12151c',
  black = '#090c12',
  light = '#e4e8e9'
const TAU = 2 * Math.PI
export function livery(index, accent, badge) {
  if (cloths.has(index)) return cloths.get(index)
  const team = swatch[index],
    trim = new T.Color(accent).getStyle()
  const chest = paint(1536, 768, (c, w, h) => {
    const strip = (x, y, dx, dy, col) => {
      c.fillStyle = col
      c.fillRect(x, y, dx, dy)
    }
    const crest = (x, y, a) => {
      c.save()
      c.translate(x - 70 * a, y - 45 * a)
      c.scale(a, a)
      badge(c, index)
      c.restore()
    }
    strip(0, 0, w, h, team)
    for (const x of [0, w / 2, w]) {
      c.fillStyle = dark
      c.beginPath()
      c.moveTo(x - 130, 0)
      c.lineTo(x + 130, 0)
      c.lineTo(x + 96, 258)
      c.lineTo(x + 126, 606)
      c.lineTo(x + 74, h)
      c.lineTo(x - 63, h)
      c.lineTo(x - 104, 555)
      c.lineTo(x - 92, 215)
      c.closePath()
      c.fill()
      c.strokeStyle = trim
      c.lineWidth = 6
      c.stroke()
    }
    strip(0, 552, w, 8, trim)
    strip(0, 560, w, 112, black)
    strip(0, 575, w, 3, '#ffffff70')
    for (let j = 0; j < 72; j++) strip(j * 23, 653, 12, 2, '#ffffff6b')
    for (const x of [w * 0.25, w * 0.75]) {
      strip(x - 194, 73, 388, 5, trim)
      strip(x - 174, 500, 348, 4, '#00000044')
      label(c, 'RACING   /   ' + short[index], x, 613, 40, light, 'cond', 270)
      for (let side of [-1, 1])
        for (let j = 0; j < 3; j++)
          strip(x + (175 + j * 7) * side, 106, 3, 423, '#0004')
    }
    const front = w * 0.25,
      rear = w * 0.75
    strip(front - 5, 0, 10, 550, '#1b1525a8')
    strip(front, 0, 2, 550, '#ffffff55')
    for (let y = 49; y < 526; y += 8) {
      strip(front - 4, y, 4, 3, '#b5b8bd')
      strip(front + 1, y + 3, 4, 3, '#929698')
    }
    strip(front - 10, 69, 20, 34, '#242a39')
    strip(front - 5, 81, 10, 39, '#888d93')
    strip(front - 2, 95, 4, 19, '#19222b')
    crest(front - 83, 182, 1.36)
    label(c, short[index], front + 85, 176, 72, 'white', 'barlow', 135)
    label(c, 'MOTORSPORT', front + 88, 221, 22, 'white', 'cond', 130)
    crest(rear, 213, 2.02)
    label(c, names[index].toUpperCase(), rear, 370, 68, light, 'barlow', 345)
    label(c, 'FORMULA    /    RACING', rear, 435, 27, light, 'cond', 303)
    // Reinforced shoulder yokes and zippered pockets are part of the cloth.
    for (const x of [front, rear]) {
      for (const side of [-1, 1]) {
        const edge = x + side * 167
        c.save()
        c.translate(edge, 0)
        c.scale(side, 1)
        c.fillStyle = '#080c18a1'
        c.beginPath()
        c.moveTo(-44, 0)
        c.lineTo(126, 0)
        c.lineTo(115, 153)
        c.lineTo(4, 96)
        c.fill()
        for (let j = 0; j < 23; j++) {
          strip(j * 5, 93 + j * 2.55, 3, 2, '#ffffff74')
        }
        strip(-31, 38, 123, 8, trim)
        c.restore()
      }
    }
    for (const side of [-1, 1]) {
      const x = front + side * 124
      c.save()
      c.translate(x, 420)
      c.rotate(-side * 0.28)
      strip(-8, -58, 16, 125, '#210d16a1')
      strip(1, -56, 3, 122, '#eeeeee57')
      strip(-7, -55, 17, 27, '#222835')
      strip(-3, -42, 9, 38, '#b7b8bf')
      c.restore()
    }
    for (const x of [front, rear]) {
      strip(x - 153, 560, 35, 114, '#2d3342')
      strip(x + 118, 560, 35, 114, '#2d3342')
      for (let y = 565; y < 664; y += 8)
        for (const i of [-150, -123, 120, 147])
          strip(x + i, y, 2, 5, '#ced3dfbb')
    }
    weave(c, w, h)
  })
  const sleeve = paint(512, 1024, (c, w, h) => {
    let rect = (x, y, dx, dy, col) => {
      c.fillStyle = col
      c.fillRect(x, y, dx, dy)
    }
    rect(0, 0, w, h, team)
    rect(0, 692, w, 340, black)
    rect(0, 675, w, 16, trim)
    rect(0, 109, w, 10, trim)
    rect(0, 121, w, 8, dark)
    for (let x of [0, 256, 512]) {
      rect(x - 16, 125, 32, 560, '#07060999')
      rect(x - 4, 123, 4, 553, trim)
      rect(x - 2, 729, 2, 249, '#ffffff75')
    }
    for (let x of [124, 386]) {
      c.save()
      c.translate(x - 87, 150)
      c.scale(1.24, 1.38)
      badge(c, index)
      c.restore()
      // Elbow patches compress with the sleeve's UVs as the arm folds.
      rect(x - 46, 296, 92, 4, trim)
      for (let y = 485; y <= 639; y += 23) {
        c.fillStyle = '#0a0c1557'
        c.beginPath()
        c.roundRect(x - 81, y, 162, 18, 8)
        c.fill()
        rect(x - 63, y + 1, 126, 2, '#fbfbfb45')
      }
      for (let y = 460; y < 654; y += 10)
        for (const k of [-1, 1]) rect(x + k * 89, y, 2, 6, '#ebedf29d')
      rect(x - 80, 337, 160, 41, dark)
      label(c, 'PIT CREW', x, 357, 27, light, 'cond', 143)
      c.save()
      c.translate(x, 815)
      c.rotate(Math.PI / 2)
      label(c, short[index], 0, 0, 41, light, 'barlow', 116)
      c.restore()
      for (let i = 0; i < 3; i++) rect(x - 54, 882 + 10 * i, 108, 4, trim)
      for (let j = -90; j < 89; j += 11) rect(x + j, 935, 6, 2, '#dedee9')
      for (const p of [-75, 75])
        for (let j = 700; j < 865; j += 16) rect(x + p, j, 2, 10, '#c9c9cc68')
    }
    weave(c, w, h)
  })
  const pants = paint(512, 1024, (c, w, h) => {
    c.fillStyle = dark
    c.fillRect(0, 0, w, h)
    for (let x of [0, 256, 512]) {
      c.fillStyle = black
      c.fillRect(x - 43, 0, 86, h)
      c.fillStyle = trim
      c.fillRect(x - 31, 0, 5, h)
    }
    for (let x of [128, 384]) {
      c.fillStyle = team
      c.beginPath()
      c.roundRect(x - 82, 115, 164, 151, 13)
      c.fill()
      c.fillStyle = black
      c.fillRect(x - 77, 138, 154, 12)
      label(c, short[index], x, 204, 48, light, 'barlow', 120)
      c.fillStyle = '#151922'
      c.beginPath()
      c.roundRect(x - 118, 331, 236, 312, 56)
      c.fill()
      for (let j = 0; j < 9; j++) {
        c.fillStyle = '#ffffff15'
        c.fillRect(x - 92, 386 + 23 * j, 184, 6)
      }
      for (let y = 356; y < 624; y += 9)
        for (const edge of [-108, 108]) c.fillRect(x + edge, y, 2, 6)
      c.fillStyle = trim
      c.fillRect(x - 72, 722, 144, 7)
      c.fillRect(x - 58, 738, 116, 3)
    }
    c.fillStyle = black
    c.fillRect(0, 826, w, 210)
    c.fillStyle = trim
    c.fillRect(0, 825, w, 14)
    weave(c, w, h)
  })
  const lids = paint(1024, 512, (c, w, h) => {
    c.fillStyle = team
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 2; i++) {
      c.fillStyle = i ? dark : trim
      c.beginPath()
      c.moveTo(0, 468)
      c.lineTo(0, 319 + i * 17)
      c.lineTo(271, 295 + i * 17)
      c.lineTo(521, 288 + i * 18)
      c.lineTo(774, 101 + i * 24)
      c.lineTo(w, 296 + i * 15)
      c.lineTo(w, 457)
      c.closePath()
      c.fill()
    }
    // Wrap from cheek to crown. Reserve the visor opening and the pivot
    // discs for physical hardware. Twin chevrons continue across the UV seam.
    for (const x of [0, 512]) {
      for (const [pad, col] of [
        [0, trim],
        [6, black],
        [20, '#343945'],
        [24, dark],
      ]) {
        const dir = x ? 1 : -1
        for (const seam of x ? [0] : [0, 1024]) {
          c.fillStyle = col
          c.beginPath()
          c.moveTo(x + seam + dir * 24, 289 + pad)
          c.lineTo(x + seam + dir * 181, 167 + pad)
          c.lineTo(x + seam + dir * 138, 270 + pad)
          c.lineTo(x + seam + dir * 45, 337 + pad)
          c.fill()
        }
      }
    }
    c.save()
    c.translate(694, 239)
    c.scale(1.07, 1.14)
    badge(c, index)
    c.restore()
    for (const x of [256, 768]) {
      c.fillStyle = dark
      c.fillRect(x - 41, 3, 82, 126)
      c.fillStyle = trim
      for (const s of [-1, 1]) c.fillRect(x + 47 * s, 3, 4, 127)
      c.fillStyle = '#dce6ee'
      c.fillRect(x - 30, 117, 60, 2)
    }
    for (const x of [856, 606]) {
      c.fillStyle = '#d6dada'
      c.beginPath()
      c.roundRect(x, 316, 75, 37, 5)
      c.fill()
      c.fillStyle = '#2a2c30'
      for (let b = 0; b < 17; b++)
        c.fillRect(x + 5 + b * 4, 322, 1 + (b % 3), 22)
    }
    for (const x of [145, 367]) {
      c.fillStyle = '#a4aab0'
      for (let n = 0; n < 8; n++) c.fillRect(x - 24 + n * 6, 403, 3, 9)
    }
    c.fillStyle = '#080b10'
    c.fillRect(0, 481, w, 31)
    c.fillStyle = '#414652'
    c.fillRect(0, 482, w, 4)
    c.fillStyle = trim
    c.fillRect(0, 469, w, 4)
    label(c, short[index], 256, 151, 33, light, 'barlow', 110)
  })
  const mat = (map, roughness = 0.84) =>
    new T.MeshStandardMaterial({
      map,
      roughness,
      side: T.DoubleSide,
      vertexColors: true,
      envMapIntensity: 0.74,
      bumpMap: map,
      bumpScale: 0.00022,
    })
  const result = {
    suit: mat(chest),
    sleeve: mat(sleeve),
    pants: mat(pants),
    shell: new T.MeshPhysicalMaterial({
      map: lids,
      roughness: 0.28,
      clearcoat: 0.77,
      metalness: 0.25,
    }),
  }
  cloths.set(index, result)
  return result
}
function weave(c, w, h) {
  // Slightly uneven ripstop threads, double stitching, and compressed
  // puckers along the transverse seams. Keep the weave fixed to the suit.
  for (let x = 0; x < w; x += 13) {
    c.fillStyle = '#0a0c1823'
    c.fillRect(x, 0, 2, h)
    c.fillStyle = '#ffffff12'
    c.fillRect(x + 2, 0, 1, h)
  }
  const seams = w > 520 ? [68, 548, 668] : [120, 416, 678, 937]
  for (const seam of seams) {
    const shade = c.createLinearGradient(0, seam - 12, 0, seam + 8)
    shade.addColorStop(0, '#04060900')
    shade.addColorStop(0.55, '#0507194e')
    shade.addColorStop(0.65, '#ffffff40')
    shade.addColorStop(1, '#00000000')
    c.fillStyle = shade
    c.fillRect(0, seam - 12, w, 20)
    for (let i = 0; i < w; i += 13) {
      c.fillStyle = '#08091470'
      c.fillRect(i, seam, 7, 3)
      c.fillStyle = '#f0efd35e'
      c.fillRect(i, seam + 2, 7, 1.6)
    }
  }

  for (let i = -h; i < w; i += 4) {
    c.strokeStyle = '#00000018'
    c.beginPath()
    c.moveTo(i, 0)
    c.lineTo(i + h, h)
    c.stroke()
    c.strokeStyle = '#ffffff0e'
    c.beginPath()
    c.moveTo(i, h)
    c.lineTo(i + h, 0)
    c.stroke()
  }
}

// Profile and seam coordinates depend on the cut of the garment only.
// Compute these once for each detail level, never while posing the crew.
function pattern(type, count, segments) {
  const torso = type === 0,
    arm = type === 1
  return Array.from({ length: segments + 1 }, (_, j) => {
    const t = arm ? (j / segments) * 1.139 - 0.139 : j / segments
    const joint = Math.exp(-((t - 0.5) ** 2) * 88)
    let w, h
    if (torso) {
      w =
        0.179 -
        0.029 * Math.sin(t * Math.PI * 1.98) +
        0.008 * Math.sin(t * Math.PI)
      h =
        0.127 +
        0.013 * Math.cos(t * 8.4) +
        0.012 * Math.exp(-77 * (t - 0.7) ** 2)
      if (t > 0.82) {
        w *= 1 - ((t - 0.82) / 0.18) ** 2 * 0.52
        h *= 1 - ((t - 0.82) / 0.18) ** 2 * 0.38
      }
      if (t < 0.08) w *= 0.85 + 1.875 * t
    } else if (arm) {
      // The armhole, deltoid and sleeve are one uninterrupted surface.
      const cap = Math.sqrt(
        clamp(1 - (Math.min(0, t - 0.044) / 0.183) ** 2, 0.022, 1),
      )
      w =
        (0.08 +
          0.009 * Math.sin(t * 11.1) -
          0.03 * t +
          0.008 * Math.exp(-40 * t * t) +
          0.009 * joint) *
        cap
      h = w * (1.046 + 0.042 * Math.cos(4 * t))
    } else {
      w =
        0.106 +
        0.009 * Math.sin(t * 10.8) -
        0.046 * t -
        0.005 * joint +
        0.006 * Math.exp(-145 * (t - 0.72) ** 2)
      h = w * 1.057
    }
    const cuff = Math.exp(-205 * (t - 0.891) ** 2)
    const waist = Math.exp(-110 * (t - 0.316) ** 2)
    const crease = torso
      ? 0.016 + 0.052 * waist
      : 0.026 + joint * 0.054 + 0.029 * cuff
    const cowl = torso ? Math.exp(-42 * (t - 0.99) ** 2) : 0
    const root = arm ? Math.exp(-45 * t * t) : 0
    const falloff = Math.exp(-22 * (t - 0.95) ** 2)

    // Interleave the ring direction, radii, pleat, shading and flank
    // widths. Keep the five seed-dependent inputs out of the pose loop.
    const shape = new Float64Array((count + 1) * 8)
    const waves = new Float64Array((count + 1) * 5)
    for (let i = 0, k = 0, l = 0; i <= count; i++, k += 8, l += 5) {
      const sn = Math.sin((TAU * i) / count - Math.PI / 2)
      const cs = Math.cos((TAU * i) / count - Math.PI / 2)
      shape[k] = sn
      shape[k + 1] = cs
      shape[k + 2] = w * sn
      shape[k + 3] = h * cs
      shape[k + 4] = 0.5 + 0.5 * Math.sin(166 * t + sn * 1.4)
      shape[k + 5] = torso
        ? 0.22 * Math.abs(sn) + cowl * (0.69 - 0.31 * Math.abs(sn))
        : 0.16 * root
      shape[k + 6] = 1 + (torso ? 0.15 * cs * cs : 0)
      shape[k + 7] = 1 + (torso ? 0.18 * sn * sn : 0)
      waves[l] = t * 62 + sn * 2.92 + cs * 1.83
      waves[l + 1] = t * 24 + cs * 2.21
      waves[l + 2] = t * 51 - sn * 2.4
      waves[l + 3] = t * 111 + sn * 3.52 + cs * 3.04
      waves[l + 4] = 0.5 + 0.5 * Math.cos(t * 14 - sn * 1.8)
    }
    return { t, shape, waves, crease, root, joint, waist, cuff, falloff }
  })
}

// Each mechanic has distinct ripples. Cache just the two seeded terms
// for each vertex. Reuse is independent of time, orientation and bend.
function folds(rows, seed, dest) {
  for (let j = 0, n = 0; j < rows.length; j++) {
    const v = rows[j].waves
    for (let k = 0; k < v.length; k += 5) {
      dest[n++] =
        (Math.sin(v[k] + seed) * Math.sin(v[k + 1] - seed) +
          0.71 * Math.cos(v[k + 2] + seed)) *
        rows[j].crease
      dest[n++] = Math.sin(v[k + 3] + seed) * v[k + 4]
    }
  }
}

// Match indexed, area-weighted normals, including accumulation order,
// without traversing unused capacity or dispatching per-attribute methods.
function clothNormals(p, n, ix, length, vertices, count) {
  n.fill(0, 0, vertices * 3)
  for (let i = 0; i < length; i += 3) {
    const a = ix[i] * 3,
      b = ix[i + 1] * 3,
      c = ix[i + 2] * 3
    const ux = p[c] - p[b],
      uy = p[c + 1] - p[b + 1],
      uz = p[c + 2] - p[b + 2]
    const vx = p[a] - p[b],
      vy = p[a + 1] - p[b + 1],
      vz = p[a + 2] - p[b + 2]
    const x = uy * vz - uz * vy,
      y = uz * vx - ux * vz,
      z = ux * vy - uy * vx
    n[a] += x
    n[a + 1] += y
    n[a + 2] += z
    n[b] += x
    n[b + 1] += y
    n[b + 2] += z
    n[c] += x
    n[c + 1] += y
    n[c + 2] += z
  }
  for (let i = 0; i < vertices * 3; i += 3) {
    const x = n[i],
      y = n[i + 1],
      z = n[i + 2],
      s = 1 / (Math.sqrt(x * x + y * y + z * z) || 1)
    n[i] = x * s
    n[i + 1] = y * s
    n[i + 2] = z * s
  }
  // Weld the duplicate UV seam after normalisation, as in the original.
  for (let a = 0; a < vertices * 3; a += (count + 1) * 3) {
    const b = a + 3 * count
    const x = n[a] + n[b],
      y = n[a + 1] + n[b + 1],
      z = n[a + 2] + n[b + 2]
    const s = 1 / (Math.sqrt(x * x + y * y + z * z) || 1)
    n[a] = n[b] = x * s
    n[a + 1] = n[b + 1] = y * s
    n[a + 2] = n[b + 2] = z * s
  }
}

// Radii vary around the perimeter and from ring to ring. V follows
// longitudinal distance so a seam folds across a bent joint with the suit.
export function wardrobe(root, detailed) {
  const count = detailed ? 20 : 10,
    segments = detailed ? 42 : 17
  const section = (count + 1) * (segments + 1)
  const rings = []
  const P = V(),
    Y = V(),
    X = V(),
    Z = V(),
    v1 = V(),
    v2 = V(),
    d1 = V(),
    d2 = V(),
    rp = V(),
    normal = V()
  for (let type = 0; type < 3; type++) {
    const n = type === 0 ? 20 : 40
    const geo = new T.BufferGeometry(),
      size = n * section
    const xyz = new T.BufferAttribute(new Float32Array(size * 3), 3)
    xyz.setUsage(T.DynamicDrawUsage)
    const tint = new T.BufferAttribute(new Float32Array(size * 3), 3)
    const normals = new T.BufferAttribute(new Float32Array(size * 3), 3)
    normals.setUsage(T.DynamicDrawUsage)
    tint.setUsage(T.DynamicDrawUsage)
    const uv = new T.BufferAttribute(new Float32Array(size * 2), 2),
      ix = new Uint16Array(n * count * segments * 6)
    let index = 0
    for (let m = 0, k = 0; m < n; m++)
      for (let j = 0; j <= segments; j++)
        for (let i = 0; i <= count; i++, k++) {
          uv.setXY(
            k,
            type === 0 ? i / count : 1 - i / count,
            type === 0 ? j / segments : 1 - j / segments,
          )
          if (j < segments && i < count) {
            ix[index++] = k
            ix[index++] = k + 1
            ix[index++] = k + 1 + count
            ix[index++] = k + 1
            ix[index++] = k + count + 2
            ix[index++] = k + 1 + count
          }
        }
    geo.setAttribute('normal', normals)
    geo.setAttribute('position', xyz)
    geo.setAttribute('uv', uv)
    geo.setAttribute('color', tint)
    geo.setIndex(new T.BufferAttribute(ix, 1))
    const o = new T.Mesh(geo)
    o.castShadow = o.receiveShadow = true
    o.frustumCulled = false
    root.add(o)
    rings[type] = {
      geo,
      xyz,
      tint,
      normals,
      o,
      index: 0,
      rows: pattern(type, count, segments),
      seeds: new Float64Array(n).fill(NaN),
      creases: new Float64Array(size * 2),
    }
  }
  const start = (kit) => {
    for (const [i, k] of rings.entries()) {
      k.index = 0
      k.o.material = [kit.suit, kit.sleeve, kit.pants][i]
    }
  }
  // A curved spine and four continuous limb surfaces per person.
  function dress(type, a, b, c, right, size, seed) {
    const batch = rings[type],
      { rows, seeds, creases } = batch
    const slot = batch.index / section
    if (seeds[slot] !== seed) {
      folds(rows, seed, creases.subarray(batch.index * 2))
      seeds[slot] = seed
    }
    const xyz = batch.xyz.array,
      tint = batch.tint.array
    let index = batch.index * 3,
      crease = batch.index * 2
    const torso = type === 0,
      arm = type === 1
    v1.subVectors(b, a)
    v2.subVectors(c, b)
    d1.copy(v1).normalize()
    d2.copy(v2).normalize()
    rp.copy(right)
    normal.crossVectors(d1, d2)
    if (!torso && normal.lengthSq() > 0.008) {
      normal.normalize()
      if (normal.dot(right) < 0) normal.negate()
      rp.copy(normal)
    }
    // The joint broadens at the outside as the fabric compresses on the
    // inside. Blend over a larger span on deep bends to avoid hard creases.
    const flex = clamp((1 - d1.dot(d2)) * 0.68, 0, 1)
    const width = torso ? 0.25 : 0.25 + 0.106 * flex
    for (let j = 0; j <= segments; j++) {
      const { shape, t, joint, waist, cuff, root, falloff } = rows[j],
        f = t * 2
      const turn = clamp((t - 0.5) / width + 0.5, 0, 1)
      const rounded = turn > 0 && turn < 1
      if (rounded)
        P.copy(b)
          .addScaledVector(v1, -width * (1 - turn) ** 2)
          .addScaledVector(v2, width * turn * turn)
      else if (t <= 0.5) P.copy(a).addScaledVector(v1, f)
      else P.copy(b).addScaledVector(v2, f - 1)
      Y.copy(d1).lerp(d2, turn).normalize()
      Z.crossVectors(rp, Y).normalize()
      X.crossVectors(Y, Z)
      const inward = Math.sign(Z.dot(d2) - Z.dot(d1))
      const pinchScale = joint * flex
      for (let k = 0; k < shape.length; k += 8) {
        const sn = shape[k],
          cs = shape[k + 1]
        const pinch = pinchScale * Math.max(0, inward * cs)
        const guard = torso ? 0 : Math.max(0, -inward * cs) * joint
        const detail =
          0.045 * guard * shape[k + 4] +
          creases[crease++] +
          creases[crease++] *
            (0.017 + 0.043 * pinch + 0.025 * waist + 0.013 * cuff)
        const bulge = (1 + detail - 0.18 * pinch + 0.092 * guard * flex) * size
        const x = shape[k + 2] * bulge * shape[k + 6],
          y = shape[k + 3] * bulge * shape[k + 7]
        const underarm = arm ? root * (sn * X.y + cs * Z.y) : 0
        const occlusion = torso
          ? shape[k + 5]
          : shape[k + 5] + 0.36 * pinch + 0.179 * falloff
        const shade = clamp(
          0.86 + detail * 3.86 - occlusion - 0.111 * joint + underarm * 0.23,
          0.18,
          1.065,
        )
        xyz[index] = P.x + x * X.x + y * Z.x
        xyz[index + 1] = P.y + x * X.y + y * Z.y
        xyz[index + 2] = P.z + x * X.z + y * Z.z
        tint[index] = tint[index + 1] = tint[index + 2] = shade
        index += 3
      }
    }
    batch.index += section
  }
  function end() {
    for (const b of rings) {
      const indices = (b.index / section) * count * segments * 6
      b.geo.setDrawRange(0, indices)
      clothNormals(
        b.xyz.array,
        b.normals.array,
        b.geo.index.array,
        indices,
        b.index,
        count,
      )
      updateBatch(b.xyz, b.index)
      updateBatch(b.tint, b.index)
      updateBatch(b.normals, b.index)
    }
  }
  return { start, dress, end }
}
