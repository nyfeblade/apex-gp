// The promenade, its resort towers and the older hillside residences share
// three opaque facade batches. Windows are sized in bays, not stretched to
// fit the full building. Profile changes and openings only happen at floors.
import { Box3 } from 'three'
import { mapBuildings } from './acoustics.js'
import { V, TAU, paint, rnd, tile } from './base.js'

function stream(seed) {
  return () =>
    ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
function gradient(c, x, y, w, h, ...colours) {
  const g = c.createLinearGradient(x, y, x, y + h)
  colours.forEach((colour, i) =>
    g.addColorStop(i / (colours.length - 1), colour),
  )
  c.fillStyle = g
  c.fillRect(x, y, w, h)
}
function rect(c, x, y, w, h, colour) {
  c.fillStyle = colour
  c.fillRect(x, y, w, h)
}
function fabric(c, x, w, y, h, shade) {
  gradient(c, x, y, w, h, shade, '#cdbfa7c7', '#fff4d281', '#989285bb')
  for (let u = 3; u < w; u += 5) rect(c, x + u, y, 2, h, '#563e312c')
  rect(c, x + w, y, 2, h, '#10171b69')
}
function windows(period) {
  // Keep the shared random stream at the old 6 × 8 apartment palette.
  // Subsequent tree, building and yacht sites must stay deterministic.
  const lights = period
    ? Array.from({ length: 48 }, () =>
        rnd() < 0.18 ? -1 : Math.floor(rnd() * 4),
      )
    : null
  const roll = stream(period ? 145 : 735)
  return tile(
    paint(period ? 768 : 1024, period ? 768 : 1024, (c, w) => {
      c.scale(w / 1024, w / 1024)
      for (let j = 0; j < 8; j++)
        for (let i = 0; i < 8; i++) {
          c.save()
          c.translate(i * 128, j * 128)
          if (period) {
            const interior = lights[(j * 8 + i) % lights.length]
            const shutter = ['#405647', '#4d6b68', '#4f646e', '#434d49'][i % 4]
            // Splayed limestone reveals, a glazed French door and its shutters.
            rect(c, 0, 0, 128, 128, '#f6efe4')
            gradient(c, 0, 0, 128, 19, '#35282089', '#77593800')
            rect(c, 0, 2, 128, 2, '#fff9de')
            rect(c, 29, 20, 73, 85, '#523d3385')
            rect(c, 28, 16, 72, 86, '#fff9eb')
            rect(c, 34, 22, 60, 81, '#4d4139')
            gradient(
              c,
              38,
              25,
              54,
              77,
              '#1e2831',
              interior < 0
                ? '#f6c88f'
                : ['#889195', '#526671', '#556069', '#354250'][interior],
              '#252932',
            )
            if (roll() < 0.57) fabric(c, 38, 7 + roll() * 26, 25, 73, '#e4d6be')
            rect(c, 62, 26, 3, 74, '#eee8d9')
            rect(c, 37, 47, 56, 3, '#efece2')
            for (const x of [5, 96]) {
              const xx = roll() < 0.24 ? (x === 5 ? 35 : 64) : x
              rect(c, xx + 2, 25, 27, 81, '#3f2b2173')
              rect(c, xx, 22, 27, 80, shutter)
              for (let y = 27; y < 97; y += 4) {
                rect(c, xx + 3, y, 21, 1, '#eaf9e966')
                rect(c, xx + 3, y + 1, 21, 2, '#0e16184c')
              }
              rect(c, xx + 1, 22, 2, 80, '#f2f4f038')
              rect(c, xx, 60, 27, 4, shutter)
            }
            if (roll() < 0.21) {
              const drop = 14 + 45 * roll()
              rect(c, 36, 22, 56, drop, '#bbb7a9')
              for (let y = 23; y < 21 + drop; y += 3)
                rect(c, 36, y, 56, 1, '#26283168')
            }
            rect(c, 22, 11, 84, 6, '#fffbed')
            gradient(c, 22, 17, 84, 11, '#48332eb4', '#513e3600')
            rect(c, 28, 104, 78, 6, '#fff8e7')
            gradient(c, 28, 110, 79, 14, '#49382ba9', '#49382b00')
            if (roll() < 0.27) {
              rect(c, 38, 96, 43, 8, '#a04c33')
              for (let t = 0; t < 32; t++)
                rect(
                  c,
                  37 + 44 * roll(),
                  87 + roll() * 11,
                  5,
                  4,
                  t % 6 === 0 ? '#cf5570' : t % 2 ? '#53603c' : '#2c4430',
                )
            }
            rect(c, 33, 77, 62, 3, '#211e1e')
            rect(c, 33, 97, 62, 2, '#302728')
            for (let x = 34; x < 97; x += 6) rect(c, x, 80, 1.5, 24, '#272323')
          } else {
            const lit = roll()
            gradient(
              c,
              0,
              0,
              128,
              128,
              '#131b22',
              lit > 0.88 ? '#e0b987' : lit > 0.29 ? '#7897a6' : '#425c6e',
              '#3d5360',
              '#182936',
            )
            const left = roll() ** 2 * 52,
              right = roll() ** 2 * 53
            if (left > 4) fabric(c, 7, left, 0, 126, '#a6a9a6c4')
            if (right > 4) fabric(c, 124 - right, right, 0, 126, '#d7ceb4da')
            if (roll() < 0.21) {
              const y = 22 + roll() * 74
              gradient(c, 6, 0, 118, y, '#4a4540', '#b3aa96', '#e0d7c0')
              for (let t = 8; t < y; t += 3) rect(c, 6, t, 118, 1, '#2d2d322f')
              rect(c, 6, y, 118, 3, '#3f33399b')
            }
            if (roll() < 0.47) {
              rect(c, 22, 91, 82, 27, '#1b242b94')
              rect(c, 55, 78, 17, 14, '#1a292c')
              rect(c, 50, 67, 27, 14, lit > 0.88 ? '#fff2c1' : '#89918d')
            }
            for (const x of [0, 62, 125]) {
              rect(c, x, 0, 5, 128, '#19242a')
              rect(c, x + 4, 0, 1.5, 128, '#d5d1be')
            }
            rect(c, 0, 25, 128, 3, '#243038')
            rect(c, 0, 28, 128, 1, '#d9e5e9')
            gradient(c, 0, 0, 128, 41, '#0b1119bd', '#0b111900')
            gradient(c, 0, 100, 128, 28, '#14212d00', '#111c27b2')
          }
          c.restore()
        }
    }),
  )
}
function fittings() {
  const random = stream(27)
  return tile(
    paint(768, 512, (c) => {
      for (let k = 0; k < 3; k++) {
        const y = 64 * k,
          cream = k === 0 ? '#ebdec7' : '#cbd5d3'
        if (k === 0)
          gradient(c, 0, y + 9, 768, 47, '#708e98', '#385b69', '#2c4757')
        for (let i = 0; i < 16; i++) {
          const x = i * 48
          if (k === 0)
            rect(
              c,
              x,
              y + 10,
              48,
              46,
              random() < 0.43 ? '#e8fbff1a' : '#0711280c',
            )
          else if (k === 1) {
            for (let j = 0; j < 3; j++)
              rect(c, x, y + 16 + j * 13, 48, 1.8, '#384248')
          } else {
            for (let j = 0; j < 3; j++) {
              rect(c, x + j * 16, y + 8, 2.1, 50, '#343638')
              rect(c, x + j * 16 + 4, y + 25, 8, 10, '#555654')
            }
            rect(c, x, y + 40, 48, 2, '#333738')
          }
          rect(c, x, y + 5, 3, 54, '#33383b')
          rect(c, x + 3, y + 5, 1, 53, cream)
        }
        rect(c, 0, y + 3, 768, 5, '#252e36')
        rect(c, 0, y + 3, 768, 1.8, cream)
        rect(c, 0, y + 56, 768, 6, '#202b31')
      }
      // A mass of bougainvillea over the lip of a balcony or a planter.
      const crown = (x) =>
        433 +
        10 * Math.sin(x * 0.057) +
        7 * Math.cos(x * 0.128) +
        6 * Math.sin(x * 0.023)
      gradient(c, 0, 457, 768, 51, '#405623', '#1e3615')
      for (let i = 0; i < 2600; i++) {
        const x = random() * 768,
          y = crown(x) + random() * 54
        const color = ['#556821', '#81912c', '#354818', '#74882f', '#aab947'][
          i % 5
        ]
        c.fillStyle = y > 460 ? '#314522' : color
        c.beginPath()
        c.arc(x, y, 3 + random() * 5, 0, TAU)
        c.fill()
      }
      for (let i = 0; i < 560; i++) {
        const x = random() * 768,
          y = crown(x) + random() * 24
        c.fillStyle =
          Math.cos(x * 0.069) > 0.68 ? '#b0a735' : i % 3 ? '#cb3156' : '#f27f85'
        c.beginPath()
        c.arc(x, y, 2 + random() * 4, 0, TAU)
        c.fill()
      }
      // Copper letters and mouldings on an enamel blade sign. Store the
      // tall sign sideways to retain detail on the full word.
      c.save()
      c.translate(768, 204)
      c.rotate(Math.PI / 2)
      rect(c, 0, 0, 166, 768, '#172d2f')
      for (const side of [6, 156]) {
        rect(c, side, 10, 4, 748, '#bc904f')
        rect(c, side + 2, 10, 2, 748, '#fee7b0')
      }
      c.font = 'bold 142px Georgia, serif'
      c.textAlign = 'center'
      for (let j = 0; j < 5; j++) {
        c.fillStyle = '#fadd9e'
        c.fillText('HÔTEL'[j], 83, 137 + j * 149)
      }
      c.restore()
    }),
  )
}

// Cast the viewing ray through the window to an inset room. All bays
// share the existing opaque batches. Reflections come from the circuit's
// weather-dependent radiance probe, including when seen in a mirror.
export function facade(material, kind) {
  const stone = kind === 'stone'
  const pit = kind === 'pit'
  material.customProgramCacheKey = () => 'facade-' + kind
  material.onBeforeCompile = (s) => {
    const vary = 'varying vec4 bayEye;\n'
    s.vertexShader =
      vary +
      s.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
        vec3 toEye=cameraPosition-position;
        vec3 right=vec3(-normal.z,0.,normal.x);
        bayEye=vec4(dot(toEye,right),toEye.y,dot(toEye,normal),
                    dot(position,normal));`,
      )
    s.fragmentShader =
      vary +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          vec2 bay=vMapUv*${pit ? 'vec2(4.,1.)' : '8.'};
          vec2 footprint=fwidth(bay);
          float detail=1.-smoothstep(.12,.55,max(footprint.x,footprint.y));
          vec2 cell=fract(bay)-.5;
          vec2 address=floor(bay);
          // Vary the bays across separate facades, including when the
          // window atlas wraps around a long hotel or pit building.
          vec3 h=fract(vec3(address,floor(abs(bayEye.w)+.23))*vec3(.1031,.11369,.13787));
          h+=dot(h,h.yzx+19.19);
          vec2 seed=fract((h.xx+h.yz)*h.zy);
          vec2 aperture=${stone ? 'vec2(.208,.285)' : 'vec2(.48,.465)'};
          vec2 inside=1.-smoothstep(aperture-.48*footprint,aperture+.48*footprint+.002,abs(cell));
          float pane=inside.x*inside.y*detail;
          vec2 ray=-bayEye.xy/max(.15,abs(bayEye.z));
          vec2 wall=(aperture-sign(ray)*cell)/max(abs(ray),vec2(.001));
          float depth=min(.74,min(wall.x,wall.y));
          vec2 room=cell+ray*depth;
          float ceiling=step(wall.y,min(wall.x,.74))*step(.0,ray.y);
          float trim=1.-smoothstep(.012,.021+footprint.x,abs(cell.x));
          float occlusion=clamp(.38+.75*depth-.13*ceiling,.23,1.);
          float blind=smoothstep(.31,.48,seed.y)*step(.5-cell.y,seed.x*.73);
          float light=step(.864,seed.x)*step(.0,room.y)*(1.-trim);
          vec3 shade=mix(vec3(.55,.7,.8),vec3(1.24,1.14,.94),seed.y);
          vec3 interior=shade*mix(.54+.54*seed.x,1.,blind)*occlusion;
          diffuseColor.rgb*=mix(vec3(1.),interior,pane);
          diffuseColor.rgb*=1.-.42*pane*trim;
          totalEmissiveRadiance+=vec3(.15,.091,.039)*pane*light*occlusion;
          // Ambient shade below a projecting sill. Fade out the detail
          // when a doorway projects to just a few pixels.
          float sill=1.-smoothstep(.0,.19,.5-cell.y);
          diffuseColor.rgb*=1.-detail*.36*sill;`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          roughnessFactor=mix(roughnessFactor,.116+.112*seed.y,pane);`,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `#include <metalnessmap_fragment>
          metalnessFactor=mix(metalnessFactor,.23+.21*seed.x,pane);`,
        )
  }
}

export function riviera(
  scene,
  { Buff, makeMat, fill, steel, cube, soil, underTree, trimRuns },
) {
  const masonry = new Buff(makeMat({ map: windows(true) }))
  const glazing = new Buff(
    makeMat({
      map: windows(false),
      metalness: 0.28,
      roughness: 0.29,
      envMapIntensity: 0.78,
    }),
  )
  facade(masonry.mat, 'stone')
  facade(glazing.mat, 'glass')
  const rail = new Buff(
    makeMat({
      map: fittings(),
      alphaTest: 0.29,
      metalness: 0.29,
      roughness: 0.48,
    }),
    false,
  )
  const sandstone = [0xf8ecd9, 0xe5d1b1, 0xe4ba9a, 0xf9f3e3, 0xf0d2a1, 0xe6ae90]
  const plaster = 0xfff1d7,
    eave = 0xb7a999,
    zinc = 0x576572
  // The placement pass already tested the road, pit, wheel and stands.
  // Also keep new penthouses and balconies outside the neighbouring plot.
  const lots = []
  function reserve(p, w) {
    const radius = w
    for (const [q, r] of lots) {
      const dx = q.x - p.x,
        dz = q.z - p.z
      if (dx * dx + dz * dz < (w + r + 0.3) ** 2)
        w = Math.sqrt(dx * dx + dz * dz) - r - 0.3
    }
    if (w < radius * 0.76) return 0
    lots.push([p, w, masonry.ix.length, glazing.ix.length, rail.ix.length])
    return w
  }
  function site(p, radius, angle, profile) {
    const east = V(Math.cos(angle), 0, Math.sin(angle))
    const south = V(-east.z, 0, east.x)
    function point(x, y, z) {
      return V(
        p.x + x * east.x + z * south.x,
        y,
        p.z + x * east.z + z * south.z,
      )
    }
    const ring = profile.map(([x, z]) =>
      V(east.x * x + south.x * z, 0, east.z * x + south.z * z),
    )
    const n = ring.length
    function at(i, y, r = radius) {
      const u = ring[i % n]
      return V(p.x + r * u.x, y, p.z + r * u.z)
    }
    // Sample the actual hillside under the entire footprint. A retaining
    // plinth continues below the lowest corner, even across steep grades.
    let bottom = soil(p.x, p.z, -1),
      base = bottom
    for (let i = 0; i < n; i++) {
      const v = at(i, 0)
      const ground = soil(v.x, v.z, -1)
      bottom = Math.min(bottom, ground)
      base = Math.max(base, ground)
    }
    base += 0.24
    bottom -= 1.24
    underTree(p, radius * 1.52)
    function band(i, a, b, y, h, colour, buffer = fill, uv, shade = 0.73) {
      buffer.quad(
        at(i, y, a),
        at(i + 1, y, a),
        at(i + 1, h, b),
        at(i, h, b),
        colour,
        uv,
        shade,
      )
    }
    function rim(a, b, y, h, colour, buffer = fill) {
      for (let i = 0; i < n; i++) band(i, a, b, y, h, colour, buffer)
    }
    function deck(r, y, colour) {
      for (let i = 1; i < n - 1; i++)
        fill.quad(
          at(0, y, r),
          at(i, y, r),
          at(i + 1, y, r),
          at(0, y, r),
          colour,
        )
    }
    function box(x, y, z, w, h, d, colour, buffer = fill) {
      cube(buffer, point(x, y, z), w, h, d, colour, east, south)
    }
    return { n, point, at, band, rim, deck, box, base, bottom }
  }
  function rectangle(ratio) {
    const a = 1 / Math.sqrt(1 + ratio * ratio),
      b = a * ratio
    return [
      [-a, -b],
      [a, -b],
      [a, b],
      [-a, b],
    ]
  }
  // Superellipse exponents vary the floor plan from an oval to a
  // chamfered corner block without letting the cornices escape the site.
  function shape(n, exponent, ratio) {
    const curve = (a) => Math.sign(a) * Math.abs(a) ** exponent
    const profile = Array.from({ length: n }, (_, i) => {
      const a = ((i + 0.5) * TAU) / n
      return [curve(Math.cos(a)), ratio * curve(Math.sin(a))]
    })
    const span = Math.max(...profile.map(([x, z]) => Math.hypot(x, z)))
    return profile.map(([x, z]) => [x / span, z / span])
  }
  function bays(length, rows, roll, old) {
    const x = Math.floor(roll() * 8),
      y = Math.floor(roll() * 8)
    return [
      x / 8,
      y / 8,
      (x + Math.max(1, Math.round(length / (old ? 3.08 : 2.96)))) / 8,
      (y + rows) / 8,
    ]
  }
  // A folded canvas with piping and a drop valance. Mount shadow and cloth
  // are physical, so the awnings also shade the glazed doors below them.
  function awning(at, i, y, r, colour, roll, reach = 1.95) {
    const centre = 0.39 + 0.22 * roll(),
      half = 0.19 + 0.18 * roll()
    const edge = (t, r, h) => at(i, h, r).lerp(at(i + 1, h, r), t)
    const a = centre - half,
      b = centre + half
    const u = edge(a, r, y - 0.05),
      v = edge(b, r, y - 0.05)
    const w = edge(b, r + reach, y - 1.06),
      x = edge(a, r + reach, y - 1.06)
    steel.quad(u, v, w, x, colour)
    steel.quad(
      x,
      w,
      edge(b, r + reach, y - 1.41),
      edge(a, r + reach, y - 1.41),
      colour,
      undefined,
      0.5,
    )
    for (const t of [a, b - 0.012])
      steel.quad(
        edge(t, r + 0.01, y - 0.036),
        edge(t + 0.012, r + 0.01, y - 0.036),
        edge(t + 0.012, r + reach + 0.01, y - 1.045),
        edge(t, r + reach + 0.01, y - 1.045),
        plaster,
      )
  }
  function planting(at, i, y, r, roll, ground = false) {
    const a = ground ? 0.13 : 0.18 + 0.41 * roll(),
      b = ground ? 0.87 : a + 0.3,
      dx = ground ? 0.59 : 0.24
    const pt = (t, h, d = r) => at(i, y + h, d).lerp(at(i + 1, y + h, d), t)
    const stone = ground ? 0xb9a489 : 0xb96645
    fill.quad(
      pt(a, 0),
      pt(b, 0),
      pt(b, 0.36),
      pt(a, 0.36),
      stone,
      undefined,
      0.48,
    )
    for (const t of [a, b])
      fill.quad(
        pt(t, 0, r - dx),
        pt(t, 0),
        pt(t, 0.36),
        pt(t, 0.36, r - dx),
        stone,
      )
    const x = 0.026 + roll() * 0.43
    rail.quad(
      pt(a - 0.02, 0.183),
      pt(b + 0.02, 0.183),
      pt(b + 0.02, ground ? 1.68 : 1.09, r - 0.08),
      pt(a - 0.02, ground ? 1.72 : 1.13, r - 0.08),
      0xffffff,
      [x, 0.007, x + 0.49, 0.25],
    )
  }
  // The inside of a corner post is hidden. Two outward faces and a
  // recessed edge keep the pillar's depth at a fraction of a box's cost.
  function pilaster(at, i, y, h, r, w, colour) {
    const side = (q, v, k) => at(q, v, k).lerp(at(q + 1, v, k), w)
    const point = (v, k) => at(i, v, k)
    fill.quad(
      point(y, r),
      point(y, r - 0.31),
      point(h, r - 0.31),
      point(h, r),
      eave,
    )
    fill.quad(
      point(y, r),
      side(i, y, r),
      side(i, h, r),
      point(h, r),
      colour,
      undefined,
      0.62,
    )
    fill.quad(
      side(i, y, r),
      side(i, y, r - 0.31),
      side(i, h, r - 0.31),
      side(i, h, r),
      eave,
    )
  }
  function stair(at, i, y, h, r, span, rows, visible, roll) {
    const edge = (t, v, d) => at(i, v, d).lerp(at(i + 1, v, d), t)
    const strip = (a, b, bottom, top, depth, colour, mat, uv) => {
      const x = r + depth
      mat.quad(
        edge(a, bottom, x),
        edge(b, bottom, x),
        edge(b, top, x),
        edge(a, top, x),
        colour,
        uv,
        0.66,
      )
    }
    const c = 0.52
    strip(
      0.15,
      0.85,
      y,
      h,
      0.047,
      0xb3c7cb,
      glazing,
      bays(span * 0.7, rows, roll, false),
    )
    for (const t of [0.13, 0.84]) {
      strip(t, t + 0.034, y, h, c, plaster, fill)
      for (const k of [t, t + 0.034])
        fill.quad(
          edge(k, y, r + c),
          edge(k, y, r),
          edge(k, h, r),
          edge(k, h, r + c),
          eave,
        )
    }
    for (let j = 1; j < rows; j++)
      strip(
        0.16,
        0.84,
        y + ((h - y) * j) / rows - 0.31,
        y + ((h - y) * j) / rows + 0.07,
        0.093,
        plaster,
        fill,
      )
    if (visible) {
      const top = h - 1.15,
        bottom = top - Math.min(h - y - 2, 15),
        w = Math.min(0.19, ((top - bottom) / span) * 0.096)
      const face = (t, v) => edge(t, v, r + 0.491)
      rail.quad(
        face(0.5 - w, bottom),
        face(0.5 - w, top),
        face(0.5 + w, top),
        face(0.5 + w, bottom),
        0xffffff,
        [0.002, 143 / 512, 0.998, 307 / 512],
      )
      for (const t of [0.5 - w, 0.5 + w])
        steel.quad(
          edge(t, bottom, r + 0.49),
          edge(t, bottom, r),
          edge(t, top, r),
          edge(t, top, r + 0.49),
          0x443827,
        )
    }
  }
  function penthouse(plot, roof, r, style, near) {
    const { box } = plot
    const colour = style === 1 ? 0xefdec9 : 0xebe1cd
    const depth = 0.55 * r,
      width = 0.81 * r
    box(-r * 0.12, roof + 1.45, -0.07 * r, width, 3, depth, colour)
    box(
      -r * 0.12,
      roof + 2.19,
      -0.07 * r,
      width + 0.045,
      1.09,
      depth + 0.05,
      0x385365,
      steel,
    )
    box(
      -r * 0.12,
      roof + 3.03,
      -0.07 * r,
      width + 1.04,
      0.28,
      depth + 1.05,
      plaster,
    )
    for (let j = near ? -1 : 0; j <= (near ? 1 : 0); j++) {
      box(
        -r * 0.13 + j * 1.23,
        roof + 3.5,
        -0.091 * r,
        0.96,
        0.69,
        1.2,
        0xacaea4,
        steel,
      )
      box(
        -r * 0.13 + j * 1.23,
        roof + 3.83,
        -0.091 * r,
        0.77,
        0.12,
        0.86,
        0x464b51,
        steel,
      )
    }
    if (style === 1 || style === 4) {
      // Rim, water, and a poolside pergola on the private roof deck.
      box(r * 0.416, roof + 0.16, 0, r * 0.235, 0.31, r * 0.856, plaster)
      box(
        r * 0.416,
        roof + 0.324,
        0,
        r * 0.196,
        0.03,
        r * 0.812,
        0x37b9bd,
        steel,
      )
      for (const side of [-1, 1]) {
        for (const x of [-0.412, 0.09])
          box(x * r, roof + 1.325, side * r * 0.46, 0.156, 2.84, 0.156, plaster)
        box(
          -0.16 * r,
          roof + 2.631,
          side * r * 0.46,
          0.598 * r,
          0.19,
          0.183,
          0x9c7045,
        )
        for (let j = 0; j < 9; j++) {
          const x = (-0.434 + j * 0.068) * r
          const a = side * 0.299 * r,
            b = side * 0.532 * r
          const q = plot.point
          fill.quad(
            q(x, roof + 2.77, a),
            q(x + 0.28, roof + 2.77, a),
            q(x + 0.28, roof + 2.77, b),
            q(x, roof + 2.77, b),
            0xc39058,
          )
          fill.quad(
            q(x, roof + 2.68, a),
            q(x, roof + 2.68, b),
            q(x, roof + 2.77, b),
            q(x, roof + 2.77, a),
            0x825942,
          )
        }
      }
    } else {
      box(0.28 * r, roof + 2.46, -0.258 * r, 0.102, 5.22, 0.102, zinc, steel)
      box(0.28 * r, roof + 4.81, -0.258 * r, 2.53, 0.077, 0.13, zinc, steel)
      for (const x of [-1, 0, 1])
        box(
          0.28 * r + x,
          roof + 4.81,
          -0.258 * r,
          0.075,
          0.08,
          1.32,
          zinc,
          steel,
        )
    }
  }
  function hotel(id, p, width, levels, near) {
    const style = id % 5
    const cap = reserve(p, width + 2.2)
    if (!cap) return
    const roll = stream(id * 9153 + 302)
    const classic = style === 0 || style === 2
    const plot = site(
      p,
      cap,
      id * 4.36,
      shape(
        [8, 12, 8, 10, 14][style],
        [0.24, 0.85, 0.37, 0.61, 0.46][style],
        [0.82, 0.88, 0.96, 0.67, 0.76][style],
      ),
    )
    const { at, n, band, rim, deck, base, bottom } = plot
    const cornice = style === 3 ? 0xdfba8c : plaster
    const tint = classic
      ? sandstone[id % 6]
      : [0xd8e6ea, 0xf0f5ef, 0xe7dace, 0xffebcb, 0xf3f1e6][style]
    const accent = [0x306750, 0x2c8990, 0xb75c37, 0xac3933, 0x28698a][style]
    const r = cap - 2.22,
      step = classic ? 3.52 : 3.33
    const floors = Math.max(
      6,
      Math.round((levels * 3.61 - 6 - base) / step) - (style === 2 ? 2 : 0),
    )
    const y0 = base + 4.18
    rim(cap - 0.08, cap - 0.08, bottom, base, 0xaf9e8b)
    rim(cap - 0.08, r - 0.55, base, base, 0xe7d5bd)
    for (let i = 0; i < n; i++) {
      const span = at(i, 0, r).distanceTo(at(i + 1, 0, r))
      band(
        i,
        r - 0.55,
        r - 0.55,
        base,
        y0,
        0x94a4aa,
        glazing,
        bays(span, 1, roll, false),
      )
      if (near && i % 3 !== 1) planting(at, i, base, cap - 0.28, roll, true)
    }
    rim(cap, cap, y0 - 0.5, y0, cornice)
    rim(r - 0.55, cap, y0 - 0.5, y0 - 0.5, 0x8a8077)
    const cuts = [0, Math.max(3, floors - 3), floors - 1, floors]
    const inset = style === 0 || style === 3 ? 0.53 : 1.63
    const core = (i) => (i + id) % 5 === 1 && style !== 1 && style !== 2

    for (let j = 0; j < 3; j++) {
      const start = cuts[j],
        end = cuts[j + 1]
      const lower = y0 + start * step,
        upper = y0 + end * step
      const setback = j * inset
      const wall = r - setback
      const wide = wall + (classic ? 0.89 : 1.84)
      const lip = Math.max(wide, wall + inset + 0.21)
      if (start) {
        rim(wall + inset, lip, lower - 0.31, lower - 0.31, eave)
        rim(lip, lip, lower - 0.31, lower, cornice)
      }
      rim(start ? lip : cap, wall, lower, lower, cornice)
      for (let i = 0; i < n; i++) {
        const span = at(i, 0, wall).distanceTo(at(i + 1, 0, wall))
        const endWall = core(i)
        const old = classic && j < 2
        const uv = bays(span, end - start, roll, old)
        band(
          i,
          wall,
          wall,
          lower,
          upper,
          endWall ? cornice : tint,
          endWall ? fill : old ? masonry : glazing,
          uv,
          j === 0 ? 0.64 : 0.87,
        )
        if (endWall)
          stair(
            at,
            i,
            lower,
            upper,
            wall,
            span,
            end - start,
            !j && span > 6.2 && (id === 0 || id === 14 || id === 23),
            roll,
          )
        if (j === 0 || near)
          pilaster(
            at,
            i,
            lower,
            upper,
            wall + 0.257,
            Math.min(0.18, (classic ? 0.49 : 0.39) / span),
            cornice,
          )
        if (!j) {
          const a = at(i, base + 1.91, r + 0.21)
          cube(fill, a, 0.72, 3.84, 0.72, plaster)
          band(
            i,
            wall - 0.51,
            wall - 0.51,
            base + 2.91,
            base + 3.21,
            eave,
            steel,
          )
        }
        for (let k = start; k < end; k++) {
          const y = y0 + k * step
          // Stagger older projecting loggias. A full cornice at a change
          // of storey ties the inset upper flats to the lower footprint.
          const open = (face) =>
            (!old || ((face + id) % 3 === 1 && k % 4 !== 3)) && !core(face)
          const ledge = open(i)
          const outer = ledge ? (k === start ? lip : wide) : wall + 0.215
          if (k > start) {
            if (!ledge && k % 3 !== 0) continue
            band(
              i,
              outer,
              outer,
              y - 0.286,
              y + 0.012,
              cornice,
              fill,
              undefined,
              0.61,
            )
            band(i, wall, outer, y - 0.286, y - 0.286, 0x83796b)
            band(i, outer, wall, y + 0.012, y + 0.012, 0xdaceba)
          }
          if (!ledge) continue
          const type = old ? 2 : style === 1 || style === 3 ? 0 : 1
          const u0 = (type * 64 + 2) / 512,
            u1 = ((type + 1) * 64 - 2) / 512
          band(i, outer - 0.042, outer - 0.042, y, y + 1.1, 0xffffff, rail, [
            0,
            1 - u1,
            Math.max(2, Math.round(span / 1.08)) / 16,
            1 - u0,
          ])
          for (let side = 0; side < 2; side++) {
            const other = side ? (i + 1) % n : (i + n - 1) % n
            if (!open(other)) {
              const q = i + side
              fill.quad(
                at(q, y - 0.286, outer),
                at(q, y - 0.286, wall),
                at(q, y + 1.08, wall),
                at(q, y + 1.08, outer),
                cornice,
                undefined,
                0.61,
              )
            }
          }
          if (span > 4.25 && near) {
            if (roll() < 0.178)
              awning(
                at,
                i,
                y + step - 0.29,
                wall + 0.02,
                roll() < 0.55 ? accent : 0xeacba5,
                roll,
              )
            if (roll() < 0.16) planting(at, i, y + 0.814, outer + 0.146, roll)
          }
        }
      }
    }
    const roof = y0 + step * floors
    const crown = r - (style === 0 || style === 3 ? 1.06 : 3.26) + 1.3
    rim(crown - 1.4, crown, roof - 0.337, roof - 0.337, eave)
    rim(crown, crown, roof - 0.337, roof + 0.47, plaster)
    deck(crown, roof + 0.47, 0xbbafa1)
    rim(crown - 0.26, crown - 0.26, roof + 0.46, roof + 1.19, eave)
    penthouse(plot, roof + 0.47, crown, style, near)
  }
  function block(id, p, width, height, near) {
    const cap = reserve(p, width * 0.705 + 0.72)
    if (!cap) return
    const roll = stream(31219 + id * 8347)
    const old = id % 4 !== 1,
      pitched = old && height < 44
    const ratio = 0.57 + roll() * 0.394
    const plot = site(
      p,
      cap,
      0.37 * Math.sin(p.z * 0.013) + roll() * 0.26,
      rectangle(ratio),
    )
    const { band, rim, deck, base, bottom, at, box } = plot
    const r = cap - 0.74,
      halfX = r / Math.sqrt(1 + ratio * ratio),
      halfZ = ratio * halfX
    const step = old ? 3.19 : 3.36
    const levels = Math.max(3, Math.round((height - base) / step))
    const top = base + levels * step
    const tinted = old ? sandstone[id % 6] : 0xc4d6dc
    for (let i = 0; i < 4; i++) {
      const span = (i % 2 ? halfZ : halfX) * 2
      const uv = bays(span, levels, roll, old)
      band(i, r, r, base, top, tinted, old ? masonry : glazing, uv, 0.53)
      if (near) {
        band(i, cap, cap, bottom, base, 0xbdac97)
        band(i, cap, r, base, base, 0xebd6b8)
      } else band(i, r, r, bottom, base, 0x9b8e7c)
      if (near) {
        pilaster(at, i, base, top, r + 0.248, 0.435 / span, plaster)
        for (let k = 2; k < levels; k += old ? 4 : 2) {
          const y = base + k * step
          band(i, r, r + 0.58, y - 0.34, y - 0.34, 0x837b6c)
          band(i, r + 0.58, r + 0.58, y - 0.34, y, plaster)
          band(i, r + 0.58, r, y, y, plaster)
          if (roll() < 0.27)
            awning(
              at,
              i,
              y - 0.41,
              r + 0.022,
              id % 2 ? 0x26787b : 0xb75534,
              roll,
              0.69,
            )
        }
      }
    }
    if (near) rim(r, cap, top - 0.39, top - 0.39, eave)
    rim(near ? cap : r, cap, top - 0.39, top, plaster)
    if (pitched) {
      // A hip ridge runs along the long axis. Keep its rise independent
      // of the storey count, with a soffit and a tiled chimney cap.
      const rise = Math.min(3.35, halfZ * 0.39)
      const ridge = halfX - halfZ * 0.63
      const roof = [0xc67455, 0xab5843, 0xba6f4f, 0xa75c4e, 0xb2634c][id % 5]
      const a = plot.point(-ridge, top + rise, 0),
        b = plot.point(ridge, top + rise, 0)
      for (let i = 0; i < 4; i++)
        fill.quad(
          at(i, top),
          at(i + 1, top),
          i < 2 ? b : a,
          (i + 1) % 4 < 2 ? a : b,
          roof,
          undefined,
          0.72,
        )
      if (near) box(0, top + rise, 0, ridge * 2 + 0.18, 0.2, 0.36, roof)
      if (near || id % 3 === 0) {
        const x = ridge * 0.71
        box(x, top + rise - 1, -halfZ * 0.44, 1.11, 3.12, 0.91, plaster)
        box(x, top + rise + 0.58, -halfZ * 0.44, 1.32, 0.205, 1.09, 0x945641)
      }
    } else {
      deck(cap, top, 0xb2aaa0)
      const lift = halfX * 0.57
      box(
        -0.22 * halfX,
        top + 1.03,
        0.17 * halfZ,
        lift,
        2.1,
        0.61 * halfZ,
        plaster,
      )
      if (near)
        box(
          -0.22 * halfX,
          top + 2.1,
          0.17 * halfZ,
          lift + 0.37,
          0.19,
          0.61 * halfZ + 0.33,
          eave,
        )
      if (near) {
        box(
          0.53 * halfX,
          top + 0.41,
          -0.2 * halfZ,
          1.9,
          0.89,
          2.51,
          zinc,
          steel,
        )
        box(
          -0.266 * halfX,
          top + 3.15,
          0.23 * halfZ,
          0.118,
          2.56,
          0.118,
          zinc,
          steel,
        )
      }
    }
  }
  function finish() {
    mapBuildings(lots)
    // Keep each material in one draw. Sort plots by street and give the
    // existing per-camera culler conservative bounds for each cluster.
    for (const [id, buffer, name] of [
      [2, masonry, 'French shutters'],
      [3, glazing, 'Terrace windows'],
      [4, rail, 'Balcony rails'],
    ]) {
      const mesh = buffer.finish(scene)
      if (!mesh) continue
      mesh.name = name
      mesh.receiveShadow = true
      const g = mesh.geometry,
        index = g.index.array
      const sorted = new index.constructor(index.length)
      const clusters = new Map(),
        v = V()
      for (let j = 0; j < lots.length; j++) {
        const p = lots[j][0],
          first = lots[j][id],
          end = lots[j + 1]?.[id] ?? index.length
        if (first === end) continue
        const key = Math.floor(p.z / 160) * 128 + Math.floor(p.x / 160)
        let group = clusters.get(key)
        if (!group) {
          group = { key, bounds: new Box3(), ranges: [] }
          clusters.set(key, group)
        }
        group.ranges.push([first, end])
        for (let k = first; k < end; k++)
          group.bounds.expandByPoint(
            v.fromBufferAttribute(g.attributes.position, index[k]),
          )
      }
      let cursor = 0
      const runs = []
      for (const { bounds, ranges } of [...clusters.values()].sort(
        (a, b) => a.key - b.key,
      )) {
        const first = cursor
        for (const [a, b] of ranges) {
          sorted.set(index.subarray(a, b), cursor)
          cursor += b - a
        }
        runs.push({ first, end: cursor, bounds })
      }
      index.set(sorted)
      trimRuns(mesh, runs)
    }
  }
  return { hotel, block, finish }
}
