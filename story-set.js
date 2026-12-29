// Veloce's travelling pit box. All dimensions are in metres. Keep the
// working lane between the camera and the two mechanics' benches clear.
import * as T from 'three'
import { route } from './circuits.js'
import { events } from './campaign.js'

const pi = Math.PI
const vec = (...a) => new T.Vector3(...a)
const ink = 0x131823,
  metal = 0x82909e,
  rubber = 0x10131b
const ice = 0xbde5ff,
  warm = 0xffe690
const iceCSS = '#87cfff'

function surface(w, h) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return { map, c: canvas.getContext('2d') }
}

// Eight independent instruments share one texture. Only redraw on a change
// of session. The moving scope cursors are separate geometry.
function instruments(team) {
  const { map, c } = surface(2048, 576)
  const steel = '#88a8c6',
    white = '#e0f4ff',
    yellow = '#fbd36d',
    mint = '#52fce1',
    rose = '#ff3c61'
  const name = ['SPRINT', 'GRAND PRIX', 'COAST', 'MISTRAL', 'SUMMIT', 'HARBOUR']
  function text(s, x, y, n = 16, tint = white, f = 'tall') {
    c.fillStyle = tint
    c.font = n + 'px ' + f
    c.fillText(s, x, y)
  }
  function plot(x, y, w, h, values, tint, size = 2) {
    c.strokeStyle = tint
    c.lineWidth = size
    c.beginPath()
    for (let i = 0; i < values.length; i++)
      c.lineTo(x + (w * i) / (values.length - 1), y - h * values[i])
    c.stroke()
  }
  function redraw(chapter, phase, weather) {
    const layout = team?.layout ?? events[chapter].layout
    const done = phase !== 'scene'
    const pts = route(layout).getPoints(192)
    const bounds = new T.Box3().setFromPoints(pts)
    const centre = bounds.getCenter(vec()),
      size = bounds.getSize(vec())
    const k = Math.min(266 / size.x, 179 / size.z)
    const speeds = pts.map((_, i) => {
      const p = pts[i % 192]
      const a = p
        .clone()
        .sub(pts[(i + 190) % 192])
        .normalize()
      const b = pts[(i + 2) % 192].clone().sub(p).normalize()
      return Math.max(0.19, 0.94 - 1.1 * a.angleTo(b))
    })
    for (let i = 0; i < 8; i++) {
      c.save()
      c.translate((i % 4) * 512, Math.floor(i / 4) * 288)
      const base = c.createLinearGradient(0, 0, 470, 300)
      base.addColorStop(0, '#1b3045')
      base.addColorStop(1, '#060d17')
      c.fillStyle = base
      c.fillRect(0, 0, 512, 288)
      c.fillStyle = '#c01d32'
      c.fillRect(0, 0, 62, 33)
      text((team?.numbers ?? [27, 92])[i % 2], 14, 26, 27, white, 'barlow')
      text(
        [
          'VEHICLE   /   CHASSIS',
          'POWER UNIT   /   KINETIC',
          'TRACK POSITION',
          'RACE CONTROL   /   METEO',
          'STINT ANALYSIS',
          'RUN COMPARISON',
          'WHEEL TEMPERATURES',
          'TYRE PLAN',
        ][i],
        77,
        24,
        19,
      )
      text(name[layout], 386, 23, 17, mint)
      c.fillStyle = '#30465c'
      c.fillRect(0, 33, 512, 2)
      if (i === 6) {
        // Top-down tyre and brake temperatures, with a central chassis.
        c.fillStyle = '#839daf'
        c.fillRect(248, 63, 16, 163)
        c.fillRect(188, 73, 136, 6)
        c.fillRect(207, 230, 98, 6)
        c.fillRect(219, 134, 74, 58)
        for (let n = 0; n < 4; n++) {
          const x = n % 2 ? 329 : 152,
            y = n < 2 ? 83 : 190
          c.fillStyle = '#538199'
          c.fillRect(x < 200 ? 174 : 263, y + 14, 74, 6)
          for (let band = 0; band < 3; band++) {
            c.fillStyle = [mint, yellow, rose][(chapter + n + band) % 3]
            c.fillRect(x + band * 10, y, 9, 44)
          }
          text(
            [89, 87, 72][weather] + (n % 3) + '°',
            x < 200 ? 62 : 387,
            y + 34,
            32,
          )
        }
      } else if (i === 7) {
        for (let n = 0; n < 3; n++) {
          const x = 92 + n * 164
          c.beginPath()
          c.lineWidth = 7
          c.arc(x, 130, 47, 0, 2 * pi)
          c.strokeStyle = [rose, yellow, white][n]
          c.stroke()
          text('SMH'[n], x - 15, 146, 42, white, 'barlow')
          text(['SOFT', 'MEDIUM', 'HARD'][n], x - 30, 217, 19, steel)
        }
      } else if (i === 1 || i === 3) {
        const labels =
          i === 1
            ? ['SOC', 'MGU', 'DEPLOY', 'REGEN', 'TEMP']
            : ['HUMIDITY', 'WIND', 'CLOUD', 'RAIN', 'TRACK']
        for (let n = 0; n < 5; n++) {
          const y = 56 + n * 40
          c.fillStyle = '#0b1621'
          c.fillRect(113, y, 369, 25)
          text(labels[n], 16, y + 20, 17, steel)
          const count =
            i === 1
              ? [24, 17, 11, 21, 8][n]
              : [
                  [9, 14, 4, 0, 21],
                  [13, 7, 6, 0, 16],
                  [25, 15, 24, 16, 10],
                ][weather][n]
          for (let j = 0; j < count; j++) {
            c.fillStyle = j > 22 ? rose : j > 17 ? yellow : mint
            c.fillRect(116 + 13 * j, y + 4, 10, 17)
          }
        }
      } else if (i === 2) {
        for (let row = 0; row < 11; row++) c.fillRect(10, 49 + row * 20, 310, 1)
        for (let col = 0; col < 16; col++) c.fillRect(10 + col * 20, 49, 1, 201)
        for (let j = 1; j < pts.length; j++) {
          const p = pts[j - 1],
            q = pts[j]
          c.lineWidth = 5
          c.lineCap = 'round'
          c.strokeStyle = [mint, rose, yellow][Math.floor(j / 65)]
          c.beginPath()
          c.moveTo(162 + k * (p.x - centre.x), 151 + k * (p.z - centre.z))
          c.lineTo(162 + k * (q.x - centre.x), 151 + k * (q.z - centre.z))
          c.stroke()
        }
        text(
          ['DRY', 'DRY', 'WET'][weather],
          344,
          94,
          46,
          weather === 2 ? iceCSS : mint,
          'barlow',
        )
        text('SURFACE', 344, 127, 16, steel)
        text([34, 26, 19][weather] + '°C', 344, 166, 35)
        text('WIND     km/h', 344, 203, 16, steel)
        text([12, 7, 18][weather] + '  NE', 344, 238, 30)
      } else if (i === 4) {
        for (let row = 0; row < 6; row++) {
          const y = 46 + row * 34
          c.fillStyle = row % 2 ? '#15263b' : '#203449'
          c.fillRect(14, y, 484, 31)
          text(
            ['VEL  27', 'VEL  92', 'VTX  15', 'ORI  20', 'RIV  37', 'COR  33'][
              row
            ],
            22,
            y + 22,
            19,
            row < 2 ? white : steel,
          )
          for (let j = 0; j < 3; j++) {
            const length = 43 + ((row * 21 + j * 39 + chapter * 13) % 92)
            c.fillStyle = [rose, yellow, mint][(j + row) % 3]
            c.fillRect(108 + j * 128, y + 9, Math.min(length, 124), 13)
          }
        }
      } else {
        for (let row = 0; row < 3; row++) {
          const y = 48 + row * 70
          c.fillStyle = '#0a1523'
          c.fillRect(89, y, 408, 65)
          c.fillStyle = '#23405d'
          for (let j = 0; j < 12; j++) c.fillRect(89 + j * 34, y, 1, 65)
          c.fillRect(89, y + 32, 408, 1)
          text(['V CAR', 'THR', 'B PRESS'][row], 15, y + 23, 16, steel)
          text(['km/h', '%', 'bar'][row], 16, y + 48, 14)
          for (let pass = 0; pass < 2; pass++) {
            const line = speeds.map((v, j) => {
              const delta = speeds[(j + 192 - pass * 2) % 192] - v
              return row === 0
                ? v - 0.18 * pass
                : row === 1
                  ? Math.min(
                      0.99,
                      Math.max(0.03, v * 1.6 - 0.38 - delta - 0.15 * pass),
                    )
                  : Math.max(0.04, Math.min(0.99, (0.8 - v + delta) * 1.7))
            })
            plot(
              90,
              y + 60,
              404,
              53,
              line,
              pass ? rose : row === 2 ? yellow : mint,
              1.9,
            )
          }
        }
      }
      const sheen = c.createLinearGradient(24, 0, 225, 427)
      sheen.addColorStop(0, '#b1d7f01e')
      sheen.addColorStop(0.32, '#c5d8ea0e')
      sheen.addColorStop(0.323, '#c5d8ea06')
      sheen.addColorStop(1, '#07132a00')
      c.fillStyle = sheen
      c.fillRect(0, 0, 512, 288)
      text(
        done ? 'SESSION CLOSED' : 'PIT LINK   /   ONLINE',
        14,
        278,
        15,
        done ? yellow : mint,
      )
      text(
        (team?.code ?? 'VELOCE') + '     •     ENGINEERING',
        321,
        278,
        15,
        steel,
      )
      c.restore()
    }
    map.needsUpdate = true
  }
  return { map, redraw }
}

// Inlaid floor tiles, scuff marks and tape under the car. Baked soft
// contact under the cabinets also works when real-time shadows are off.
function floorMap() {
  const { map, c } = surface(1536, 1536)
  c.fillStyle = '#717580'
  c.fillRect(0, 0, 1536, 1536)
  let seed = 37
  const rnd = () =>
    ((seed = Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  for (let n = 0; n < 56000; n++) {
    c.fillStyle = n % 2 ? '#d9e1ef20' : '#12193018'
    c.fillRect(1536 * rnd(), 1536 * rnd(), 1 + 2 * rnd(), 1.1)
  }
  // Rubber dragged diagonally over the floor as the wheel trolley
  // turns into the bay. Light abrasion is interrupted at panel seams.
  for (const dx of [0, 131]) {
    for (let j = 0; j < 29; j++) {
      c.strokeStyle = j % 4 ? '#191c2408' : '#191c2410'
      c.lineWidth = 0.56 + rnd()
      c.beginPath()
      const z = 520 + dx + rnd() * 17
      c.moveTo(1503, z)
      c.bezierCurveTo(1312, z + 18, 1238, z + 57, 1194, z + 161)
      c.stroke()
    }
  }
  for (let j = 0; j < 262; j++) {
    const x = rnd() * 1536,
      y = 392 + 520 * rnd()
    c.strokeStyle = j % 4 ? '#22252e28' : '#d3d9e034'
    c.lineWidth = 0.59 + rnd() * 0.64
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x + 23 * (rnd() - 0.5), y + 15 * (rnd() - 0.5))
    c.stroke()
  }
  for (let i = 0; i < 16; i++) {
    c.fillStyle = '#2d354188'
    c.fillRect(i * 96, 0, 1.3, 1536)
    c.fillRect(0, i * 96, 1536, 1.3)
  }
  for (const y of [64, 420]) {
    c.fillStyle = '#ebbd43'
    c.fillRect(0, y, 1210, 6)
    for (const x of [496, 1008]) {
      c.fillStyle = '#f0efee'
      c.fillRect(x - 57, y, 114, 6)
      c.fillRect(x, y, 6, y < 100 ? 100 : -100)
    }
  }
  for (const y of [115, 357]) {
    for (let i = 0; i < 420; i++) {
      c.fillStyle = '#191f2809'
      c.fillRect(rnd() * 600, y + rnd() * 52, 70 + rnd() * 440, 1.6)
    }
  }
  // Match the perimeter cabinets and their four casters. The photo
  // lights reach the floor through the open garage even on low detail.
  function contact(x, z, width, depth, colour) {
    c.save()
    c.translate((x + 5) * 153.6, (z + 3.5) * 153.6)
    c.scale(width * 153.6, depth * 153.6)
    const fade = c.createRadialGradient(0, 0, 0, 0, 0, 1)
    fade.addColorStop(0, colour)
    fade.addColorStop(1, '#06090f00')
    c.fillStyle = fade
    c.fillRect(-1, -1, 2, 2)
    c.restore()
  }
  for (const s of [-1, 1]) {
    const mid = s * 3.39
    contact(mid, -1.13, 0.79, 0.71, '#08090ddb')
    for (const ax of [-0.24, 0.24])
      for (const az of [-0.24, 0.24])
        contact(mid + ax, -1.13 + az, 0.171, 0.149, '#080910fa')
  }
  // Worn safety stripe around the caster parking area.
  c.fillStyle = '#c9a45eaf'
  for (let z = 166; z < 518; z += 23) c.fillRect(1318, z, 7, 15)
  for (let x = 1318; x < 1483; x += 23) c.fillRect(x, 515, 15, 7)
  // Feather out contact around the axle lines, caster feet and along
  // the run of closed cabinet doors. This detail survives shadow LOD.
  contact(0, -1.66, 3.39, 1.46, '#04060ade')
  for (const x of [-1.856, 1.758])
    for (const z of [-2.48, -0.86]) contact(x, z, 0.44, 0.31, '#080910c6')
  contact(4.33, -1.54, 1.42, 2.56, '#020510fd')
  for (const x of [3.86, 4.72])
    for (const z of [-2.643, -0.437]) {
      contact(x, z, 0.38, 0.46, '#040811bf')
      contact(x, z, 0.138, 0.131, '#01030afa')
    }
  for (const z of [-3.28, 3.58]) contact(-4.83, z, 0.49, 0.53, '#070a0dc0')
  const side = c.createLinearGradient(1320, 0, 1498, 0)
  side.addColorStop(0, '#070a0f00')
  side.addColorStop(1, '#070910d1')
  c.fillStyle = side
  c.fillRect(1320, 0, 216, 1536)
  const edge = c.createLinearGradient(0, 0, 0, 172)
  edge.addColorStop(0, '#00040ce6')
  edge.addColorStop(1, '#05070d00')
  c.fillStyle = edge
  c.fillRect(0, 0, 1536, 172)
  return map
}

export function filmSet(scene, factory, team = null) {
  const red = team?.colour ?? 0xbf1526
  const group = new T.Group()
  group.name = 'Veloce garage'
  scene.add(group)
  const steel = new T.MeshStandardMaterial({ roughness: 0.37, metalness: 0.62 })
  const enamel = new T.MeshStandardMaterial({
    roughness: 0.32,
    metalness: 0.22,
  })
  const matte = new T.MeshStandardMaterial({ roughness: 0.76, metalness: 0.08 })
  const glow = new T.MeshBasicMaterial({ color: new T.Color(2.2, 2.2, 2.2) })
  const sky = new T.MeshBasicMaterial({ fog: false })
  const daylight = new T.MeshBasicMaterial()
  const electronics = instruments(team)
  const glass = new T.MeshBasicMaterial({ map: electronics.map })
  const unit = new T.BoxGeometry()
  const round = new T.CylinderGeometry(1, 1, 1, 10)
  const drum = new T.CylinderGeometry(1, 1, 1, 40)
  const ring = new T.TorusGeometry(0.311, 0.006, 5, 48)
  const slick = new T.LatheGeometry(
    [
      [0.225, 0.152],
      [0.251, 0.169],
      [0.305, 0.169],
      [0.332, 0.16],
      [0.351, 0.144],
      [0.358, 0.117],
      [0.358, -0.117],
      [0.351, -0.144],
      [0.332, -0.16],
      [0.305, -0.169],
      [0.225, -0.154],
    ]
      .reverse()
      .map((p) => new T.Vector2(...p)),
    40,
  )
  const band = new T.CylinderGeometry(0.361, 0.361, 0.036, 40, 1, true)
  const batches = new Map()
  const up = vec(0, 1, 0)
  function put(g, m, color, pos, scale, rotation) {
    if (!batches.has(g)) batches.set(g, new Map())
    const list = batches.get(g)
    if (!list.has(m)) list.set(m, [])
    list
      .get(m)
      .push([
        new T.Matrix4().compose(pos, rotation || new T.Quaternion(), scale),
        new T.Color(color),
      ])
  }
  function box(x, y, z, w, h, d, color, m = matte, rz = 0) {
    put(
      unit,
      m,
      color,
      vec(x, y, z),
      vec(w, h, d),
      rz ? new T.Quaternion().setFromAxisAngle(vec(0, 0, 1), rz) : null,
    )
  }
  function rod(a, b, r, color, m = steel) {
    const start = vec(...a),
      end = vec(...b),
      delta = end.clone().sub(start)
    const len = delta.length()
    put(
      r > 0.108 ? drum : round,
      m,
      color,
      start.lerp(end, 0.5),
      vec(r, len, r),
      new T.Quaternion().setFromUnitVectors(up, delta.normalize()),
    )
  }
  function pipe(points, r, color, m = matte) {
    const pts = new T.CatmullRomCurve3(points.map((p) => vec(...p))).getPoints(
      20,
    )
    for (let i = 1; i < pts.length; i++)
      rod(pts[i - 1].toArray(), pts[i].toArray(), r, color, m)
  }
  function plane(x, y, z, w, h, m, ry = 0, rx = 0) {
    const panel = new T.Mesh(new T.PlaneGeometry(w, h), m)
    panel.position.set(x, y, z)
    panel.rotation.set(rx, ry, 0)
    group.add(panel)
    return panel
  }
  const floor = plane(
    0,
    -0.002,
    1.5,
    10,
    10,
    new T.MeshStandardMaterial({
      map: floorMap(),
      roughness: 0.575,
      metalness: 0.043,
    }),
    0,
    -pi / 2,
  )
  // These contact patches represent occlusion of the softbox reflection
  // as well as diffuse light. Keep bright rim reflections off the corners.
  floor.material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      outgoingLight *= mix(.11,1.,smoothstep(.001,.118,diffuseColor.g));
      #include <opaque_fragment>
    `,
    )
  }
  floor.receiveShadow = true
  // Service wall and a ceiling of removable rafts with filtered fixtures.
  box(0, 1.85, -3.54, 10, 3.72, 0.12, ink)
  box(4.96, 1.9, 1, 0.15, 3.8, 9, 0x343b46)
  box(0, 3.79, 0.99, 10, 0.12, 9, 0x313746)
  for (let iz = 0; iz < 5; iz++) {
    const z = -2.64 + iz * 1.8
    box(0, 3.37, z, 9.96, 0.105, 1.72, 0x454d57, steel)
    for (const off of [-0.71, 0.71]) {
      box(0, 3.29, z + off, 9.92, 0.045, 0.184, ink)
      for (let x = -3.8; x < 4.3; x += 1.9)
        box(x, 3.264, z + off, 1.81, 0.014, 0.125, ice, glow)
    }
  }
  for (const x of [-3.8, -2.64, 2.64, 3.8]) {
    box(x, 3.1, -1.51, 0.11, 0.18, 3.82, ink, steel)
    box(x, 3.003, -1.51, 0.064, 0.015, 3.75, metal, steel)
    for (let j = 0; j < 5; j++)
      box(x, 3.225, -3.19 + j * 0.81, 0.055, 0.23, 0.064, metal, steel)
  }
  for (let i = 0; i < 11; i++) {
    const x = (i - 5) * 0.895
    box(x, 1.76, -3.431, 0.882, 3.34, 0.09, 0x363e4a, enamel)
    box(x, 0.46, -3.149, 0.881, 0.82, 0.535, 0x161b26)
    for (let j = 0; j < 6; j++) {
      const y = 0.145 + j * 0.13
      box(x, y, -2.87, 0.865, 0.121, 0.045, i === 5 ? ink : red, enamel)
      box(x, y + 0.04, -2.836, 0.775, 0.016, 0.04, 0x232733, steel)
      box(x, y + 0.05, -2.83, 0.776, 0.004, 0.034, metal, steel)
      box(x + 0.298, y - 0.012, -2.845, 0.145, 0.036, 0.012, 0x191e29)
      box(x + 0.305, y - 0.012, -2.837, 0.093, 0.023, 0.005, 0xbab9b1)
      box(
        x + 0.242,
        y - 0.012,
        -2.837,
        0.017,
        0.024,
        0.005,
        i < 5 ? 0xe2b251 : 0xa8d2f8,
      )
    }
    box(x, 0.888, -3.12, 0.892, 0.047, 0.605, 0x202734, steel)
    box(x, 0.918, -3.12, 0.89, 0.012, 0.608, 0xaeb7c4, steel)
    box(x, 0.056, -3.182, 0.867, 0.11, 0.405, rubber)
    // Overhead flight cases with a recessed opening, staggered catches
    // and a dark trim shadow under the lip of the roller door.
    box(
      x,
      2.67,
      -3.237,
      0.88,
      0.42,
      0.342,
      i < 1 || i > 9 ? 0x3b4455 : red,
      enamel,
    )
    box(x, 2.588, -3.063, 0.29, 0.077, 0.022, 0x701821)
    box(x, 2.594, -3.049, 0.247, 0.044, 0.02, ink)
    box(x, 2.61, -3.039, 0.23, 0.012, 0.024, metal, steel)
    for (const side of [-1, 1]) {
      box(x + side * 0.399, 2.65, -3.061, 0.034, 0.09, 0.015, 0x4b2e37, steel)
      box(x + side * 0.399, 2.66, -3.051, 0.019, 0.045, 0.012, 0x93979d, steel)
    }
    box(x, 2.51, -3.062, 0.83, 0.023, 0.014, 0x7a121d, steel)
    box(x, 2.955, -3.272, 0.88, 0.125, 0.245, ink, steel)
    for (let n = 0; n < 14; n++)
      box(x - 0.389 + n * 0.06, 2.955, -3.146, 0.022, 0.076, 0.012, 0x04070a)
  }
  box(0, 2.416, -3.18, 9.84, 0.085, 0.39, ink)
  box(0, 2.379, -3.002, 9.81, 0.016, 0.014, 0xffbd7c, glow)
  box(0, 2.369, -3.2, 9.8, 0.015, 0.176, ice, glow)
  box(0, 1.617, -3.351, 7.37, 1.44, 0.05, 0x101622)
  for (let i = -29; i <= 29; i++)
    box(i * 0.046, 1.626, -3.289, 0.019, 1.426, 0.03, 0x313844, steel)
  // Recessed team sign. The two outer stations are identified by car number.
  const board = surface(1536, 256)
  const b = board.c
  b.fillStyle = '#121723'
  b.fillRect(0, 0, 1536, 256)
  b.fillStyle = team?.css ?? '#df1e30'
  for (let j = 0; j < 3; j++) {
    b.beginPath()
    b.moveTo(78 + j * 66, 42)
    b.lineTo(121 + j * 66, 42)
    b.lineTo(61 + j * 66, 205)
    b.lineTo(18 + j * 66, 205)
    b.fill()
  }
  b.font = '226px barlow'
  b.fillStyle = '#fff'
  b.fillText(team?.name ?? 'VELOCE', 292, 201, 804)
  b.font = '64px tall'
  b.fillStyle = '#93a4bf'
  b.fillText('RACING', 1130, 119)
  b.fillText('DIVISION', 1130, 194)
  const sign = new T.MeshBasicMaterial({ map: board.map })
  box(0, 2.092, -3.251, 2.58, 0.462, 0.055, ink, steel)
  plane(0, 2.092, -3.219, 2.53, 0.421, sign)
  box(0, 1.858, -3.243, 2.584, 0.012, 0.042, 0xe61f30, glow)
  // Soft spill local to the practicals. These stay behind the car and
  // contribute to the reflection probe without adding per-pixel lights.
  const feather = surface(1, 128)
  const spread = feather.c.createLinearGradient(0, 0, 0, 128)
  for (const [s, a] of [
    [0, 0],
    [0.3, 0.035],
    [0.46, 0.13],
    [0.5, 0.32],
    [0.54, 0.13],
    [0.7, 0.035],
    [1, 0],
  ])
    spread.addColorStop(s, 'rgba(255,255,255,' + a + ')')
  feather.c.fillStyle = spread
  feather.c.fillRect(0, 0, 1, 128)
  const wash = new T.MeshBasicMaterial({
    map: feather.map,
    blending: T.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  })
  const edge = wash.clone()
  edge.color.set(0xff122a)
  plane(0, 2.378, -2.991, 9.848, 0.59, wash)
  // Two light baffles between the half-height screens and the cases.
  // The inset utility rail prevents the background becoming one large
  // luminous grid when the rack falls out of focus.
  for (const s of [-1, 1]) {
    for (let j = 0; j < 2; j++) {
      const x = (1.997 + j * 0.985) * s
      box(x, 2.277, -3.146, 0.939, 0.105, 0.072, ink, steel)
      box(x, 2.27, -3.107, 0.859, 0.051, 0.023, 0x303a49)
      for (let i = 0; i < 6; i++)
        box(
          x - 0.363 + i * 0.055,
          2.27,
          -3.092,
          0.034,
          0.019,
          0.01,
          i === j + 1 ? 0x82e4ba : 0x495669,
          i === j + 1 ? glow : matte,
        )
      box(x + 0.282, 2.27, -3.092, 0.219, 0.026, 0.009, 0x111720)
    }
  }
  const panels = []
  function screen(x, y, w, id) {
    const h = w * 0.5625
    box(x, y, -3.156, w + 0.045, h + 0.052, 0.054, 0x090d13)
    box(x, y - h / 2 - 0.018, -3.121, w + 0.043, 0.028, 0.02, 0x373f47, steel)
    box(
      x + w * 0.435,
      y - h / 2 - 0.018,
      -3.105,
      0.021,
      0.006,
      0.01,
      0x8dffd1,
      glow,
    )
    const face = plane(x, y, -3.126, w, h, glass)
    const uv = face.geometry.attributes.uv
    for (let j = 0; j < 4; j++)
      uv.setXY(
        j,
        ((id % 4) + 0.006 + uv.getX(j) * 0.988) / 4,
        (1 - Math.floor(id / 4) + 0.008 + uv.getY(j) * 0.984) / 2,
      )
    if (id === 0 || id === 5) {
      const cursor = plane(x, y + 0.006, -3.123, 0.0025, h * 0.74, glow)
      panels.push({ x, w, cursor })
    }
  }
  screen(-0.638, 1.434, 1.187, 0)
  screen(0.638, 1.434, 1.187, 2)
  for (const s of [-1, 1]) {
    box(s * 1.38, 1.643, -3.217, 0.103, 1.46, 0.21, red, enamel)
    box(s * 1.38, 1.643, -3.109, 0.023, 1.419, 0.012, 0xff3241, glow)
    plane(s * 1.38, 1.643, -3.095, 1.414, 0.28, edge).rotation.z = pi / 2
    for (let j = 0; j < 2; j++) {
      const x = (1.997 + j * 0.985) * s
      screen(x, 1.937, 0.917, s === 1 ? 6 + j : 4 + j)
      screen(x, 1.348, 0.917, s === 1 ? 3 - j : 1 - j)
      box(x, 1.62, -3.288, 0.055, 1.312, 0.085, metal, steel)
      for (let n = 0; n < 3; n++)
        pipe(
          [
            [x + n * 0.034, 1.37, -3.238],
            [x + n * 0.039, 1.019, -3.186],
            [x + 0.08 + n * 0.042, 0.968, -3.055],
            [x + 0.16, 0.916, -3.067],
          ],
          0.005,
          n === 2 ? red : rubber,
        )
    }
    box(s * 3.54, 1.61, -3.256, 0.068, 1.4, 0.195, 0x4d5868, steel)
    box(s * 3.54, 1.61, -3.153, 0.02, 1.39, 0.018, ice, glow)
    // Radio cradle, rack instruments and cooling fans on the benches.
    for (let i = 0; i < 4; i++) {
      const x = s * (1.54 + i * 0.084)
      box(x, 0.972, -3.022, 0.077, 0.087, 0.128, ink)
      box(x, 1.035, -3.023, 0.067, 0.136, 0.068, 0x242a37)
      rod([x, 1.08, -3.028], [x, 1.193, -3.028], 0.005, rubber, matte)
      box(x, 1.056, -2.988, 0.042, 0.025, 0.005, 0x63bce6, glow)
      box(x, 0.976, -2.956, 0.016, 0.006, 0.004, 0x90fa7a, glow)
    }
    for (let i = 0; i < 3; i++) {
      const y = 0.972 + i * 0.077
      box(s * 2.83, y, -3.047, 0.506, 0.069, 0.245, ink, steel)
      for (let k = 0; k < 8; k++)
        box(
          s * (2.645 + 0.031 * k),
          y,
          -2.919,
          0.018,
          0.029,
          0.013,
          k < 3 ? 0x469359 : 0x242832,
          k < 3 ? glow : matte,
        )
    }
  }

  // Twin hose booms. Keep the lines outside the envelope of the front
  // and rear wings. Their curves break up the rigid grid of back panels.
  for (const s of [-1, 1]) {
    const x = s * 3.62
    for (const z of [-1.83, -0.48, 0.01]) {
      rod([x, 2.94, z], [x, 3.12, z], 0.071, metal)
      rod([x, 2.9, z], [x, 2.96, z], 0.086, red, enamel)
    }
    pipe(
      [
        [x, 2.91, -1.83],
        [x + s * 0.03, 2.46, -1.64],
        [x + s * 0.14, 2.29, -0.97],
        [x, 2.53, -0.64],
        [x, 2.91, -0.48],
      ],
      0.018,
      0x080b10,
    )
    pipe(
      [
        [x, 2.91, -0.48],
        [x - s * 0.36, 2.5, -1.11],
        [x - s * 0.4, 1.43, -1.33],
        [x - s * 0.31, 1.17, -1.188],
      ],
      0.017,
      ink,
    )
    rod(
      [x - s * 0.31, 1.17, -1.188],
      [x - s * 0.31, 1.014, -1.188],
      0.027,
      metal,
    )
    rod(
      [x - s * 0.31, 1.109, -1.188],
      [x - s * 0.31, 1.074, -1.188],
      0.029,
      warm,
    )
    box(x - s * 0.23, 0.567, -1.134, 0.631, 0.632, 0.614, ink, steel)
    box(x - s * 0.31, 0.99, -1.188, 0.092, 0.139, 0.08, 0x2a3036, steel)
    rod(
      [x - s * 0.31, 0.997, -1.312],
      [x - s * 0.31, 0.997, -1.049],
      0.044,
      metal,
    )
    rod(
      [x - s * 0.31, 0.997, -1.056],
      [x - s * 0.31, 0.997, -1.003],
      0.031,
      red,
    )
    for (let j = 0; j < 3; j++) {
      const y = 0.35 + j * 0.198
      box(x - s * 0.23, y, -1.13, 0.62, 0.187, 0.64, red, enamel)
      box(x - s * 0.23, y + 0.065, -0.805, 0.56, 0.047, 0.027, ink)
      box(x - s * 0.23, y + 0.078, -0.785, 0.535, 0.012, 0.022, metal, steel)
      box(s * 3.562, y - 0.012, -0.805, 0.152, 0.047, 0.011, ink)
      box(s * 3.553, y - 0.012, -0.798, 0.093, 0.023, 0.006, 0xe0d3bb)
      box(
        s * 3.618,
        y - 0.012,
        -0.798,
        0.021,
        0.032,
        0.006,
        j ? 0xaccbe4 : 0xf0b156,
      )
    }
    box(x - s * 0.23, 0.887, -1.13, 0.651, 0.086, 0.68, ink, steel)
    for (const ax of [-0.24, 0.24])
      for (const az of [-0.24, 0.24]) {
        const u = x - s * 0.23 + ax,
          v = -1.13 + az
        box(u, 0.251, v, 0.13, 0.027, 0.15, ink)
        rod([u, 0.187, v], [u, 0.245, v], 0.044, metal)
        for (const side of [-1, 1]) {
          box(u, 0.145, v + side * 0.05, 0.068, 0.127, 0.012, metal, steel)
          rod(
            [u, 0.102, v + side * 0.037],
            [u, 0.102, v + side * 0.043],
            0.059,
            ink,
          )
          rod(
            [u, 0.102, v + side * 0.051],
            [u, 0.102, v + side * 0.061],
            0.022,
            metal,
          )
        }
        rod([u, 0.102, v - 0.04], [u, 0.102, v + 0.04], 0.1, rubber, matte)
      }
    // Tool rest and edge protection on the mobile cabinets.
    box(s * 3.309, 0.934, -1.185, 0.233, 0.023, 0.324, rubber)
    box(s * 3.309, 0.956, -1.185, 0.134, 0.037, 0.152, 0x5d6473, steel)
    for (const side of [-1, 1]) {
      box(
        s * 3.39 + side * 0.316,
        0.568,
        -0.814,
        0.026,
        0.64,
        0.038,
        0x282f3e,
        steel,
      )
      box(
        s * 3.39 + side * 0.316,
        0.617,
        -0.792,
        0.006,
        0.485,
        0.008,
        0x969dae,
        steel,
      )
    }
    // Stencilled station panels at the ends of the electronics wall.
    const station = surface(384, 512),
      ctx = station.c
    ctx.fillStyle = team?.css ?? '#a60d1b'
    ctx.fillRect(0, 0, 384, 512)
    ctx.fillStyle = '#fff'
    ctx.textAlign = 'center'
    ctx.font = '300px barlow'
    ctx.fillText((team?.numbers ?? [27, 92])[+(s > 0)], 192, 277, 322)
    ctx.fillRect(41, 318, 302, 5)
    ctx.font = '58px barlow'
    ctx.fillText(team?.code ?? 'VELOCE', 192, 402)
    ctx.font = '34px tall'
    ctx.fillStyle = '#ffd795'
    ctx.fillText(team ? 'RACE OPERATIONS' : 'RACING   /   VECTOR', 192, 459)
    plane(
      4.173 * s,
      1.675,
      -3.166,
      0.955,
      1.273,
      new T.MeshBasicMaterial({ map: station.map }),
    )
  }

  // A rolling tyre frame on the return wall. Tread faces the garage;
  // the exposed end tyre shows a painted compound ring and centre bore.
  for (const side of [-1, 1]) {
    const z = -1.54 + side * 1.103
    for (const x of [3.86, 4.72])
      box(x, 1.112, z, 0.05, 1.96, 0.055, metal, steel)
    for (const y of [0.18, 1.046, 2.077])
      box(4.294, y, z, 0.93, 0.065, 0.056, 0xb6bec5, steel)
    for (const y of [0.342, 0.97, 1.81])
      box(4.293, y, z, 0.852, 0.026, 0.041, red, enamel)
  }
  // Two rows of slicks sit on the two bearing rails. Match the front
  // mould to the car and ease the shoulders so adjacent tyres read separately.
  const axle = new T.Quaternion().setFromAxisAngle(vec(1, 0, 0), pi * 0.5)
  for (let row = 0; row < 2; row++) {
    const y = 0.604 + row * 0.86
    const tint = row ? 0xeab733 : 0xe02b44
    for (const s of [-1, 1]) {
      const x = 4.29 + s * 0.319
      rod([x, y - 0.218, -2.64], [x, y - 0.218, -0.436], 0.03, metal)
    }
    for (let j = 0; j < 6; j++) {
      const z = -2.446 + j * 0.362
      put(
        slick,
        matte,
        j % 2 ? 0x1a1b20 : 0x1e2027,
        vec(4.29, y, z),
        vec(1, 1, 1),
        axle,
      )
      // Warming blanket retention bands and quick releases.
      if (j === 0 || j === 4) {
        for (const offset of [-0.077, 0.077])
          put(
            band,
            matte,
            0x2d3540,
            vec(4.29, y, z + offset),
            vec(1, 1, 1),
            axle,
          )
        box(3.919, y, z, 0.035, 0.061, 0.219, ink)
        box(3.898, y + 0.014, z, 0.009, 0.023, 0.146, tint)
        for (const offset of [-0.077, 0.077])
          box(3.9, y - 0.01, z + offset, 0.014, 0.029, 0.048, metal, steel)
      } else {
        box(3.928, y, z, 0.011, 0.044, 0.098, 0xbaba9f)
        box(3.921, y, z - 0.024, 0.005, 0.044, 0.037, tint)
      }
    }
    const z = -0.636
    const front = (offset, r, depth, color, finish = steel) =>
      rod(
        [4.29, y, z + offset - depth],
        [4.29, y, z + offset],
        r,
        color,
        finish,
      )
    front(0.157, 0.242, 0.021, 0x141720, matte)
    front(0.164, 0.226, 0.009, 0x871327, enamel)
    front(0.17, 0.119, 0.009, 0x242933)
    front(0.175, 0.061, 0.009, metal)
    front(0.181, 0.052, 0.012, 0xe7ba52)
    front(0.184, 0.036, 0.009, rubber)
    for (let k = 0; k < 12; k++) {
      const a = ((k + 0.5) * pi) / 6
      box(
        4.29 + 0.087 * Math.cos(a),
        y + 0.087 * Math.sin(a),
        z + 0.171,
        0.064,
        0.007,
        0.006,
        0x525865,
        steel,
        a,
      )
    }
    // Same printed film as the wheel held during the inspection scene.
    if (factory)
      plane(
        4.29,
        y,
        z + 0.173,
        0.744,
        0.744,
        factory.tyre(team?.id ?? 0, row),
      ).rotation.z = row ? 0.47 : -0.81
    else put(ring, enamel, tint, vec(4.29, y, z + 0.174), vec(1, 1, 1))
    put(ring, steel, metal, vec(4.29, y, z + 0.172), vec(0.756, 0.756, 0.756))
    for (const x of [3.86, 4.72]) {
      box(x, y - 0.263, -0.404, 0.05, 0.104, 0.018, metal, steel)
      for (const dy of [-0.03, 0.03])
        rod(
          [x, y - 0.263 + dy, -0.403],
          [x, y - 0.263 + dy, -0.387],
          0.011,
          0xb7c2d2,
        )
    }
  }
  for (const x of [3.86, 4.72]) {
    box(x, 1.046, -0.401, 0.071, 0.085, 0.014, ink)
    box(x, 2.077, -1.54, 0.049, 0.065, 2.208, metal, steel)
    for (const z of [-2.643, -0.437]) {
      box(x, 0.135, z, 0.081, 0.127, 0.076, 0x414a56, steel)
      box(x, 0.159, z, 0.085, 0.038, 0.079, 0x262933)
      rod([x, 0.064, z - 0.034], [x, 0.064, z + 0.034], 0.065, rubber, matte)
      rod([x, 0.064, z + 0.034], [x, 0.064, z + 0.039], 0.039, metal)
      rod([x, 0.064, z + 0.039], [x, 0.064, z + 0.042], 0.019, ink)
    }
  }
  for (const s of [-1, 1]) {
    const x = 4.29 + s * 0.306
    rod([x, 1.999, -0.436], [x, 1.999, -0.34], 0.017, metal)
    box(x, 2.135, -0.436, 0.042, 0.089, 0.034, 0x323843, steel)
  }
  rod([3.984, 1.999, -0.34], [4.596, 1.999, -0.34], 0.018, metal)
  rod([4.061, 1.999, -0.34], [4.519, 1.999, -0.34], 0.021, ink, matte)
  const bay = surface(768, 96)
  bay.c.fillStyle = '#20232c'
  bay.c.fillRect(0, 0, 768, 96)
  bay.c.fillStyle = '#be1d33'
  bay.c.fillRect(0, 0, 225, 96)
  bay.c.fillStyle = 'white'
  bay.c.font = '62px barlow'
  bay.c.fillText(team?.numbers[0] ?? '27', 25, 71)
  bay.c.fillText(team?.numbers[1] ?? '92', 126, 71)
  bay.c.font = '52px tall'
  bay.c.fillText('TYRE  SERVICE', 303, 68)
  box(4.29, 2.178, -0.433, 0.854, 0.128, 0.034, ink)
  plane(
    4.29,
    2.178,
    -0.412,
    0.825,
    0.103,
    new T.MeshBasicMaterial({ map: bay.map }),
  )
  for (let i = 0; i < 6; i++) {
    const z = 0.133 + i * 0.907
    box(
      4.78,
      1.57,
      z,
      0.115,
      3.115,
      0.895,
      i % 3 === 1 ? 0x9f1221 : 0x242b38,
      enamel,
    )
    box(4.711, 1.295, z, 0.03, 0.018, 0.877, 0xca9b36, steel)
    box(4.71, 2.51, z, 0.035, 0.037, 0.888, ice, glow)
    if (!i) continue
    box(4.699, 2.556, z, 0.055, 0.043, 0.893, ink, steel)
    box(4.696, 1.932, z, 0.083, 0.912, 0.808, ink, steel)
    box(
      4.652,
      1.932,
      z,
      0.017,
      0.87,
      0.761,
      i % 2 ? 0x333745 : 0x242937,
      enamel,
    )
    box(4.634, 1.56, z, 0.032, 0.037, 0.37, metal, steel)
    box(4.636, 2.205, z - 0.193, 0.029, 0.086, 0.224, 0xc1c0ae)
    box(4.619, 2.205, z - 0.269, 0.007, 0.086, 0.054, red)
    box(4.642, 2.294, z, 0.03, 0.008, 0.73, 0x5f6672, steel)
    for (let k = 0; k < 6; k++)
      box(4.644, 1.906 + k * 0.023, z, 0.032, 0.009, 0.582, rubber)
    box(4.679, 0.085, z, 0.088, 0.166, 0.895, rubber)
    box(4.708, 0.931, z, 0.037, 0.039, 0.856, ink, steel)
    box(4.704, 0.909, z, 0.044, 0.012, 0.837, metal, steel)
    box(4.678, 1.259, z + 0.338, 0.082, 0.291, 0.059, metal, steel)
    box(4.706, 1.46, z + 0.343, 0.05, 0.46, 0.037, 0x6c747b, steel)
    for (let j = 0; j < 6; j++)
      box(4.715, 0.232 + j * 0.05, z, 0.024, 0.02, 0.726, ink)
  }
  // Engraved tyre dividers, pressure gauges and a hose reel hang on
  // the side wall visible over the engineer's shoulder.
  for (const y of [0.184, 1.046, 2.067]) {
    box(3.854, y, -1.551, 0.053, 0.046, 2.21, 0x728294, steel)
    box(3.825, y - 0.025, -1.551, 0.009, 0.012, 2.18, y > 2 ? ice : red, glow)
    for (let j = 0; j < 6; j++)
      box(3.826, y, -2.445 + j * 0.362, 0.01, 0.028, 0.098, 0xd9d6be)
  }
  box(4.663, 1.45, 0.445, 0.11, 1.58, 1.023, ink, steel)
  for (const x of [4.6, 4.426]) {
    rod([x, 1.57, 0.49], [x - 0.022, 1.57, 0.49], 0.31, red, enamel)
  }
  rod([4.43, 1.57, 0.49], [4.584, 1.57, 0.49], 0.285, rubber, matte)
  rod([4.401, 1.57, 0.49], [4.38, 1.57, 0.49], 0.246, 0x222936)
  rod([4.38, 1.57, 0.49], [4.349, 1.57, 0.49], 0.091, metal)
  for (let j = 0; j < 8; j++) {
    const a = j * pi * 0.25
    rod(
      [4.38, 1.57, 0.49],
      [4.38, 1.57 + 0.29 * Math.cos(a), 0.49 + 0.29 * Math.sin(a)],
      0.013,
      red,
      enamel,
    )
  }
  pipe(
    [
      [4.52, 1.52, 0.74],
      [4.48, 1.1, 0.78],
      [4.41, 0.38, 0.75],
      [4.37, 0.27, 0.4],
      [4.5, 0.45, 0.17],
      [4.54, 1.09, 0.17],
    ],
    0.025,
    0xe22c21,
  )
  // A parked hose terminates at a brass quick-release on a wall clip.
  for (const [y, r, colour] of [
    [1.121, 0.038, metal],
    [1.191, 0.044, 0xbb8741],
    [1.236, 0.026, metal],
  ]) {
    rod([4.54, y - 0.043, 0.17], [4.54, y + 0.043, 0.17], r, colour)
  }
  box(4.592, 1.194, 0.17, 0.115, 0.072, 0.137, ink)
  box(4.514, 1.194, 0.17, 0.041, 0.047, 0.134, metal, steel)
  for (let i = 0; i < 2; i++) {
    const z = 0.236 + 0.474 * i
    rod([4.44, 2.039, z], [4.609, 2.039, z], 0.134, 0x7e848a)
    rod([4.432, 2.039, z], [4.441, 2.039, z], 0.116, 0xdce9f1)
    for (let j = 0; j < 12; j++) {
      const a = 0.8 + j * 0.43
      rod(
        [4.425, 2.039 - 0.09 * Math.cos(a), z + 0.09 * Math.sin(a)],
        [4.425, 2.039 - 0.111 * Math.cos(a), z + 0.111 * Math.sin(a)],
        0.004,
        ink,
      )
    }
    rod([4.426, 2.039, z], [4.426, 2.11, z + (i ? 0.049 : -0.038)], 0.007, red)
    rod([4.415, 2.039, z], [4.426, 2.039, z], 0.021, ink)
    rod([4.457, 1.92, z], [4.457, 1.75, z], 0.022, metal)
  }
  for (const z of [-0.042, 0.935]) {
    box(4.591, 1.449, z, 0.026, 1.54, 0.019, ice, glow)
  }
  // A partly raised roller door frames the pit apron on camera left.
  for (const z of [-3.28, 3.58]) {
    box(-4.83, 1.695, z, 0.32, 3.4, 0.32, 0x282e35, steel)
    box(-4.655, 1.563, z, 0.03, 3.126, 0.182, red, enamel)
    box(-4.634, 1.71, z, 0.02, 2.602, 0.03, ice, glow)
  }
  for (let j = 0; j < 8; j++)
    box(-4.89, 3.51 - j * 0.073, 0.04, 0.125, 0.069, 6.61, 0x929dac, steel)
  box(-4.863, 0.002, 0, 0.23, 0.008, 6.32, 0x424a51, steel)
  for (let i = 0; i < 80; i++)
    box(-4.863, 0.007, -3.075 + i * 0.078, 0.165, 0.002, 0.021, ink)
  // The service lane and timing wall are shallow layers of geometry.
  // The stand beyond them is a single procedural crowd card.
  const surfaceNoise = surface(512, 512)
  const ctx = surfaceNoise.c
  ctx.fillStyle = '#858994'
  ctx.fillRect(0, 0, 512, 512)
  for (let n = 0; n < 45000; n++) {
    ctx.fillStyle = n % 2 ? '#33364039' : '#c0dafa29'
    ctx.fillRect(
      (0.7135 * n) % 512,
      ((2578 * Math.cos(n)) % 512) + 256,
      1.5,
      1.5,
    )
  }
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = '#181a1e0b'
      ctx.fillRect(107 + j * 212 + i * 2.37, 0, 7, 512)
    }
  }
  // Hairline expansion joints and brushed repair seams in the concrete.
  ctx.fillStyle = '#22283463'
  ctx.fillRect(0, 0, 512, 2.4)
  ctx.fillRect(0, 0, 2.4, 512)
  ctx.fillStyle = '#bac2d36f'
  ctx.fillRect(0, 3, 512, 1.5)
  ctx.fillRect(3, 0, 1.7, 512)
  surfaceNoise.map.wrapS = surfaceNoise.map.wrapT = T.RepeatWrapping
  surfaceNoise.map.repeat.set(3.8, 8)
  const apron = new T.MeshStandardMaterial({
    map: surfaceNoise.map,
    roughness: 0.82,
  })
  plane(-13.5, -0.009, 0, 17, 39, apron, 0, -pi * 0.5)
  for (const [x, w, color] of [
    [-5.45, 0.13, 0xf4b531],
    [-7.1, 0.19, 0xece2cc],
    [-11.13, 0.13, 0xededed],
  ])
    box(x, 0.002, 0, w, 0.006, 39, color)
  box(-23, 6.026, 0, 4.46, 0.296, 44, 0x404754, daylight)
  const crowd = surface(2048, 288),
    c = crowd.c
  c.fillStyle = '#343944'
  c.fillRect(0, 0, 2048, 288)
  const people = [
    '#9f5151',
    '#b2745e',
    '#a0a6bf',
    '#7a5369',
    '#ae9f87',
    '#956660',
    '#475576',
  ]
  for (let row = 0; row < 18; row++) {
    for (let j = 0; j < 137; j++) {
      let n = row * 137 + j,
        x = j * 15 + (row % 2) * 7,
        y = 4 + row * 16 + Math.sin(n * 3.88) * 3
      c.fillStyle =
        people[Math.abs(Math.floor(1904 * Math.sin(n * 56.74))) % people.length]
      c.fillRect(x, y, 13, 15)
      c.fillStyle = n % 3 ? '#b89783' : '#4e4347'
      c.fillRect(x + 3, y - 7, 7, 8)
    }
  }
  // Reuse the game's spectator atlas when available. The local fallback
  // above also works while the packed PNG is decoding.
  if (typeof DATA !== 'undefined' && DATA.grandstand) {
    const fans = new Image()
    fans.onload = () => {
      c.fillStyle = '#333946'
      c.fillRect(0, 0, 2048, 288)
      for (let row = 0; row < 8; row++)
        for (let k = 0; k < 6; k++) {
          const x = k * 380 - (row % 3) * 51,
            y = -21 + row * 36
          c.drawImage(fans, 0, 342 * ((row + k) % 3), 1536, 322, x, y, 393, 80)
        }
      crowd.map.needsUpdate = true
    }
    fans.src = DATA.grandstand
  }
  const spectators = new T.MeshBasicMaterial({ map: crowd.map })
  for (let j = -1; j <= 1; j++)
    plane(-22.6, 3.3, j * 16, 16, 4.94, spectators, pi / 2)
  for (let j = -5; j <= 5; j++)
    box(-22.444, 2.84, j * 4.1, 0.17, 5.8, 0.206, 0x40434d, daylight)
  // The concrete pit wall supports the timing booths. Leave room for pit
  // boards between them. Reuse the monitor atlas on the consoles.
  const backs = new T.PlaneGeometry(0.668, 0.375)
  const dashboard = new T.MeshBasicMaterial({ map: electronics.map })
  const print = surface(1536, 168)
  const paint = print.c
  paint.fillStyle = '#202634'
  paint.fillRect(0, 0, 1536, 168)
  for (let i = 0; i < 3; i++) {
    paint.fillStyle = ['#233b51', '#bb1e31', '#18202e'][i]
    paint.fillRect(i * 512, 0, 512, 168)
    paint.fillStyle = '#e0eaf0'
    paint.font = '95px barlow'
    paint.fillText(['AZUR', 'APEX GP', 'VECTOR'][i], i * 512 + 126, 116, 333)
    for (let j = 0; j < 3; j++) {
      const x = 24 + j * 26 + i * 512
      paint.fillStyle = i === 1 ? '#ffddad' : i === 0 ? '#73e1dc' : '#ffa95e'
      paint.beginPath()
      paint.moveTo(x, 117)
      paint.lineTo(x + 20, 117)
      paint.lineTo(x + 48, 48)
      paint.lineTo(x + 28, 48)
      paint.fill()
    }
  }
  const sideboards = new T.MeshBasicMaterial({ map: print.map })
  const facing = new T.Quaternion().setFromAxisAngle(up, pi / 2)
  function tile(map, geometry, i, n, m = 1) {
    const g = geometry.clone(),
      uv = g.attributes.uv
    for (let j = 0; j < 4; j++)
      uv.setXY(
        j,
        ((i % n) + 0.009 + uv.getX(j) * 0.982) / n,
        (m - 1 - Math.floor(i / n) + 0.009 + uv.getY(j) * 0.982) / m,
      )
    return (x, y, z) =>
      put(g, map, 0xffffff, vec(x, y, z), vec(1, 1, 1), facing)
  }
  const logos = [0, 1, 2].map((i) =>
    tile(sideboards, new T.PlaneGeometry(1.61, 0.46), i, 3),
  )
  const panelsForBox = [1, 2, 5].map((i) => tile(dashboard, backs, i, 4, 2))
  box(-13.6, 0.548, 0, 0.65, 1.096, 40, 0x9aa3a9)
  box(-13.256, 1.076, 0, 0.1, 0.087, 40, 0x383d49, steel)
  box(-13.23, 1.128, 0, 0.17, 0.04, 40, 0xb0b8be, steel)
  box(-13.22, 0.14, 0, 0.146, 0.271, 40, 0x444e5a)
  box(-13.143, 0.223, 0, 0.016, 0.034, 40, 0xb29247)
  for (let j = -11; j <= 11; j++) {
    const z = 1.8 * j + 0.39
    logos[(j + 13) % 3](-13.249, 0.692, z)
    box(-13.263, 0.692, z, 0.021, 0.492, 1.65, ink)
    box(-13.268, 0.648, z + 0.88, 0.027, 0.857, 0.025, 0x393e48)
  }
  for (let j = -3; j <= 3; j++) {
    const z = 5.4 * j - 1.46
    // Separate cantilevered canopies keep the consoles in shade.
    box(-13.89, 2.622, z, 1.25, 0.106, 4.8, 0x2d3542, steel)
    box(-13.244, 2.588, z, 0.073, 0.165, 4.88, ink)
    box(-13.208, 2.623, z, 0.024, 0.039, 4.77, j % 2 ? 0x17b0ae : red, enamel)
    box(-13.292, 2.492, z, 0.056, 0.019, 4.38, ice, glow)
    box(-13.624, 1.434, z, 0.44, 0.58, 4.63, 0x252b38, steel)
    box(-13.345, 1.152, z, 0.745, 0.044, 4.776, ink, steel)
    box(-12.982, 1.142, z, 0.047, 0.038, 4.738, 0x667484, steel)
    for (const end of [-1, 1]) {
      const at = z + end * 2.279
      box(-13.55, 1.855, at, 0.084, 1.46, 0.083, metal, steel)
      rod([-13.54, 1.876, at], [-13.284, 2.57, at], 0.033, metal)
      rod([-13.54, 1.876, at], [-14.4, 2.587, at], 0.033, metal)
      box(-13.445, 1.455, at, 0.45, 0.623, 0.096, ink)
      box(-13.206, 1.455, at, 0.034, 0.611, 0.022, 0x697783, steel)
      for (let y = 0; y < 3; y++)
        box(
          -13.194,
          1.48 + 0.065 * y,
          at,
          0.034,
          0.03,
          0.06,
          y === 2 ? 0xcaff88 : 0x667467,
          y === 2 ? glow : matte,
        )
    }
    for (let i = 0; i < 5; i++) {
      const at = z + (i - 2) * 0.783
      box(-13.366, 1.446, at, 0.136, 0.428, 0.72, rubber)
      panelsForBox[(i + j + 3) % 3](-13.294, 1.446, at)
      box(-13.288, 1.254, at + 0.289, 0.01, 0.013, 0.04, 0x64f5d9, glow)
      box(-13.174, 1.182, at, 0.196, 0.025, 0.423, 0x232936)
      box(-13.466, 1.798, at, 0.059, 0.2, 0.137, ink)
    }
    box(-13.47, 1.963, z, 0.102, 0.169, 4.19, ink, steel)
    box(-13.416, 1.965, z, 0.012, 0.083, 4.02, 0x1f2a38)
    for (let i = -5; i <= 5; i++)
      box(
        -13.4,
        1.965,
        z + i * 0.342,
        0.016,
        0.053,
        0.235,
        i === -2 || i === 3 ? 0xe65c27 : 0x38515f,
        i === -2 || i === 3 ? glow : matte,
      )
    rod([-13.71, 2.67, z - 1.81], [-13.71, 3.301, z - 1.81], 0.016, ink)
    rod([-13.71, 2.67, z - 1.63], [-13.71, 3.05, z - 1.63], 0.011, ink)
  }
  // The apron is a service road. Add the box edges and push-back marks
  // on the same grid as the neighbouring bays, plus the fast lane.
  for (let j = -2; j <= 2; j++) {
    const z = 6.41 * j - 0.48
    for (const end of [-1, 1]) {
      box(-8.219, 0.002, z + end * 2.72, 2.23, 0.003, 0.078, 0xe3e5dd)
      box(-9.334, 0.002, z + end * 2.374, 0.079, 0.003, 0.75, 0xe3e5dd)
      box(-8.197, 0.002, z + end * 2.401, 1.87, 0.003, 0.064, 0x9c843a)
      box(-9.891, 0.002, z + end * 1.58, 0.087, 0.003, 1.91, 0xe8e7db)
    }
    box(-8.951, 0.002, z, 0.86, 0.003, 0.084, 0xe5e2dc)
    box(-9.364, 0.002, z, 0.069, 0.003, 0.72, 0xe5e2dc)
  }
  box(-12.481, 0.002, 0, 0.56, 0.005, 39, 0x186367)
  box(-12.137, 0.002, 0, 0.068, 0.006, 39, 0xe3e6de)
  box(-12.834, 0.002, 0, 0.065, 0.006, 39, 0xf3ebdf)
  // Roof trusses and fascia extend beyond the view through the shutter.
  for (let j = -5; j <= 5; j++) {
    const z = j * 4.1
    rod([-22.423, 3.17, z], [-20.849, 5.89, z], 0.072, 0x7190ab, daylight)
    rod([-22.423, 5.747, z], [-20.851, 5.89, z], 0.047, 0x8a9bad, daylight)
    box(-20.76, 6.022, z, 0.18, 0.324, 4.1, 0x9ea5af, daylight)
    box(-20.7, 5.819, z, 0.11, 0.063, 3.716, ice, glow)
    box(-22.289, 2.99, z, 0.233, 0.177, 4.1, 0x263348, daylight)
    box(-22.389, 3.15, z, 0.022, 0.021, 4.1, 0x929495, daylight)
  }
  const horizon = surface(1024, 256)
  const clouds = horizon.c
  const gradient = clouds.createLinearGradient(0, 0, 0, 256)
  gradient.addColorStop(0, '#6b91c5')
  gradient.addColorStop(0.63, '#c2c5c9')
  gradient.addColorStop(0.88, '#eae1ce')
  gradient.addColorStop(1, '#ffedd8')
  clouds.fillStyle = gradient
  clouds.fillRect(0, 0, 1024, 256)
  // Silhouettes well clear of the team signage, behind the grandstand.
  clouds.fillStyle = '#7686a0'
  for (let i = 0; i < 82; i++)
    clouds.fillRect(i * 13, 203 + Math.sin(i * 47.85) * 11, 14, 70)
  sky.map = horizon.map
  plane(-27.5, 10, 0, 58, 14, sky, pi / 2)
  // Tile the same rain sheet twice vertically to avoid a visible reset
  // when the leading section drops below the threshold.
  const drops = []
  for (let i = 0; i < 650; i++) {
    const x = -5.13 - ((i * 0.8643) % 5.28),
      y = (i * 0.531) % 4,
      z = -6 + ((i * 4.362) % 12)
    for (const shift of [0, 4])
      drops.push(x, y + shift, z, x + 0.017, y + shift - 0.19, z + 0.016)
  }
  const rainGeo = new T.BufferGeometry()
  rainGeo.setAttribute('position', new T.Float32BufferAttribute(drops, 3))
  const rain = new T.LineSegments(
    rainGeo,
    new T.LineBasicMaterial({
      color: 0xe2edff,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    }),
  )
  group.add(rain)

  // One instanced draw for each combination of geometry and finish.
  for (const [g, materials] of batches)
    for (const [material, parts] of materials) {
      const batch = new T.InstancedMesh(g, material, parts.length)
      for (let i = 0; i < parts.length; i++) {
        batch.setMatrixAt(i, parts[i][0])
        batch.setColorAt(i, parts[i][1])
      }
      group.add(batch)
    }
  let previous = ''
  return {
    update({ chapter = 0, t = 0, phase = 'scene', weather = 0 }) {
      const index = Math.max(0, Math.min(events.length - 1, chapter | 0))
      const key = index + phase + weather
      if (previous !== key) {
        previous = key
        const wet = weather === 2,
          evening = weather === 1 || phase === 'ending'
        electronics.redraw(index, phase, weather)
        sky.color
          .set(evening ? 0xffc286 : wet ? 0x98aeca : 0xc2e1ff)
          .multiplyScalar(wet ? 1.29 : 2.17)
        for (const m of [daylight, spectators, sideboards, dashboard])
          m.color.set(evening ? 0xffc190 : wet ? 0xa8b7d0 : 0xf6f6ff)
        glass.color.setScalar(
          phase === 'ending'
            ? 0.32
            : phase === 'debrief'
              ? 0.63
              : wet
                ? 1.12
                : 0.93,
        )
        glow.color
          .set(evening ? 0xffd09c : wet ? 0x98c1ff : 0xe0eeff)
          .multiplyScalar(wet ? 2.9 : 2.3)
        wash.color.set(evening ? 0xffc27f : wet ? 0x7eb5ff : 0xa9cbff)
        rain.visible = wet
        apron.roughness = wet ? 0.246 : 0.82
        apron.color.set(wet ? 0x9aaabf : 0xebe6dc)
      }
      if (rain.visible) rain.position.y = -((t * 8.7) % 4)
      for (const { cursor, x, w } of panels)
        cursor.position.x = x + w * (-0.305 + 0.761 * ((t * 0.16) % 1))
    },
  }
}
