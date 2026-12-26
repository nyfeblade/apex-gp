// Wrap fabric, seams and team artwork on continuous sections of the suit.
// A single dynamic mesh per crew deforms around the knees and elbows.
import * as T from 'three'
import { V, paint, label, lerp, clamp } from './base.js'
import { names, swatch, short } from './originals.js'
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
    crest(front - 83, 182, 1.36)
    label(c, short[index], front + 85, 176, 72, 'white', 'barlow', 135)
    label(c, 'MOTORSPORT', front + 88, 221, 22, 'white', 'cond', 130)
    crest(rear, 213, 2.37)
    label(c, names[index].toUpperCase(), rear, 370, 68, light, 'barlow', 345)
    label(c, 'FORMULA    /    RACING', rear, 435, 27, light, 'cond', 303)
    for (const x of [front - 114, front + 114]) {
      strip(x - 37, 290, 74, 33, black)
      label(c, 'RACE', x, 305, 25, light, 'barlow', 62)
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
      label(c, short[index], x, 315, 46, light, 'barlow', 133)
      rect(x - 80, 362, 160, 38, dark)
      label(c, 'PERFORMANCE', x, 379, 27, light, 'cond', 143)
      c.save()
      c.translate(x, 815)
      c.rotate(Math.PI / 2)
      label(c, 'RACE', 0, 0, 39, light, 'barlow', 116)
      c.restore()
      for (let i = 0; i < 4; i++) rect(x - 57, 866 + i * 15, 114, 6, trim)
    }
    weave(c, w, h)
  })
  const pants = paint(512, 1024, (c, w, h) => {
    c.fillStyle = index === 0 ? team : dark
    c.fillRect(0, 0, w, h)
    for (let x of [0, 256, 512]) {
      c.fillStyle = black
      c.fillRect(x - 43, 0, 86, h)
      c.fillStyle = trim
      c.fillRect(x - 31, 0, 5, h)
    }
    for (let x of [128, 384]) {
      c.fillStyle = '#151922'
      c.beginPath()
      c.roundRect(x - 118, 331, 236, 312, 56)
      c.fill()
      for (let j = 0; j < 9; j++) {
        c.fillStyle = '#ffffff15'
        c.fillRect(x - 92, 386 + 23 * j, 184, 6)
      }
      label(c, short[index], x, 727, 64, light, 'barlow', 135)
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
    c.save()
    c.translate(676, 260)
    c.scale(1.32, 1.35)
    badge(c, index)
    c.restore()
    label(c, short[index], 766, 406, 47, light, 'barlow', 165)
    for (const x of [51, 462]) {
      c.fillStyle = '#050609'
      c.fillRect(x - 50, 192, 100, 41)
      label(c, short[index], x, 212, 39, light, 'barlow', 88)
    }
    for (const x of [0, 256, 512, 768]) {
      c.fillStyle = trim
      c.fillRect(x - 6, 45, 12, 77)
    }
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
      roughness: 0.24,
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
// Radii vary around the perimeter and from ring to ring. V follows
// longitudinal distance so a seam folds across a bent joint with the suit.
export function wardrobe(root, detailed) {
  const count = detailed ? 20 : 10,
    segments = detailed ? 42 : 17
  const rings = [[], [], []]
  for (let type = 0; type < 3; type++) {
    const n = type === 0 ? 20 : 40
    const geo = new T.BufferGeometry(),
      size = n * (count + 1) * (segments + 1)
    const xyz = new T.BufferAttribute(new Float32Array(size * 3), 3)
    xyz.setUsage(T.DynamicDrawUsage)
    const tint = new T.BufferAttribute(new Float32Array(size * 3), 3)
    const uv = new T.BufferAttribute(new Float32Array(size * 2), 2),
      ix = []
    for (let m = 0, k = 0; m < n; m++)
      for (let j = 0; j <= segments; j++)
        for (let i = 0; i <= count; i++, k++) {
          uv.setXY(
            k,
            type === 0 ? i / count : 1 - i / count,
            type === 0 ? j / segments : 1 - j / segments,
          )
          if (j < segments && i < count)
            ix.push(
              k,
              k + 1,
              k + 1 + count,
              k + 1,
              k + count + 2,
              k + 1 + count,
            )
        }
    geo.setAttribute('position', xyz)
    geo.setAttribute('uv', uv)
    geo.setAttribute('color', tint)
    geo.setIndex(ix)
    const o = new T.Mesh(geo)
    o.castShadow = o.receiveShadow = true
    o.frustumCulled = false
    root.add(o)
    rings[type] = { geo, xyz, tint, o, index: 0 }
  }
  const trig = Array.from({ length: count + 1 }, (_, i) => [
    Math.sin((TAU * i) / count - Math.PI / 2),
    Math.cos((TAU * i) / count - Math.PI / 2),
  ])
  const start = (kit) => {
    for (const [i, k] of rings.entries()) {
      k.index = 0
      k.o.material = [kit.suit, kit.sleeve, kit.pants][i]
    }
  }
  // A curved spine and four continuous limb surfaces per person.
  function dress(type, a, b, c, right, size, seed) {
    const batch = rings[type],
      { xyz, tint } = batch
    const torso = type === 0,
      arm = type === 1
    const v1 = b.clone().sub(a),
      v2 = c.clone().sub(b),
      d1 = v1.clone().normalize(),
      d2 = v2.clone().normalize()
    const rp = right.clone()
    // Parallel transport around the bend keeps the seam on the outside.
    const normal = d1.clone().cross(d2)
    if (!torso && normal.lengthSq() > 0.008) {
      normal.normalize()
      if (normal.dot(right) < 0) normal.negate()
      rp.copy(normal)
    }
    // The joint broadens at the outside as the fabric compresses on the
    // inside. Blend over a larger span on deep bends to avoid hard creases.
    const flex = clamp((1 - d1.dot(d2)) * 0.68, 0, 1)
    const width = torso ? 0.25 : 0.25 + 0.106 * flex
    const P = V(),
      Y = V(),
      X = V(),
      Z = V()
    for (let j = 0; j <= segments; j++) {
      const t = arm ? (j / segments) * 1.139 - 0.139 : j / segments,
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
      const joint = Math.exp(-((t - 0.5) ** 2) * 88)
      let w, h
      if (torso) {
        w =
          0.184 -
          0.029 * Math.sin(t * Math.PI * 1.98) +
          0.008 * Math.sin(t * Math.PI)
        h =
          0.132 +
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
            0.006 * Math.sin(t * 11.1) -
            0.03 * t +
            0.008 * Math.exp(-40 * t * t) +
            0.004 * joint) *
          cap
        h = w * (1.046 + 0.042 * Math.cos(4 * t))
      } else {
        w = 0.106 + 0.011 * Math.sin(t * 10.8) - 0.043 * t - 0.004 * joint
        h = w * 1.057
      }
      const cuff = Math.exp(-205 * (t - 0.891) ** 2)
      const waist = Math.exp(-110 * (t - 0.316) ** 2)
      const crease = torso
        ? 0.016 + 0.052 * waist
        : 0.026 + joint * 0.054 + 0.029 * cuff
      const inward =
        Math.sign(normal.dot(rp)) * Math.sign(Z.dot(d2) - Z.dot(d1))
      const cowl = torso ? Math.exp(-42 * (t - 0.99) ** 2) : 0
      const root = arm ? Math.exp(-45 * t * t) : 0
      const falloff = Math.exp(-22 * (t - 0.95) ** 2)
      for (let i = 0; i <= count; i++) {
        const [sn, cs] = trig[i]
        const pinch = joint * flex * Math.max(0, inward * cs)
        const fold =
          Math.sin(t * 62 + sn * 2.92 + cs * 1.83 + seed) *
            Math.sin(t * 24 + cs * 2.21 - seed) +
          0.71 * Math.cos(t * 51 - sn * 2.4 + seed)
        const crinkle =
          Math.sin(t * 111 + sn * 3.52 + cs * 3.04 + seed) *
          (0.5 + 0.5 * Math.cos(t * 14 - sn * 1.8))
        const detail =
          fold * crease +
          crinkle * (0.017 + 0.043 * pinch + 0.025 * waist + 0.013 * cuff)
        const bulge = (1 + detail - 0.13 * pinch + 0.048 * joint * flex) * size
        const x = w * sn * bulge,
          y = h * cs * bulge
        const underarm = arm ? root * (sn * X.y + cs * Z.y) : 0
        // Occlusion from the helmet, armpits, cuffs and the inside of
        // the joint gives the seams depth even under a diffuse sky.
        const occlusion = torso
          ? 0.22 * Math.abs(sn) + cowl * (0.69 - 0.31 * Math.abs(sn))
          : 0.16 * root + 0.36 * pinch + 0.179 * falloff
        const shade = clamp(
          0.86 + detail * 3.86 - occlusion - 0.111 * joint + underarm * 0.23,
          0.18,
          1.065,
        )
        const k = batch.index++
        xyz.setXYZ(
          k,
          P.x + x * X.x + y * Z.x,
          P.y + x * X.y + y * Z.y,
          P.z + x * X.z + y * Z.z,
        )
        tint.setXYZ(k, shade, shade, shade)
      }
    }
  }
  function end() {
    for (const b of rings) {
      const indices =
        (b.index / ((count + 1) * (segments + 1))) * count * segments * 6
      b.geo.setDrawRange(0, indices)
      b.xyz.needsUpdate = b.tint.needsUpdate = true
      b.geo.computeVertexNormals()
      // The first and last vertices share position but have different UVs.
      // Weld their normals to remove the travelling light seam on bent arms.
      const normal = b.geo.attributes.normal
      const n = V(),
        m = V()
      for (let i = 0; i < b.index; i += count + 1) {
        n.fromBufferAttribute(normal, i)
        m.fromBufferAttribute(normal, i + count)
        n.add(m).normalize()
        normal.setXYZ(i, n.x, n.y, n.z)
        normal.setXYZ(i + count, n.x, n.y, n.z)
      }
    }
  }
  return { start, dress, end }
}
