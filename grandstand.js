import * as T from 'three'
import { tile, road, V, lerp, paint, label } from './base.js'
import { station } from './course-data.js'
const C = (c) => new T.Color(c),
  up = V(0, 1, 0),
  grey = 0x93999f,
  cream = 0xd9dade
// One sheet, one batch for all six venues' structural finishes. The small
// sections share the same joints, louvres, exit doors and frame dimensions.
const uv = (x, y, w, h) => [
  (x + 1) / 1024,
  1 - (y + h - 1) / 1024,
  (x + w - 1) / 1024,
  1 - (y + 1) / 1024,
]
function venueSheet() {
  return paint(1024, 1024, (c) => {
    const rect = (color, x, y, w, h) => {
      c.fillStyle = color
      c.fillRect(x, y, w, h)
    }
    function ramp(x, y, w, h, stops, vertical = false) {
      const g = c.createLinearGradient(
        x,
        y,
        x + (vertical ? 0 : w),
        y + (vertical ? h : 0),
      )
      stops.forEach((col, i) => g.addColorStop(i / (stops.length - 1), col))
      rect(g, x, y, w, h)
    }
    // Standing-seam roof. The silver flanges and shadowed channels extend
    // to the drip edge. There are shallow seams at three purlins below.
    for (let i = 0; i < 16; i++) {
      const x = i * 32
      ramp(x, 0, 32, 512, [
        '#798690',
        '#bec6cd',
        i % 3 ? '#dfe2e3' : '#d1d8dd',
        '#c8cdd1',
      ])
      rect('#828d95', x, 0, 2, 512)
      rect('#f5f6f5', x + 2, 0, 1.4, 512)
      for (const y of [18, 187, 356, 499]) {
        rect('#58616a', x + 5, y, 1.6, 2)
        rect('#fff', x + 5, y, 1, 0.8)
      }
    }
    for (const y of [0, 175, 344, 501]) {
      rect('#616d7888', 0, y, 512, 2)
      rect('#ffffffb0', 0, y + 2, 512, 1)
    }
    ramp(0, 0, 512, 512, ['#1e293c4d', '#1e293c00', '#1e293c00', '#1e293c4d'])
    rect('#38424d', 512, 0, 512, 256)
    for (let y = 0; y < 256; y += 12) {
      ramp(512, y, 512, 11, ['#84909a', '#48505a', '#1c2736', '#10161f'], true)
    }
    for (let x = 512; x < 1024; x += 128) {
      rect('#172335', x, 0, 5, 256)
      rect('#a0a9b0', x + 1, 0, 1, 256)
      for (let y = 18; y <= 256; y += 72) rect('#bac9d5', x + 2, y, 1.5, 2)
    }
    // Paired doors with crash bars, small wired glass windows, overhead
    // emergency sign and hazard paint on the lower jambs.
    rect('#141e29', 512, 256, 256, 256)
    rect('#788690', 522, 269, 236, 239)
    rect('#232a30', 527, 274, 226, 234)
    for (const x of [529, 641]) {
      ramp(x, 276, 110, 230, ['#293744', '#49545c', '#3d4951', '#25303b'], true)
      rect('#151e29', x + 20, 300, 70, 65)
      ramp(x + 23, 303, 64, 58, ['#8498a9', '#536371', '#1b2631'], true)
      rect('#283236', x + 8, 404, 94, 14)
      rect('#b1c3cc', x + 6, 402, 98, 6)
      rect('#c7d1d6', x + 6, 402, 98, 1)
      rect('#6c767c', x + 5, 482, 100, 20)
    }
    rect('#109e70', 603, 262, 74, 22)
    label(c, 'EXIT', 640, 272, 16)
    for (const x of [518, 752]) {
      rect('#2d3031', x, 442, 9, 64)
      for (let n = 0; n < 4; n++) rect('#f7b734', x, 443 + n * 17, 9, 8)
    }
    // Contract seating in the exposed aisle positions.
    rect('#242f39', 768, 256, 128, 128)
    ramp(774, 262, 116, 119, ['#223347', '#487597', '#375371', '#213546'])
    rect('#56809e', 780, 270, 104, 4)
    rect('#152739', 811, 289, 43, 11)
    ramp(768, 324, 128, 60, ['#11192a00', '#0a172ac9'], true)
    rect('#172934', 896, 256, 128, 128)
    for (let x = 900; x < 1024; x += 6)
      for (let y = 261; y < 383; y += 6) rect('#475464', x, y, 4, 4)
    rect('#0e151d', 768, 384, 256, 128)
    for (let i = 0; i < 10; i++) {
      const x = 775 + 24 * i
      ramp(x, 391, 22, 114, ['#435667', '#c9d2db', '#7d8791'])
      rect('#e8efe6', x + 3, 394, 16, 108)
    }
    for (let i = 0; i < 24; i++) {
      const x = (i % 8) * 128,
        y = 512 + 64 * Math.floor(i / 8)
      rect('#0c1722', x, y, 128, 64)
      rect('#b3c1c7', x + 2, y + 2, 124, 1)
      rect('#b3c1c7', x + 2, y + 61, 124, 1)
      rect('#e43435', x + 5, y + 5, 11, 54)
      label(
        c,
        String.fromCharCode(65 + Math.floor(i / 10)) +
          String((i % 10) + 1).padStart(2, '0'),
        x + 72,
        y + 30,
        50,
        '#fff',
        'cond',
      )
    }
    // Stitched cloth in six national colourways. Geometry supplies the
    // folds and sag, keeping straight stripes continuous over the rail.
    const palette = [
      ['#178450', '#fff', '#e43734'],
      ['#2f447c', '#fff', '#e13a39'],
      ['#d8242f', '#fff'],
      ['#131720', '#d0242c', '#f2bb37'],
      ['#e13b42', '#fff', '#3257a2'],
      ['#ba232f', '#ffe06a', '#ba232f'],
      ['#f2702d', '#101828', '#f2702d'],
      ['#0c6f6e', '#b3e4d3', '#0c6f6e'],
    ]
    palette.forEach((colors, i) => {
      const x = (i % 4) * 256,
        y = 704 + Math.floor(i / 4) * 128
      const vertical = i <= 1 || i >= 6
      colors.forEach((col, k) =>
        vertical
          ? rect(
              col,
              x + (256 * k) / colors.length,
              y,
              256 / colors.length + 1,
              128,
            )
          : rect(
              col,
              x,
              y + (128 * k) / colors.length,
              256,
              128 / colors.length + 1,
            ),
      )
      for (let k = 0; k < 6; k++)
        ramp(x + 42 * k, y, 42, 128, [
          '#00000019',
          '#ffffff09',
          '#00000002',
          '#00000021',
        ])
      for (const h of [y + 4, y + 123]) rect('#363e5344', x, h, 256, 1)
      for (const off of [5, 247]) rect('#393f48', x + off, y + 5, 4, 4)
    })
    // The seated photographs end at knee height. Low-contrast knees and
    // trouser folds fill the gaps below them without more geometry per fan.
    rect('#101824', 0, 960, 1024, 64)
    for (let i = 0; i < 16; i++) {
      const x = i * 64
      for (const s of [5, 35]) {
        ramp(x + s, 960, 21, 58, [
          '#161c28',
          i % 3 ? '#404654' : '#2b3746',
          '#27333f',
        ])
        rect('#111929', x + s - 1, 1014, 24, 10)
      }
    }
  })
}

export function grandstand({
  Buff,
  mass,
  bars,
  pole,
  tex,
  footprints,
  scene,
  trimRuns,
}) {
  const panels = new Buff(
    new T.MeshLambertMaterial({
      map: venueSheet(),
      vertexColors: true,
      side: T.DoubleSide,
    }),
  )
  let block = 0
  // Trimming by bay keeps the new fittings in one draw. No buffer rebuild
  // is needed when a camera jumps between the main and remote stands.
  const batches = []
  let first = 0,
    begin = 0
  function closeBay() {
    const end = panels.ix.length
    if (end === first) return
    const bounds = new T.Box3(),
      pt = V()
    for (let p = begin; p < panels.pos.length; p += 3)
      bounds.expandByPoint(pt.fromArray(panels.pos, p))
    batches.push({ first, end, bounds })
    first = end
    begin = panels.pos.length
  }

  // The photo atlas contains three rows of people, with unequal widths.
  // Keep a camera, raised hand or hat together with its owner. The lower
  // edge of each crop is the knee line, not the concrete under the seat.
  const rows = [
    [20, 326, [2, 177, 305, 472, 600, 741, 926, 1081, 1219, 1394, 1534]],
    [355, 669, [2, 159, 277, 464, 598, 774, 912, 1074, 1215, 1400, 1534]],
    [699, 1022, [2, 178, 302, 478, 606, 785, 918, 1086, 1234, 1403, 1534]],
  ]
  // Elbows and knees extend past the crown of a hat in several crops.
  // Shift the bottom of those trapezoids at the join between two seats.
  const kneeCuts = [
    [2, 180, 304, 474, 600, 776, 931, 1084, 1218, 1396, 1534],
    [2, 162, 268, 462, 600, 784, 906, 1084, 1214, 1414, 1534],
    [2, 187, 303, 473, 608, 779, 930, 1113, 1235, 1402, 1534],
  ]
  const crowdTex = tile(tex.grandstand)
  crowdTex.anisotropy = 4
  crowdTex.colorSpace = T.SRGBColorSpace
  const fans = new Buff(
    new T.MeshLambertMaterial({
      map: crowdTex,
      side: T.DoubleSide,
      vertexColors: true,
      alphaTest: 0.49,
    }),
    false,
  )
  const pose = [],
    shirts = []
  const wind = { value: 0 }
  fans.mat.onBeforeCompile = (shader) => {
    shader.uniforms.clockWind = wind
    shader.vertexShader =
      `
      attribute vec4 spectator;
      attribute vec4 fabric;
      varying vec4 vFabric;
      varying vec2 vBody;
      uniform float clockWind;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vFabric=fabric;
      float upper=spectator.y, phase=spectator.z;
      vBody=vec2(sign(spectator.x),upper);
      vec3 along=normalize(cross(vec3(0.,1.,0.),normal));
      vec3 face=vec3(-along.z,0.,along.x);
      vec3 delta=cameraPosition-position+along*spectator.x;
      vec3 eye=normalize(vec3(delta.x,1.,delta.z));
      // Allow a limited change in profile at oblique passing angles so
      // shoulders retain volume without turning squarely to the camera.
      float turn=dot(eye,along)*.47*clamp(7.*dot(eye,face),-1.,1.);
      float c=sqrt(1.-turn*turn);
      transformed+=spectator.x*((c-1.)*along-turn*face);
      // Independent breathing and brief reactions. Preserve the knee line.
      float t=phase+clockWind*spectator.w;
      float reaction=pow(max(0.,sin(.49*t+phase)),10.);
      // Reactions ripple across neighboring seats as well as occurring
      // individually. Use world time so replay seeks are independent.
      float cheer=max(0.,sin(.88*clockWind+.063*position.z+.052*position.x));
      reaction+=.76*pow(cheer,12.)*max(0.,sin(.6*t));
      transformed+=upper*(along*(.018*sin(.86*t)+.033*reaction*cos(2.4*t))
                        +face*(.014*sin(.63*t)+.036*reaction));
      transformed.y+=upper*(.009*sin(1.2*t)+reaction*(.039+.025*sin(4.*t)));
    `,
      )
    shader.fragmentShader =
      'varying vec4 vFabric; varying vec2 vBody;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
        #include <map_fragment>
        // Use the actual garment family of each crop. The dark and pale
        // shirts are neutral or cool. Do not treat hair and noses as fabric.
        vec3 cloth=diffuseColor.rgb;
        float dyeClass=vFabric.w;
        float x=abs(vBody.x),y=vBody.y;
        if(dyeClass>.5){
          float coverage,energy;
          if(dyeClass<1.5){
            // Red or orange material, occasionally extending to a cap.
            float red=smoothstep(.73,.875,1.-(cloth.g+.002)/(cloth.r+.004));
            float amber=smoothstep(.76,.88,1.-(cloth.b+.002)/(cloth.g+.004));
            coverage=max(red,amber)*smoothstep(.018,.065,cloth.r);
            energy=dot(cloth,vec3(.76,.63,.08));
          }else if(dyeClass<2.5){
            // Whites retain the shadowing in their woven folds.
            coverage=smoothstep(.57,.76,(cloth.b+.008)/(cloth.r+.008))
              *smoothstep(.012,.048,cloth.g);
            energy=dot(cloth,vec3(.32,.54,.14));
          }else{
            coverage=.74*smoothstep(.0002,.003,cloth.b-cloth.r);
            energy=dot(cloth,vec3(.71,1.95,2.12));
          }
          float garment=1.-smoothstep(.60,.68,y);
          diffuseColor.rgb=mix(cloth,energy*vFabric.rgb,clamp(coverage*garment,0.,1.));
        }
        // Soften elbow and knee cut lines. Falloff also models occlusion
        // from a row immediately in front of a seated fan.
        float elbow=.084*smoothstep(.16,.34,y)*(1.-smoothstep(.39,.52,y));
        float gap=.093*(1.-smoothstep(.03,.20,y));
        float shoulder=.074*smoothstep(.4,.58,y)*(1.-smoothstep(.58,.65,y));
        float outline=.928+elbow-gap-shoulder+.08*smoothstep(.58,.68,y);
        // Round the photographed shoulders and erase the straight crop
        // across the outside of a knee. Retain the silhouette of the head.
        diffuseColor.a*=smoothstep(-.035,.028,outline-x);
        float edge=1.-smoothstep(.73,.995,x);
        diffuseColor.rgb*=mix(.48,1.,edge)*mix(.24,1.,smoothstep(.0,.19,y));
      `,
      )
  }
  // Shuffle the entire set before reusing a pose. An isolated generator
  // keeps the rest of the venue unchanged when the attendance varies.
  let crowdSeed = 93591,
    cursor = 30
  const sample = () =>
    ((crowdSeed = Math.imul(crowdSeed, 1664525) + 1013904223) >>> 0) /
    4294967296
  const deck = Array.from({ length: 30 }, (_, i) => i)
  const dyes = [
    0xc2222d, 0xef8e23, 0x315fc3, 0x088c84, 0x77829e, 0xd7e2ec, 0x263349,
    0x206782,
  ].map((c) => C(c).multiplyScalar(1.33))
  // 0 leaves the photograph untouched. Narrow straps, camera bodies,
  // patterned garments and folded hands cannot be isolated reliably.
  // The other channels select bright red/orange, white and navy fabric.
  const garments = [
    1, 1, 3, 0, 1, 0, 2, 0, 3, 1, 2, 0, 1, 2, 1, 1, 3, 2, 3, 1, 3, 0, 2, 1, 0,
    0, 1, 0, 3, 2,
  ]
  // Avoid pairing the same face, or the same distinctive camera, in
  // adjacent seats. Re-use all thirty crops before dealing another batch.
  const families = [
    0, 1, 2, 3, 2, 4, 5, 3, 2, 6, 7, 3, 0, 1, 2, 6, 7, 4, 5, 6, 0, 3, 2, 1, 8,
    3, 0, 1, 2, 3,
  ]
  let previous = []
  function audience(a, row, n, width = 8.14, shade = 1, gallery = false) {
    const span = a(-width / 2, 0, 0).distanceTo(a(width / 2, 0, 0))
    const count = Math.max(1, Math.floor(span / (gallery ? 0.67 : 0.548)))
    const stride = width / count

    // Benches on each tier, a concrete upstand on the pit straight and
    // exposed legs and shoes beside the stairs, where the view opens up.
    const left = -width / 2,
      right = width / 2
    panels.quad(
      a(left, 0, 0.208),
      a(right, 0, 0.208),
      a(right, 0.39, 0.208),
      a(left, 0.39, 0.208),
      0xb8baca,
      uv(0, 960, 64 * Math.min(16, count), 64),
      0.45,
    )
    mass.quad(
      a(left, 0.39, 0.065),
      a(right, 0.39, 0.065),
      a(right, 0.39, 0.405),
      a(left, 0.39, 0.405),
      0x364456,
    )
    if (row === 0 && !gallery) {
      mass.quad(
        a(left, 0, -0.84),
        a(right, 0, -0.84),
        a(right, 0.456, -0.84),
        a(left, 0.456, -0.84),
        0x65747d,
        undefined,
        0.63,
      )
      mass.quad(
        a(left, 0.456, -0.84),
        a(right, 0.456, -0.84),
        a(right, 0.456, -0.74),
        a(left, 0.456, -0.74),
        0x9daab3,
      )
    }
    if (!row || gallery) previous = []
    const current = []
    for (let i = 0; i < count; i++) {
      const mid = (i + 0.5 - count * 0.5) * stride
      if (sample() < (gallery ? 0.12 : 0.054)) {
        panels.quad(
          a(mid - stride * 0.4, 0.39, 0.32),
          a(mid + stride * 0.4, 0.39, 0.32),
          a(mid + stride * 0.36, 0.87, 0.38),
          a(mid - stride * 0.36, 0.87, 0.38),
          0xb8c2d0,
          uv(768, 256, 128, 128),
          0.46,
        )
        continue
      }
      if (cursor === 30) {
        for (let k = 29; k > 0; k--) {
          const q = Math.floor((k + 1) * sample())
          ;[deck[k], deck[q]] = [deck[q], deck[k]]
        }
        cursor = 0
      }
      const slot = count - i - 1
      for (let next = cursor; next < 30; next++) {
        const family = families[deck[next]]
        if (
          current[slot + 1] === family ||
          previous[slot] === family ||
          previous[slot + 1] === family ||
          previous[slot - 1] === family
        )
          continue
        ;[deck[next], deck[cursor]] = [deck[cursor], deck[next]]
        break
      }
      const id = deck[cursor++],
        col = id % 10
      const [top, bottom, cuts] = rows[Math.floor(id / 10)]
      const x0 = (cuts[col] + 1) / 1536,
        x1 = (cuts[col + 1] - 1) / 1536
      current[slot] = families[id]
      const flip = sample() < 0.5
      const half = Math.min(
        (0.396 * width) / span,
        stride * (gallery ? 0.424 : 0.537) + stride * 0.027 * sample(),
      )
      const ht = 0.966 + sample() * 0.104
      const knee = (gallery ? 0.39 : 0.308) + 0.082 * sample()
      const lean = (sample() - 0.51) * 0.14
      const twist = (sample() - 0.5) * 0.121
      const x = mid + stride * (sample() - 0.5) * 0.067
      const q = sample() * 0.097 - 0.121
      const tone = C(0xf5f7ff).multiplyScalar(shade * (0.78 + 0.39 * sample()))
      const dye =
        sample() < 0.34
          ? null
          : dyes[
              sample() < 0.47
                ? (n + Math.floor(i / 6) + Math.floor(row / 4)) % dyes.length
                : Math.floor(sample() * dyes.length)
            ]
      const phase = sample() * Math.PI * 2,
        rate = 1.58 + 1.06 * sample()
      const a0 = a(x - half, knee, q - twist),
        a1 = a(x + half, knee, q + twist)
      const upper =
        half *
        (0.81 + 0.135 * Math.min(1, (cuts[col + 1] - cuts[col] - 110) / 66))
      const b0 = a(x - upper, knee + ht, q + 0.096 + lean - twist),
        b1 = a(x + upper, knee + ht, q + 0.096 + lean + twist)
      const w = a0.distanceTo(a1) * 0.5
      fans.quad(
        a0,
        a1,
        b1,
        b0,
        tone,
        [flip ? x1 : x0, 1 - bottom / 1024, flip ? x0 : x1, 1 - top / 1024],
        0.46,
      )
      const lap = kneeCuts[Math.floor(id / 10)]
      const n0 = (lap[col] + 2) / 1536,
        n1 = (lap[col + 1] - 2) / 1536
      fans.uv[fans.uv.length - 8] = flip ? n1 : n0
      fans.uv[fans.uv.length - 6] = flip ? n0 : n1
      for (let j = 0; j < 4; j++) {
        pose.push(j === 0 || j === 3 ? -w : w, j > 1 ? 1 : 0, phase, rate)
        shirts.push(
          dye?.r ?? 0,
          dye?.g ?? 0,
          dye?.b ?? 0,
          dye ? garments[id] : 0,
        )
      }
      if (
        !gallery &&
        ((n % 3 === 1 && i === 0) || (n % 3 === 0 && i === count - 1))
      ) {
        const cloth = sample() < 0.5 ? 0x293343 : 0x4b4a4d
        const edge = i === 0 ? -1 : 1
        for (const side of [-1, 1]) {
          const foot = x + side * stride * (0.163 + 0.068 * sample())
          const u = stride * (0.105 + 0.034 * sample())
          mass.quad(
            a(foot - u, 0.068, q - 0.066),
            a(foot + u, 0.068, q - 0.066),
            a(foot + u * 1.32, knee + 0.018, q),
            a(foot - u * 1.32, knee + 0.018, q),
            cloth,
            undefined,
            0.51,
          )
          // Close the shin and the toe box only on the exposed aisle
          // silhouettes. The overlapping middle seats share a knee strip.
          if (side === edge) {
            mass.quad(
              a(foot + edge * u, 0.068, q - 0.066),
              a(foot + edge * u * 0.83, 0.068, q + 0.032),
              a(foot + edge * u * 1.02, knee + 0.018, q + 0.052),
              a(foot + edge * u * 1.32, knee + 0.018, q),
              0x272c34,
              undefined,
              0.57,
            )
          }
          const toe = foot + (sample() - 0.48) * stride * 0.127
          const depth = q - 0.162 - sample() * 0.087
          mass.quad(
            a(toe - u * 0.79, 0.025, depth),
            a(toe + u * 0.79, 0.025, depth),
            a(foot + u, 0.087, q - 0.058),
            a(foot - u, 0.087, q - 0.058),
            0x1c2330,
            undefined,
            0.39,
          )
          mass.quad(
            a(toe - u * 0.79, -0.008, depth),
            a(toe + u * 0.79, -0.008, depth),
            a(toe + u * 0.79, 0.025, depth),
            a(toe - u * 0.79, 0.025, depth),
            id % 3 ? 0x555964 : 0xacb1b4,
            undefined,
            0.38,
          )
          if (side === edge)
            mass.quad(
              a(toe + edge * u * 0.79, -0.008, depth),
              a(foot + edge * u, -0.008, q - 0.017),
              a(foot + edge * u, 0.087, q - 0.058),
              a(toe + edge * u * 0.79, 0.025, depth),
              0x252832,
              undefined,
              0.48,
            )
        }
      }
    }
    previous = current
  }
  function stand(s, x, n, rows = 12) {
    const index = block++,
      d = Math.sign(x),
      depth = rows * 0.856,
      top = rows * 0.54 + 1.5
    const stations = Array.from({ length: n + 1 }, (_, i) =>
      road(s + (i - 0.5) * 8.2, x),
    )
    for (let j = 0; j < n; j++) {
      closeBay()
      // Share a cross-section between adjacent bays on curving sections.
      const a = (z, h, w) => {
        const u = z / 8.2 + 0.5
        const l = stations[j],
          r = stations[j + 1]
        return l.p
          .clone()
          .lerp(r.p, u)
          .addScaledVector(l.r, d * w * (1 - u))
          .addScaledVector(r.r, d * w * u)
          .addScaledVector(up, h)
      }
      footprints.push([a(0, 0, depth * 0.5), depth * 0.5 + 3])
      const aisle = j % 3 === 1
      const num =
        index === 0
          ? Math.floor((j + 1) / 3)
          : 10 + Math.min(13, (index - 1) * 3 + Math.floor(j / 3))
      const code = uv((num % 8) * 128, 512 + (num >> 3) * 64, 128, 64)
      const lane = aisle ? 1.18 : 0
      const left = -4.1 + lane
      const surface = (y0, w0, y1, w1, col, dim = 1, l = -4.1, r = 4.1) =>
        mass.quad(
          a(l, y0, w0),
          a(r, y0, w0),
          a(r, y1, w1),
          a(l, y1, w1),
          col,
          undefined,
          dim,
        )
      // A recessed service concourse and stepped seating slab. The
      // supporting steel is visible at both ends and in the rear bays.
      const rear = depth + 0.08
      const rail = (z, h, w, z2, h2, w2, r = 0.035, col = cream) =>
        pole(bars, a(z, h, w), a(z2, h2, w2), r, col, 4)
      const sheet = (
        l,
        r,
        y0,
        w0,
        y1,
        w1,
        texture,
        tint = 0xffffff,
        dim = 0.86,
      ) => {
        panels.quad(
          a(l, y0, w0),
          a(r, y0, w0),
          a(r, y1, w1),
          a(l, y1, w1),
          tint,
          texture,
          dim,
        )
      }
      const unit = (l, r, y0, h, w, tex, reverse = false, tint = 0xffffff) => {
        const flip = reverse ? d < 0 : d > 0
        sheet(flip ? r : l, flip ? l : r, y0, w, y0 + h, w, tex, tint)
      }
      surface(-4, -0.89, 1.34, -0.89, 0x818990, 0.34)
      surface(1.34, -0.89, 1.34, -0.26, 0x91a2aa)
      surface(1.21, -0.902, 1.32, -0.902, 0x313b4b)
      surface(0.4, -0.899, 0.46, -0.899, 0x434a52)

      surface(
        -4,
        depth - 1.37,
        Math.max(2.7, top - 1.69),
        depth - 1.37,
        0x253345,
        0.42,
      )
      surface(-4, depth - 0.03, 0.27, depth - 0.03, 0x4a5761)
      surface(0.27, depth - 0.03, 0.27, depth - 1.37, 0x7d8588)
      // The service void has cross frames, a shaded slab and a stop wall.
      surface(0.18, -0.88, 0.18, depth - 1.398, 0x2b3440, 0.68)
      if (j % 3 === 1) {
        for (const t of [0.39, 0.74]) {
          const w = depth * t,
            y = 0.47 + (top - 1.34) * t
          rail(-4.05, 0.12, w, -4.05, y, w, 0.136, 0x596671)
          rail(
            -4.05,
            0.26,
            w,
            -4.05,
            y + (top - 1.34) * 0.22,
            w + depth * 0.22,
            0.067,
            0x455360,
          )
        }
        mass.quad(
          a(-4, 0.14, -0.83),
          a(-4, 0.14, depth - 1.38),
          a(-4, top - 1.69, depth - 1.38),
          a(-4, 0.46, -0.83),
          0x212a35,
          undefined,
          0.64,
        )
      }
      surface(top - 0.98, depth, top - 0.1, depth, 0x45515e)
      surface(top - 0.1, depth, top - 0.1, depth - 0.26, 0x848e94)
      // Slatted panels and paired doors at the accessible bays.
      if (aisle) {
        unit(
          -3.72,
          -1.13,
          0.26,
          2.78,
          depth - 1.337,
          uv(512, 256, 256, 256),
          true,
        )
        unit(-0.82, 3.92, 0.76, 1.95, depth - 1.323, uv(512, 0, 512, 256), true)
        surface(3.01, depth - 1.36, 3.01, depth + 0.12, 0x465063)
        for (const l of [-3.18, 3.18])
          rail(l, 2.14, depth - 1.31, l, 2.95, depth, 0.058, 0x788795)
        surface(2.84, depth + 0.12, 3.04, depth + 0.12, 0x9ca2ac)
        unit(-3.29, -1.63, 3.14, 0.83, depth - 1.332, code, true)
        for (const z of [-3.77, -1.02]) {
          rail(z, 0.12, depth - 0.09, z, 1.12, depth - 0.09, 0.083, 0xffc73b)
          rail(z, 0.75, depth - 0.09, z, 0.94, depth - 0.09, 0.088, 0x252934)
        }
      } else {
        unit(-4.02, 4.02, 0.54, 2.95, depth - 1.324, uv(512, 0, 512, 256), true)
        for (const s of [-1, 1])
          rail(
            4 * s,
            0.24,
            depth - 0.39,
            -4 * s,
            top - 0.97,
            depth - 0.39,
            0.086,
            0x586879,
          )
      }
      rail(-4.1, top - 1.03, depth, 4.1, top - 1.03, depth, 0.086, 0x647488)
      // Rear balustrade. Hide the backs of the seated cards, while retaining
      // a narrow open louvre above them for sidelight through the canopy.
      sheet(
        -4.1,
        4.1,
        top - 0.17,
        depth,
        top + 1.05,
        depth,
        uv(512, 0, 512, 256),
        0xb9c7cc,
      )
      for (const z of [-2, 0, 2])
        rail(
          z,
          top - 0.22,
          depth + 0.03,
          z,
          top + 1.08,
          depth + 0.03,
          0.033,
          grey,
        )
      const entry = Math.max(2, Math.floor((rows - 5) * 0.46))
      const way = aisle && j < n - 1
      const jamb = -0.56
      if (!way) surface(0.43, -0.88, top - 0.91, depth, 0x222934, 0.56)
      else {
        surface(0.43, -0.88, top - 0.91, depth, 0x222934, 0.56, -4.1, left)
        surface(0.43, -0.88, top - 0.91, depth, 0x222934, 0.56, jamb, 4.1)
        const floor = 1.34 + 0.54 * entry,
          w = entry * 0.856 - 0.27,
          end = w + 4.28
        // Five rows wrap around a recessed passage. The header sits below
        // the first full row behind the stairs, clear of the seated patrons.
        surface(0.43, -0.88, floor - 0.75, w, 0x222934, 0.56, left, jamb)
        surface(floor - 0.75, w, floor - 0.17, w, 0x222934, 0.56, left, jamb)
        surface(
          floor - 0.17,
          w,
          floor - 0.17,
          end + 0.24,
          0x222934,
          0.56,
          left,
          jamb,
        )
        surface(
          floor + 1.95,
          end + 0.24,
          top - 0.91,
          depth,
          0x222934,
          0.56,
          left,
          jamb,
        )
        surface(floor, w, floor, end + 0.24, 0x515963, 0.66, left, jamb)
        surface(
          floor,
          end + 0.24,
          floor + 2.69,
          end + 0.24,
          0x111927,
          0.38,
          left,
          jamb,
        )
        unit(
          left + 0.14,
          jamb - 0.14,
          floor + 0.01,
          2.27,
          end + 0.22,
          uv(512, 256, 256, 256),
          false,
          0x8e999f,
        )
        surface(
          floor + 2.22,
          end - 0.09,
          floor + 2.69,
          end - 0.09,
          0x122332,
          0.74,
          left,
          jamb,
        )
        surface(
          floor + 2.22,
          end - 0.09,
          floor + 2.22,
          end + 0.24,
          0x202d35,
          0.81,
          left,
          jamb,
        )
        surface(
          floor + 2.69,
          end - 0.09,
          floor + 2.7,
          end + 0.24,
          0x8b9095,
          1,
          left,
          jamb,
        )
        for (const z of [left, jamb]) {
          mass.quad(
            a(z, floor, w),
            a(z, floor, end + 0.24),
            a(z, floor + 2.7, end + 0.24),
            a(z, floor + 0.24, w),
            0x465262,
            undefined,
            0.35,
          )
          for (const t of [0, 0.5, 1]) {
            const y = floor + t * 2.7,
              p = w + t * 4.28
            rail(z, y - 0.02, p, z, y + 0.9, p, 0.031, grey)
          }
          for (const y of [0.44, 0.9])
            rail(z, floor + y, w, z, floor + y + 2.7, end, 0.029)
        }
        rail(left, floor + 3.6, end, jamb, floor + 3.6, end)
        rail(left, floor + 3.14, end, jamb, floor + 3.14, end)
        unit(left + 0.32, jamb - 0.32, floor + 2.746, 0.81, end - 0.047, code)
        surface(
          floor + 2.27,
          end - 0.098,
          floor + 2.595,
          end - 0.098,
          0x118f76,
          0.84,
          left + 0.65,
          jamb - 0.65,
        )
        for (const s of [-1, 1])
          rail(
            -1.74,
            floor + 2.33,
            end - 0.112,
            -1.74 + s * 0.14,
            floor + 2.515,
            end - 0.112,
            0.027,
            0xe6f9f0,
          )
      }
      for (let i = 0; i < rows; i++) {
        const edge = way && i >= entry && i < entry + 5 ? jamb : left
        const y = 1.35 + i * 0.54,
          w = i * 0.856
        // Horizontal treads and vertical risers, with two steps per row
        // in the access aisle. Mark each tread edge under the handrail.
        surface(y - 0.01, w - 0.27, y - 0.01, w + 0.586, 0x595e66, 0.76, edge)
        surface(y - 0.01, w + 0.586, y + 0.53, w + 0.586, 0x414952, 0.6, edge)
        if (aisle) {
          for (const k of [0, 1]) {
            const h = y - 0.01 + k * 0.27,
              p = w - 0.27 + k * 0.428
            surface(h, p, h, p + 0.428, 0x9aa0a6, 0.82, -4.1, left)
            surface(h + 0.005, p, h + 0.005, p + 0.064, 0xffc545, 1, -4.1, left)
            surface(
              h,
              p + 0.428,
              h + 0.27,
              p + 0.428,
              k ? 0x9a9588 : 0x777f8a,
              0.7,
              -4.1,
              left,
            )
          }
        }
        audience(
          (z, h, q) => a(z + (4.1 + edge) * 0.5, y + h, w + q + 0.11),
          i,
          j,
          4.06 - edge,
          1 - (0.17 * i) / rows,
        )
      }
      if (aisle) {
        for (let i = 0; i <= rows; i += 3)
          pole(
            bars,
            a(-3.5, 1.31 + i * 0.54, i * 0.856 - 0.17),
            a(-3.5, 2.27 + i * 0.54, i * 0.856 - 0.17),
            0.032,
            cream,
            4,
          )
        pole(
          bars,
          a(-3.5, 2.27, -0.17),
          a(-3.5, top + 0.77, depth - 0.17),
          0.033,
          cream,
          5,
        )
      }
      for (const y of [2.42, 2.06])
        pole(bars, a(-4.1, y, -0.72), a(4.1, y, -0.72), 0.032, cream)
      for (const z of [-2, 0, 2])
        pole(bars, a(z, 1.34, -0.72), a(z, 2.42, -0.72), 0.026, cream, 4)
      // Hand-hung fabric over the top rail, with independent anchor points
      // and a hem that hangs lower between the two ties.
      function cloth(x, width, height, style) {
        const phase = (index + j * 1.34 + x) * 2.1
        const y = 2.464,
          u = style % 4,
          v = style >> 2
        const fold = (k, h) => {
          const t = k / 9,
            arch = Math.sin(Math.PI * t),
            wave = Math.sin(22 * t + phase) * (1 - 0.7 * h)
          return a(
            x + (t - 0.5) * width - 0.023 * wave,
            y - height * (1 - h) - arch * 0.062 * (1.32 - 0.75 * h),
            -0.82 - 0.047 * wave - 0.076 * arch,
          )
        }
        for (let k = 0; k < 9; k++) {
          const tint = 0.91 + 0.08 * Math.sin(k * 2.43 + phase)
          panels.quad(
            fold(k, 0),
            fold(k + 1, 0),
            fold(k + 1, 1),
            fold(k, 1),
            C(0xffffff).multiplyScalar(tint),
            uv(
              256 * u + 3 + (250 * k) / 9,
              704 + 128 * v + 2,
              250 / 9 + 2,
              124,
            ),
            0.81,
          )
        }
      }
      const fan = (index * 31 + j * 43) % 17
      if (fan < 10)
        cloth(
          aisle ? -1.58 : -2.53 + 0.23 * (fan % 4),
          1.76 + 0.14 * (fan % 3),
          0.98 + 0.053 * (fan % 4),
          (fan + index + j) % 8,
        )
      if (fan % 4 === 0 || fan === 13)
        cloth(2.18 + 0.24 * (j % 3), 1.59, 0.87, (j + index + 3) % 8)
      // Roof support and trussed cantilever. The front foot bears on
      // concrete. The rear column runs all the way into the foundation.
      for (const z of j === n - 1 ? [-4.1, 4.1] : [-4.1]) {
        pole(
          bars,
          a(z, 1.26, -0.67),
          a(z, top + 2.38, -0.67),
          0.118,
          0xb2bec7,
          6,
        )
        rail(z, 1.29, -0.67, z, 1.71, -0.67, 0.189, 0x414b55)
        rail(z, top + 0.05, -0.67, z, top + 1.75, -2.62, 0.079, 0x778a97)
        pole(bars, a(z, -4, rear), a(z, top + 5.32, rear), 0.132, cream, 6)
        pole(bars, a(z, top + 5.32, rear), a(z, top + 2.26, -2.8), 0.048, cream)
        const q = (i, low) =>
          a(
            z,
            top + 2.16 + i * 0.148 - (low ? 0.53 : 0),
            lerp(-2.8, rear, i / 8),
          )
        for (const k of [0, 1]) pole(bars, q(0, k), q(8, k), 0.075, 0x566273)
        for (let k = 0; k < 8; k++)
          pole(bars, q(k, k % 2), q(k + 1, 1 - (k % 2)), 0.042, grey, 4)
        if (z > 0 || j === 0) {
          const end = z < 0 ? -1 : 1
          const side = (h, w) => a(z + 0.012 * end, h, w)
          // A continuous rake beam meets the open, cross-braced end.
          const cross = (w0, y0, w1, y1, c, r = 0.085) => {
            pole(bars, side(y0, w0), side(y1, w1), r, c, 5)
          }
          mass.quad(
            a(z, 0.43, -0.89),
            a(z, top - 0.91, depth),
            a(z, top - 0.1, depth),
            a(z, 1.34, -0.89),
            0x8092a1,
            undefined,
            0.38,
          )
          mass.quad(
            a(z, -4, -0.89),
            a(z, -4, depth),
            a(z, 0.25, depth),
            a(z, 0.27, -0.89),
            0x4d5861,
            undefined,
            0.39,
          )
          cross(-0.89, 0.47, depth, top - 0.87, 0x495767, 0.109)
          cross(-0.89, 1.23, depth, top - 0.19, 0xced1d6, 0.095)
          for (let k = 0; k < 4; k++) {
            const w0 = lerp(-0.89, depth, k / 4),
              w1 = lerp(-0.89, depth, (k + 1) / 4)
            const h0 = lerp(0.43, top - 0.91, k / 4),
              h1 = lerp(0.43, top - 0.91, (k + 1) / 4)
            if (k) cross(w0, 0.21, w0, h0 + 0.05, 0x9aa5b2, 0.123)
            cross(w0, 0.29, w1, h1, 0x758795, 0.063)
            if (k) cross(w1, 0.29, w0, h0, 0x778a96, 0.063)
          }
          cross(-0.89, 0.265, depth, 0.265, 0x6b7c88, 0.117)
          // Two-sided louvres screen the service entrance on the end bay.
          const v = (u, h) =>
            a(z - end * 0.21, h, depth * (0.72 - 0.46 * d * end * u))
          panels.quad(
            v(-0.5, 0.31),
            v(0.5, 0.31),
            v(0.5, 3.07),
            v(-0.5, 3.07),
            0xadb4be,
            uv(512, 0, 512, 256),
            0.39,
          )
          const badge = (u, h) =>
            a(z + end * 0.167, h, depth * 0.71 - d * end * u)
          panels.quad(
            badge(-0.96, 1.37),
            badge(0.96, 1.37),
            badge(0.96, 2.33),
            badge(-0.96, 2.33),
            0xffffff,
            code,
            0.9,
          )
          // Close the end rake with a continuous guardrail and struts.
          for (const rail of [0.58, 1.08])
            pole(
              bars,
              a(z, 1.34 + rail, -0.72),
              a(z, top - 0.1 + rail, depth),
              0.044,
              cream,
            )
          for (let k = 1; k < rows; k += 2) {
            const y = lerp(1.34, top - 0.1, k / rows),
              w = lerp(-0.72, depth, k / rows)
            pole(bars, a(z, y - 0.38, w), a(z, y + 1.08, w), 0.037, cream, 4)
          }
          // The underside and outside fascia meet along the two truss
          // chords, including the triangular return at the eaves.
          mass.quad(
            q(0, 0),
            q(8, 0),
            q(8, 1),
            q(0, 1),
            0x647282,
            undefined,
            0.68,
          )
          mass.quad(
            q(0, 0),
            q(8, 0),
            a(z, top + 3.48, depth + 0.9),
            a(z, top + 2.19, -2.8),
            0xc6cbd1,
          )
          pole(
            bars,
            a(z, top + 2.19, -2.8),
            a(z, top + 3.48, depth + 0.9),
            0.06,
            cream,
            5,
          )
        }
      }
      sheet(
        -4.1,
        4.1,
        top + 2.19,
        -2.8,
        top + 3.48,
        depth + 0.9,
        uv(0, 0, 512, 512),
        0xf0f2f6,
        0.94,
      )
      const accent = j % 6 === 0 || j % 6 === 1
      surface(
        top + 1.74,
        -2.8,
        top + 2.3,
        -2.8,
        accent ? 0xdc2d38 : 0xd1d6da,
        0.72,
      )
      surface(
        top + 1.76,
        -2.812,
        top + 1.91,
        -2.812,
        accent ? 0xfc4651 : 0x344355,
      )
      surface(top + 2.267, -2.812, top + 2.306, -2.812, 0xf2efe2)
      for (const z of [-4.065, -2.05, 0, 2.05])
        surface(
          top + 1.775,
          -2.815,
          top + 2.27,
          -2.815,
          0x627180,
          0.6,
          z,
          z + 0.026,
        )
      // Secondary bracing under the leading edge, lighting strips and line
      // array cabinets at alternate bays. The fixtures point into the seats.
      for (const s of [-1, 1])
        rail(
          s * 4.08,
          top + 0.22,
          -0.66,
          s * 2.35,
          top + 1.73,
          -0.66,
          0.075,
          0x95a0a9,
        )
      rail(-4.1, top + 1.73, -0.66, 4.1, top + 1.73, -0.66, 0.102, 0x546274)
      for (const z of [-2.08, 2.08]) {
        sheet(
          z - 0.95,
          z + 0.95,
          top + 2.3,
          -0.34,
          top + 2.3,
          0.08,
          uv(768, 384, 256, 128),
          0xf4f4e6,
          0.96,
        )
        rail(
          z - 1,
          top + 2.29,
          -0.36,
          z + 1,
          top + 2.29,
          -0.36,
          0.043,
          0x464e56,
        )
        rail(z - 1, top + 2.29, 0.08, z + 1, top + 2.29, 0.08, 0.043, 0x464e56)
        for (const k of [-0.83, 0.83])
          rail(
            z + k,
            top + 2.29,
            -0.36,
            z + k,
            top + 2.56,
            -0.36,
            0.021,
            0x566170,
          )
      }
      if (aisle) {
        unit(-4.02, -2.56, top + 0.69, 0.73, -1.26, code)
        rail(
          -3.98,
          top + 0.72,
          -1.245,
          -3.98,
          top + 1.73,
          -0.67,
          0.036,
          0x48566a,
        )
        rail(
          -2.61,
          top + 0.72,
          -1.245,
          -2.61,
          top + 1.73,
          -0.67,
          0.036,
          0x48566a,
        )
      } else if (j % 2 === 0) {
        const z = 3.46,
          h = top + 1.58
        rail(z, h - 0.48, -0.43, z, h + 0.22, -0.68, 0.05, 0x263345)
        for (let k = 0; k < 3; k++) {
          const y = h - k * 0.26,
            w = -0.64 + 0.083 * k
          sheet(
            z - 0.22,
            z + 0.22,
            y - 0.245,
            w + 0.07,
            y,
            w,
            uv(896, 256, 128, 128),
          )
          for (const l of [z - 0.22, z + 0.22])
            bars.quad(
              a(l, y - 0.244, w + 0.07),
              a(l, y - 0.244, w + 0.39),
              a(l, y, w + 0.32),
              a(l, y, w),
              0x242a32,
            )
        }
      }
      // Drip edge, rear gutter and the longitudinal beam across the
      // back row keep the canopy closed from trackside cameras.
      surface(top + 1.74, -2.806, top + 1.82, -2.806, 0x333d49)
      surface(top + 1.74, -2.806, top + 1.74, -2.52, 0x414855)
      surface(top + 3.48, depth + 0.9, top + 3.26, depth + 0.9, 0x8796a2)
      surface(top + 3.26, depth + 0.9, top + 3.25, depth + 0.03, 0x454b58)
      surface(top + 2.85, depth + 0.06, top + 3.32, depth + 0.06, 0x4b5261)
      pole(
        bars,
        a(-4.1, top + 1.07, depth),
        a(4.1, top + 1.07, depth),
        0.041,
        cream,
        4,
      )
      for (const u of [0.1, 0.37, 0.65, 0.91]) {
        const w = lerp(-2.8, depth + 0.9, u),
          h = top + 2.16 + u * 1.29
        pole(bars, a(-4.1, h, w), a(4.1, h, w), 0.063, grey, 4)
      }
    }
  }
  stand(-121, -16, 28, 15)
  stand(station(335), -17, 10, 9)
  stand(station(588), -17, 6, 9)
  stand(station(1487), -18, 10, 9)
  stand(station(2160), -17, 9)
  stand(station(2572), 17, 6, 10)
  closeBay()
  function finish() {
    closeBay()
    const details = panels.finish(scene)
    trimRuns(details, batches)
    details.name = 'Grandstand fittings'
    const people = fans.finish(scene)
    people.name = 'Grandstand spectators'
    people.receiveShadow = true
    people.geometry.setAttribute(
      'spectator',
      new T.Float32BufferAttribute(pose, 4),
    )
    people.geometry.setAttribute(
      'fabric',
      new T.Float32BufferAttribute(shirts, 4),
    )
    pose.length = shirts.length = 0
    return people
  }
  return { wind, audience, finish }
}
