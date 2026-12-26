// Local failures of the OpenWeld mesh. Never edit the shared original: going
// backwards through a replay or starting another race restores the exact bake.
import * as T from 'three'
import { V, paint, clamp } from './base.js'
import { corners } from './damage.js'
const sat = (x) => clamp(x, 0, 1)
const damaged = new WeakMap()
let scratches
function lacerations() {
  let s = 189
  const random = () => (s = (1664525 * s + 1013904223) >>> 0) / 4294967296
  const t = paint(
    1024,
    512,
    (g, w, h) => {
      g.fillStyle = '#101215'
      g.fillRect(0, 0, w, h)
      // Several scales of abrasion: broad rubber transfer, parallel grooves,
      // fine graphite splinters and branching cracks. Project in chassis space.
      for (let j = 0; j < 900; j++) {
        const x = random() * w,
          y = random() * h
        const L = 12 + random() ** 3 * 390,
          rise = (random() - 0.58) * 0.16
        const b = random()
        g.lineWidth = 1 + random() ** 4 * (b > 0.75 ? 3 : 23)
        g.strokeStyle =
          b < 0.58 ? '#00000070' : b < 0.89 ? '#62493960' : '#efe4d59c'
        g.beginPath()
        g.moveTo(x, y)
        for (let i = 1; i < 7; i++)
          g.lineTo(x + (L * i) / 6, y + (rise * L * i) / 6 + random() * 2)
        g.stroke()
      }
      function crack(x, y, angle, steps) {
        for (let j = 0; j < steps; j++) {
          const len = 3 + 19 * random()
          const a = angle + random() - 0.5,
            u = x + len * Math.cos(a),
            v = y + len * Math.sin(a)
          g.lineWidth = steps > 5 ? 3 : 1.4
          for (let shift of [1, 0]) {
            g.strokeStyle = shift ? '#afb4b9' : 'black'
            g.beginPath()
            g.moveTo(x + shift, y + shift)
            g.lineTo(u + shift, v + shift)
            g.stroke()
          }
          if (steps > 6 && random() < 0.23) crack(u, v, a + random() * 2 - 1, 5)
          x = u
          y = v
        }
      }
      for (let i = 0; i < 35; i++)
        crack(random() * w, random() * h, random() * 6.28, 13)
    },
    true,
  )
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.anisotropy = 8
  return t
}
// The hero reuses the same base materials between races. A shader variant
// must follow livery swaps, including when the material is already mounted.
export function refreshFinish(m) {
  const variant = damaged.get(m)
  if (!variant) return
  if (Boolean(variant.map) !== Boolean(m.map)) variant.needsUpdate = true
  variant.map = m.map
  variant.color.copy(m.color)
}
function scar(m) {
  if (damaged.has(m)) {
    refreshFinish(m)
    return damaged.get(m)
  }
  scratches ??= lacerations()
  const mat = m.clone()
  mat.onBeforeCompile = (s) => {
    // Retain the base finish (including inboard shading) across an impact.
    m.onBeforeCompile(s)
    s.uniforms.scarMap = { value: scratches }
    s.vertexShader =
      'attribute float crush; attribute vec2 scrapeUV; varying float vDamage; varying vec2 vScrape;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvDamage=crush;vScrape=scrapeUV;',
      )
    s.fragmentShader =
      'uniform sampler2D scarMap; varying float vDamage; varying vec2 vScrape;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
    #include <color_fragment>
    vec2 smear=vScrape;
    vec3 scratch=texture2D(scarMap,smear).rgb;
    float mask=smoothstep(.0,.24,vDamage)*smoothstep(.19,.91,vDamage*.89+scratch.r*.65);
    float fibre=sin(450.*(smear.y+smear.x))*.004;
    vec3 exposed=vec3(.011,.012,.016)+fibre+pow(scratch,vec3(1.48))*.83;
    diffuseColor.rgb=mix(diffuseColor.rgb,exposed,mask);
   `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.91,mask);',
        )
  }
  mat.customProgramCacheKey = () => 'impact-v4:' + m.customProgramCacheKey()
  damaged.set(m, mat)
  return mat
}
// A surviving contact stores pressure centre and inward normal in chassis
// coordinates. Separate pressure (crush) from travel (rubber transfer).
const smooth = T.MathUtils.smoothstep
const rest = []
function fieldsFor(d) {
  return (d?.contacts || rest).map((h) => {
    const load = sat((h.force - 1.45) / 17)
    const energy = sat(Math.sqrt(h.kJ / 270))
    const strength = Math.min(1.35, load * 0.57 + energy * 0.78)
    const slide = sat(h.rub / 56)
    const angle = (h.seed & 65535) / 10430
    const tx = h.nz,
      tz = -h.nx
    const direction = Math.sign(tx * h.dx + tz * h.dz) || 1
    const sweeping = slide * (1 - 0.54 * load)
    // Lengthen a scrape along the path of relative motion without
    // carrying the indentation around the entire side of the car.
    const length = 0.43 + strength * 0.81 + sweeping * (h.wall ? 1.47 : 0.82)
    const depth = 0.24 + strength * 0.81
    const radius = 0.16 + strength * 0.47 + 0.055 * slide
    return {
      ...h,
      strength,
      slide,
      angle,
      tx,
      tz,
      direction,
      sweeping,
      extent: 1 / length,
      reach: 1 / depth,
      height: 1 / radius,
      shade: sat((h.force - 1.36) * 0.079 + slide * 0.36),
      fold: 0.021 + strength * 0.11,
      phase: ((h.seed >>> 16) / 65535) * 6.28,
    }
  })
}
// A distorted corner follows its own upright. A frontal hit drives a wheel
// rearward. A side impact folds it inward and changes the toe and camber.
function wheelShift(k, d, fields) {
  const side = k[1] === 'L' ? -1 : 1,
    front = k[0] === 'F'
  const z0 = front ? -1.72 : 1.8
  const fold = sat((d - 0.59) * 2.44)
  let nx = 0,
    nz = 0,
    torque = 0,
    twist = 0,
    best = 0,
    angle = 0
  for (const h of fields) {
    const score =
      h.strength / (0.28 + (h.x - side * 0.82) ** 2 + (h.z - z0) ** 2)
    if (score <= best) continue
    best = score
    nx = h.nx
    nz = h.nz
    angle = h.angle
    torque = clamp(h.nx * (h.z - z0) - h.nz * (h.x - side * 0.82), -1, 1)
    twist = h.dz * 0.36 + 0.24 * Math.cos(h.phase)
  }
  return [
    nx * (0.045 * d + 0.169 * fold) +
      side * fold * (0.032 + 0.035 * Math.sin(angle)),
    (front ? 1 : -1) * (0.073 * d + 0.122 * fold) +
      nz * (0.064 * d + 0.155 * fold) +
      twist * fold * 0.116,
    side * (0.102 * d + 0.485 * fold) +
      torque * (0.21 * d + 0.52 * fold) +
      twist * 0.44 * fold,
    side * (0.153 * d + 0.49 * fold) +
      (0.144 * fold + 0.07 * d) * Math.cos(angle),
  ]
}
// Build damage against the original positions so UV seams and adjacent
// pieces agree. Rebuilding the same snapshot is independent of render order.
function bend(src, d, link, panel, fields, shifts) {
  const p = src.attributes.position
  const crush = new Float32Array(p.count),
    uv = new Float32Array(p.count * 2)
  const linkDamage = link ? d['link' + link] : 0
  const shift = link ? shifts[link] : null
  const frontWing = panel === 'WingL' || panel === 'WingR'
  const tail = panel === 'TailWing'
  let g, pos
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const u = Math.abs(x),
      side = x < 0 ? -1 : 1
    let vx = 0,
      vy = 0,
      vz = 0,
      mask = 0,
      burn = 0,
      sx = 0,
      sy = 0
    if (link) {
      if (!linkDamage) continue
      const f = sat((u - 0.14) / 0.57),
        upper = smooth(y, 0.362, 0.406)
      vx = shift[0] * f * (1 - 0.46 * upper)
      vz = shift[1] * f * (1 - 0.38 * upper)
      vy =
        linkDamage * f * (0.027 - 0.265 * upper) +
        Math.sin(f * Math.PI) * linkDamage * 0.078
      mask = linkDamage * f * 0.76
      sx = z * 1.5 + shift[2]
      sy = y * 1.84 + x * 0.81
    } else {
      // Keep the survival cell, halo and driver clear of displaced bodywork.
      if (!panel && y > 0.74 && z < 1.62) continue
      const nose = smooth(-z, 1.54, 2.62),
        rear = smooth(z, 1.44, 2.46)
      const flank = smooth(u, 0.276, 0.82) * (1 - smooth(y, 0.565, 0.716))
      const free = panel ? 1 : Math.max(nose, rear, flank)
      if (!free) continue
      for (const h of fields) {
        if (frontWing && !h.wing) continue
        const ax = x - h.x,
          ay = y - h.y,
          az = z - h.z
        const across = (ax * h.tx + az * h.tz) * h.direction
        const inward = ax * h.nx + az * h.nz
        const radial = across * h.extent * (across < 0 ? 1 + h.sweeping * 2 : 1)
        const depth = inward * h.reach
        const vertical = ay * h.height
        const r2 = radial * radial + depth * depth + vertical * vertical
        if (r2 >= 1.72) continue
        const w = (1 - r2 / 1.72) ** 2 * free
        const along = across * 0.8 + inward * 0.22
        const crease =
          0.66 * Math.sin(47 * along + 19 * ay + h.phase) +
          0.34 * Math.sin(97 * ay - 61 * inward + 39 * along + h.angle)
        const exposure = h.shade * w * (1.23 + 0.35 * crease)
        if (exposure > burn) {
          burn = exposure
          sx = along * (1.06 - 0.58 * h.slide) + h.angle
          sy =
            ay * 1.73 +
            inward * 0.72 +
            across * (0.13 * Math.cos(h.phase)) +
            h.phase
        }
        mask = 1 - (1 - mask) * (1 - sat(exposure))
        const crumple = w * h.strength * (0.35 + 0.65 * h.strength)
        const amount =
          (panel ? 0.124 : 0.101 + 0.205 * nose + 0.127 * rear) * crumple
        const crimp = crease * crumple * h.fold
        vx += amount * h.nx + crimp * h.tx * 0.44 + crumple * h.dx * 0.034
        vz += amount * h.nz + crimp * h.tz * 0.45 + crumple * h.dz * 0.044
        vy += crimp * (panel ? 0.53 : 0.4) + crumple * (h.y - y) * 0.13
      }
      // End structures collapse through their mounts after the endplate has
      // torn away, even if the initial hit was outboard of the nose cone.
      if (!panel && (nose || rear)) {
        const front = nose > 0,
          k = front ? d.front : d.rear
        if (k) {
          const h = dominant(fields, front ? 1 : -1)
          const offset = h?.x ?? d.hitSide
          const skew = offset * (front ? -0.12 : -0.093)
          const scale = (nose + rear) * k * k
          const joint = (front ? -z : z) * 38 + 11 * y + 7 * x + (h?.angle || 0)
          const knot = Math.sin(joint)
          const drive = h?.strength ?? k
          vx += scale * (skew + 0.026 * knot)
          vz +=
            (front ? 1 : -1) * scale * (0.091 + 0.133 * drive + 0.045 * knot)
          vy += scale * (0.038 * knot - 0.032)
          mask = Math.max(mask, (nose + rear) * k * (0.34 + drive * 0.28))
          if (!burn) {
            sx = x + (h?.angle || 0)
            sy = y * 1.92 + z
          }
        }
      }
      if (tail && d.rear === 0 && !burn) continue
    }
    if (mask <= 0.001 && Math.abs(vx) + Math.abs(vy) + Math.abs(vz) < 0.00005)
      continue
    if (!g) {
      g = src.clone()
      pos = g.attributes.position
    }
    const sideLimit = link ? 0.26 : panel ? 0.18 : 0.23
    pos.setXYZ(
      i,
      x + clamp(vx, -sideLimit, sideLimit),
      Math.max(0.019, y + clamp(vy, -0.26, 0.16)),
      z + clamp(vz, -0.49, 0.49),
    )
    crush[i] = sat(mask)
    uv[2 * i] = sx
    uv[2 * i + 1] = sy
  }
  if (!g) return
  g.setAttribute('crush', new T.BufferAttribute(crush, 1))
  g.setAttribute('scrapeUV', new T.BufferAttribute(uv, 2))
  g.deleteAttribute('normal')
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}
function dominant(fields, end) {
  let best,
    score = -1
  for (const h of fields) {
    if (end > 0 && !h.wing) continue
    const value =
      (h.strength * (h.end === end ? 1 : 0.235)) /
      (1 + Math.abs(h.z + end * 2.43))
    if (value > score) {
      score = value
      best = h
    }
  }
  return best
}
const fractured = new T.MeshStandardMaterial({
  vertexColors: true,
  side: T.DoubleSide,
  roughness: 0.64,
  metalness: 0.33,
})
function fracture(car, d, fields, shifts) {
  let seed = 0
  const rand = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const points = [],
    colors = []
  const graphite = [0.016, 0.017, 0.021],
    edge = [0.129, 0.127, 0.126],
    shiny = [0.36, 0.33, 0.27]
  function tri(a, b, c, t) {
    points.push(...a, ...b, ...c)
    colors.push(...t, ...t, ...t)
  }
  function skin(a, b, c, f, t) {
    tri(a, b, c, t)
    tri(c, b, f, t)
  }
  // A torn sandwich panel has two broken skins, a pale core and long,
  // thin splinters. The jagged free edge remains attached at the root.
  function rip(x, y, z, sx, sy, sz, width, axis, count = 24) {
    const v = V(sx, sy, sz),
      across = V(...axis).normalize(),
      up = v.clone().cross(across).normalize()
    let prev
    for (let i = 0; i <= count; i++) {
      const f = i / count - 0.5
      const root = V(x, y, z).addScaledVector(across, width * f)
      const tip = root
        .clone()
        .addScaledVector(v, 0.58 + 0.33 * Math.sin(f * 8) + 0.34 * rand())
        .addScaledVector(up, 0.04 * (rand() - 0.5))
      const a = root.toArray(),
        b = tip.toArray(),
        c = tip.clone().addScaledVector(up, 0.007).toArray()
      if (prev) {
        skin(
          prev.a,
          a,
          prev.b,
          b,
          rand() < 0.19 ? [0.046, 0.047, 0.058] : graphite,
        )
        skin(prev.b, b, prev.c, c, rand() < 0.25 ? shiny : edge)
        const splint = tip
          .clone()
          .addScaledVector(v, rand() * 0.56)
          .addScaledVector(up, 0.09 * (rand() - 0.4))
        tri(prev.b, c, splint.toArray(), rand() < 0.19 ? edge : graphite)
      }
      prev = { a, b, c }
    }
  }
  // Fracture roots sit on the surviving mounts. Resolve each rip from the
  // hit that separated that panel, not the latest hit on the opposite side.
  for (const s of [-1, 1]) {
    const bit = s < 0 ? 1 : 2
    if (d.broken & bit) {
      const h =
        fields.find((h) => h.wing && h.bits & bit) || dominant(fields, 1)
      seed = ((h?.seed || 1) ^ (bit * 1831565813)) >>> 0
      const load = h?.strength ?? d.front
      const skew = -(h?.x ?? 0) * 0.119 * d.front * d.front
      const span = (h?.side === s ? 0.152 : 0.26) + 0.055 * rand()
      const inset = d.front * d.front * (0.092 + 0.138 * load)
      for (let i = 0; i < 4; i++)
        rip(
          skew + s * 0.044,
          0.129 + i * 0.027,
          -2.514 + inset + i * 0.062,
          s * span * (0.65 + rand() * 0.69),
          clamp((rand() - 0.38) * load * 0.21 - 0.033, -0.078, 0.17),
          0.13 * (h?.dz ?? 0) + 0.095 * (rand() - 0.5),
          0.113,
          [0, 0, 1],
          14 + Math.floor(rand() * 16),
        )
    }
    if (d.broken & 4) {
      const h = fields.find((h) => h.bits & 4) || dominant(fields, -1)
      seed = ((h?.seed || 2) ^ (s * 744373)) >>> 0
      const shift = -0.094 * (h?.x ?? 0),
        dz = (h?.dz ?? 0) * 0.074
      rip(
        s * 0.066 + shift,
        0.28,
        1.884,
        s * (0.046 + 0.082 * rand()),
        0.171 + 0.205 * rand(),
        dz - 0.049,
        0.199,
        [0, 0, 1],
      )
      rip(
        s * 0.121 + shift,
        0.26,
        2.02,
        s * (0.117 + 0.202 * rand()),
        0.093 + 0.161 * rand(),
        dz + 0.136,
        0.11,
        [0, 0, 1],
      )
      rip(
        s * 0.205,
        0.095,
        2.074,
        s * 0.05,
        0.042,
        0.18 + 0.238 * rand(),
        0.34,
        [1, 0, 0],
      )
    }
    for (const a of ['F', 'R']) {
      const k = a + (s > 0 ? 'R' : 'L'),
        d0 = d['link' + k]
      if (d0 < 0.48) continue
      const z = a === 'F' ? -1.72 : 1.804
      const h = fields
        .filter((h) => h.side === s)
        .sort((x, y) => Math.abs(x.z - z) - Math.abs(y.z - z))[0]
      seed = ((h?.seed || 3) ^ Math.round(z * 84912)) >>> 0
      const [xx, zz] = shifts[k]
      rip(
        s * 0.46,
        0.28,
        z,
        0.28 * s + xx * 0.66,
        0.024 + 0.123 * rand(),
        zz * 0.6,
        0.051,
        [0, 1, 0],
        14,
      )
      rip(
        s * 0.52,
        0.175,
        z + 0.172,
        0.16 * s + 0.6 * xx,
        0.061 + 0.103 * rand(),
        zz * 0.38,
        0.041,
        [0, 0, 1],
        9,
      )
    }
  }
  // Only a contact that reaches the floor edge can delaminate it.
  for (const h of fields) {
    if (
      h.strength < 0.32 ||
      Math.abs(h.z) > 1.68 ||
      Math.abs(h.x) < 0.52 ||
      h.y > 0.505
    )
      continue
    seed = h.seed
    const count = 1 + Math.floor(h.strength * 2.6)
    for (let j = 0; j < count; j++) {
      const z = clamp(
        h.z + (rand() - 0.5) * (0.35 + 0.81 * h.slide),
        -1.03,
        1.32,
      )
      rip(
        h.side * 0.72,
        0.084,
        z,
        h.side * (0.108 + 0.125 * rand()),
        (rand() - 0.23) * 0.154 * h.strength,
        h.dz * 0.171,
        0.143 + rand() * 0.22,
        [0, 0, 1],
        12,
      )
    }
  }
  if (!points.length) return
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  const o = new T.Mesh(g, fractured)
  o.castShadow = o.receiveShadow = true
  car.add(o)
  return o
}
// Use the simulation clock, including during a slow or reversed replay.
// Energy is dissipated over the first fraction of a second after contact.
function settle(h, time) {
  if (!h || time == null) return 1
  const u = clamp((time - h.t) / (0.066 + 0.04 * sat(h.normal / 32)), 0, 1)
  return 0.165 + 0.835 * (1 - (1 - u) ** 2)
}
export function damageVisuals(car, links, levels, nodes, panels = {}) {
  const shapes = []
  const lod = new Map(levels.map(([o, low, high]) => [o, [high, low]]))
  for (const [part, group] of Object.entries({
    Body: car,
    ...links,
    ...panels,
  })) {
    for (const o of group.children) {
      if (!o.isMesh || !o.geometry.attributes.color) continue
      shapes.push({
        o,
        m: o.material,
        source: lod.get(o) || [o.geometry],
        link: links[part] ? part.slice(4) : null,
        panel: panels[part] ? part : null,
      })
    }
  }
  let last,
    edge,
    history = null,
    fields = rest,
    shifts = {},
    nose,
    tail,
    fraction = 1
  function damage(d, far = false, time) {
    const hits = d?.contacts || rest
    const mode = +(far && lod.size > 0)
    const code = d?.strikes
      ? [
          mode,
          d.strikes,
          d.broken,
          d.hitSide,
          d.hitEnd,
          d.front,
          d.rear,
          d.floor,
          d.scuffL,
          d.scuffR,
          ...corners.map((k) => Math.round(d['link' + k] * 32)),
        ].join(' ')
      : String(mode)
    const phase = hits.length === 1 ? settle(hits[0], time) : 1
    if (last !== code || history !== hits) {
      last = code
      history = hits
      fields = fieldsFor(d)
      nose = dominant(fields, 1)
      tail = dominant(fields, -1)
      shifts = {}
      if (d?.strikes)
        for (const k of corners)
          shifts[k] = wheelShift(k, d['link' + k], fields)
      if (edge) {
        car.remove(edge)
        edge.geometry.dispose()
        edge = null
      }
      for (const shape of shapes) {
        const { o, m, source, link, panel } = shape
        shape.twisted?.dispose()
        const g = source[mode] || source[0]
        const active =
          d?.strikes &&
          (!link || d['link' + link]) &&
          (!panel ||
            !(d.broken & (panel === 'WingL' ? 1 : panel === 'WingR' ? 2 : 4)))
        shape.twisted = active ? bend(g, d, link, panel, fields, shifts) : null
        o.material = shape.twisted ? scar(m) : m
        o.geometry = shape.twisted || g
        shape.full = shape.base = null
        if (shape.twisted && hits.length === 1) {
          shape.base = g.attributes.position.array
          shape.full = shape.twisted.attributes.position.array.slice()
        }
      }
      if (d?.strikes) edge = fracture(car, d, fields, shifts)
      fraction = 1
    }
    if (phase !== fraction) {
      for (const { twisted, base, full } of shapes)
        if (full) {
          const attr = twisted.attributes.position,
            p = attr.array
          for (let i = 0; i < p.length; i++)
            p[i] = base[i] + (full[i] - base[i]) * phase
          attr.needsUpdate = true
        }
      fraction = phase
    }
  }
  function panel(section, i, d) {
    const rear = i === 2,
      side = i === 0 ? -1 : 1,
      h = rear ? tail : nose
    const lever = h?.x ?? 0
    const stress = ((rear ? d?.rear : d?.front) || 0) * fraction
    const flex = stress * (rear ? 1 : 0.52 + 0.48 * side * lever)
    section.rotation.set(
      0,
      (rear ? 0.117 * lever : -side * 0.023) * flex,
      (rear ? -0.17 * lever : -side * 0.089) * flex,
    )
  }
  function wheel(k, w, d, angle, spin) {
    const key = k[0] + k.slice(-1),
      def = d?.['link' + key] || 0
    const [x, z, skew, camber] = shifts[key] || [0, 0, 0, 0]
    const flat = (d?.['loss' + key] || 0) * fraction
    const ax = w.parent
    ax.position.fromArray(nodes[k])
    ax.position.x += x * fraction
    ax.position.z += z * fraction
    ax.position.y +=
      0.012 * Math.sin(spin * 2) * flat - 0.074 * flat - 0.048 * def * fraction
    ax.rotation.set(0, angle + skew * fraction, camber * fraction, 'YZX')
    ax.scale.set(1 + flat * 0.12, 1 - 0.245 * flat, 1)
    w.rotation.x = spin
  }
  return { damage, wheel, panel }
}
