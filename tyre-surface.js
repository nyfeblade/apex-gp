// The source lathe closes at +Z. Atan2's default cut is on the opposite
// side, which used to squeeze an entire circumference into one strip.
import * as T from 'three'
import { TAU, clamp } from './base.js'
export function unwrapTyre(g, half) {
  const { position: p, uv } = g.attributes
  let count = 0
  // The tyre shell precedes the two independent bead rings in both meshes.
  // Count crown vertices rather than assuming a particular radial LOD.
  for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 0.0001) count++
  if (count < 3) return
  const stride = 14
  for (let i = 0; i < count * stride; i++) {
    const v = Math.floor(i / stride) / (count - 1)
    uv.setXY(i, 0.5 + p.getX(i) * (0.5 / half), v)
  }
}

// An unwrapped sheet shared by every car. R is abrasion, GB encode the
// slopes of torn grains, A is the rolling average at that width. Pack the
// transient detail and its motion-filtered version together so losing a
// lock-up never requires swapping maps or compiling another program.
function granules() {
  const W = 384,
    H = 1536,
    field = new Float32Array(W * H)
  let seed = 387123
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < 28500; i++) {
    const cx = random() * W,
      cy = random() * H
    const scale = random() ** 4,
      r = 0.54 + scale * 2.63,
      len = 1.3 + random() * (3 + scale * 12)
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
  for (let x = 0; x < W; x++) {
    let avg = 0
    for (let y = 0; y < H; y++) {
      const i = y * W + x,
        a = field[i]
      bytes[4 * i] = 80 + a * 156
      bytes[4 * i + 1] =
        128 +
        127 * (field[x === 0 ? i : i - 1] - field[x === W - 1 ? i : i + 1])
      bytes[4 * i + 2] =
        128 +
        207 * (field[(i + W * H - W) % (W * H)] - field[(i + W) % (W * H)])
      avg += bytes[4 * i]
    }
    for (let i = x; i < W * H; i += W) bytes[4 * i + 3] = avg / H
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
  uniform float wetFilm;
  uniform sampler2D grains;
  uniform sampler2D wear;
`

const surface = `
  float used = contactState.x;
  float heat = contactState.y;
  float spinBlur = contactState.z;
  float side = abs(2. * vMapUv.x - 1.);
  float crown = 1. - smoothstep(.83,.997,side);
  vec2 chart = vec2(vMapUv.x, vMapUv.y + contactState.w);
  vec4 crumb = texture2D(grains,chart);
  float swarf = mix(crumb.r,crumb.a,spinBlur)-.314;
  vec2 tread = chart*vec2(.79,3.);
  vec2 lanes = vec2(chart.x,chart.y*2.);
  float lines = texture2D(wear,lanes).r-.72;
  float grain = texture2D(map,tread).g;
  float grit = clamp((grain-.027)*11.,-.26,.42);
  float shoulder = smoothstep(.44,.72,side) * (1.-smoothstep(.81,.985,side));
  float rubberBuild = used * crown * (.67+shoulder*1.04+heat*.31);
  float roadBand = crown * (.78 + .24*lines);
  float polish = smoothstep(.012,.19,used) * roadBand;
  float abrasion = swarf*rubberBuild;
  float shade = 1.18 + crown*.16 + (.36+.67*used)*lines + grit*(.67-.52*spinBlur)
        + used*.64*roadBand + 1.73*abrasion;
  // Fine mould parting lines rub off first in the loaded crown.
  float seam = 1.-smoothstep(.001,.0027+fwidth(side),abs(side-.305));
  shade += seam * max(0.,.19-2.8*used);
  float water = wetFilm * (.31+.65*crown);
  diffuseColor.rgb *= max(.35,shade) * (1.-.28*water);
  diffuseColor.rgb += vec3(.005,.0043,.0032)*max(0.,abrasion);
`
const finish = `
  float mapped = texture2D(roughnessMap,tread).g;
  float scatter = clamp(.56 + (mapped-.56)*(.68-.46*spinBlur)
      + lines*.103 - .094*roadBand + .11*polish + .12*abrasion -.065*heat*crown, .31,.87);
  float roughnessFactor = mix(scatter,.209+.061*lines+.10*abrasion,water);
`
const normal = `
  vec3 mapN=texture2D(normalMap,tread).xyz*2.-1.;
  mapN.xy *= normalScale*(1.-.83*spinBlur);
  mapN.xy += (crumb.gb*2.-1.)*rubberBuild*(1.-spinBlur)*.48;
  mapN.xy *= 1.-.47*water;
  normal=normalize(tbn*mapN);
`
export function slicks(wear) {
  const grains = { value: granules() },
    wetFilm = { value: 0 }
  function fit(base, offset) {
    const m = base.clone()
    const contactState = { value: new T.Vector4(0, 0, 0, offset) }
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        contactState,
        wetFilm,
        grains,
        wear: { value: wear },
      })
      shader.fragmentShader =
        texture +
        shader.fragmentShader
          .replace('#include <map_fragment>', surface)
          .replace('#include <roughnessmap_fragment>', finish)
          .replace('#include <normal_fragment_maps>', normal)
    }
    m.customProgramCacheKey = () => 'gp-slick-v1'
    return {
      material: m,
      update(worn, temp, speed) {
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
    wet: (on) => {
      wetFilm.value = +on
    },
  }
}
