// A pair of fitted gauntlets, pannelling running from finger seams to each
// sleeve. Hand coordinates are in the rotating grip frame. The forearms stay
// attached to the seat and twist through the cuffs as lock increases.
import * as T from 'three'
import { sleeveJoin, armhole } from './driver-seat.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { V, TAU, paint, mesh, clamp, label } from './base.js'
import { swatch, short, numbers, colors } from './livery.js'

// Press the same seams, padded ribs and closure into both the dyed cloth
// and the relief map. Coordinates are in the flat cutting pattern.
function tailoring(c, relief) {
  c.lineCap = c.lineJoin = 'round'
  function tuck(width, ...xy) {
    c.beginPath()
    c.moveTo(xy[0], xy[1])
    for (let i = 2; i < xy.length; i += 4)
      c.quadraticCurveTo(...xy.slice(i, i + 4))
    for (const [factor, dye, height] of [
      [1.7, '#05061314', '#747474'],
      [1, '#08081727', '#626262'],
      [0.38, '#090d1821', '#525252'],
      [0.14, '#ffffff18', '#898989'],
    ]) {
      c.strokeStyle = relief ? height : dye
      c.lineWidth = width * factor
      c.stroke()
    }
  }
  for (const side of [-1, 1]) {
    c.save()
    c.translate(512, 0)
    c.scale(side, 1)
    tuck(14, 144, 162, 85, 186, 71, 219)
    tuck(7, 142, 176, 105, 195, 96, 219)
    tuck(8, 137, 309, 89, 316, 69, 341)
    tuck(12, 120, 361, 58, 396, 25, 435)
    tuck(6, 134, 576, 91, 590, 69, 585)
    tuck(9, 161, 655, 124, 643, 86, 664)
    tuck(9, 183, 716, 138, 780, 158, 873, 174, 926, 164, 1012)
    c.setLineDash([4, 5])
    for (const dx of [-8, 40]) {
      c.strokeStyle = relief ? '#bcbcbc' : '#f3f6fb80'
      c.lineWidth = 1.8
      c.beginPath()
      c.moveTo(119 + dx, 707)
      c.lineTo(65 + dx, 810)
      c.lineTo(87 + dx, 1024)
      c.stroke()
    }
    c.restore()
  }
  for (let y of [446, 554, 694, 706]) tuck(12, 0, y, 512, y, 1024, y)
  // Ribs in the closure tape, bounded by the two lines of lockstitch.
  c.fillStyle = relief ? '#909090' : '#b5bfd428'
  for (let x = 0; x < 1024; x += 7) c.fillRect(x, 462, 2.5, 74)
  if (!relief) return
  c.lineWidth = 4
  c.setLineDash([5, 5])
  c.strokeStyle = '#d4d4d4'
  for (let y of [458, 541, 560, 681, 719]) {
    c.beginPath()
    c.moveTo(0, y)
    c.lineTo(1024, y)
    c.stroke()
  }
}

// A single mipmapped normal lookup replaces three bump samples on the
// sleeves. All teams and both seats share the same two cutting patterns.
let gloveRelief, suedeRelief
function embossed(w, h, pattern, scale = 1) {
  return paint(
    w,
    h,
    (c) => {
      c.fillStyle = '#808080'
      c.fillRect(0, 0, w, h)
      c.save()
      c.scale(scale, scale)
      pattern(c, true)
      c.restore()
      const pixels = c.getImageData(0, 0, w, h),
        data = pixels.data
      // Keep the blue height channel intact until its neighbours read it.
      // Canvas rows run downward, opposite to the direction of texture V.
      let seed = 141
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const j = 4 * (x + y * w)
          seed = (Math.imul(1664525, seed) + 1013904223) | 0
          const fibre = ((seed >>> 24) - 128) * 0.16
          const dx =
            data[j + (x ? -4 : 0) + 2] - data[j + (x + 1 < w ? 4 : 0) + 2]
          const dy =
            data[j + (y + 1 < h ? w * 4 : 0) + 2] -
            data[j + (y ? -w * 4 : 0) + 2]
          data[j] = 128 + dx * 0.81 + fibre
          data[j + 1] = 128 + dy * 0.81 + ((seed & 255) - 128) * 0.13
          data[j + 3] = 255
        }
      for (let j = 2; j < data.length; j += 4) data[j] = 247
      c.putImageData(pixels, 0, 0)
    },
    true,
  )
}

function gloveTexture(team, badges, size = 1024, number = numbers[team][0]) {
  const accent = [
    '#fafafa',
    '#ff3135',
    '#17171a',
    '#23edce',
    '#61dfff',
    '#d5fa46',
  ][team]
  const colour = swatch[team],
    dark = '#14151b'
  return paint(size, size, (c) => {
    const w = 1024,
      h = 1024
    c.scale(size / w, size / h)
    c.fillStyle = dark
    c.fillRect(0, 0, w, h)
    c.fillStyle = colour
    c.fillRect(293, 0, 438, 1024)
    c.fillRect(0, 705, w, 319)
    function line(path, color, width, dashed = false) {
      c.setLineDash(dashed ? [4, 6] : [])
      c.beginPath()
      for (let [x, y] of path) c.lineTo(x, y)
      c.strokeStyle = color
      c.lineWidth = width
      c.stroke()
    }
    for (let side of [-1, 1]) {
      const x = (v) => 512 + side * v
      c.fillStyle = dark
      c.beginPath()
      for (const [a, y] of [
        [166, 0],
        [121, 180],
        [117, 349],
        [87, 450],
        [149, 698],
        [220, 699],
        [220, 0],
      ])
        c.lineTo(x(a), y)
      c.fill()
      const seam = [
        [166, 0],
        [121, 180],
        [117, 349],
        [87, 450],
        [149, 698],
      ].map(([a, y]) => [x(a), y])
      line(seam, '#070a0f', 12)
      line(seam, accent, 6)
      line(
        seam.map(([a, y]) => [a + side * 10, y]),
        '#dde1edaa',
        2,
        true,
      )
      for (let j = 0; j < 4; j++) {
        let y = 334 + j * 16
        line(
          [
            [x(141), y - 29],
            [x(186), y - 11],
            [x(231), y - 8],
          ],
          accent,
          6,
        )
      }
      line(
        [
          [x(140), 707],
          [x(86), 810],
          [x(108), 1024],
        ],
        '#181a22',
        30,
      )
      line(
        [
          [x(122), 707],
          [x(68), 810],
          [x(90), 1024],
        ],
        accent,
        5,
      )
    }
    for (let j = 0; j < 3; j++) {
      let y = 82 + 25 * j
      const linePath = [
        [374, y - 28],
        [443, y],
        [580, y],
        [650, y - 28],
      ]
      line(linePath, '#00000095', 15)
      line(
        linePath.map(([x, v]) => [x, v + 6]),
        '#ffffff50',
        3,
      )
    }
    c.save()
    c.translate(425, 240)
    c.scale(1.25, 1.49)
    if (team === 2) {
      c.fillStyle = '#15181e'
      c.beginPath()
      c.roundRect(13, 13, 114, 66, 15)
      c.fill()
    }
    badges(c, team)
    c.restore()
    // Hook-and-loop wrist closure with edge stitch, contrast ribbing and
    // driver number. Two further rows of piping join the suit sleeve.
    c.fillStyle = '#10111b'
    c.fillRect(0, 448, w, 104)
    for (let y of [447, 554, 692, 706])
      line(
        [
          [0, y],
          [w, y],
        ],
        accent,
        6,
      )
    for (let y of [458, 541, 560, 681, 719])
      line(
        [
          [0, y],
          [w, y],
        ],
        '#ffffff94',
        2,
        true,
      )
    for (let j = 0; j < 6; j++) {
      c.fillStyle = accent
      c.fillRect(360 + j * 14, 474, 6, 46)
      c.fillRect(588 + j * 14, 474, 6, 46)
    }
    label(c, number, 512, 494, 79, 'white', 'barlow', 110)
    label(
      c,
      swatch === colors ? 'APEX' : short[team],
      512,
      616,
      43,
      'white',
      'barlow',
      163,
    )
    // An inset of textured suede runs around the palm. Double-stitched
    // tucks under the knuckles and a welt keep the cuff from reading flat.
    for (const side of [-1, 1]) {
      const x = (a) => 512 + side * a
      const panel = [
        [172, 5],
        [265, 98],
        [298, 218],
        [273, 293],
        [154, 408],
        [109, 427],
      ]
      const bound = panel.map(([a, b]) => [x(a), b])
      line(bound, '#07090e', 8)
      line(
        bound.map(([a, b]) => [a + side * 6, b]),
        '#9c9fa3b3',
        2.3,
        true,
      )
      for (let k = 0; k < 3; k++) {
        const path = [
          [x(32), 368 + k * 17],
          [x(71), 364 + k * 17],
          [x(121), 331 + k * 18],
        ]
        line(path, '#00000038', 6)
        line(
          path.map(([a, b]) => [a, b + 3]),
          '#ffffff40',
          2,
        )
      }
    }
    for (const y of [439, 548, 690, 708]) {
      const shade = c.createLinearGradient(0, y - 9, 0, y + 10)
      shade.addColorStop(0, '#07090e00')
      shade.addColorStop(0.43, '#07090e77')
      shade.addColorStop(0.64, '#ffffff33')
      shade.addColorStop(1, '#ffffff00')
      c.fillStyle = shade
      c.fillRect(0, y - 9, w, 19)
    }
    if (size < 1024) return
    c.setLineDash([])
    tailoring(c, false)
    // A fine piqué grain. No use of the shared track random stream.
    const pix = c.getImageData(0, 0, w, h),
      data = pix.data
    let seed = 19
    for (let i = 0; i < data.length; i += 4) {
      const x = (i >> 2) % w,
        y = i >> 12
      seed = (Math.imul(1664525, seed) + 1013904223) | 0
      const rib = (x + (y % 8 < 4 ? 3 : 0)) % 6
      const f =
        0.89 +
        0.25 * ((seed >>> 24) / 255) -
        (rib === 0 ? 0.26 : 0) +
        (rib === 2 ? 0.12 : 0)
      for (let j = 0; j < 3; j++) data[i + j] *= f
    }
    c.putImageData(pix, 0, 0)
  })
}

// One continuous surface covering the back of the hand, wrist, cuff and
// sleeve. Each ring describes a cross section normal to the arm at that point.
const fullProfile = [
  // x, y, z, half breadth, half height, angle of grain, UV row
  [164, 0, -17, 1, 6, 0, 0],
  [165, 0, -14, 9, 34, 0, 13],
  [168, 0, -10, 13, 40, 0, 32],
  [168, 0, -3, 15, 44, 0.01, 52],
  [168, 0, 4, 17, 45, 0.025, 70],
  [167, 1, 10, 19, 46, 0.036, 94],
  [164, 0, 16, 21, 46, 0.047, 121],
  [162, 0, 24, 24, 45, 0.065, 150],
  [159, 0, 32, 27, 43, 0.08, 185],
  [157, -1, 41, 30, 41, 0.11, 219],
  [156, -3, 50, 31, 39, 0.14, 256],
  [156, -5, 57, 32, 37, 0.16, 297],
  [158, -7, 66, 32, 34, 0.17, 346],
  [160, -10, 75, 33, 32, 0.18, 377],
  [162, -13, 83, 32, 31, 0.18, 412],
  [163, -14, 87, 32, 30, 0.18, 424],
  [164, -15, 89, 35, 32, 0.18, 440],
  [164, -16, 91, 36, 33, 0.18, 448],
  [165, -17, 93, 36, 33, 0.18, 462],
  [169, -21, 108, 38, 34, 0.17, 538],
  [170, -21, 109, 38, 34, 0.17, 551],
  [170, -22, 110, 36, 32, 0.17, 556],
  [171, -22, 112, 37, 34, 0.17, 566],
  [173, -25, 121, 40, 38, 0.15, 603],
  [176, -30, 135, 43, 41, 0.125, 658],
  [177, -31, 139, 45, 42, 0.115, 674],
  [177, -32, 142, 45, 42, 0.11, 686],
  [178, -33, 144, 44, 41, 0.11, 705],
  [178, -34, 146, 44, 41, 0.1, 710],
  [179, -35, 149, 45.8, 43, 0.1, 717],
  [180, -36, 153, 46.6, 43.5, 0.1, 731],
  [181, -37, 157, 46.6, 43, 0.1, 745],
  [182, -39, 160, 47.1, 43.7, 0.1, 756],
  [183, -42, 166, 48.3, 45.5, 0.095, 773],
  [184, -43, 172, 48.4, 45.8, 0.09, 792],
  [186, -47, 180, 47.8, 45.9, 0.08, 810],
  [187, -48, 184, 48, 46.2, 0.08, 826],
  [188, -50, 188, 48.3, 46.5, 0.07, 841],
  [189, -51, 191, 48.3, 46.6, 0.07, 859],
  [191, -54, 197, 49, 47.3, 0.07, 870],
  [193, -56, 203, 49.8, 47.9, 0.065, 883],
  [194, -60, 213, 50.2, 48.5, 0.06, 896],
  [196, -67, 225, 51, 49, 0.05, 912],
  [199, -71, 238, 53, 49, 0.045, 928],
  [201, -78, 255, 51, 51, 0.035, 950],
  [206, -85, 272, 52, 53, 0.03, 968],
  [210, -95, 300, 54, 54, 0.015, 986],
  [212, -110, 319, 54, 55, 0, 995],
  [212, -110, 334, 55, 55, 0, 997],
  [212, -110, 354, 55, 54, 0, 999],
  [212, -110, 376, 56, 56, 0, 1003],
  [212, -110, 411, 57, 58, 0, 1009],
  [212, -110, 452, 58, 59, 0, 1015],
  [212, -110, 497, 59, 60, 0, 1024],
]
// Preserve the grip rings and cuff transitions for trackside views. The
// long fabric sections can use fewer stations and radial samples.
const trackProfile = fullProfile.filter(
  (row, i) =>
    i <= 8 || i % 2 === 0 || row[2] === 112 || i === fullProfile.length - 1,
)
function forearm(mount, s, mat, profile = fullProfile, N = 48) {
  const ease = T.MathUtils.smoothstep
  const geometry = new T.BufferGeometry()
  const p = new T.Float32BufferAttribute(
    new Float32Array((N + 1) * profile.length * 3),
    3,
  )
  p.setUsage(T.DynamicDrawUsage)
  const uv = [],
    idx = [],
    cross = [],
    ambient = []
  for (let j = 0; j < profile.length; j++) {
    const [x, y, z, rx, ry, tilt, row] = profile[j]
    const ring = []
    for (let i = 0; i <= N; i++) {
      const a = TAU * (i / N - 0.5) - s * tilt
      const f =
        z > 143
          ? 1 +
            0.025 * Math.sin(0.075 * z + 4 * a) +
            0.016 * Math.cos(a * 7 - z * 0.052)
          : 1 + 0.016 * Math.sin(z * 0.49 + a * 2)
      // Moulded knuckles. Short transverse creases radiate into the
      // thumb socket. Thin folds run obliquely across the fireproof sleeve.
      const across = Math.sin(a) * s
      const back = Math.max(0, Math.cos(a))
      const scallop = Math.sin(13 * Math.cos(a) + 0.47)
      // The station spacing opens up along the forearm. Let the cloth
      // gather at the cuff and stretch along the arm, keeping several
      // cross sections per crease so none collapses into a sharp zigzag.
      const gather = ease(z, 144, 155) * (1 - ease(z, 174, 238))
      const folds =
        z < 82
          ? (1.2 * Math.sin(0.52 * z + Math.sin(3 * a)) +
              0.52 * Math.sin(z * 0.84 - 4 * a)) *
            ease(z, 33, 70) *
            back
          : z < 145
            ? 0.4 * Math.cos(z * 0.65 + 3 * a)
            : gather *
              (1.5 * Math.sin(z * 0.194 + across * 3.6) +
                0.7 * Math.cos(z * 0.148 - 4.2 * across))
      const knuckle = ease(across, 0.21, 0.92) * (1 - ease(z, 7, 38))
      const socket =
        Math.max(0, -across) * ease(z, 16, 44) * (1 - ease(z, 50, 84))
      const cushion = 1 - 0.1 * knuckle * scallop + 0.08 * socket
      const cuff =
        Math.exp(-((z - 88) ** 2) * 0.16) +
        Math.exp(-((z - 111) ** 2) * 0.21) +
        Math.exp(-((z - 145) ** 2) * 0.088)
      const tone =
        (0.7 + 0.32 * back) *
        (1 -
          0.25 * cuff -
          0.22 * socket +
          0.045 * folds -
          0.25 * knuckle * (1 + scallop) * 0.5)
      // The thumb socket sits in a permanent hollow, even when the
      // fingertip leaves the grip to press a switch. Shade its inner wall.
      const socketShadow =
        1 -
        0.48 *
          Math.exp(
            -(
              (across + 0.59) ** 2 * 9 +
              (back - 0.64) ** 2 * 4 +
              (z - 55) ** 2 * 0.0018
            ),
          )
      const light = tone * socketShadow
      ambient.push(light, light, light)
      // Slightly square knuckle section with raised padded ridges.
      const yN = Math.cos(a)
      const t = clamp((36 - z) / 35, 0, 1)
      const fx = 1 + t * (0.17 * yN * yN - 0.045 * Math.cos(yN * 12.57))
      // Compress the inside of the palm against the elliptical grip,
      // in wheel space. The exterior knuckle silhouette stays intact.
      const dy = yN * (ry * f + folds)
      let dx = Math.sin(a) * (rx * fx * cushion * f + folds)
      if (z < 27) {
        const outside =
          145 + Math.sqrt(Math.max(0, 18.1 ** 2 - ((z - 3) / 1.28) ** 2))
        dx = s * Math.max(dx * s, outside - x)
      }
      const point =
        j === profile.length - 1
          ? armhole(i / N).toArray()
          : [
              dx,
              dy,
              z > 144
                ? 1.34 * Math.sin(a * 2 + j * 0.34) * (1 - ease(z, 330, 497))
                : 0,
            ]
      if (profile === trackProfile) point.push(Math.sin(a), Math.cos(a))
      ring.push(point)
      uv.push(i / N, 1 - row / 1024)
      if (i < N && j > 0) {
        const k = j * (N + 1) + i,
          l = k - (N + 1)
        idx.push(l, k, l + 1, l + 1, k, k + 1)
      }
    }
    cross.push(ring)
  }
  geometry.setIndex(idx)
  geometry.setAttribute('color', new T.Float32BufferAttribute(ambient, 3))
  geometry.setAttribute('position', p)
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  // A rival's glove receives the smooth surface normal of the ring
  // instead of walking every triangle again for each steering sample.
  const track = profile === trackProfile
  const radial = track
    ? new T.BufferAttribute(new Float32Array(p.count * 3), 3).setUsage(
        T.DynamicDrawUsage,
      )
    : null
  if (radial) geometry.setAttribute('normal', radial)
  const suit = mesh(mount, geometry, mat)
  suit.name = s < 0 ? 'Left sleeve' : 'Right sleeve'
  if (track) geometry.boundingSphere = new T.Sphere(V(0, -90, 185), 450)
  else suit.frustumCulled = false
  suit.castShadow = suit.receiveShadow = true
  const mid = profile.map(() => V())
  const axial = V(),
    across = V(),
    up = V()
  const rotation = new T.Quaternion(),
    forward = V(0, 0, 1)
  // Transform the shoulder seam from the tub into the tilted wheel mount.
  // Sleeve profiles and seam coordinates are both in millimetres.
  const upperRows = profile[profile.length - 1][2] - 368
  const column = new T.Quaternion().setFromAxisAngle(V(1, 0, 0), 0.275)
  const seam = V(
    s * sleeveJoin.x,
    sleeveJoin.y - 619,
    sleeveJoin.z + 397,
  ).applyQuaternion(column)
  const seamAxis = forward.clone().applyQuaternion(column)
  let last = 3.14,
    squeeze = 0,
    reachThumb = 0
  return (angle, pull = 0, tap = 0) => {
    if (
      Math.abs(angle - last) < 0.00024 &&
      squeeze === pull &&
      reachThumb === tap
    )
      return
    squeeze = pull
    reachThumb = tap
    last = angle
    // Grip, shoulder and elbow in the yoke mount's millimetre coordinates.
    // Seed the elbow from the two nominal link lengths. At lock the
    // raised elbow swings outward, the other folds down beside the seat.
    const sine = Math.sin(angle),
      cosine = Math.cos(angle)
    const lift = Math.max(0, s * sine)
    const over = 1 - cosine
    const shoulder = V(s * (145 - 9 * lift), -156 - 95 * lift, 445 - 63 * lift)
    const wrist = V(
      s * 158 * cosine + 8 * sine,
      s * 158 * sine - 8 * cosine,
      68,
    )
    const reach = shoulder.clone().sub(wrist)
    const len = reach.length()
    reach.normalize()
    const pole = V(
      s * (-0.045 + 0.26 * lift + 0.68 * over * over * lift + 0.12 * over),
      -1,
      -0.3,
    )
    pole.addScaledVector(reach, -pole.dot(reach)).normalize()
    const along = (len * len + 285 * 285 - 294 * 294) / (2 * len)
    const elbow = wrist
      .clone()
      .addScaledVector(reach, along)
      .addScaledVector(pole, Math.sqrt(Math.max(0, 285 * 285 - along * along)))
    // The upper arm tucks against the side bolster as the hand crosses.
    const tuck = T.MathUtils.smoothstep(lift, 0.22, 0.96)
    elbow.y = Math.min(elbow.y, -158)
    elbow.z = Math.min(elbow.z, 272 - 116 * tuck)
    elbow.x = s * clamp(Math.abs(elbow.x) + tuck * over * 24, 134, 144)
    // Bring the lower elbow rearwards beside the ribs as the wheel crosses
    // the knees. The column is inclined, so constrain height in car space.
    const lower = Math.max(0, -s * sine)
    elbow.z = Math.min(190, elbow.z + lower * 12)
    const low = (473 - 619 - Math.sin(0.275) * elbow.z) / Math.cos(0.275)
    elbow.y = Math.max(low, elbow.y)
    const armAxis = elbow.clone().sub(wrist)
    const reachArm = armAxis.length()
    armAxis.normalize()
    const upper = seam.clone().sub(elbow)
    const span = upper.length()
    upper.normalize()
    // Blend around the elbow. Shorten the bend on the inside arm, leaving
    // room for a straight run to the fixed armhole at full lock.
    const entryBend = Math.min(78, reachArm * 0.32)
    const exitBend = Math.min(78, span * 0.58)
    const palmAxis = V(
      -s * 0.16 * cosine + 0.15 * sine,
      -s * 0.16 * sine - 0.15 * cosine,
      1,
    ).normalize()
    // Curves blend each joint tangent into the straight section
    // of the forearm. Cloth ring spacing now follows the anatomy at lock.
    const entry = mid[8]
    for (let j = 0; j < profile.length; j++) {
      const [x, y, z] = profile[j]
      const p = mid[j]
      if (z <= 32) {
        p.set(s * x * cosine - y * sine, s * x * sine + y * cosine, z)
      } else if (z < 112) {
        const t = (z - 32) / 80
        const h = t * t * (3 - 2 * t)
        const start = (1 - t) * (1 - t) * t * 80
        const end = (t - 1) * t * t * 80
        p.copy(entry)
          .multiplyScalar(1 - h)
          .addScaledVector(palmAxis, start)
        p.addScaledVector(wrist, h).addScaledVector(armAxis, 44 * h + end)
      } else if (z < 268) {
        p.copy(wrist).addScaledVector(
          armAxis,
          44 + ((z - 112) * (reachArm - 44 - entryBend)) / 156,
        )
      } else {
        const t = Math.min(1, (z - 268) / 100)
        p.copy(elbow).addScaledVector(armAxis, -entryBend * (1 - t) ** 2)
        p.addScaledVector(
          upper,
          exitBend * t * t +
            (Math.max(0, z - 368) / upperRows) * (span - exitBend),
        )
      }
      // Wrist follows the tendons under tension. Feather to zero at the
      // grip and sleeve so neither anchor slips at full lock.
      if ((pull || tap) && z > 32 && z < 165) {
        const t =
          T.MathUtils.smoothstep(z, 32, 70) *
          (1 - T.MathUtils.smoothstep(z, 70, 165))
        const dx = s * (3.2 * pull - 4.2 * tap) * t,
          dy = (3.1 * pull + 1.7 * tap) * t
        p.x += dx * cosine - dy * sine
        p.y += dx * sine + dy * cosine
        p.z += t * (4.1 * pull - 1.9 * tap)
      }
    }
    for (let j = 0; j < profile.length; j++) {
      const m = mid[j],
        z = profile[j][2]
      const twist = angle * (1 - T.MathUtils.smoothstep(z, 55, 311))
      axial
        .subVectors(
          mid[Math.min(profile.length - 1, j + 1)],
          mid[Math.max(0, j - 1)],
        )
        .normalize()
      axial
        .lerp(up.set(0, 0, 1), 1 - T.MathUtils.smoothstep(z, 29, 77))
        .normalize()
      if (z > 354)
        axial.lerp(seamAxis, T.MathUtils.smoothstep(z, 354, 476)).normalize()
      // Rotate the grip frame onto the tangent by the shortest arc. A
      // projected horizontal axis would collapse as a wrist approached 90°.
      across.set(Math.cos(twist), Math.sin(twist), 0)
      across.applyQuaternion(rotation.setFromUnitVectors(forward, axial))
      up.crossVectors(axial, across).normalize()
      across.crossVectors(up, axial)
      for (let i = 0; i <= N; i++) {
        const point = cross[j][i],
          index = j * (N + 1) + i
        const a = point[0],
          b = point[1],
          c = point[2]
        if (radial) {
          const x = point[3],
            y = point[4]
          radial.setXYZ(
            index,
            across.x * x + up.x * y,
            across.y * x + up.y * y,
            across.z * x + up.z * y,
          )
        }
        p.setXYZ(
          index,
          m.x + across.x * a + up.x * b + axial.x * c,
          m.y + across.y * a + up.y * b + axial.y * c,
          m.z + across.z * a + up.z * b + axial.z * c,
        )
      }
    }
    p.needsUpdate = true
    if (radial) {
      radial.needsUpdate = true
      return
    }
    geometry.computeVertexNormals()
    const normals = geometry.attributes.normal
    for (let i = 0; i < p.count; i += N + 1) {
      axial
        .fromBufferAttribute(normals, i)
        .add(across.fromBufferAttribute(normals, i + N))
        .normalize()
      normals.setXYZ(i, axial.x, axial.y, axial.z)
      normals.setXYZ(i + N, axial.x, axial.y, axial.z)
    }
  }
}

// Finger centres trace the grip all the way around to the rear paddles.
function digit(points, s, thumb = false, detail = 4) {
  const center = new T.CatmullRomCurve3(
    points.map(([x, y, z]) => V(s * x, y, z)),
  )
  // Sample in joint space. Using fractional length for width as well as
  // position stretched the last 2 mm into a spike on each fingertip.
  const n = (points.length - 1) * detail,
    k = detail === 1 ? 7 : 24
  const pos = [],
    uv = [],
    ix = [],
    tint = []
  const ease = T.MathUtils.smoothstep
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      u = t * (points.length - 1)
    const j = Math.min(points.length - 2, Math.floor(u))
    const r = T.MathUtils.lerp(points[j][3], points[j + 1][3], u - j)
    const o = center.getPoint(t)
    const axis = center.getTangent(t)
    const dorsal = V(0, 1, 0)
      .cross(axis)
      .normalize()
      .multiplyScalar(thumb ? s : -s)
    const side = axis.clone().cross(dorsal)
    for (let q = 0; q <= k; q++) {
      const a = TAU * (q / k - 0.5)
      const v = Math.cos(a),
        b = Math.sin(a)
      const edge = Math.exp(-(((Math.abs(a) - 1.25) / 0.13) ** 2))
      const seam = 0.55 * edge * ease(r, 1, 7)
      const flat = 1 + 0.086 * b * b * v * v
      const root = 1 - ease(t, 0.05, 0.39)
      const shape =
        (thumb ? 0.94 : 0.99) * flat * (1 + (thumb ? 0.14 * root : 0))
      const w = o
        .clone()
        .addScaledVector(dorsal, (shape * r + seam) * v)
        .addScaledVector(side, -(r * flat + seam) * b)
      if (!thumb) {
        // Preserve soft contact as the index and paddle hinge together.
        const x = w.x * s,
          pull = points[1][1] > 25
        if (w.z < 0 && x < 164) {
          const dz =
            1.28 *
            Math.sqrt(
              Math.max(
                0,
                (pull ? 18.25 : 17.9) ** 2 - (x - (pull ? 143.4 : 144.5)) ** 2,
              ),
            )
          w.z = Math.min(w.z, 3 - dz - (pull ? 3.25 : 0))
          if (pull && x < 139) w.z = Math.max(w.z, -31.29)
        }
      }
      pos.push(...w)
      const shade =
        (1 - 0.18 * edge - 0.3 * root) *
        (0.66 + 0.34 * Math.max(0, v)) *
        (0.9 + 0.1 * ease(r, 1, 6))
      tint.push(shade, shade, shade)
      uv.push(t, q / k)
      if (i < n && q < k) {
        const a = i * (k + 1) + q,
          b = a + k + 1
        ix.push(a, b, a + 1, a + 1, b, b + 1)
      }
    }
  }
  const geo = new T.BufferGeometry()
  for (const [key, data, size] of [
    ['position', pos, 3],
    ['uv', uv, 2],
    ['color', tint, 3],
  ])
    geo.setAttribute(key, new T.Float32BufferAttribute(data, size))
  geo.setIndex(ix)
  geo.computeVertexNormals()
  const normals = geo.attributes.normal
  for (let i = 0; i <= n; i++) {
    const start = i * (k + 1)
    const norm = V()
      .fromBufferAttribute(normals, start)
      .add(V().fromBufferAttribute(normals, start + k))
      .normalize()
    if (i === n) norm.copy(center.getTangent(1))
    for (let q = 0; q <= k; q++)
      if (!q || q === k || i === n) normals.setXYZ(start + q, ...norm)
  }
  return geo
}

function finger(s, j, detail = 4) {
  const y = [32, 10.7, -10.5, -30.3][j]
  const end = [121, 119, 122, 128][j]
  const slim = j === 3 ? 0.88 : 1
  return digit(
    [
      [169, y * 0.92, 24, 5],
      [174, y, 12, 10.8],
      [174.6, y, 3, 11.1],
      [173, y, -6, 10.85],
      [166, y, -16, 10.9],
      [157, y, -23, 10.5],
      [146, y, -24, 10.25],
      [end + 10, y, -21, 9.5],
      [end + 6, y, -18.8, 8.4],
      [end + 2.6, y, -16.8, 6.3],
      [end + 0.7, y, -16.1, 3.7],
      [end, y, -15.9, 0],
    ].map(([x, y, z, r]) => [x, y, z, r * slim]),
    s,
    false,
    detail,
  )
}
function thumbPad(s, detail = 4) {
  return digit(
    [
      [159, -11, 49, 6],
      [149, -2, 51, 15.5],
      [137, 10, 51, 17.3],
      [124, 21, 47, 15],
      [117, 26, 39, 13],
      [114, 28, 32, 12],
      [114, 28, 26, 10],
      [114, 28, 23, 8.1],
      [114, 28, 21, 5.7],
      [114, 28, 20, 3.2],
      [114, 28, 19.7, 0],
    ],
    s,
    true,
    detail,
  )
}

// The two deforming sleeves keep their own vertex buffers. Fingertips
// stay in the wheel frame, so every car can share the same mould.
export function gripPads() {
  const pads = []
  for (const side of [-1, 1]) {
    for (let j = 0; j < 4; j++) pads.push(finger(side, j, 1))
    pads.push(thumbPad(side, 1))
  }
  const hand = mergeGeometries(pads)
  const tint = hand.attributes.color
  for (let i = 0; i < tint.count; i++) {
    const v = tint.getX(i)
    tint.setXYZ(i, 0.034 * v, 0.043 * v, 0.059 * v)
  }
  return hand
}

export function racingSleeves(mount, team, badges, number) {
  const mat = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.78,
    envMapIntensity: 0.56,
    map: gloveTexture(team, badges, 256, number),
  })
  const left = forearm(mount, -1, mat, trackProfile, 12)
  const right = forearm(mount, 1, mat, trackProfile, 12)
  return (angle) => {
    left(angle)
    right(angle)
  }
}

// Pose both fingers in yoke space. The distal index follows the actual
// paddle hinge while the proximal joint stays on the grip. Compress
// the suede against the curved grip where it meets the moving blade.
const stroke = 0.138
function indexPull(d, s) {
  const target = d.clone(),
    pos = target.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = 142 + s * pos.getX(i),
      z = pos.getZ(i) - 22
    const turn = stroke * (1 - T.MathUtils.smoothstep(x, 136, 159))
    if (!turn) continue
    const u = 102 + (x - 102) * Math.cos(turn) - (z + 34.8) * Math.sin(turn)
    const v = -34.8 + (x - 102) * Math.sin(turn) + (z + 34.8) * Math.cos(turn)
    const limit =
      3 - 1.28 * Math.sqrt(Math.max(0, 18.25 ** 2 - (u - 143.4) ** 2))
    pos.setX(i, s * (u - 142))
    pos.setZ(i, 22 + Math.min(v, limit))
  }
  target.computeVertexNormals()
  return flexDigit(d, target)
}

// Left P and right OT are at (±91,18.3) with the cap at z=26.45 mm.
function switchPose(s, adjust = false) {
  // Shift the contact patch to the actual − and + caps on the yoke.
  const rise = adjust ? s * 30.7 : 0
  const inset = adjust && s > 0 ? 1 : 0
  return digit(
    [
      [159, -11, 49, 6],
      [146, -1, 50, 15.5],
      [131, 7, 49, 16],
      [116, 13, 46, 14],
      [104, 17, 42, 13],
      [97, 18.3, 39, 12],
      [93, 18.3, 34, 10],
      [91, 18.3, 31, 7],
      [91, 18.3, 28.5, 5],
      [91, 18.3, 27, 3],
      [91, 18.3, 26.5, 0],
    ].map(([x, y, z, r], i) => {
      const reach = T.MathUtils.smoothstep(i, 0, 6)
      return [x - inset * reach, y + rise * reach, z, r]
    }),
    s,
    true,
  )
}

// Keep the two thumbs batched as one draw. Only write buffers during
// travel. A short lifting arc clears the raised safety collar.
function flexDigit(geometry, target, offset = 0, alternate) {
  const { position: p, normal: n } = geometry.attributes
  const end = target.attributes.position,
    norm = target.attributes.normal
  const start = offset * 3
  const base = p.array.slice(start, start + end.array.length)
  const normals = n.array.slice(start, start + end.array.length)
  const lift = alternate
    ? target.attributes.uv.array
        .filter((_, i) => !(i % 2))
        .map((t) => 33 * T.MathUtils.smoothstep(t, 0.1, 0.75))
    : null
  p.setUsage(T.DynamicDrawUsage)
  n.setUsage(T.DynamicDrawUsage)
  let last = 0,
    mode = false
  return (t, adjust = false) => {
    if (t === last && adjust === mode) return
    last = t
    mode = adjust
    const pose = adjust ? alternate.attributes.position : end
    const direction = adjust ? alternate.attributes.normal : norm
    for (let j = 0; j < base.length; j++) {
      p.array[start + j] = base[j] + t * (pose.array[j] - base[j])
      n.array[start + j] = normals[j] + t * (direction.array[j] - normals[j])
    }
    if (lift)
      for (let j = 0; j < lift.length; j++)
        p.array[start + j * 3 + 2] += lift[j] * t * (1 - t)
    p.needsUpdate = n.needsUpdate = true
  }
}

// Wrapped suede over a black friction pad. The stitched boundary ends
// in the palm, so the tip can roll over the switch collar without moving
// the thread relative to the knuckle.
function suede(c, relief, colour) {
  c.fillStyle = relief ? '#686868' : '#11141b'
  c.fillRect(0, 0, 512, 256)
  c.fillStyle = relief ? '#909090' : '#444853'
  c.beginPath()
  c.moveTo(0, 70)
  c.bezierCurveTo(111, 97, 190, 65, 263, 68)
  c.quadraticCurveTo(391, 76, 413, 128)
  c.quadraticCurveTo(391, 180, 263, 188)
  c.bezierCurveTo(190, 191, 111, 159, 0, 186)
  c.closePath()
  c.fill()
  c.save()
  c.clip()
  // Slightly sunken, staggered grip dots with a raised lip.
  for (let y = 61; y < 194; y += 11)
    for (let x = (y % 2) * 5; x < 418; x += 11) {
      c.fillStyle = relief ? '#737373' : '#989ba55a'
      c.beginPath()
      c.arc(x, y + 1.5, 2.3, 0, TAU)
      c.fill()
      c.fillStyle = relief ? '#494949' : '#0c0d16b5'
      c.beginPath()
      c.arc(x, y, 2.2, 0, TAU)
      c.fill()
    }
  c.restore()
  c.lineCap = 'round'
  for (const s of [-1, 1]) {
    c.save()
    c.translate(0, 128)
    c.scale(1, s)
    for (const [edge, dye, height, width] of [
      [0, '#060910', '#5a5a5a', 9],
      [1, '#747680', '#b9b9b9', 3],
      [-9, '#ced1d0', '#dadada', 2.5],
    ]) {
      if (edge < 0) c.setLineDash([7, 6])
      c.strokeStyle = relief ? height : dye
      c.lineWidth = width
      c.beginPath()
      c.moveTo(0, 58 + edge)
      c.bezierCurveTo(111, 31 + edge, 190, 63 + edge, 263, 60 + edge)
      c.quadraticCurveTo(391, 52 + edge, 413 + edge, 0)
      c.stroke()
    }
    c.restore()
  }
  // The rib sections follow the knuckle and catch highlights at the bend.
  for (let x = 156; x <= 212; x += 27) {
    for (const [offset, width, dye, height] of [
      [0, 17, '#141721', '#707070'],
      [2, 11, '#282d38', '#c4c4c4'],
      [5, 2, '#797f8b', '#cccccc'],
    ]) {
      c.strokeStyle = relief ? height : dye
      c.lineWidth = width
      c.beginPath()
      c.moveTo(x + offset, 90)
      c.quadraticCurveTo(x + offset - 27, 128, x + offset, 166)
      c.stroke()
    }
  }
  // The coloured heel wraps the side of the hand. Keep the joining
  // seam on the outside of the socket throughout a switch press.
  c.beginPath()
  c.moveTo(0, 0)
  c.lineTo(124, 0)
  c.bezierCurveTo(125, 65, 139, 98, 103, 128)
  c.bezierCurveTo(139, 158, 125, 191, 124, 256)
  c.lineTo(0, 256)
  c.closePath()
  c.fillStyle = relief ? '#878787' : colour
  c.fill()
  for (const [width, col, level] of [
    [12, '#12141d', '#616161'],
    [6, '#424858', '#a6a6a6'],
    [1.85, '#d3d6da', '#dcdcdc'],
  ]) {
    c.strokeStyle = relief ? level : col
    c.lineWidth = width
    if (width < 3) c.setLineDash([7, 6])
    c.stroke()
  }
  if (!relief) {
    const pixels = c.getImageData(0, 0, 512, 256),
      data = pixels.data
    let seed = 219
    for (let i = 0; i < data.length; i += 4) {
      seed = (Math.imul(1664525, seed) + 1013904223) | 0
      const nap = ((seed >>> 24) - 128) * 0.12
      for (let j = i; j < i + 3; j++) data[j] += nap
    }
    c.putImageData(pixels, 0, 0)
  }
}

export function driversArms(mount, pivot, badges, getTeam) {
  const cloth = new T.MeshStandardMaterial({
    vertexColors: true,
    normalMap: (gloveRelief ??= embossed(512, 512, tailoring, 0.5)),
    roughness: 0.8,
    envMapIntensity: 0.61,
  })
  const thumb = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.66,
    normalMap: (suedeRelief ??= embossed(512, 256, suede)),
  })
  const dark = new T.MeshStandardMaterial({
    color: 0x0b0d13,
    roughness: 0.48,
    metalness: 0.22,
  })
  const paddles = []
  const fingers = [],
    panels = [],
    arm = []
  for (let s of [-1, 1]) {
    arm.push(forearm(mount, s, cloth))
    const hand = new T.Group()
    hand.position.set(142 * s, 18, -22)
    hand.name = s < 0 ? 'Downshift' : 'Upshift'
    pivot.add(hand)
    let curl
    for (let j = 0; j < 4; j++) {
      const d = finger(s, j)
      if (j === 0) {
        d.translate(-142 * s, -18, 22)
        curl = indexPull(d, s)
        mesh(hand, d, thumb).name = 'Index glove'
      } else fingers.push(d)
    }
    const blade = mesh(
      hand,
      new RoundedBoxGeometry(42, 23, 7, 2, 2.4).translate(s * 14, 6, 0),
      dark,
      V(-s * 40, 7, -12.8),
    )
    blade.name = 'Shift blade'
    paddles.push({ s, blade, curl })
    // The heel is nested in the palm, then the thumb bends inward and
    // relaxes onto the inner lip beside the wheel controls.
    panels.push(thumbPad(s))
  }
  const grips = mesh(pivot, mergeGeometries(fingers), thumb)
  grips.name = 'Grip fingers'
  const pads = mesh(pivot, mergeGeometries(panels), thumb)
  pads.name = 'Thumb panels'
  grips.receiveShadow = pads.receiveShadow = true
  const taps = paddles.map(({ s }, i) =>
    flexDigit(
      pads.geometry,
      switchPose(s),
      i * panels[0].attributes.position.count,
      switchPose(s, true),
    ),
  )
  let team = -1,
    gear = 0,
    pulse = 0
  return (p, dt) => {
    if (getTeam() !== team) {
      team = getTeam()
      cloth.map?.dispose()
      cloth.map = gloveTexture(team, badges)
      thumb.map?.dispose()
      thumb.map = paint(512, 256, (c) => suede(c, false, swatch[team]))
    }
    // Recorded inputs are absolute so a paused or rewound frame can
    // be posed directly. Legacy clips only have the gear number.
    if (Number.isFinite(p?.shiftPull) || !dt || !p) pulse = 0
    else if (gear && p.gear && gear !== p.gear) pulse = Math.sign(p.gear - gear)
    gear = p?.gear || 0
    const shift = Number.isFinite(p?.shiftPull) ? p.shiftPull : pulse
    for (let i = 0; i < paddles.length; i++) {
      const { s, blade, curl } = paddles[i]
      const pull = clamp(s * shift, 0, 1)
      const press = clamp((i ? p?.boostPress : p?.boxPress) || 0, 0, 1)
      const dial = s * (p?.mfdTurn || 0)
      const adjust = !press && dial > 0.045
      // The menu supplies a decaying impulse. Leave the grip, touch the
      // switch at peak travel, then retract along the same clearance arc.
      const tap = adjust
        ? T.MathUtils.smoothstep(dial, 0.045, 0.39) *
          (1 - T.MathUtils.smoothstep(dial, 0.48, 1))
        : press
      blade.rotation.y = -s * stroke * pull
      curl(pull)
      taps[i](tap, adjust)
      arm[i](pivot.rotation.z, pull, tap)
    }
    if (pulse) pulse *= Math.exp(-dt * 19)
    if (Math.abs(pulse) < 0.003) pulse = 0
  }
}

// A seat insert and a padded lip line the cockpit opening behind the wheel.
// The sill's exterior livery stays on the outside of the tub.
export function lining(car, woven) {
  const pad = new T.MeshStandardMaterial({
    color: 0x191b24,
    roughness: 0.68,
    envMapIntensity: 0.41,
  })
  const lining = new T.MeshStandardMaterial({
    map: woven,
    color: 0x282933,
    roughness: 0.51,
    envMapIntensity: 0.4,
  })
  const fasteners = new T.MeshStandardMaterial({
    color: 0x515561,
    roughness: 0.35,
    metalness: 0.73,
  })
  const lip = [],
    cover = [],
    hard = [],
    knees = []
  const bed = new T.Group()
  car.add(bed)
  function slab(bin, x, y, z, w, h, d, r) {
    const g = new RoundedBoxGeometry(w, h, d, 3, r).translate(x, y, z)
    bin.push(g)
  }
  slab(cover, 0, 0.313, -0.259, 0.475, 0.116, 0.622, 0.038)
  slab(cover, 0, 0.489, -0.507, 0.481, 0.21, 0.081, 0.034)
  slab(lip, 0, 0.585, -0.496, 0.473, 0.024, 0.045, 0.011)
  // Flexible gaiter at the end of the steering column.
  for (let i = 0; i < 8; i++) {
    const z = -0.48 + i * 0.01,
      y = 0.643 - i * 0.0027
    const r = 0.027 + i * 0.0009
    const stem = new T.CylinderGeometry(r, r + 0.002, 0.012, 26)
      .rotateX(Math.PI / 2 - 0.275)
      .translate(0, y, z)
      .toNonIndexed()
    ;(i === 5 || i === 7 ? hard : lip).push(stem)
  }
  // Recessed side panels on the forward bulkhead. A braided lead
  // follows the inset flange under each side of the column.
  slab(lip, 0, 0.521, -0.463, 0.389, 0.127, 0.029, 0.014)
  for (const s of [-1, 1]) {
    slab(cover, s * 0.122, 0.526, -0.447, 0.117, 0.072, 0.008, 0.0039)
    for (let i = 0; i < 6; i++)
      slab(
        lip,
        s * 0.129,
        0.527 + i * 0.005,
        -0.442,
        0.067,
        0.0026,
        0.003,
        0.001,
      )
    const path = new T.CatmullRomCurve3([
      V(s * 0.036, 0.565, -0.457),
      V(s * 0.057, 0.479, -0.439),
      V(s * 0.084, 0.457, -0.441),
      V(s * 0.169, 0.45, -0.431),
      V(s * 0.196, 0.443, -0.394),
      V(s * 0.22, 0.441, -0.31),
    ])
    for (let i = 0; i < 2; i++)
      lip.push(
        new T.TubeGeometry(path, 30, 0.0032, 9)
          .translate(0, i * 0.007, 0)
          .toNonIndexed(),
      )
    for (const t of [0.19, 0.46, 0.74]) {
      const target = path.getPointAt(t),
        axis = path.getTangentAt(t)
      const strap = new T.CylinderGeometry(0.0078, 0.0078, 0.004, 12).scale(
        1,
        1,
        0.69,
      )
      strap.applyQuaternion(
        new T.Quaternion().setFromUnitVectors(V(0, 1, 0), axis),
      )
      hard.push(
        strap.translate(target.x, target.y + 0.0035, target.z).toNonIndexed(),
      )
    }
  }
  for (let x of [-0.156, -0.118, 0.118, 0.156]) {
    hard.push(
      new T.CylinderGeometry(0.004, 0.0048, 0.006, 8)
        .rotateX(Math.PI / 2)
        .translate(x, 0.505, -0.444)
        .toNonIndexed(),
    )
  }
  for (let s of [-1, 1]) {
    slab(cover, 0.243 * s, 0.49, -0.211, 0.062, 0.198, 0.597, 0.023)
    slab(lip, 0.228 * s, 0.572, -0.188, 0.041, 0.071, 0.526, 0.019)
    for (let i = 0; i < 3; i++) {
      const z = -0.238 - i * 0.073
      hard.push(
        new T.CylinderGeometry(0.005, 0.0058, 0.007, 12)
          .rotateZ(Math.PI / 2)
          .translate(0.209 * s, 0.56, z)
          .toNonIndexed(),
      )
      slab(lip, 0.203 * s, 0.56, z, 0.004, 0.004, 0.004, 0.0008)
    }
    // Knees run up beneath the steering column. The lower thighs
    // sink into the seat insert so the forearms can cross above them.
    const leg = new T.SphereGeometry(1, 40, 36).rotateX(Math.PI / 2)
    const pos = leg.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i),
        x = pos.getX(i),
        y = pos.getY(i)
      const f =
        1 + 0.034 * Math.sin(26 * z + 3 * x) + 0.022 * Math.sin(47 * z - 4 * x)
      pos.setXYZ(
        i,
        s * (0.08 + 0.01 * z) + x * 0.073 * f,
        0.336 + y * 0.064 * f - 0.018 * z,
        -0.223 + z * 0.369,
      )
    }
    knees.push(leg)
  }
  mesh(bed, mergeGeometries(lip), pad).name = 'Cockpit padding'
  const inner = mergeGeometries(cover)
  const { position: points, uv } = inner.attributes
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i),
      y = points.getY(i),
      z = points.getZ(i)
    uv.setXY(
      i,
      4.3 * (x + 0.64 * y - 0.45 * z),
      4.3 * (z + 0.55 * y + 0.32 * x),
    )
  }
  mesh(bed, inner, lining).name = 'Seat insert'
  mesh(bed, mergeGeometries(hard), fasteners)
  const legs = new T.MeshStandardMaterial({
    map: paint(256, 256, (c, w, h) => {
      c.fillStyle = '#242730'
      c.fillRect(0, 0, w, h)
      for (const x of [41, 131, 215]) {
        c.fillStyle = '#10121a'
        c.fillRect(x - 2, 0, 5, h)
        c.fillStyle = '#4b505c'
        c.fillRect(x - 1, 0, 1, h)
        for (let y = 10; y < h; y += 6) c.fillRect(x + 4, y, 1, 4)
      }
    }),
    roughness: 0.95,
    envMapIntensity: 0.2,
  })
  const g = mergeGeometries(knees),
    p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    p.setY(i, y + 0.0018 * Math.sin(z * 136 + x * 26) * Math.cos(x * 83))
  }
  g.computeVertexNormals()
  const lap = mesh(bed, g, legs)
  lap.name = 'Knees'
  lap.receiveShadow = true
}
