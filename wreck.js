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
      // Pack three independent masks. A brush along the wall leaves long
      // rubber deposits (green) and broken parallel paint chips (red).
      // Only crushed resin exposes the hairline fractures (blue).
      g.fillStyle = '#000'
      g.fillRect(0, 0, w, h)
      g.globalCompositeOperation = 'lighter'
      function stroke(x, y, u, v, width, color) {
        g.strokeStyle = color
        g.lineWidth = width
        for (const dx of [0, x < 0 || u < 0 ? w : -w]) {
          if (
            (dx && Math.min(x + dx, u + dx) > w) ||
            (dx && Math.max(x + dx, u + dx) < 0)
          )
            continue
          g.beginPath()
          g.moveTo(x + dx, y)
          g.lineTo(u + dx, v)
          g.stroke()
        }
      }
      for (let j = 0; j < 180; j++) {
        const x = random() * w,
          y = random() * h,
          length = 22 + random() ** 1.6 * 400
        const rise = (random() - 0.58) * 0.057,
          width = 3 + 14 * random()
        stroke(x, y, x + length, y + length * rise, width, '#001700')
        for (let i = 0; i < 17; i++) {
          const lead = random() * length,
            run = (length - lead) * random() ** 1.7
          const v = y + (random() - 0.5) * width
          const grit = random()
          stroke(
            x + lead,
            v + rise * lead,
            x + lead + run,
            v + rise * (lead + run) + random() * 1.7 - 0.85,
            grit > 0.74 ? 0.7 + random() * 1.6 : random() * 3.6 + 0.85,
            grit > 0.975 ? '#da0000' : grit > 0.74 ? '#570000' : '#003c00',
          )
        }
      }
      function crack(x, y, angle, steps) {
        for (let j = 0; j < steps; j++) {
          const len = 2 + 15 * random(),
            a = angle + random() - 0.5,
            u = x + len * Math.cos(a),
            v = y + len * Math.sin(a)
          stroke(x, y, u, v, steps > 5 ? 1.8 : 1, '#0000ff')
          if (steps > 6 && random() < 0.17) crack(u, v, a + random() * 2 - 1, 5)
          x = u
          y = v
        }
      }
      for (let j = 0; j < 27; j++)
        crack(random() * w, random() * h, random() * 6.28, 16)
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
  // PhysicalMaterial.clone() resets custom shader defines.
  if (m.defines?.APEX_CAR) mat.defines = { ...mat.defines, APEX_CAR: 1 }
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
    vec3 marks=texture2D(scarMap,smear).rgb;
    vec3 grit=texture2D(scarMap,smear*vec2(2.71,3.28)+.134).rgb;
    float abrasion=smoothstep(.012,.32,vDamage);
    float soot=smoothstep(.18,.82,vDamage*.46+marks.g*.65+grit.g*.29)*abrasion;
    float chip=smoothstep(.31,.78,vDamage*.28+marks.r+.7*grit.r)*abrasion;
    float torn=smoothstep(.54,.86,vDamage*.68+marks.g*.31+grit.g*.22+marks.r*.17)*abrasion;
    float split=marks.b*smoothstep(.5,.87,vDamage);
    float rim=texture2D(scarMap,smear+vec2(.001,.002)).b*max(0.,1.-split)*smoothstep(.54,.84,vDamage);
    // Twill underneath the paint. Fade it before it aliases in replay.
    vec2 cord=vec2(smear.x+.49*smear.y,smear.x-.49*smear.y)*145.;
    vec2 weave=cos(6.283185*cord);
    float cloth=mix(.5,.5+.25*(weave.x+weave.y),1.-smoothstep(.14,.59,length(fwidth(cord))));
    float dust=clamp(chip*.38+rim*.18,0.,1.);
    float mask=max(max(soot*.92,torn),max(chip,split));
    vec3 surface=mix(diffuseColor.rgb,vec3(.009,.009,.011),soot*.97);
    surface=mix(surface,vec3(.007,.009,.013)+cloth*.024,torn);
    surface=mix(surface,vec3(.48,.444,.362),dust);
    diffuseColor.rgb=mix(surface,vec3(.001),split);
   `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.83-.21*torn,mask);',
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
          #include <normal_fragment_maps>
          float gritHeight=mask*(.07*marks.r-.11*split+.037*grit.g+.01*cloth);
          normal=normalize(normal+vec3(-dFdx(gritHeight),dFdy(gritHeight),0.));
        `,
        )
        .replace(
          '#include <lights_physical_fragment>',
          `
          #include <lights_physical_fragment>
          #ifdef USE_CLEARCOAT
            material.clearcoat *= 1.0-mask;
          #endif
        `,
        )
  }
  mat.customProgramCacheKey = () => 'impact-v5:' + m.customProgramCacheKey()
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
      // Hub displacement, camber and steering are applied once in the
      // carrier rig. Only buckle the spans, leaving both ends seated.
      const f = src.attributes.carrier?.getX(i) ?? sat((u - 0.14) / 0.57)
      const flex = Math.sin(Math.PI * f) * linkDamage * linkDamage
      vy = flex * (0.046 - 0.099 * smooth(y, 0.295, 0.458))
      vz = flex * (0.014 + 0.048 * shift[2])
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
        const crimp = crease * crumple * h.fold * (panel ? 0.75 : 0.48)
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
          const joint = (front ? -z : z) * 26 + 7 * y + 4 * x + (h?.angle || 0)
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
// Find a surviving face on the nose skin, then follow its barycentric
// coordinates through the crush. The real nose may move by almost half
// a metre and may twist in opposite directions above and below a fold.
function noseMount(shapes, mode, point) {
  const tri = new T.Triangle(),
    q = V(),
    weights = V(),
    full = V()
  let best = 0.12 * 0.12,
    hit
  for (const { source, twisted, link, panel } of shapes) {
    if (link || panel) continue
    const base = source[mode] || source[0]
    if (!base.boundingBox) base.computeBoundingBox()
    if (base.boundingBox.min.z > -2.65 || !base.index) continue
    const p = base.attributes.position,
      ix = base.index.array
    const target = (twisted || base).attributes.position
    for (let j = 0; j < ix.length; j += 3) {
      const a = ix[j],
        b = ix[j + 1],
        c = ix[j + 2]
      if (p.getZ(a) > -2.06 || Math.abs(p.getX(a)) > 0.26) continue
      tri.setFromAttributeAndIndices(p, a, b, c)
      tri.closestPointToPoint(point, q)
      const cost = point.distanceToSquared(q)
      if (cost >= best || !tri.getBarycoord(q, weights)) continue
      best = cost
      full
        .fromBufferAttribute(target, a)
        .multiplyScalar(weights.x)
        .addScaledVector(tri.b.fromBufferAttribute(target, b), weights.y)
        .addScaledVector(tri.c.fromBufferAttribute(target, c), weights.z)
      hit = { base: q.clone(), full: full.clone() }
    }
  }
  return hit
}

function fracture(car, d, fields, shifts, shapes, mode) {
  let seed = 0
  const rand = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const points = [],
    colors = [],
    anchors = []
  const graphite = [0.016, 0.017, 0.021],
    dark = [0.005, 0.005, 0.007],
    edge = [0.066, 0.064, 0.059],
    shiny = [0.22, 0.195, 0.152],
    core = [0.104, 0.086, 0.063]
  function tri(a, b, c, t) {
    points.push(...a, ...b, ...c)
    colors.push(...t, ...t, ...t)
  }
  function skin(a, b, c, f, t) {
    tri(a, b, c, t)
    tri(c, b, f, t)
  }
  // Two skins turn together until the fold. Short staggered, peeled plies
  // and the narrow intervening core are visible along the fracture face.
  function rip(x, y, z, sx, sy, sz, width, axis, count = 16, mount) {
    const v = V(sx, sy, sz),
      across = V(...axis).normalize(),
      up = v.clone().cross(across).normalize()
    const start = points.length
    const length = v.length(),
      thickness = Math.min(0.009, width * 0.057)
    const kink = rand() * 6.28,
      tipAngle = (rand() - 0.5) * 0.49
    const fiber = v.clone().normalize()
    const asPoint = (q) => [q.x, Math.max(0.026, q.y), q.z]
    let prev
    for (let i = 0; i <= count; i++) {
      const f = i / count - 0.5
      const root = V(x, y, z)
        .addScaledVector(across, width * f)
        .addScaledVector(fiber, -0.012)
      const chord =
        0.73 +
        0.14 * Math.sin(kink + 5 * f) +
        0.07 * Math.cos(14 * f) +
        0.09 * (rand() - 0.5)
      const fold = root
        .clone()
        .addScaledVector(v, 0.37)
        .addScaledVector(up, 0.006 * Math.cos(6 * f + kink))
      const end = root
        .clone()
        .addScaledVector(v, chord)
        .addScaledVector(
          up,
          tipAngle * length + 0.006 * Math.sin(kink + 13 * f),
        )
      const a = asPoint(root),
        b = asPoint(fold),
        c = asPoint(end)
      const d = asPoint(end.clone().addScaledVector(up, thickness))
      const e = asPoint(fold.clone().addScaledVector(up, thickness))
      const g = asPoint(root.clone().addScaledVector(up, thickness))
      if (prev) {
        skin(prev.a, a, prev.b, b, dark)
        skin(prev.b, b, prev.c, c, graphite)
        skin(prev.c, c, prev.d, d, i % 3 === 0 ? edge : core)
        skin(prev.d, d, prev.e, e, graphite)
        skin(prev.e, e, prev.g, g, dark)
        if (rand() < 0.69) {
          const chip = end
            .clone()
            .addScaledVector(fiber, 0.008 + rand() ** 2 * 0.046)
            .addScaledVector(up, 0.009 + rand() * 0.016)
          tri(prev.d, d, asPoint(chip), rand() < 0.18 ? edge : graphite)
          tri(
            d,
            asPoint(chip),
            asPoint(chip.clone().addScaledVector(across, 0.0015)),
            rand() < 0.13 ? shiny : edge,
          )
        }
      }
      if (i === 0 || i === count) {
        skin(a, b, g, e, edge)
        skin(b, c, e, d, edge)
      }
      prev = { a, b, c, d, e, g }
    }
    if (mount)
      anchors.push({
        start,
        end: points.length,
        delta: mount.base.sub(mount.full),
      })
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
      const span = (h?.side === s ? 0.095 : 0.18) + 0.055 * rand()
      for (let i = 0; i < 4; i++) {
        const point = V(s * 0.09, 0.18 + 0.017 * i, -2.58 + 0.079 * i)
        const mount = noseMount(shapes, mode, point)
        const root = mount?.full || point
        rip(
          root.x,
          root.y,
          root.z,
          s * span * (0.6 + rand() * 0.55),
          clamp((rand() - 0.5) * load * 0.16 - 0.023, -0.066, 0.103),
          0.068 * (h?.dz ?? 0) + 0.041 * (rand() - 0.5),
          0.082,
          [0, 0, 1],
          10,
          mount,
        )
      }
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
        0.11 + 0.164 * rand(),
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
        0.102 + 0.152 * rand(),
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
  const pos = g.attributes.position
  function follow(phase) {
    if (!anchors.length) return
    for (const { start, end, delta } of anchors) {
      for (let j = start; j < end; j += 3)
        pos.setXYZ(
          j / 3,
          points[j] + (1 - phase) * delta.x,
          points[j + 1] + (1 - phase) * delta.y,
          points[j + 2] + (1 - phase) * delta.z,
        )
    }
    pos.needsUpdate = true
  }
  return { o, follow }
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
        car.remove(edge.o)
        edge.o.geometry.dispose()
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
        if (shape.twisted && !link && hits.length === 1) {
          shape.base = g.attributes.position.array
          shape.full = shape.twisted.attributes.position.array.slice()
        }
      }
      if (d?.strikes) edge = fracture(car, d, fields, shifts, shapes, mode)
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
      edge?.follow(phase)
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
    ax.userData.airLoss = flat
    w.rotation.x = spin
    if (!def) {
      ax.rotation.set(0, angle, 0, 'YZX')
      return
    }

    ax.position.y += -0.074 * flat - 0.048 * def * fraction
    const front = key[0] === 'F'
    const lean = 0.72 * Math.tanh(1.42 * camber * fraction)
    const toe = clamp(
      angle * (1 - def * fraction * 0.92) + skew * fraction,
      front ? -0.66 : -0.38,
      front ? 0.66 : 0.38,
    )
    const side = Math.sign(ax.position.x)
    // A broken upright swings around the tether. Once the inner shoulder
    // meets the floor lip, deflect the free end away from the sidepod.
    const offset = x * fraction * side
    const turn = Math.acos(clamp(Math.cos(toe) * Math.cos(lean), -1, 1))
    const sweep = 0.33 * Math.sin(turn) + 0.18 * (Math.cos(turn) - 1)
    const outward = front ? -0.123 : 0.007 + sweep * 0.78
    const moved = front
      ? Math.min(z * fraction, 0.23)
      : Math.max(z * fraction, -0.039)
    ax.position.z += moved
    ax.position.x +=
      side * Math.max(offset, outward * smooth(def * fraction, 0, 0.42))
    ax.rotation.set(0, toe, lean, 'YZX')
  }
  return { damage, wheel, panel }
}
