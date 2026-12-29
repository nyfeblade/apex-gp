// Pit wall coordinates: X along the straight, Z towards the pit lane.
// Four workplaces share a raised deck. The rear edge is inside the lane
// stripe and the station at 11 m clears the starting gantry upright.
import * as T from 'three'
import { V, TAU, label, paint, road } from './base.js'
import { colors, short } from './livery.js'

const sides = [-1, 1]
const desks = [-93, -69, -45, -21, 11, 27, 51, 75, 99]
const trim = 0x222630,
  metal = 0x757f8a,
  black = 0x0f131b,
  light = 0xced5db
const color = (c) => new T.Color(c)
function identity(i) {
  if (i > 0 && i < 7) return [short[i - 1] + '   /   BOX 0' + i, colors[i - 1]]
  if (!i) return ['PIT ENTRY', '#3066a8']
  return i === 7 ? ['TIMING', '#ef6f21'] : ['RACE CONTROL', '#276c7a']
}

// One small atlas for all the desks, including keyboard legends and fascia.
// The graphs are illustrative. The cursor and radio LEDs run on replay time.
function instruments(clock) {
  const map = paint(1024, 1024, (c) => {
    const fill = (ink, x, y, w, h) => {
      c.fillStyle = ink
      c.fillRect(x, y, w, h)
    }
    fill('#121a25', 0, 0, 1024, 1024)
    for (let i = 0; i < 4; i++) {
      const x = (i % 2) * 512,
        y = (i >> 1) * 256
      const text = (t, u, v, size, ink = '#e3edfa') =>
        label(c, t, x + u, y + v, size, ink, 'cond')
      const rect = (ink, u, v, w, h) => fill(ink, x + u, y + v, w, h)
      const tint = ['#57cbec', '#ffcd43', '#3dd69c', '#c09afa'][i]
      rect('#08121c', 0, 0, 512, 256)
      rect('#273145', 0, 0, 512, 26)
      rect(tint, 5, 5, 6, 16)
      text(['LAP DELTA', 'POWER UNIT', 'STRATEGY', 'INTERVAL'][i], 70, 14, 17)
      text('S1       S2       S3', 376, 13, 15)
      rect('#32b786', 455, 8, 46, 9)
      for (let k = 0; k < 10; k++) {
        const a = 31 + 22 * k
        rect(k % 2 ? '#0d1620' : '#1c2a3e', 5, a, 180, 20)
        rect(k === i ? tint : '#455471', 7, a, 22, 20)
        text(String(k + 1), 18, a + 10, 14, k === i ? '#101720' : '#e3edfa')
        text(short[(i + k) % 6], 54, a + 10, 14)
        text(
          (85 + k * 0.092 + 0.01 * i).toFixed(3),
          105,
          a + 10,
          14,
          k === i ? tint : '#e4eeef',
        )
        text('+' + (k * 0.531 + i * 0.2).toFixed(1), 161, a + 10, 14, '#9fd4b8')
      }
      text('1:25.' + (412 + 31 * i), 265, 54, 38)
      text(
        (i % 2 ? '+0.1' : '-0.0') + (56 - 7 * i),
        426,
        54,
        35,
        i % 2 ? '#fa995a' : '#80e3a3',
      )
      for (let k = 0; k < 12; k++) rect('#26334a', 197 + 27 * k, 82, 1, 164)
      for (let k = 0; k < 8; k++) rect('#26334a', 197, 84 + 22 * k, 309, 1)
      for (const k of [0, 1, 2]) {
        c.strokeStyle = [tint, '#ef6450', '#95d0b5'][k]
        c.lineWidth = 2
        c.beginPath()
        for (let j = 0; j <= 300; j += 2) {
          const t = j * 0.054 + i * 7 + 0.134 * k
          const v = Math.sin(t) * Math.sin(0.37 * t)
          c.lineTo(
            x + 199 + j,
            y + 110 + 53 * k + (k === 2 ? Math.round(v * 1.8) * 8 : v * 21),
          )
        }
        c.stroke()
      }
    }
    for (let i = 0; i < desks.length; i++) {
      const [title, accent] = identity(i)
      const y = 512 + i * 48
      fill('#141922', 0, y, 512, 48)
      fill(accent, 2, y + 2, 64, 44)
      label(c, i > 0 && i < 7 ? '0' + i : 'GP', 34, y + 24, 33, 'white', 'cond')
      label(c, title, 265, y + 23, 34, 'white', 'barlow', 342)
      for (let j = 0; j < 3; j++) fill(accent, 455 + 13 * j, y + 8, 7, 32)
    }
    fill('#222830', 525, 533, 476, 192)
    for (let r = 0; r < 6; r++)
      for (let i = 0; i < 18; i++) {
        const x = 530 + i * 26,
          y = 538 + r * 31
        fill('#070909', x, y, 24, 26)
        fill('#313640', x + 1, y + 1, 22, 21)
        fill('#b8c2cd', x + 4, y + 4, 4 + (i % 4), 4)
      }
    fill('#2f353c', 627, 693, 179, 23)
    for (let j = 0; j < 4; j++) {
      const y = 744 + j * 51
      fill('#090f18', 519, y, 503, 49)
      fill('#303e50', 521, y + 1, 7, 47)
      label(
        c,
        ['PIT  /  COMMS', 'RACE ENGINEER', 'STRATEGY', 'PERFORMANCE'][j],
        668,
        y + 25,
        25,
        '#dde5ef',
        'cond',
      )
      label(c, 'CH 0' + (1 + j), 871, y + 25, 24, '#9facbf', 'cond')
      for (let k = 0; k < 6; k++) fill('#40c8bf', 935 + k * 11, y + 15, 7, 20)
    }
    fill('white', 0, 958, 1024, 66)
  })
  const mat = new T.MeshBasicMaterial({
    map,
    vertexColors: true,
    side: T.DoubleSide,
  })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.deskTime = clock
    shader.fragmentShader =
      'uniform float deskTime;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
     #include <map_fragment>
     if(vMapUv.y>.072 && vMapUv.y<.275 && vMapUv.x>.91){
       float level=.953+.026*sin(deskTime*12.+floor(vMapUv.y*20.))*sin(deskTime*2.);
       diffuseColor.rgb*=.28+1.24*step(vMapUv.x,level);
     }
     if(vMapUv.y>.5) {
       vec2 panel=fract(vec2(2.,4.)*vMapUv);
       float sweep=fract(deskTime*.217+floor(2.*vMapUv.x)*.53+floor(4.*vMapUv.y)*.27);
       if(panel.y < .68 && panel.y > .04 && panel.x > .39) {
         float d=abs(panel.x-.39-.59*sweep);
         diffuseColor.rgb+=vec3(.38,.68,.79)*(1.-smoothstep(.0005,.005,d));
       }
       if(panel.x>.89 && panel.y>.93 && panel.y<.97)
         diffuseColor.rgb*=.71+.5*sin(15.*sweep);
     }
   `,
      )
  }
  return mat
}

// Indexed rings keep the cloth folds and silhouettes smooth. Each moving
// part is made just once, then instanced across the nearby workstations.
function form(build) {
  const xyz = [],
    rgb = [],
    ix = []
  const band = (paint, rows, n = 10, crease = 0) => {
    const tint = color(paint)
    for (let j = 0; j < rows.length; j++) {
      const [y, w, d, z = 0, ao = 1, x = 0] = rows[j]
      for (let k = 0; k < n; k++) {
        const t = (k * TAU) / n
        const fold =
          crease * (Math.sin(t * 3 + y * 38) + 0.64 * Math.sin(t * 7 - y * 18))
        const factor = ao * (1 + 2.8 * fold) * (0.92 + 0.08 * Math.cos(t))
        const base = xyz.length / 3 - k
        xyz.push(
          x + Math.sin(t) * w * (1 + fold),
          y + fold * 0.06,
          z + Math.cos(t) * d * (1 + fold),
        )
        rgb.push(tint.r * factor, tint.g * factor, tint.b * factor)
        if (!j) continue
        const a = base + k,
          b = base + ((k + 1) % n)
        ix.push(a - n, b - n, b, a - n, b, a)
      }
    }
  }
  const oval = (t, x, y, z, w, h, d, n = 8) => {
    band(
      t,
      [-1, -0.65, 0, 0.65, 1].map((k) => {
        const r = Math.sqrt(1 - k * k)
        return [y + h * k, w * r, d * r, z, 1, x]
      }),
      n,
    )
  }
  const tube = (paint, a, b, r, n = 5) => {
    const from = V(...a),
      to = V(...b),
      tint = color(paint)
    const dir = to.clone().sub(from).normalize()
    const x = dir
      .clone()
      .cross(Math.abs(dir.y) < 0.8 ? V(0, 1, 0) : V(1, 0, 0))
      .normalize()
    const z = x.clone().cross(dir)
    const start = xyz.length / 3
    for (let i = 0; i < n; i++) {
      const edge = x
        .clone()
        .multiplyScalar(r * Math.sin((TAU * i) / n))
        .addScaledVector(z, r * Math.cos((TAU * i) / n))
      for (const p of [from, to]) {
        xyz.push(p.x + edge.x, p.y + edge.y, p.z + edge.z)
        rgb.push(tint.r, tint.g, tint.b)
      }
      const a = start + 2 * i,
        b = start + 2 * ((i + 1) % n)
      ix.push(a, b, b + 1, a, b + 1, a + 1)
    }
  }
  build(band, oval, tube)
  const g = new T.BufferGeometry()
  g.setIndex(ix)
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  g.computeVertexNormals()
  return g
}
const skin = 0xfff4ef
function operatorHead(band, oval, tube) {
  band(
    skin,
    [
      [-0.152, 0.066, 0.074, 0.021, 0.46],
      [-0.074, 0.06, 0.066, 0.014, 0.72],
      [-0.013, 0.061, 0.068, 0, 0.79],
    ],
    12,
  )
  band(
    skin,
    [
      [-0.081, 0.022, 0.046, -0.044, 0.56],
      [-0.064, 0.052, 0.074, -0.025, 0.7],
      [-0.029, 0.073, 0.087, -0.014, 0.89],
      [0.016, 0.079, 0.097, -0.006],
      [0.034, 0.079, 0.095, -0.005, 0.83],
      [0.05, 0.081, 0.101, -0.001, 0.95],
      [0.09, 0.077, 0.096, 0.004],
      [0.12, 0.061, 0.078, 0.009],
      [0.137, 0.023, 0.049, 0.009],
    ],
    14,
  )
  const hair = 0x41362e
  band(
    hair,
    [
      [-0.044, 0.049, 0.037, 0.051, 0.69],
      [-0.016, 0.069, 0.055, 0.048, 0.79],
      [0.006, 0.08, 0.067, 0.043, 0.89],
      [0.038, 0.084, 0.078, 0.026],
      [0.083, 0.084, 0.099, 0.006],
      [0.117, 0.079, 0.094, 0.007],
      [0.142, 0.051, 0.067, 0.009],
      [0.152, 0, 0, 0.01],
    ],
    14,
    0.038,
  )
  band(
    skin,
    [
      [-0.017, 0.011, 0.01, -0.101, 0.72],
      [-0.007, 0.016, 0.016, -0.111],
      [0.007, 0.012, 0.016, -0.106],
      [0.038, 0.007, 0.011, -0.096],
    ],
    8,
  )
  oval(0x884c43, 0, -0.035, -0.099, 0.026, 0.004, 0.006)
  for (const s of sides) {
    const x = s * 0.035
    // Wraparound smoke lenses, brow, temple and rubber ear seals.
    oval(0x232831, x, 0.023, -0.094, 0.038, 0.022, 0.015)
    tube(
      0x2a292b,
      [s * 0.009, 0.044, -0.105],
      [s * 0.056, 0.043, -0.079],
      0.005,
    )
    tube(0x272b37, [s * 0.057, 0.024, -0.09], [s * 0.094, 0.014, 0.018], 0.005)
    oval(0x0d0f15, s * 0.091, 0.006, 0.009, 0.031, 0.071, 0.054)
    oval(0x475366, s * 0.11, 0.006, 0.009, 0.022, 0.064, 0.044)
    oval(0x121723, s * 0.121, 0.007, 0.01, 0.014, 0.049, 0.036)
    oval(0xc9dae3, s * 0.135, 0.005, 0.011, 0.003, 0.015, 0.015, 6)
    for (const z of [-0.013, 0.019]) {
      tube(black, [s * 0.101, 0.038, z], [s * 0.096, 0.124, z], 0.009)
      tube(black, [s * 0.096, 0.124, z], [s * 0.053, 0.156, z], 0.009)
      tube(black, [s * 0.053, 0.156, z], [0, 0.159, z], 0.009)
    }
  }
  tube(black, [-0.026, 0.022, -0.102], [0.026, 0.022, -0.102], 0.005)
  tube(trim, [-0.119, -0.019, -0.01], [-0.09, -0.045, -0.123], 0.005)
  tube(trim, [-0.09, -0.045, -0.123], [-0.03, -0.039, -0.141], 0.005)
  oval(black, -0.024, -0.039, -0.141, 0.027, 0.013, 0.014)
}
function polo(band, oval, tube) {
  band(
    0xffffff,
    [
      [0, 0.16, 0.134, 0, 0.39],
      [0.052, 0.159, 0.124, 0, 0.64],
      [0.077, 0.18, 0.144, 0, 0.83],
      [0.106, 0.17, 0.137, 0, 0.58],
      [0.133, 0.183, 0.139, 0, 0.91],
      [0.163, 0.173, 0.131, 0, 0.61],
      [0.174, 0.18, 0.14, 0, 0.93],
      [0.192, 0.174, 0.133, 0, 0.72],
      [0.273, 0.176, 0.136, 0, 0.88],
      [0.373, 0.199, 0.142],
      [0.432, 0.213, 0.14],
      [0.465, 0.213, 0.129],
      [0.483, 0.2, 0.115],
      [0.526, 0.132, 0.093],
      [0.536, 0.09, 0.08],
    ],
    16,
    0.043,
  )
  band(
    0x242635,
    [
      [0.48, 0.22, 0.13, 0, 0.78],
      [0.523, 0.16, 0.116],
      [0.543, 0.099, 0.09],
      [0.569, 0.083, 0.084],
      [0.573, 0.064, 0.076],
    ],
    14,
    0.025,
  )
  band(
    0x151729,
    [
      [0.449, 0.222, 0.138],
      [0.464, 0.225, 0.137],
    ],
    16,
  )
  for (const s of sides)
    tube(0x151729, [s * 0.13, 0.076, 0.086], [s * 0.178, 0.43, 0.064], 0.008)
  // Braided radio lead from the collar down to the belt pack.
  tube(0x0c0f16, [0.038, 0.553, 0.067], [0.068, 0.442, 0.144], 0.004)
  tube(0x0c0f16, [0.068, 0.442, 0.144], [0.108, 0.108, 0.128], 0.004)
  oval(0x1f2432, 0.113, 0.108, 0.112, 0.046, 0.069, 0.033)
}
function sleeve(band) {
  band(
    0xffffff,
    [
      [-0.13, 0, 0],
      [-0.085, 0.055, 0.06],
      [0.048, 0.081, 0.087],
      [0.286, 0.077, 0.084],
      [0.532, 0.07, 0.078],
      [0.63, 0.074, 0.074, 0, 0.68],
      [0.71, 0.07, 0.07],
    ],
    10,
    0.034,
  )
  band(
    0x1f2331,
    [
      [0.65, 0.076, 0.075],
      [0.86, 0.071, 0.071],
      [0.932, 0.065, 0.065],
      [0.948, 0.056, 0.056],
    ],
    10,
  )
}
function forearm(band) {
  band(
    skin,
    [
      [-0.21, 0, 0, 0, 0.69],
      [-0.154, 0.041, 0.043, 0, 0.72],
      [-0.09, 0.053, 0.052],
      [0.02, 0.057, 0.056],
      [0.21, 0.054, 0.055],
      [0.52, 0.044, 0.046],
      [0.845, 0.032, 0.037],
      [1.056, 0.03, 0.034],
    ],
    9,
  )
  band(
    0x212633,
    [
      [0.806, 0.036, 0.04],
      [0.89, 0.036, 0.04],
    ],
    9,
  )
}
function hand(band, oval, tube) {
  oval(skin, 0, 0, -0.044, 0.045, 0.024, 0.068)
  for (let i = 0; i < 4; i++) {
    const x = i * 0.021 - 0.032
    const tip = -0.164 + Math.abs(i - 1) * 0.012
    tube(skin, [x, 0, -0.075], [x, 0.004, -0.115], 0.011, 6)
    tube(skin, [x, 0.004, -0.115], [x, -0.012, tip], 0.009, 6)
    oval(skin, x, -0.012, tip, 0.009, 0.009, 0.009, 5)
  }
  oval(skin, 0.035, -0.009, -0.051, 0.023, 0.015, 0.032)
}
function staff(scene, stationList) {
  const cloth = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.82,
  })
  const sets = []
  const count = stationList.length * 4
  function pool(name, shape, copies = count) {
    const obj = new T.InstancedMesh(form(shape), cloth, copies)
    obj.name = 'Pit wall ' + name
    obj.instanceMatrix.setUsage(T.DynamicDrawUsage)
    obj.castShadow = true
    obj.receiveShadow = true
    scene.add(obj)
    sets.push(obj)
    return obj
  }
  const body = pool('engineers', polo),
    heads = pool('headsets', operatorHead),
    arms = pool('sleeves', sleeve, count * 2),
    wrists = pool('forearms', forearm, count * 2),
    hands = pool('hands', hand, count * 2)
  const distant = pool('distant seats', (band, oval) => {
    band(
      0xffffff,
      [
        [0, 0.17, 0.13],
        [0.39, 0.21, 0.14],
        [0.49, 0.2, 0.115],
        [0.54, 0.09, 0.08],
      ],
      8,
    )
    oval(0x483f35, 0, 0.663, -0.035, 0.122, 0.15, 0.119, 6)
    for (const s of sides)
      oval(0xe6e9ee, s * 0.195, 0.346, -0.038, 0.078, 0.151, 0.084, 6)
  })
  // Under the canopy the seat, head and torso supply the readable
  // silhouette. Keep the smaller joints out of the moving shadow pass.
  for (const obj of [arms, wrists, hands, distant]) obj.castShadow = false
  const up = V(0, 1, 0)
  const q = new T.Quaternion(),
    matrix = new T.Matrix4(),
    world = new T.Matrix4()
  const axis = V(),
    turn = new T.Euler(),
    scale = V()
  const tints = [
    0xecbaa0, 0xb67f63, 0xcb9475, 0xf3c8a4, 0x8f5740, 0xd9a586,
  ].map(color)
  function add(obj, m, tint) {
    const i = obj.count++
    obj.setMatrixAt(i, world.multiplyMatrices(frame, m))
    obj.setColorAt(i, tint)
  }
  function link(obj, a, b, tint) {
    axis.subVectors(b, a)
    scale.set(1, axis.length(), 1)
    q.setFromUnitVectors(up, axis.normalize())
    add(obj, matrix.compose(a, q, scale), tint)
  }
  let frame
  return (eye, t) => {
    for (const batch of sets) batch.count = 0
    for (const desk of stationList) {
      const d = desk.p.distanceToSquared(eye)
      if (d > 145 ** 2) continue
      frame = desk.frame
      for (const person of desk.operators) {
        const { seat, x, phase, id, tone } = person
        const a = phase + t * (0.74 + 0.061 * (id % 8))
        const hue = person.uniform
        const size = 0.998 + 0.047 * Math.sin(id * 4.93)
        const lean = -0.152 + 0.072 * Math.sin(a * 1.13)
        const glance = Math.sin(0.63 * a + phase)
        const left = id % 3 === 0 ? -1 : 1
        const talk = T.MathUtils.smoothstep(
          Math.sin(a * 0.62 + 1.7 * phase + 0.092 * id),
          0.69,
          0.952,
        )
        const nod =
          0.058 * Math.cos(a * 2.81) + 0.071 * Math.sin(a * 4.2) * talk
        // Pivot from the seat cushion. The chin, cups and microphone
        // share one frame and the reaching hand targets that same frame.
        q.setFromEuler(
          turn.set(lean, 0.098 * glance, 0.03 * Math.sin(a * 0.77), 'YXZ'),
        )
        const torso = person.torso.compose(seat, q, scale.set(size, size, size))
        if (d > 24 ** 2) {
          add(distant, torso, hue)
          continue
        }
        add(body, torso, hue)
        const head = V(0, 0.673, -0.03).applyMatrix4(torso)
        const skinTint = tints[tone]
        const yaw =
          (0.34 * glance + 0.47 * Math.pow(glance, 7)) * (1 - 0.58 * talk)
        q.setFromEuler(turn.set(-0.095 + nod, yaw, 0.04 * left * talk, 'YXZ'))
        const ears = person.ears.compose(head, q, scale.setScalar(size))
        add(heads, ears, skinTint)
        for (const s of sides) {
          const shoulder = V(0.188 * s, 0.44, 0).applyMatrix4(torso)
          const reach = s === left ? talk : 0
          const tap = Math.sin(8.27 * a + s) * Math.cos(2.13 * a + s)
          const wrist = V(
            x + s * (0.142 + 0.048 * Math.sin(a * 1.27 + s)),
            1.165 + 0.005 * tap,
            -0.45 + 0.023 * Math.cos(a * 2.2 + s),
          )
          const ear = V(s * 0.153, -0.104, 0.029).applyMatrix4(ears)
          wrist.lerp(ear, reach)
          wrist.x += s * 0.14 * Math.sin(reach * Math.PI)
          const delta = wrist.clone().sub(shoulder)
          const distance = delta.length()
          const along =
            (distance * distance + 0.31 ** 2 - 0.28 ** 2) / (2 * distance)
          delta.normalize()
          const out = V(s * (0.5 + 0.73 * reach), -1, 0.27)
          out.addScaledVector(delta, -out.dot(delta)).normalize()
          const elbow = shoulder
            .clone()
            .addScaledVector(delta, along)
            .addScaledVector(
              out,
              Math.sqrt(Math.max(0, 0.31 ** 2 - along * along)),
            )
          link(arms, shoulder, elbow, hue)
          link(wrists, elbow, wrist, skinTint)
          q.setFromEuler(
            turn.set(
              -0.085 + 0.036 * tap + 1.56 * reach,
              0.24 * s * (1 - reach),
              -s * 1.55 * reach,
              'YXZ',
            ),
          )
          add(hands, matrix.compose(wrist, q, scale.setScalar(1)), skinTint)
        }
      }
    }
    for (const batch of sets) {
      batch.visible = batch.count > 0
      if (!batch.visible) continue
      batch.instanceMatrix.needsUpdate = true
      batch.instanceColor.needsUpdate = true
      batch.computeBoundingSphere()
    }
  }
}

export function pitWall(scene, { Buff, cube, pole, trimStrip }) {
  const clock = { value: 0 }
  const frameMat = new T.MeshStandardMaterial({
    metalness: 0.24,
    roughness: 0.58,
    vertexColors: true,
    side: T.DoubleSide,
  })
  const panel = new Buff(frameMat)
  const screens = new Buff(instruments(clock), false)
  // Foot, chair, monitor and keyboard contact without extra point lights.
  const shade = new Buff(
    new T.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      map: paint(64, 64, (c) => {
        const radial = c.createRadialGradient(32, 32, 0, 32, 32, 31)
        radial.addColorStop(0, '#070a11dd')
        radial.addColorStop(0.4, '#070a1190')
        radial.addColorStop(1, '#070a1100')
        c.fillStyle = radial
        c.fillRect(0, 0, 64, 64)
      }),
    }),
    false,
  )
  const stations = []
  const x0 = 11.08,
    spacing = 1.43
  const white = 0xffffff
  for (const [i, s] of desks.entries()) {
    const { p, f, r, u } = road(s, x0)
    const m = new T.Matrix4().makeBasis(f, u, r).setPosition(p)
    const at = (x, y, z) => V(x, y, z).applyMatrix4(m)
    const accent = color(identity(i)[1])
    const contact = (x, y, z, a, b) =>
      shade.quad(
        at(x - a, y, z - b),
        at(x - a, y, z + b),
        at(x + a, y, z + b),
        at(x + a, y, z - b),
      )
    const box = (x, y, z, w, h, d, t) =>
      cube(panel, at(x, y, z), w, h, d, t, f, r, u)
    const rod = (a, b, w, t, n = 5) => pole(panel, at(...a), at(...b), w, t, n)
    // Map both the lane-side and track-side signs left to right.
    const sign = (x, y, z, w, h, uv, c = white, face = 1) => {
      const l = x - (face * w) / 2,
        rr = x + (face * w) / 2
      screens.quad(
        at(l, y - h / 2, z),
        at(rr, y - h / 2, z),
        at(rr, y + h / 2, z),
        at(l, y + h / 2, z),
        c,
        uv,
      )
    }

    const badge = [
      0.002,
      1 - (512 + 48 * i + 47) / 1024,
      0.497,
      1 - (513 + 48 * i) / 1024,
    ]
    const operators = []
    stations.push({ p, frame: m, operators, accent })
    // Recessed kick plate, non-slip deck, bolted support rails.
    box(0, 0.062, -0.436, 6.16, 0.133, 1.861, black)
    box(0, 0.168, -0.415, 6.29, 0.081, 2.074, 0x434957)
    box(0, 0.13, 0.625, 6.29, 0.057, 0.019, metal)
    box(0, 0.621, -1.19, 6.19, 0.852, 0.487, trim)
    box(0, 1.065, -0.873, 6.24, 0.103, 1.05, 0x3f4854)
    box(0, 1.021, -0.351, 6.26, 0.04, 0.032, accent)
    box(0, 0.389, -0.56, 5.97, 0.049, 0.28, metal)
    for (const a of [-3.03, -1.43, 0, 1.43, 3.03])
      box(a, 0.72, -0.724, 0.042, 0.992, 0.657, 0x333a47)
    for (const side of sides) {
      const x = side * 3.005
      box(x, 0.73, -0.854, 0.26, 1.045, 0.979, 0x39404b)
      box(x, 0.272, -0.854, 0.281, 0.123, 1.002, black)
      box(x, 0.975, -0.854, 0.283, 0.138, 1, accent)
      for (let j = 0; j < 6; j++)
        box(
          x + 0.134 * side,
          0.421 + j * 0.077,
          -0.859,
          0.015,
          0.044,
          0.727,
          0x171b24,
        )
      box(x, 1.674, -1.019, 0.087, 1.401, 0.104, 0x27313b)
      box(x, 1.679, 0.391, 0.074, 1.376, 0.079, 0x465263)
      box(x, 0.615, 0.393, 0.078, 0.821, 0.087, 0x29313c)
      rod([x, 1.958, 0.39], [x, 2.292, -0.014], 0.025, metal)
      box(side * 3.036, 1.255, -0.857, 0.222, 0.083, 0.98, trim)
      box(side * 3.036, 1.304, -0.857, 0.219, 0.034, 0.974, accent)
    }
    // Awning, corner returns, light diffusers and antennae.
    box(0, 2.364, -0.397, 6.65, 0.19, 2.229, 0x242b39)
    box(0, 2.475, -0.397, 6.704, 0.043, 2.25, accent)
    box(0, 2.524, -0.378, 5.86, 0.058, 1.76, 0x36404b)
    for (const side of sides) {
      const z = -0.397 + 1.125 * side
      box(0, 2.361, z, 6.676, 0.158, 0.038, accent)
      box(0, 2.364, z + 0.021 * side, 2.372, 0.212, 0.026, black)
      sign(0, 2.364, z + 0.037 * side, 2.316, 0.204, badge, white, side)
      box(side * 3.323, 2.363, -0.4, 0.031, 0.171, 2.268, accent)
      for (let k = 0; k < 3; k++) {
        const start = (2.731 - 0.171 * k) * side
        box(start, 2.36, z + 0.024 * side, 0.073, 0.156, 0.013, light)
      }
    }
    for (const z of [-1.348, 0.502]) {
      box(0, 2.228, z, 6.46, 0.067, 0.139, metal)
      for (const x of [-1.577, 1.577]) {
        box(x, 2.182, z, 2.958, 0.043, 0.115, white)
        for (const side of sides)
          sign(
            x,
            2.182,
            z + side * 0.059,
            2.946,
            0.037,
            [0.1, 0.01, 0.37, 0.047],
            white,
            side,
          )
      }
    }
    const perch = i % 2 ? -2.75 : 2.75
    box(perch, 2.606, -0.86, 0.38, 0.12, 0.313, trim)
    for (const a of [-0.11, 0.11]) {
      rod([perch + a, 2.64, -0.86], [perch + a, 2.91, -0.86], 0.027, metal)
      rod(
        [perch + a, 2.85, -0.86],
        [perch + a, 3.69 + a * 2.65 + 0.15 * (i % 3), -0.86],
        0.013,
        black,
      )
    }
    for (let k = 0; k < 4; k++) {
      const x = (k - 1.5) * spacing
      const id = i * 4 + k
      operators.push({
        id,
        x,
        torso: new T.Matrix4(),
        ears: new T.Matrix4(),
        seat: V(x, 0.931, 0),
        uniform: accent
          .clone()
          .lerp(color(0x172339), k === 2 ? 0.8 : k === 0 ? 0.4 : 0.12),
        tone: (7 * k + i * 5) % 6,
        phase: id * 2.41 + (id % 3) * 0.99,
      })
      contact(x, 0.209, 0, 0.62, 0.6)
      contact(x, 1.117, -0.93, 0.64, 0.341)
      contact(x, 1.117, -0.619, 0.464, 0.264)
      // An adjustable bucket seat, footrest, boots and seated thighs.
      rod([x, 0.211, 0], [x, 0.825, 0], 0.044, metal, 7)
      box(x, 0.24, 0, 0.451, 0.073, 0.427, trim)
      rod([x, 0.269, 0], [x, 0.447, 0], 0.076, black, 8)
      rod([x, 0.667, 0], [x, 0.802, 0], 0.066, trim, 8)
      box(x, 0.808, -0.029, 0.467, 0.112, 0.449, trim)
      box(x, 0.878, -0.013, 0.454, 0.051, 0.457, 0x151923)
      box(x, 1.063, 0.164, 0.36, 0.384, 0.102, 0x262c34)
      box(x, 1.246, 0.164, 0.32, 0.063, 0.099, 0x353d4a)
      for (const sign of sides) {
        rod(
          [x + 0.16 * sign, 0.89, 0.17],
          [x + 0.145 * sign, 1.223, 0.17],
          0.046,
          0x151b25,
          7,
        )
      }
      box(x, 1.123, 0.226, 0.248, 0.037, 0.019, accent)
      for (const side of sides) {
        const l = x + side * 0.117
        const z = -0.427 + side * 0.037 * Math.sin(id * 4.9)
        rod([l, 0.96, 0.009], [l, 0.929, -0.404], 0.096, 0x1d2532, 8)
        rod([l, 0.93, -0.4], [l, 0.492, z], 0.076, 0x252c37, 7)
        box(l, 0.464, z - 0.061, 0.134, 0.098, 0.241, 0x181c26)
        box(l, 0.426, z - 0.065, 0.141, 0.024, 0.249, 0x5e646e)
        box(x + side * 0.228, 0.908, 0.026, 0.039, 0.183, 0.074, black)
        box(x + side * 0.228, 0.984, -0.04, 0.07, 0.04, 0.251, 0x282d36)
      }
      // Main display and tilted keyboard. Above the monitor, leave the
      // operator a clear strip to look directly out over the straight.
      const z = -0.967
      // Short service loops run from the panel to the desk grommet.
      for (const sign of sides) {
        const ax = x + sign * 0.092
        rod(
          [ax, 1.292, z - 0.07],
          [ax + sign * 0.059, 1.174, z - 0.14],
          0.006,
          trim,
          4,
        )
        rod(
          [ax + sign * 0.059, 1.174, z - 0.14],
          [ax, 1.116, z - 0.12],
          0.006,
          trim,
          4,
        )
      }
      box(x, 1.294, z - 0.048, 0.073, 0.342, 0.065, metal)
      box(x, 1.383, z, 0.843, 0.423, 0.061, black)
      box(x, 1.383, z - 0.043, 0.39, 0.245, 0.034, 0x343c45)
      box(x, 1.387, z - 0.066, 0.255, 0.068, 0.019, 0x555c63)
      const tx = ((i + k) % 2) * 0.5,
        ty = ((i + (k >> 1)) % 2) * 0.25
      sign(x, 1.383, z + 0.032, 0.814, 0.394, [
        tx + 0.004,
        0.754 - ty,
        tx + 0.496,
        0.996 - ty,
      ])
      box(x, 1.132, z, 0.372, 0.029, 0.2, 0x1d232c)
      box(x - 0.05, 1.128, -0.619, 0.45, 0.02, 0.199, black)
      const key = (u, v) => at(x - 0.05 + u, 1.139, -0.619 + v)
      screens.quad(
        key(-0.22, 0.095),
        key(0.22, 0.095),
        key(0.22, -0.095),
        key(-0.22, -0.095),
        0x969eac,
        [0.51, 0.29, 0.979, 0.48],
      )
      box(x + 0.264, 1.137, -0.552, 0.061, 0.039, 0.108, 0x272a33)
      // Intercom button bank and separate team channel indicator.
      const pad = x + (k % 2 ? -0.536 : 0.536)
      contact(pad, 1.117, -0.635, 0.172, 0.216)
      box(pad, 1.165, -0.635, 0.189, 0.108, 0.26, trim)
      for (let j = 0; j < 3; j++)
        box(
          pad,
          1.232,
          -0.568 - 0.071 * j,
          0.131,
          0.022,
          0.046,
          [0x484d5c, accent, 0x83be81][j],
        )
      if ((k + i) % 3) {
        const bx = x + (k % 2 ? 0.503 : -0.503)
        contact(bx, 1.117, -0.695, 0.144, 0.109)
        rod([bx, 1.117, -0.695], [bx, 1.326, -0.695], 0.039, 0x9ba9b7, 8)
        rod([bx, 1.325, -0.695], [bx, 1.369, -0.695], 0.028, accent, 8)
      }
      box(x, 1.976, -1.147, 1.393, 0.179, 0.101, black)
      const channel = [
        0.509,
        1 - (792 + k * 51) / 1024,
        0.994,
        1 - (745 + k * 51) / 1024,
      ]
      sign(x, 1.978, -1.092, 1.352, 0.149, channel)
      sign(x, 1.978, -1.201, 1.352, 0.149, channel, white, -1)
      box(x, 2.134, -1.134, 0.054, 0.323, 0.052, metal)
    }
  }
  shade.finish(scene).name = 'Pit wall occlusion'
  const building = panel.finish(scene)
  building.name = 'Pit wall stations'
  trimStrip(building)
  const displays = screens.finish(scene)
  displays.name = 'Pit wall timing'
  const move = staff(scene, stations)
  const update = (p, t) => {
    clock.value = t
    move(p, t)
  }
  update(V(), 0)
  return update
}
