// A pair of fitted gauntlets, pannelling running from finger seams to each
// sleeve. Hand coordinates are in the rotating grip frame. The forearms stay
// attached to the seat and twist through the cuffs as lock increases.
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { V, TAU, paint, mesh, clamp, label, mix, tile } from './base.js'
import { swatch, short, numbers, colors } from './livery.js'

function gloveTexture(team, badges) {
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
  return paint(1024, 1024, (c, w, h) => {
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
    c.translate(405, 204)
    c.scale(1.54, 1.8)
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
    label(c, numbers[team][0], 512, 494, 79, 'white', 'barlow', 110)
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
    // A fine piqué grain. No use of the shared track random stream.
    const pix = c.getImageData(0, 0, w, h),
      data = pix.data
    let seed = 19
    for (let i = 0; i < data.length; i += 4) {
      const x = (i >> 2) % w,
        y = i >> 12
      seed = (seed * 16807) % 2147483647
      const f =
        0.93 +
        0.22 * (seed / 2147483647) -
        ((x + y) % 5 === 0 ? 0.26 : 0) +
        ((x - y) % 4 === 0 ? 0.13 : 0)
      for (let j = 0; j < 3; j++) data[i + j] *= f
    }
    c.putImageData(pix, 0, 0)
  })
}

// One continuous surface covering the back of the hand, wrist, cuff and
// sleeve. Each ring describes a cross section normal to the arm at that point.
const N = 48
const profile = [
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
  [179, -35, 149, 46, 43, 0.1, 717],
  [180, -36, 153, 47, 44, 0.1, 731],
  [181, -37, 157, 45, 42, 0.1, 745],
  [182, -39, 160, 47, 44, 0.1, 756],
  [183, -42, 166, 49, 46, 0.095, 773],
  [184, -43, 172, 48, 45, 0.09, 792],
  [186, -47, 180, 46, 46, 0.08, 810],
  [187, -48, 184, 49, 48, 0.08, 826],
  [188, -50, 188, 49, 47, 0.07, 841],
  [189, -51, 191, 47, 44, 0.07, 859],
  [191, -54, 197, 49, 47, 0.07, 870],
  [193, -56, 203, 51, 49, 0.065, 883],
  [194, -60, 213, 49, 47, 0.06, 896],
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
function forearm(mount, s, mat) {
  const geometry = new T.BufferGeometry()
  const p = new T.Float32BufferAttribute(
    new Float32Array((N + 1) * profile.length * 3),
    3,
  )
  p.setUsage(T.DynamicDrawUsage)
  const uv = [],
    idx = [],
    cross = []
  for (let j = 0; j < profile.length; j++) {
    const [x, y, z, rx, ry, tilt, row] = profile[j]
    const ring = []
    for (let i = 0; i <= N; i++) {
      const a = TAU * (i / N - 0.5) - s * tilt
      const f =
        z > 143
          ? 1 +
            0.043 * Math.sin(0.18 * z + 4 * a) +
            0.032 * Math.cos(a * 7 - z * 0.089)
          : 1 + 0.016 * Math.sin(z * 0.49 + a * 2)
      // Slightly square knuckle section with raised padded ridges.
      const yN = Math.cos(a)
      const t = clamp((36 - z) / 35, 0, 1)
      const fx = 1 + t * (0.17 * yN * yN - 0.045 * Math.cos(yN * 12.57))
      ring.push([
        Math.sin(a) * rx * fx * f,
        yN * ry * f,
        z > 144 ? 4 * Math.sin(a * 2 + j * 0.42) : 0,
      ])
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
  geometry.setAttribute('position', p)
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  const suit = mesh(mount, geometry, mat)
  suit.frustumCulled = false
  suit.castShadow = suit.receiveShadow = true
  const mid = profile.map(() => V())
  const axial = V(),
    across = V(),
    up = V()
  const rotation = new T.Quaternion(),
    forward = V(0, 0, 1)
  let last = 3.14
  return (angle) => {
    if (Math.abs(angle - last) < 0.00024) return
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
    elbow.x = s * Math.min(155, Math.abs(elbow.x) + tuck * over * 24)
    const armAxis = elbow.clone().sub(wrist).normalize()
    const upper = shoulder.clone().sub(elbow).normalize()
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
          44 + ((z - 112) * (elbow.distanceTo(wrist) - 94)) / 156,
        )
      } else {
        const t = Math.min(1, (z - 268) / 100)
        p.copy(elbow).addScaledVector(armAxis, -50 * (1 - t) ** 2)
        p.addScaledVector(upper, 50 * t * t + Math.max(0, z - 368))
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
      // Rotate the grip frame onto the tangent by the shortest arc. A
      // projected horizontal axis would collapse as a wrist approached 90°.
      across.set(Math.cos(twist), Math.sin(twist), 0)
      across.applyQuaternion(rotation.setFromUnitVectors(forward, axial))
      up.crossVectors(axial, across).normalize()
      across.crossVectors(up, axial)
      for (let i = 0; i <= N; i++) {
        const [a, b, c] = cross[j][i]
        p.setXYZ(
          j * (N + 1) + i,
          m.x + across.x * a + up.x * b + axial.x * c,
          m.y + across.y * a + up.y * b + axial.y * c,
          m.z + across.z * a + up.z * b + axial.z * c,
        )
      }
    }
    p.needsUpdate = true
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
function digit(points, s, thumb = false) {
  const center = new T.CatmullRomCurve3(
    points.map(([x, y, z]) => V(s * x, y, z)),
  )
  const n = thumb ? 32 : 16,
    k = 24,
    geo = new T.TubeGeometry(center, n, 1, k, false)
  const p = geo.attributes.position
  for (let i = 0; i <= n; i++) {
    const o = center.getPointAt(i / n)
    const a =
        (thumb ? center.getUtoTmapping(i / n) : i / n) * (points.length - 1),
      j = Math.min(points.length - 2, Math.floor(a))
    const r = T.MathUtils.lerp(points[j][3], points[j + 1][3], a - j)
    // Keep both mirrored thumb seams on the back of the digit. The
    // dorsal face follows the knuckle around the rim into the thumb rest.
    const axis = center.getTangentAt(i / n)
    const dorsal = V(0, 1, 0).cross(axis).normalize().multiplyScalar(s)
    const side = axis.clone().cross(dorsal)
    for (let q = 0; q <= k; q++) {
      const index = i * (k + 1) + q
      if (thumb) {
        const theta = TAU * (q / k - 0.5)
        const v = o
          .clone()
          .addScaledVector(dorsal, 0.94 * r * Math.cos(theta))
          .addScaledVector(side, -r * Math.sin(theta))
        p.setXYZ(index, v.x, v.y, v.z)
        continue
      }
      const v = V()
        .fromBufferAttribute(p, index)
        .sub(o)
        .multiplyScalar(r)
        .add(o)
      p.setXYZ(index, v.x, v.y, v.z)
    }
  }
  geo.computeVertexNormals()
  return geo
}
export function driversArms(mount, pivot, badges, getTeam) {
  const knit = tile(
    paint(
      96,
      96,
      (c, w, h) => {
        c.fillStyle = '#808080'
        c.fillRect(0, 0, w, h)
        for (let y = 0; y < h; y += 6)
          for (let x = 0; x < w; x += 6) {
            c.fillStyle = '#cfcfcf'
            c.fillRect(x + (y % 12 ? 2 : 0), y, 3, 4)
            c.fillStyle = '#595959'
            c.fillRect(x + (y % 12 ? 2 : 0), y + 4, 3, 1)
          }
      },
      true,
    ),
    7,
    10,
  )
  const cloth = new T.MeshStandardMaterial({
    bumpMap: knit,
    bumpScale: 0.09,
    roughness: 0.84,
    envMapIntensity: 0.61,
  })
  const trim = new T.MeshStandardMaterial({ color: 0x353641, roughness: 0.74 })
  const thumb = new T.MeshStandardMaterial({
    roughness: 0.72,
    map: paint(256, 128, (c, w, h) => {
      c.fillStyle = '#272b32'
      c.fillRect(0, 0, w, h)
      c.fillStyle = '#3c4047'
      c.fillRect(154, 0, 62, h)
      for (let x of [161, 172, 183]) {
        c.fillStyle = '#14171b'
        c.fillRect(x, 0, 7, h)
        c.fillStyle = '#555a62'
        c.fillRect(x + 7, 0, 2, h)
      }
      for (let x = 0; x < w; x += 5) {
        for (let y = 0; y < h; y += 5) {
          c.fillStyle = '#17191c77'
          c.fillRect(x, y, 2, 2)
        }
      }
      // Surface-locked piping and a rubberised grip panel. A separate
      // raised strip can float clear of the knuckle when seen edge-on.
      for (const sign of [-1, 1]) {
        const edge = 64 + sign * 21
        c.fillStyle = '#141821'
        c.fillRect(0, edge, w, sign * 44)
        c.fillStyle = '#999ea6'
        c.fillRect(0, edge, w, sign * 2)
        c.fillStyle = '#c9cdd4'
        for (let x = 4; x < 241; x += 10)
          c.fillRect(x, edge - sign * 4, 6, sign * 1.5)
      }
    }),
  })
  const dark = new T.MeshStandardMaterial({ color: 0x0b0d13, roughness: 0.7 })
  const paddles = []
  const fingers = [],
    panels = [],
    arm = []
  for (let s of [-1, 1]) {
    arm.push(forearm(mount, s, cloth))
    const hand = new T.Group()
    hand.position.set(142 * s, 18, -22)
    pivot.add(hand)
    for (let j = 0; j < 4; j++) {
      const y = 32 - j * 21
      const d = digit(
        [
          [169, y, 25, 6],
          [173, y, 9, 11],
          [171, y, -4, 11.4],
          [165, y, -15, 11.3],
          [151, y, -23, 10.6],
          [136, y, -23, 10],
          [125, y, -18, 8],
          [121, y, -15, 0.4],
        ],
        s,
      )
      if (j === 0) {
        d.translate(-142 * s, -18, 22)
        mesh(hand, d, trim)
      } else fingers.push(d)
    }
    paddles.push({ s, hand })
    mesh(hand, new RoundedBoxGeometry(40, 40, 7, 2, 3), dark, V(-s * 26, 7, -9))
    // The heel is nested in the palm, then the thumb bends inward and
    // relaxes onto the inner lip beside the wheel controls.
    panels.push(
      digit(
        [
          [161, -11, 42, 12],
          [147, 0, 53, 20],
          [135, 12, 53, 18],
          [124, 21, 47, 15],
          [117, 26, 39, 13],
          [114, 28, 32, 12],
          [114, 28, 26, 9],
          [114, 28, 22, 0.3],
        ],
        s,
        true,
      ),
    )
  }
  for (const [parts, mat] of [
    [fingers, trim],
    [panels, thumb],
  ])
    mesh(pivot, mergeGeometries(parts), mat).receiveShadow = true
  let team = -1,
    gear = 0,
    pulse = 0
  return (p, dt) => {
    if (getTeam() !== team) {
      team = getTeam()
      cloth.map?.dispose()
      cloth.map = gloveTexture(team, badges)
    }
    for (const update of arm) update(pivot.rotation.z)
    if (!dt || !p) pulse = 0
    else if (gear && gear !== p.gear) pulse = Math.sign(p.gear - gear)
    gear = p?.gear || 0
    for (const { hand, s } of paddles) {
      const press = Math.max(0, s * pulse)
      hand.rotation.y = mix(
        hand.rotation.y,
        s * 0.21 * press,
        dt ? dt * 49 : 10,
      )
    }
    pulse *= Math.exp(-dt * 13)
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
  slab(cover, 0, 0.361, -0.259, 0.475, 0.142, 0.622, 0.045)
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
  slab(lip, 0, 0.529, -0.453, 0.36, 0.099, 0.039, 0.016)
  for (let x of [-0.156, -0.118, 0.118, 0.156]) {
    hard.push(
      new T.CylinderGeometry(0.004, 0.0048, 0.006, 8)
        .rotateX(Math.PI / 2)
        .translate(x, 0.53, -0.434)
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
    knees.push(
      new T.SphereGeometry(1, 26, 20)
        .scale(0.091, 0.075, 0.24)
        .translate(0.095 * s, 0.39, -0.157),
    )
  }
  mesh(bed, mergeGeometries(lip), pad)
  mesh(bed, mergeGeometries(cover), lining)
  mesh(bed, mergeGeometries(hard), fasteners)
  const legs = new T.MeshStandardMaterial({
    color: 0x181921,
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
  mesh(bed, g, legs).receiveShadow = true
}
