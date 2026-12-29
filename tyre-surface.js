// The source lathe closes at +Z. Atan2's default cut is on the opposite
// side, which used to squeeze an entire circumference into one strip.
import * as T from 'three'
import { rainTread } from './rain-tread.js'
import { clamp } from './base.js'
export function unwrapTyre(g, half) {
  const { position: p, uv } = g.attributes
  let count = 0
  // The tyre shell precedes the two independent bead rings in both meshes.
  // Count crown vertices rather than assuming a particular radial LOD.
  for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 0.0001) count++
  if (count < 3) return
  const stride = 14
  // Extend the chart down the flank, in metres from the 344 mm mould
  // shoulder. X alone doubles back at the widest point of the sidewall
  // and stretches a single texel over the entire face of the casing.
  const shoulder = half - 0.008
  for (let i = 0; i < count * stride; i++) {
    const v = Math.floor(i / stride) / (count - 1)
    const x = p.getX(i)
    const d = Math.max(0, 0.344 - Math.hypot(p.getY(i), p.getZ(i)))
    const u = Math.min(1, Math.abs(x) / shoulder) + 5 * d
    uv.setXY(i, 0.5 + 0.5 * Math.sign(x) * u, v)
  }
}

// An unwrapped sheet shared by every car. R is abrasion, GB encode the
// slopes of torn grains, A is the bloom left by the mould release and
// heat cycles. Smooth noise is periodic in wheel angle. The scales are
// independent of the torn rubber so a new slick has character too.
function granules() {
  const W = 384,
    H = 1536,
    field = new Float32Array(W * H)
  let seed = 387123
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < 27800; i++) {
    // Larger rolls of pickup collect on the shoulders. Their wider
    // patches survive minification in the external chase camera.
    const roll = i < 310
    const cx =
        (roll ? 0.5 + (i % 2 ? 1 : -1) * (0.27 + random() * 0.18) : random()) *
        W,
      cy = random() * H
    const scale = random() ** 4,
      r = roll ? 2.9 + random() * 5.7 : 0.54 + scale * 2.63,
      len = roll ? 4 + random() * 19 : 1.3 + random() * (3 + scale * 12)
    const slant = (0.5 - cx / W) * 0.68 + random() * 0.26 - 0.13
    const mass = (0.3 + random() * 0.64) * (random() < 0.28 ? -0.58 : 1)
    for (let y = Math.ceil(cy - len); y < cy + len; y++) {
      const t = (y - cy) / len,
        xc = cx + slant * (y - cy) + 0.36 * t * t
      const offset = ((y + H) % H) * W
      for (
        let x = Math.max(0, Math.ceil(xc - r));
        x < Math.min(W, xc + r);
        x++
      ) {
        const d = (x - xc) / r
        field[offset + x] +=
          mass * Math.max(0, 1 - t * t - d * d) * (0.71 + 0.49 * random())
      }
    }
  }
  const bytes = new Uint8ClampedArray(W * H * 4)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x,
        a = field[i]
      bytes[4 * i] = 80 + a * 156
      bytes[4 * i + 1] =
        128 +
        127 * (field[x === 0 ? i : i - 1] - field[x === W - 1 ? i : i + 1])
      bytes[4 * i + 2] =
        128 +
        207 * (field[(i + W * H - W) % (W * H)] - field[(i + W) % (W * H)])
    }
  }
  field.fill(0)
  // Smoothly interpolate a sparse lattice into the existing sheet.
  // Reuse the allocation and upload a single mipmapped texture.
  const smooth = (x) => x * x * (3 - 2 * x)
  for (const [nx, ny, weight] of [
    [6, 17, 108],
    [15, 41, 86],
    [38, 99, 54],
    [101, 240, 31],
  ]) {
    const dx = W / nx,
      dy = H / ny
    const row = nx + 1
    const lattice = Float32Array.from(
      { length: row * ny },
      () => weight * (random() - 0.5),
    )
    for (let y = 0; y < H; y++) {
      const line = Math.floor(y / dy)
      const a = line * row,
        b = ((line + 1) % ny) * row,
        f = smooth(y / dy - line)
      let left = lattice[a] * (1 - f) + lattice[b] * f
      for (let i = 1, x = 0; i <= nx; i++) {
        const right = lattice[a + i] * (1 - f) + lattice[b + i] * f
        const end = i * dx
        for (; x < end && x < W; x++)
          field[y * W + x] += left + (right - left) * smooth(1 + (x - end) / dx)
        left = right
      }
    }
  }
  for (let i = 0; i < field.length; i++) {
    bytes[4 * i + 3] = 128 + field[i]
  }
  const t = new T.DataTexture(new Uint8Array(bytes.buffer), W, H)
  t.wrapT = T.RepeatWrapping
  t.magFilter = T.LinearFilter
  t.minFilter = T.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}

const texture = `
  uniform vec4 contactState;
  uniform vec3 casing;
  uniform float wetFilm;
  uniform sampler2D treadMap;
  uniform sampler2D grains;
  uniform sampler2D wear;
`

const surface = `
  float used = contactState.x;
  float heat = contactState.y;
  float spinBlur = contactState.z;
  float side = abs(2. * vMapUv.x - 1.);
  float crown = 1. - smoothstep(.86,1.01,side);
  float wall = smoothstep(.90,.996,side);
  float stationary = 1.-spinBlur;
  // Signed profile of the shallow split line, companion raised lip and
  // mould vents. Fade relief below one pixel and blend out rotating
  // features as their angular velocity rises.
  float mm = 200.*(side-1.);
  float footprint = fwidth(mm);
  float mould = 1.-smoothstep(2.4,7.,footprint);
  float bead = min(abs(mm-4.),abs(mm-14.));
  float border = sign(mm-9.)*(abs(mm-9.)-5.);
  float lip = (1.-smoothstep(.25,1.5+.38*footprint,bead))*mould;
  float turn = (vMapUv.y+contactState.w)*64.;
  float mark = (fract(turn)-.5)*33.;
  float stamp = smoothstep(-10.,-6.,mm)*(1.-smoothstep(18.,21.,mm));
  stamp *= (1.-smoothstep(.14,.28,fwidth(turn)))*stationary;
  float vent = (1.-smoothstep(.26,1.72+.26*footprint,abs(mark)))*stamp;
  vec2 chart = vec2(vMapUv.x, vMapUv.y + contactState.w);
  vec4 crumb = texture2D(grains,chart);
  // At racing speed use the angular average of the seeded grain field.
  // A locked wheel immediately reveals the local abrasion.
  float swarf = mix(crumb.r,.404,spinBlur)-.314;
  float bloom = (crumb.a-.5)*stationary*crown;
  vec2 tread = chart*vec2(.79,3.);
  vec2 lanes = vec2(chart.x,chart.y*2.);
  vec2 polished = texture2D(wear,lanes).rg;
  float lines = polished.r-.72;
  // The leading shoulder and the polished tracks on either side of the
  // loaded band are fixed across the width even at racing speeds.
  float path = polished.g-.5;
  float rolling = crown*spinBlur*path;
  float loaded = smoothstep(.31,.64,side)*(1.-smoothstep(.78,.96,side));
  lines=mix(lines,path,spinBlur);
  float grain = texture2D(map,tread).g;
  float grit = clamp((grain-.027)*11.,-.26,.42);
  float shoulder = smoothstep(.44,.72,side) * (1.-smoothstep(.81,.985,side));
  float rubberBuild = (sqrt(used)+casing.z*.95)*crown*(.57+shoulder*1.15+heat*.31);
  float roadBand = crown * (.78 + .24*lines);
  float polish = smoothstep(.012,.19,used) * roadBand;
  float abrasion = swarf*rubberBuild;
  float shade = .997 + crown*.58 + (.49+.58*used)*lines + grit*(.62-.54*spinBlur)
        + used*.61*roadBand + 1.46*abrasion + bloom*2.56 - .41*lip + .78*vent;
  // Fine mould parting lines rub off first in the loaded crown.
  float seam = 1.-smoothstep(.001,.0027+fwidth(side),abs(side-.305));
  shade += seam * max(0.,.19-2.8*used);
  float water = max(wetFilm,casing.y) * (.31+.65*crown);
  float groove = 0.;
  vec2 blockNormal = vec2(0.);
  if(wetFilm>.5 || casing.x>.5) {
    vec2 pitch = vec2(chart.x,chart.y*14.);
    vec4 block = texture2D(treadMap,pitch);
    // Integrate each column along the entire circumference at speed.
    // Main channels survive even when the cross cuts run together.
    float blur = smoothstep(.001,.66,spinBlur);
    // Under partial exposure soften the flanks with samples along roll.
    // Sharp edges return when a locked front stops turning.
    if (spinBlur>.001 && spinBlur<.66) {
      vec2 sweep = vec2(0.,.029*sqrt(spinBlur));
      block = .48*block+.26*(texture2D(treadMap,pitch-sweep)+texture2D(treadMap,pitch+sweep));
    }
    groove=mix(block.r,block.a,blur);
    blockNormal=(block.gb-128./255.)*2.*(1.-blur);
  }
  // A fast slick carries longitudinal pickup and a circumferential
  // contact band where the loaded shoulder polishes the compound.
  // Keep the circumferential polish visible on rotation. Separating
  // the pressed shoulder from the shredded rubber gives two distinct
  // highlight widths as the load and temperature rise over a stint.
  float burnish=loaded*(.27+.49*heat+.24*used)*(1.-.72*water);
  shade += rolling*2.14 + loaded*(.059+.46*used) - .27*burnish;
  shade *= 1.-.88*groove;
  diffuseColor.rgb *= max(.35,shade) * (1.-.28*water);
  diffuseColor.rgb += vec3(.005,.0043,.0032)*max(0.,abrasion);
`
const finish = `
  float mapped = texture2D(roughnessMap,tread).g;
  float scatter = clamp(.419 + (mapped-.56)*(.55-.46*spinBlur)
      + lines*.074 + .076*polish + .108*abrasion -.035*heat*crown
      - .098*wall - .287*bloom - .094*vent + .104*lip, .244,.81);
  float roughnessFactor = mix(scatter,.25+.061*lines+.10*abrasion,water);
  roughnessFactor = clamp(roughnessFactor-.39*rolling-.093*burnish+.38*groove,.18,.89);
`
const normal = `
  vec3 mapN=texture2D(normalMap,tread).xyz*2.-1.;
  mapN.xy *= normalScale*(1.-.83*spinBlur);
  mapN.xy += (crumb.gb*2.-1.)*rubberBuild*stationary*.39;
  mapN.x += rolling*(.19+.17*used);
  // A shallow bevel on the polished shoulder catches the strip lights.
  float bevel = smoothstep(-20.,-2.,mm)*(1.-smoothstep(2.,23.,mm));
  mapN.x += sign(vMapUv.x-.5)*(border*lip*.62 - bevel*.095);
  mapN.y -= mark*vent*.58;
  mapN.xy *= 1.-.47*water;
  mapN.xy += 1.64*blockNormal*(1.-.26*used);
  normal=normalize(tbn*mapN);
`
// Split-screen garages can safely share the immutable sheet. Wetness
// and per-wheel temperature, abrasion and rolling phase stay independent.
let sheet
export function slicks(wear) {
  const grains = { value: (sheet ??= granules()) },
    wetFilm = { value: 0 }
  const sheets = []
  function fit(base, offset) {
    const m = base.clone()
    m.ior = 1.575
    const contactState = { value: new T.Vector4(0, 0, 0, offset) }
    const casing = { value: new T.Vector3() }
    const treadMap = { value: wetFilm.value ? rainTread() : null }
    sheets.push(treadMap)
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        contactState,
        casing,
        wetFilm,
        treadMap,
        grains,
        wear: { value: wear },
      })
      shader.fragmentShader =
        texture +
        shader.fragmentShader
          .replace('#include <map_fragment>', surface)
          .replace('#include <roughnessmap_fragment>', finish)
          .replace('#include <normal_fragment_maps>', normal)
          .replace(
            '#include <opaque_fragment>',
            `
            // The lower carcass sees mostly asphalt. Ground-facing
            // rubber stays shaded as the wheel revolves or changes camber.
            float elevation=dot(nonPerturbedNormal,viewMatrix[1].xyz);
            float contact=smoothstep(.54,.995,-elevation);
            outgoingLight *= (1.-.815*groove)*(1.-.65*contact);
            #include <opaque_fragment>
          `,
          )
    }
    m.customProgramCacheKey = () => 'gp-rubber-v4'
    return {
      material: m,
      update(worn, temp, speed, compound, water = 0, marbles = 0) {
        const grooved = compound >= 3
        casing.value.set(+grooved, clamp(water, 0, 1), clamp(marbles, 0, 1))
        if (grooved || wetFilm.value) treadMap.value = rainTread(compound === 3)
        contactState.value.set(
          clamp(worn, 0, 1),
          clamp((temp - 89) / 38, 0, 1),
          T.MathUtils.smoothstep(Math.abs(speed), 0.4, 17),
          offset,
        )
      },
    }
  }
  return {
    fit,
    wetFilm,
    wet: (on) => {
      if (wetFilm.value === +on) return
      wetFilm.value = +on
      if (on) for (const sheet of sheets) sheet.value = rainTread()
    },
  }
}
