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
      'attribute float crush; attribute vec2 scrapeUV; attribute vec2 rupture; varying vec2 vFault; varying float vDamage; varying vec2 vScrape;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvDamage=crush;vScrape=scrapeUV;vFault=rupture;',
      )
    s.fragmentShader =
      'uniform sampler2D scarMap; varying vec2 vFault; varying float vDamage; varying vec2 vScrape;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
    #include <color_fragment>
    vec2 smear=vScrape;
    vec3 marks=texture2D(scarMap,smear).rgb;
    vec3 grit=texture2D(scarMap,smear*vec2(2.93,3.62)+.134).rgb;
    vec3 shards=texture2D(scarMap,smear.yx*vec2(-2.7,2.31)+.27).rgb;
    float abrasion=smoothstep(.029,.35,vDamage);
    float soot=smoothstep(.12,.77,vDamage*.29+marks.g*.74+grit.g*.36)*abrasion;
    float chip=smoothstep(.16,.62,vDamage*.093+marks.r+.81*grit.r)*abrasion;
    float crushLine=smoothstep(.21,.92,vFault.y)*smoothstep(.08,.44,vDamage);
    float splitWidth=.00048+.018*crushLine*crushLine;
    float splintered=abs(vFault.x+(.005*marks.g+.006*shards.g-.006*grit.g)*crushLine)
                   -splitWidth*(.67+.58*marks.g+.48*grit.r+.21*shards.b);
    float aaScar=clamp(.68*fwidth(splintered),.0004,.008);
    float breach=(1.-smoothstep(-aaScar,aaScar,splintered))*smoothstep(.012,.29,crushLine);
    float fray=(1.-smoothstep(.0,.002+splitWidth*.41+aaScar,abs(splintered)))*crushLine;
    // Separated plies have ragged lips; the broken coating drops
    // away in clusters instead of leaving a solid, painted black line.
    float island=(marks.g+.54*grit.g+.62*shards.g+.35*shards.r);
    float spall=(1.-smoothstep(.005,.042,splintered))*smoothstep(.38,.97,island)*crushLine;
    float flake=smoothstep(.47,.82,vDamage*.36+marks.g*.54+grit.g*.29+marks.r*.15)*abrasion;
    float torn=max(max(flake,spall),crushLine*(1.-smoothstep(.0,.014+splitWidth,splintered)));
    float split=max(marks.b,grit.b*.57)*smoothstep(.28,.74,vDamage);
    float rim=texture2D(scarMap,smear+vec2(.001,.002)).b*max(0.,1.-split)*smoothstep(.28,.8,vDamage);
    // Orthogonal bundles of dry carbon under eroded resin. A thin pale
    // perimeter catches the light on broken fibres and exposed primer.
    vec2 cord=vec2(smear.x+.49*smear.y,smear.x-.49*smear.y)*145.;
    vec2 weave=cos(6.283185*cord);
    float cloth=mix(.5,.5+.25*(weave.x+weave.y),1.-smoothstep(.14,.59,length(fwidth(cord))));
    float dust=clamp(chip*.72+rim*.52+.53*fray*(.22+grit.g+marks.r)+spall*(.22+grit.r),0.,1.);
    float mask=max(max(soot*.88,torn),max(chip,split));
    vec3 surface=mix(diffuseColor.rgb,vec3(.007,.008,.011),soot*.92);
    surface=mix(surface,vec3(.005,.008,.012)+cloth*.035,torn);
    surface=mix(surface,vec3(.37,.383,.374),dust);
    diffuseColor.rgb=mix(surface,vec3(.002,.003,.005)+.044*grit.r+.008*cloth,max(split,breach));
   `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.76-.19*torn,mask);',
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
          #include <normal_fragment_maps>
          float gritHeight=mask*(.14*marks.r-.29*split+.07*grit.g+.05*cloth+.52*fray-.45*breach);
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
        .replace(
          '#include <opaque_fragment>',
          `
          outgoingLight*=1.-.68*breach-.13*split;
          #include <opaque_fragment>
        `,
        )
  }
  mat.customProgramCacheKey = () => 'impact-v6:' + m.customProgramCacheKey()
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
      // A brittle crease radiates from the impact line. Its direction,
      // width and depth depend on the tangential load and compression.
      slope: 0.21 * Math.sin(angle) + 0.08 * direction,
      bias: 0.024 * Math.cos(angle * 3.08),
      width: 0.07 + 0.078 * strength,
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
function xyz(p) {
  return !p.isInterleavedBufferAttribute &&
    p.itemSize === 3 &&
    p.array instanceof Float32Array
    ? p.array
    : null
}
// Impact geometry uses plain XYZ floats. Accumulate the same area-weighted
// face normals in index order as Three, but only triangles adjoining a
// reshaded vertex need to contribute. The authored normal is still used
// on every uncrushed seam, including the packed normal on OpenWeld meshes.
// Detached wings omit the pressure mask and rebuild the entire surface.
export function impactNormals(g, crush = null) {
  const p = g.attributes.position
  const original = g.attributes.normal
  const blend = original && crush
  g.deleteAttribute('normal')
  const pos = xyz(p)
  if (!g.index || !pos) {
    g.computeVertexNormals()
  } else {
    const ix = g.index.array
    const n = new Float32Array(pos.length)
    for (let t = 0; t < ix.length; t += 3) {
      const i = ix[t],
        j = ix[t + 1],
        k = ix[t + 2]
      if (blend && crush[i] <= 0.004 && crush[j] <= 0.004 && crush[k] <= 0.004)
        continue
      const a = i * 3,
        b = j * 3,
        c = k * 3
      const bx = pos[b],
        by = pos[b + 1],
        bz = pos[b + 2]
      const cx = pos[c] - bx,
        cy = pos[c + 1] - by,
        cz = pos[c + 2] - bz
      const ax = pos[a] - bx,
        ay = pos[a + 1] - by,
        az = pos[a + 2] - bz
      const x = cy * az - cz * ay,
        y = cz * ax - cx * az,
        z = cx * ay - cy * ax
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
    for (let i = 0; i < n.length; i += 3) {
      if (blend && crush[i / 3] <= 0.004) continue
      const x = n[i],
        y = n[i + 1],
        z = n[i + 2]
      const scale = 1 / (Math.sqrt(x * x + y * y + z * z) || 1)
      n[i] *= scale
      n[i + 1] *= scale
      n[i + 2] *= scale
    }
    g.setAttribute('normal', new T.BufferAttribute(n, 3))
  }
  if (!blend) return
  const out = g.attributes.normal.array
  const packed =
    original.normalized &&
    !original.isInterleavedBufferAttribute &&
    original.itemSize === 3 &&
    original.array instanceof Int8Array
  const values = original.array
  for (let i = 0; i < crush.length; i++) {
    const load = crush[i]
    if (load >= 0.27) continue
    const j = i * 3
    let x = packed ? Math.max(values[j] / 127, -1) : original.getX(i)
    let y = packed ? Math.max(values[j + 1] / 127, -1) : original.getY(i)
    let z = packed ? Math.max(values[j + 2] / 127, -1) : original.getZ(i)
    if (load > 0.004) {
      const alpha = smooth(load, 0.004, 0.27)
      x += (out[j] - x) * alpha
      y += (out[j + 1] - y) * alpha
      z += (out[j + 2] - z) * alpha
      const scale = 1 / (Math.sqrt(x * x + y * y + z * z) || 1)
      x *= scale
      y *= scale
      z *= scale
    }
    out[j] = x
    out[j + 1] = y
    out[j + 2] = z
  }
}

// Build damage against the original positions so UV seams and adjacent
// pieces agree. Rebuilding the same snapshot is independent of render order.
function bend(src, d, link, panel, fields, shifts) {
  const p = src.attributes.position
  const positions = xyz(p)
  // Most batches remain intact. Allocate a private copy of only the
  // geometry and auxiliary buffers the pressure field actually reaches.
  let crush, fault
  const linkDamage = link ? d['link' + link] : 0
  const shift = link ? shifts[link] : null
  const frontWing = panel === 'WingL' || panel === 'WingR'
  const tail = panel === 'TailWing'
  const faceHit = dominant(fields, 1),
    rearHit = dominant(fields, -1)
  const first = fields[0]
  // The continuous chart is anchored in the original carbon lay-up.
  // Vertices beyond the loaded zone still need UVs: otherwise scratches
  // shoot diagonally off to the origin across the last strip of triangles.
  const originU = first?.angle || 0,
    originV = first?.phase || 0
  let g, pos
  for (let i = 0; i < p.count; i++) {
    const x = positions ? positions[i * 3] : p.getX(i),
      y = positions ? positions[i * 3 + 1] : p.getY(i),
      z = positions ? positions[i * 3 + 2] : p.getZ(i)
    const u = Math.abs(x),
      side = x < 0 ? -1 : 1
    let vx = 0,
      vy = 0,
      vz = 0,
      mask = 0,
      burn = 0,
      faultDepth = 0,
      distance = 0
    if (link) {
      if (!linkDamage) continue
      // Hub displacement, camber and steering are applied once in the
      // carrier rig. Only buckle the spans, leaving both ends seated.
      const f = src.attributes.carrier?.getX(i) ?? sat((u - 0.14) / 0.57)
      const flex = Math.sin(Math.PI * f) * linkDamage * linkDamage
      vy = flex * (0.046 - 0.099 * smooth(y, 0.295, 0.458))
      vz = flex * (0.014 + 0.048 * shift[2])
      mask = linkDamage * f * 0.76
    } else {
      // Keep the survival cell, halo and driver clear of displaced bodywork.
      if (!panel && y > 0.74 && z < 1.62) continue
      // Keep inboard wishbone pick-ups in the survival cell. The
      // crushable structures start on the *outboard* side of those mounts.
      const nose = smooth(-z, 2.065, 2.83),
        rear = smooth(z, 1.85, 2.66)
      const flank = smooth(u, 0.276, 0.82) * (1 - smooth(y, 0.565, 0.716))
      // The fixed ends of the upper rear stays curl inwards with the
      // broken upright. A stationary overhang would cut the inner sidewall.
      if (!panel && z > 1.37 && z < 2.2 && u > 0.3 && y > 0.21) {
        const stay =
          smooth(z, 1.37, 1.59) *
          (1 - smooth(z, 1.89, 2.2)) *
          smooth(u, 0.3, 0.57) *
          smooth(y, 0.21, 0.34)
        vx -= side * 0.045 * stay * ((side < 0 ? d.linkRL : d.linkRR) || 0)
      }
      const free = panel
        ? 1
        : Math.max(nose, rear, flank * (1 - smooth(Math.abs(z), 1.22, 1.6)))
      if (!free && !vx) continue
      for (let j = 0; j < fields.length; j++) {
        const h = fields[j]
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
        // Plastic collapse is strongest in the direction of the impact.
        // The rotation either side of the shear line is bounded: even a
        // deep dent must not turn all the fine tessellation into saw teeth.
        const axis =
          ay +
          across * h.slope +
          h.bias +
          0.038 * Math.sin(5 * across + h.phase) +
          0.012 * Math.sin(17 * across + h.angle)
        const edge = axis / h.width
        const bevel = 1 / (1 + edge * edge)
        const pressure = w * h.strength * (0.52 + 0.48 * h.strength)
        const exposure = h.shade * w * (0.89 + 0.36 * bevel)
        const section = nose + rear
        if (exposure > burn) {
          burn = exposure
          distance = axis
          faultDepth =
            pressure * (1 - 0.58 * smooth(Math.abs(across), 0.38, 1.05))
        }
        mask = 1 - (1 - mask) * (1 - sat(exposure))
        // Transfer load into the sidepod skin. Keep shear much smaller
        // than normal travel, especially on the thin floor and end fences.
        const amount =
          pressure * ((panel ? 0.085 : 0.078 + 0.016 * section) + 0.056 * bevel)
        const crimp = edge * bevel * pressure
        vx += amount * h.nx + 0.006 * crimp * h.tx + pressure * h.dx * 0.018
        vz += amount * h.nz + 0.006 * crimp * h.tz + pressure * h.dz * 0.018
        vy += 0.015 * crimp + pressure * (h.y - y) * 0.05
      }
      // End structures collapse through their mounts after the endplate has
      // torn away, even if the initial hit was outboard of the nose cone.
      if (!panel && (nose || rear)) {
        const front = nose > 0,
          k = front ? d.front : d.rear
        if (k) {
          const h = front ? faceHit : rearHit
          const offset = h?.x ?? d.hitSide
          const scale = (nose + rear) * k * k
          const drive = Math.min(1.24, h?.strength ?? k)
          const station = (front ? -z : z) - (front ? 2.48 : 2.24)
          const joint =
            station +
            0.105 * x +
            0.067 * (y - 0.23) +
            0.028 * Math.sin((h?.phase || 0) + 18 * x)
          const lip = joint / (0.058 + Math.abs(joint))
          vx -= scale * (offset * (front ? 0.062 : 0.043) + 0.016 * lip)
          vz += (front ? 1 : -1) * scale * (0.066 + 0.082 * drive)
          vy += scale * (0.031 * lip - 0.046)
          mask = Math.max(mask, (nose + rear) * k * (0.21 + drive * 0.26))
          const pressure = (nose + rear) * k * (0.55 + 0.76 * drive)
          if (front) {
            distance = joint
            faultDepth = Math.max(faultDepth, pressure)
          } else faultDepth = 0
        }
      }
      if (tail && d.rear === 0 && !burn) continue
    }
    if (mask <= 0.001 && Math.abs(vx) + Math.abs(vy) + Math.abs(vz) < 0.00005)
      continue
    if (!g) {
      g = src.clone()
      pos = g.attributes.position
      crush = new Float32Array(p.count)
      fault = new Float32Array(p.count * 2)
    }
    // Soft travel limits prevent accumulated contacts from punching a
    // mount through the body or flattening a curved shell to a clip plane.
    const limit = link ? 0.26 : panel ? 0.145 : 0.205
    const dx = limit * Math.tanh(vx / limit),
      dy = 0.122 * Math.tanh(vy / 0.122),
      dz = 0.31 * Math.tanh(vz / 0.31)
    pos.setXYZ(i, x + dx, Math.max(0.019, y + dy), z + dz)
    crush[i] = sat(mask)
    fault[2 * i] = distance
    fault[2 * i + 1] = sat(faultDepth)
  }
  if (!g) return
  const uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    const x = positions ? positions[i * 3] : p.getX(i),
      y = positions ? positions[i * 3 + 1] : p.getY(i),
      z = positions ? positions[i * 3 + 2] : p.getZ(i)
    uv[2 * i] = z * 0.62 + x * 0.84 + originU
    uv[2 * i + 1] = y * 1.8 + x * 0.156 + z * 0.061 + originV
  }
  g.setAttribute('crush', new T.BufferAttribute(crush, 1))
  g.setAttribute('rupture', new T.BufferAttribute(fault, 2))
  g.setAttribute('scrapeUV', new T.BufferAttribute(uv, 2))
  impactNormals(g, crush)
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

// Authoring order keeps adjacent facets together. An index of short runs
// culls whole regions during mount lookups. Only intact geometry goes in
// this cache. It can be shared by successive contacts, rewinds and repairs.
const boundsByMesh = new WeakMap()
const runLength = 3 * 32
const mountReach = 0.084
function compileSurface(base) {
  let boxes = boundsByMesh.get(base)
  if (boxes) return boxes
  const p = base.attributes.position,
    ix = base.index.array
  const pos = xyz(p)
  boxes = new Float64Array(6 * Math.ceil(ix.length / runLength))
  for (let k = 0, b = 0; k < ix.length; k += runLength, b += 6) {
    let minX = Infinity,
      minY = Infinity,
      minZ = Infinity,
      maxX = -Infinity,
      maxY = -Infinity,
      maxZ = -Infinity
    const end = Math.min(k + runLength, ix.length)
    for (let j = k; j < end; j++) {
      const i = ix[j]
      const x = pos ? pos[i * 3] : p.getX(i)
      const y = pos ? pos[i * 3 + 1] : p.getY(i)
      const z = pos ? pos[i * 3 + 2] : p.getZ(i)
      minX = Math.min(minX, x)
      minY = Math.min(minY, y)
      minZ = Math.min(minZ, z)
      maxX = Math.max(maxX, x)
      maxY = Math.max(maxY, y)
      maxZ = Math.max(maxZ, z)
    }
    boxes[b] = minX - mountReach
    boxes[b + 1] = minY - mountReach
    boxes[b + 2] = minZ - mountReach
    boxes[b + 3] = maxX + mountReach
    boxes[b + 4] = maxY + mountReach
    boxes[b + 5] = maxZ + mountReach
  }
  boundsByMesh.set(base, boxes)
  return boxes
}

// Find a surviving skin triangle. Follow its barycentric coordinates
// through the deformation instead of anchoring a torn flange in free air.
function skinMount(shapes, mode, point) {
  const tri = new T.Triangle(),
    q = V(),
    weights = V(),
    full = V()
  let best = mountReach * mountReach,
    hit
  for (const { source, twisted, link, panel } of shapes) {
    if (link || panel) continue
    const base = source[mode] || source[0]
    if (!base.boundingBox) base.computeBoundingBox()
    if (!base.index || base.boundingBox.distanceToPoint(point) ** 2 > best)
      continue
    const p = base.attributes.position,
      ix = base.index.array
    const target = (twisted || base).attributes.position
    const boxes = compileSurface(base)
    for (let k = 0, b = 0; k < ix.length; k += runLength, b += 6) {
      if (
        point.z < boxes[b + 2] ||
        point.z > boxes[b + 5] ||
        point.x < boxes[b] ||
        point.x > boxes[b + 3] ||
        point.y < boxes[b + 1] ||
        point.y > boxes[b + 4]
      )
        continue
      const end = Math.min(k + runLength, ix.length)
      for (let j = k; j < end; j += 3) {
        const a = ix[j],
          b = ix[j + 1],
          c = ix[j + 2]
        if (
          point.z < Math.min(p.getZ(a), p.getZ(b), p.getZ(c)) - mountReach ||
          point.z > Math.max(p.getZ(a), p.getZ(b), p.getZ(c)) + mountReach ||
          point.x < Math.min(p.getX(a), p.getX(b), p.getX(c)) - mountReach ||
          point.x > Math.max(p.getX(a), p.getX(b), p.getX(c)) + mountReach
        )
          continue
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
  }
  return hit
}

function fracture(car, d, fields, shapes, mode) {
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
    points.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2])
    colors.push(t[0], t[1], t[2], t[0], t[1], t[2], t[0], t[1], t[2])
  }
  function skin(a, b, c, f, t) {
    tri(a, b, c, t)
    tri(c, b, f, t)
  }
  // Two skins turn together until the fold. Short staggered, peeled plies
  // and the narrow intervening core are visible along the fracture face.
  function rip(x, y, z, sx, sy, sz, width, axis, count = 16) {
    const mount = skinMount(shapes, mode, V(x, y, z))
    if (!mount) return
    const v = V(sx, sy, sz),
      across = V(...axis).normalize(),
      up = v.clone().cross(across).normalize()
    const start = points.length
    const length = v.length(),
      thickness = Math.min(0.0045, width * 0.039)
    const kink = rand() * 6.28,
      tipAngle = (rand() - 0.5) * 0.49
    const fiber = v.clone().normalize()
    const asPoint = (q) => [q.x, Math.max(0.019, q.y), q.z]
    let prev
    for (let i = 0; i <= count; i++) {
      const f = i / count - 0.5
      const root = mount.full
        .clone()
        .addScaledVector(across, width * f)
        .addScaledVector(fiber, -0.008 * Math.abs(2 * f))
      const chord =
        0.73 +
        0.14 * Math.sin(kink + 5 * f) +
        0.07 * Math.cos(14 * f) +
        0.18 * (rand() - 0.5)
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
            .addScaledVector(fiber, 0.005 + rand() ** 2 * 0.028)
            .addScaledVector(up, 0.002 + rand() * 0.012)
          tri(prev.d, d, asPoint(chip), rand() < 0.18 ? edge : graphite)
          const split = chip.clone().addScaledVector(up, 0.003 + rand() * 0.004)
          tri(prev.c, c, asPoint(split), dark)
          tri(
            c,
            asPoint(split),
            asPoint(split.clone().addScaledVector(across, 0.0012)),
            edge,
          )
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
    anchors.push({
      start,
      end: points.length,
      delta: mount.base.sub(mount.full),
      root: mount.full,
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
        rip(
          point.x,
          point.y,
          point.z,
          s * span * (0.6 + rand() * 0.55),
          clamp((rand() - 0.5) * load * 0.16 - 0.023, -0.066, 0.103),
          0.068 * (h?.dz ?? 0) + 0.041 * (rand() - 0.5),
          0.082,
          [0, 0, 1],
          10,
        )
      }
    }
    if (d.broken & 4) {
      const h = fields.find((h) => h.bits & 4) || dominant(fields, -1)
      seed = ((h?.seed || 2) ^ (s * 744373)) >>> 0
      const shift = -0.032 * (h?.x ?? 0),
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
        0.135,
        [1, 0, 0],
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
        h.side * 0.837,
        0.081,
        z,
        h.side * (0.108 + 0.125 * rand()),
        (rand() - 0.23) * 0.154 * h.strength,
        h.dz * 0.171,
        0.078 + rand() * 0.12,
        [0, 0, 1],
        12,
      )
    }
  }
  // Clip the centreline of a fracture to each surviving triangle. These
  // torn plies terminate on the actual bent skin, including through replays.
  // Only expose the painted flanks and crash cone, never brake hardware,
  // suspension or clearances inside the monocoque.
  function peel({ source, twisted, link, panel }) {
    if (!twisted || link || panel) return
    const base = source[mode] || source[0]
    const triangles = base.index?.array
    if (!triangles || !base.attributes.normal) return
    const p = base.attributes.position,
      skin = twisted.attributes.position,
      stress = twisted.attributes.rupture
    const normal = V(),
      tangent = V(),
      across = V()
    function cross(a, b) {
      const da = stress.getX(a),
        db = stress.getX(b)
      const f = da / (da - db)
      function on(data) {
        return V()
          .fromBufferAttribute(data, a)
          .lerp(V().fromBufferAttribute(data, b), f)
      }
      return {
        full: on(skin),
        base: on(p),
        strength: T.MathUtils.lerp(stress.getY(a), stress.getY(b), f),
      }
    }
    const pressure = stress.array
    let budget = 92
    for (let i = 0; i < triangles.length && budget; i += 3) {
      const a = triangles[i],
        b = triangles[i + 1],
        c = triangles[i + 2]
      if (
        Math.max(
          pressure[2 * a + 1],
          pressure[2 * b + 1],
          pressure[2 * c + 1],
        ) < 0.36
      )
        continue
      const sa = pressure[2 * a] > 0,
        sb = pressure[2 * b] > 0,
        sc = pressure[2 * c] > 0
      if (sa === sb && sb === sc) continue
      const x = p.getX(a),
        z = p.getZ(a),
        y = p.getY(a)
      const cone = z < -2.24 && Math.abs(x) < 0.185
      if (
        !cone &&
        (Math.abs(x) < 0.57 || Math.abs(z) > 1.17 || y < 0.17 || y > 0.596)
      )
        continue
      normal.fromBufferAttribute(base.attributes.normal, a)
      if (
        cone
          ? normal.y < 0.28 && normal.x * Math.sign(x) < 0.57
          : normal.x * Math.sign(x) < 0.48
      )
        continue
      const A = sa !== sb ? cross(a, b) : cross(a, c)
      const B = sb !== sc ? cross(b, c) : cross(a, c)
      const load = Math.min(A.strength, B.strength)
      if (load < 0.34) continue
      tangent.subVectors(B.full, A.full)
      const span = tangent.length()
      if (span < 0.002 || span > 0.184) continue
      tangent.normalize()
      across.crossVectors(normal, tangent).normalize()
      if ((cone ? across.z : across.y) < 0) across.negate()
      const strips = Math.ceil(span / 0.024)
      for (let k = 0; k < strips && budget; k++) {
        const root = A.full.clone().lerp(B.full, (k + 0.5) / strips)
        const delta = A.base
          .clone()
          .lerp(B.base, (k + 0.5) / strips)
          .sub(root)
        const force = smooth(load, 0.3, 1)
        const width = span / strips
        const bend = (rand() < 0.4 ? -1 : 1) * (0.28 + 0.93 * rand())
        const size = (0.002 + 0.016 * force) * (0.37 + rand())
        const start = points.length
        // Plies peel in the travel direction, with a narrow ochre core and
        // unbound silver filaments. End each one in its own intact skin.
        const off = (u, v, w) =>
          root
            .clone()
            .addScaledVector(tangent, u)
            .addScaledVector(across, v)
            .addScaledVector(normal, w * (cone ? 0.24 : 0.52))
            .toArray()
        const back = off(-0.52 * width, 0, -0.0022),
          front = off(0.52 * width, 0, -0.0022)
        const mid = off(0.17 * width, bend * size * 0.25, size * 0.55)
        const tip = off(0.34 * width + 0.011 * force, bend * size, size)
        const lip = off(
          0.49 * width + 0.011 * force,
          bend * size + 0.0018,
          size * 0.85,
        )
        tri(back, front, mid, dark)
        tri(back, mid, tip, rand() < 0.67 ? graphite : edge)
        tri(mid, tip, lip, rand() < 0.7 ? core : edge)
        tri(mid, lip, front, graphite)
        if (rand() < 0.83) {
          const fiber = off(
            0.49 * width + size * 0.9,
            bend * size + 0.004 * rand(),
            size * 1.31,
          )
          tri(tip, lip, fiber, rand() < 0.37 ? shiny : edge)
        }
        anchors.push({ start, end: points.length, delta, root })
        budget--
      }
    }
  }
  seed = fields[0]?.seed || 1
  if (!mode && fields.some((h) => h.strength > 0.42))
    for (const shape of shapes) peel(shape)
  if (!points.length) return
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  const o = new T.Mesh(g, fractured)
  o.name = 'Exposed carbon plies'
  o.castShadow = o.receiveShadow = true
  car.add(o)
  const pos = g.attributes.position
  function follow(phase) {
    if (!anchors.length) return
    // Peel outwards at the same instant as the parent structure crushes.
    // Both endpoints come from this immutable snapshot, even on rewind.
    const grow = 0.23 + 0.77 * phase
    for (const { start, end, delta, root } of anchors) {
      const x = root.x * (1 - grow) + (1 - phase) * delta.x
      const y = root.y * (1 - grow) + (1 - phase) * delta.y
      const z = root.z * (1 - grow) + (1 - phase) * delta.z
      for (let j = start; j < end; j += 3)
        pos.setXYZ(
          j / 3,
          x + points[j] * grow,
          Math.max(0.019, y + points[j + 1] * grow),
          z + points[j + 2] * grow,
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
        shape.full = shape.base = shape.peak = null
        if (shape.twisted && !link && hits.length === 1) {
          shape.base = g.attributes.position.array
          shape.full = shape.twisted.attributes.position.array.slice()
          shape.peak = shape.twisted.attributes.crush.array.slice()
        }
      }
      if (d?.strikes) edge = fracture(car, d, fields, shapes, mode)
      fraction = 1
    }
    if (phase !== fraction) {
      for (const { twisted, base, full, peak } of shapes)
        if (full) {
          const attr = twisted.attributes.position,
            p = attr.array
          for (let i = 0; i < p.length; i++)
            p[i] = base[i] + (full[i] - base[i]) * phase
          attr.needsUpdate = true
          const scar = twisted.attributes.crush
          for (let i = 0; i < peak.length; i++) scar.array[i] = peak[i] * phase
          scar.needsUpdate = true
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
    // Rotate about the pylon feet, not the centre of the car. A modest
    // yaw of the surviving rear wing otherwise tears both mounts free.
    if (rear && flex) {
      section.position
        .set(0, 0.305, 2.08)
        .applyQuaternion(section.quaternion)
        .negate()
      section.position.y += 0.305
      section.position.z += 2.08
    }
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
  // Compile the same materials a collision will use. These temporary
  // meshes only identify shader variants. They never enter the scene or
  // touch the visible car's geometry, livery, or contact history.
  function damagePreview() {
    const preview = new T.Group()
    const seen = new Set()
    // Prepare the intact high-detail support index during the menu's
    // shader preview. Lower LODs and unpreviewed rigs build it on demand.
    for (const { source, m, link, panel } of shapes) {
      if (!link && !panel && source[0].index) compileSurface(source[0])
      if (seen.has(m)) continue
      seen.add(m)
      preview.add(new T.Mesh(source[0], scar(m)))
    }
    if (shapes.length) preview.add(new T.Mesh(shapes[0].source[0], fractured))
    return preview
  }
  return { damage, wheel, panel, damagePreview }
}
