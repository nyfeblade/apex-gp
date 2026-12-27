import { suspension, bindUprights } from './suspension.js'
import { slicks, unwrapTyre } from './tyre-surface.js'
import { frontSpeed, rearSpeed } from './wheel-motion.js'
import { racingHardware } from './race-hardware.js'
import { racingHelmet } from './helmet.js'
import { damageVisuals, refreshFinish } from './wreck.js'
import * as T from 'three'
import { inflateSync } from 'fflate'
import { V, bytes, paint, mesh, label, PI, TAU, rnd, tile } from './base.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { colors, names, swatch, numbers, tyreName, artwork } from './livery.js'
import { panels } from './collisions.js'
import { instruments } from './cockpit.js'
import { artwork as teamArt } from './custom.js'
export { colors, names }
// OpenWeld stores each half of the hoop as a separate tube beginning
// at the centre pillar. Rebuild a continuous rail through the baked
// sections so grazing light can travel across the driver's sight line.
function sweptHalo(source, coarse) {
  const { position: p, normal: n, color: c } = source.attributes
  const around = coarse ? 4 : 12
  const rings = p.count / (2 * (around + 1))
  if (!Number.isInteger(rings) || rings < 5) return null
  const path = []
  const v = V()
  for (let i = 1 - rings; i < rings; i++) {
    const first = (Math.abs(i) + (i > 0 ? rings : 0)) * (around + 1)
    const center = V()
    for (let j = 0; j < around; j++)
      center.add(v.fromBufferAttribute(p, first + j))
    center.multiplyScalar(1 / around)
    if (!i && Math.abs(center.x) > 0.001) return null
    path.push(center)
  }
  // A continuous tangent at the pillar, fading back to the measured
  // profile before the first bend in each rail.
  const peak = path[rings - 1]
  peak.x = 0
  for (const center of path) {
    const w = 1 - T.MathUtils.smoothstep(Math.abs(center.x), 0.051, 0.144)
    center.z = T.MathUtils.lerp(center.z, peak.z + 2.42 * center.x ** 2, w)
    center.y = T.MathUtils.lerp(center.y, peak.y + 0.74 * center.x ** 2, w)
  }
  const steps = 2 * (rings - 1),
    sides = coarse ? 6 : 20
  const g = new T.TubeGeometry(
    new T.CatmullRomCurve3(path),
    steps,
    0.029,
    sides,
    false,
  )
  const { position, normal, uv } = g.attributes
  const colors = new Float32Array(position.count * 3)
  const axis = V(),
    dir = V()
  for (let i = 0; i < position.count; i++) {
    const ring = Math.floor(i / (sides + 1)) - (rings - 1)
    const first = (Math.abs(ring) + (ring > 0 ? rings : 0)) * (around + 1)
    axis.fromBufferAttribute(normal, i)
    // Transfer baked occlusion from the nearest radial normals.
    let weight = 0,
      total = 0
    for (let j = 0; j < around; j++) {
      const b = Math.max(0, axis.dot(dir.fromBufferAttribute(n, first + j)))
      const influence = b ** (coarse ? 3 : 10)
      weight += influence
      total += c.getX(first + j) * influence
    }
    const shade = total / Math.max(0.0001, weight)
    colors.fill(shade, i * 3, i * 3 + 3)
    const arcing = Math.atan2(position.getX(i), -position.getZ(i) - 0.319)
    const facing = axis.z * Math.cos(arcing) - axis.x * Math.sin(arcing)
    const tilt = Math.atan2(axis.y, facing)
    uv.setXY(i, 0.5 + arcing / 6.22, 0.5 + (tilt - 0.77) * 0.63)
  }
  g.setAttribute('color', new T.BufferAttribute(colors, 3))
  g.name = 'Continuous halo'
  return g
}

export function garage(tex, roadY) {
  const { raw, coarse, nodes, materials } = JSON.parse(
    new TextDecoder().decode(inflateSync(bytes(DATA.car))),
  )
  const fitHardware = racingHardware()
  const library = {},
    smallParts = {}
  // Tyre markings use the actual angular width of each graphic.
  function createRim(t, selection, cinema = false) {
    const racing = !!tex.tyre && !globalThis.APEX_STORY && !cinema,
      compound = ['#f02b3d', '#ffcc2e', '#f9f7f3'][
        selection ?? (racing && [1, 3].includes(t) ? 0 : 1)
      ]
    const tyre = paint(1024, 1024, (c, w, h) => {
      c.translate(w / 2, h / 2)
      function arc(radius, width, colour, a = 0, b = TAU) {
        c.beginPath()
        c.arc(0, 0, radius, a, b)
        c.strokeStyle = colour
        c.lineWidth = width
        c.stroke()
      }
      arc(251, 117, '#13151a')
      arc(311, 6, '#585858')
      arc(334, 4, '#171a21')
      arc(356, 4, '#55555b')
      if (t === 0) {
        arc(220, 94, swatch[t])
        arc(271, 9, '#51101a')
      }
      if (!racing) arc(245, 27, swatch[t])
      if (racing && t === 2) {
        for (let j = 0; j < 4; j++)
          arc(
            225,
            52,
            ['#1cb061', '#f03526', '#2379ed', '#ffcf29'][j],
            Math.PI * 0.5 * j,
            Math.PI * 0.5 * j + 1.6,
          )
      }
      if (t === 5)
        for (let j = 0; j < 6; j++)
          arc(218, 21, '#ddef52', (j * TAU) / 6, (j * TAU) / 6 + 0.38)
      // Recesses, balanced fastener spacing and a machined shoulder on the
      // wheel cover. Leave the centre clear for the rotating retention nut.
      arc(134, 4, '#4c4d47')
      for (let j = 0; j < 48; j++) {
        const a = (j * TAU) / 48
        arc(292, 17, '#080a0e', a, a + 0.086)
        arc(283, 1.8, '#676970', a, a + 0.086)
        arc(151, 9, '#15181f', a, a + 0.066)
      }
      arc(272, 2, '#b8bbc660')
      arc(168, 3, '#080a0e')
      arc(173, 1.6, '#b8bcc440')
      for (let i = 0; i < 16; i++) {
        c.save()
        c.rotate((i * TAU) / 16)
        c.fillStyle = '#090b11'
        c.beginPath()
        c.arc(0, -185, 5.5, 0, TAU)
        c.fill()
        c.fillStyle = '#706e68'
        c.fillRect(-2, -187, 4, 3)
        c.restore()
      }
      // Moulded sidewall ribs, a compound indicator and a batch barcode.
      for (let i = 0; i < 168; i++)
        arc(344, 9, '#45454c', (i * TAU) / 168, (i * TAU) / 168 + 0.009)
      for (let i = 0; i < 4; i++) {
        c.save()
        c.rotate((i * PI) / 2 + PI / 4)
        if (i % 2) {
          c.fillStyle = '#b8b7ac'
          c.fillRect(-35, -425, 70, 20)
          c.fillStyle = '#1c1d22'
          for (let n = -32; n < 31; n += 3)
            c.fillRect(n, -423, ((n * n) % 5) * 0.5 + 0.5, 16)
        } else {
          label(
            c,
            'R18  •  ' +
              ['S', 'M', 'H'][
                selection ?? (racing && [1, 3].includes(t) ? 0 : 1)
              ],
            0,
            -416,
            17,
            '#8b8886',
          )
        }
        c.restore()
      }
      for (let j = 0; j < 8; j++)
        arc(
          393,
          11,
          compound,
          (j * PI) / 4 + (j % 2 ? 0.16 : 0.452),
          (j * PI) / 4 + (j % 2 ? 0.333 : 0.625),
        )
      arc(455, 3, '#313337')
      if (racing) {
        const m = tex.tyre.image,
          logo = document.createElement('canvas')
        logo.width = m.width
        logo.height = m.height
        const dst = logo.getContext('2d')
        dst.drawImage(m, 0, 0)
        let a = dst.getImageData(0, 0, m.width, m.height)
        for (let i = 0; i < a.data.length; i += 4)
          a.data[i + 3] = Math.min(255, Math.max(0, (185 - a.data[i + 1]) * 2))
        dst.putImageData(a, 0, 0)
        dst.globalCompositeOperation = 'source-in'
        dst.fillStyle = compound
        dst.fillRect(0, 0, m.width, m.height)
        for (let side of [0, PI])
          for (let j = 0; j < 90; j++) {
            c.save()
            c.rotate(side + (j / 90 - 0.5) * 0.896)
            c.drawImage(
              logo,
              (m.width * j) / 90,
              0,
              m.width / 90,
              m.height,
              -2.2,
              -436,
              4.9,
              84,
            )
            c.restore()
          }
      }
      for (let j = 0; j < 4; j++) {
        let word =
          j % 2
            ? racing
              ? tyreName
              : ['SOFT', 'MEDIUM', 'HARD'][selection ?? 1]
            : racing
              ? ''
              : 'APEX'
        for (let [k, l] of [...word].entries()) {
          c.save()
          c.rotate(
            (j * PI) / 2 +
              (k - (word.length - 1) / 2) * (word.length > 4 ? 0.105 : 0.119),
          )
          label(c, l, 0, -394, word.length > 4 ? 54 : 62, compound)
          c.restore()
        }
      }
    })
    return tyre
  }
  const shadow = (lost) =>
    paint(256, 512, (c, w, h) => {
      function shade(x, y, u, v, a) {
        c.save()
        c.translate(x, y)
        c.scale(u, v)
        let g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
        g.addColorStop(0, 'rgba(0,0,0,' + a + ')')
        g.addColorStop(0.52, 'rgba(0,0,0,' + a * 0.87 + ')')
        g.addColorStop(1, 'rgba(0,0,0,0)')
        c.fillStyle = g
        c.fillRect(-1, -1, 2, 2)
        c.restore()
      }
      shade(128, 267, 95, 205, 0.87)
      shade(128, 263, 76, 216, 0.97)
      shade(128, 273, 99, 136, 0.88)
      if (!(lost & 3)) shade(128, 68, 105, 33, 0.94)
      if (!(lost & 3)) shade(128, 65, 86, 19, 0.96)
      if (!(lost & 4)) shade(128, 421, 61, 33, 0.6)
      for (let s of [-1, 1])
        for (let y of [129, 389]) {
          shade(128 + s * 64, y, 41, 45, 0.91)
          shade(128 + s * 64, y, 26, 24, 0.98)
        }
    })
  const woven = tile(
    paint(128, 128, (c, w, h) => {
      c.fillStyle = '#44464b'
      c.fillRect(0, 0, 128, 128)
      for (let j = 0; j < 8; j++)
        for (let i = 0; i < 8; i++) {
          c.save()
          c.translate(8 + i * 16, 8 + j * 16)
          if ((i + j) % 4 < 2) c.rotate(PI / 2)
          const g = c.createLinearGradient(-8, 0, 8, 0)
          g.addColorStop(0, '#74747b')
          g.addColorStop(0.6, '#f9f9fc')
          g.addColorStop(1, '#989ba2')
          c.fillStyle = g
          c.fillRect(-8, -8, 16, 16)
          c.fillStyle = '#01020938'
          for (let a = -7; a < 8; a += 3) c.fillRect(a, -8, 1, 16)
          c.restore()
        }
    }),
    11,
  )
  const wear = tile(
    paint(
      512,
      512,
      (c, w, h) => {
        for (let x = 0; x < w; x++) {
          let k =
            rnd() * 60 + 150 + 27 * Math.sin(x * 0.25) * Math.cos(x * 0.24)
          for (let y = 0; y < h; y += 2) {
            let b = k + rnd() * 62 - (rnd() < 0.06 ? 72 : 0)
            c.fillStyle = 'rgb(' + b + ',' + b + ',' + b + ')'
            c.fillRect(x, y, 1, 2)
          }
        }
      },
      true,
    ),
    1,
    1,
  )
  for (let [data, parts] of [
    [raw, library],
    [coarse, smallParts],
  ])
    for (let [k, [a, b, c, d, f]] of Object.entries(data)) {
      let g = new T.BufferGeometry(),
        arr = bytes(c),
        rgb = new Float32Array(arr.length * 3)
      arr.forEach((v, i) => {
        let a = v / 255
        rgb.fill(a * a, i * 3, i * 3 + 3)
      })
      let pos = new Int16Array(bytes(a).buffer)
      const postVertex = (x, y, z) =>
        x < 300 && y >= 5700 && z < -5450 && z > -7100
      // The original hoop ran across the centre of the visor. Raise its
      // forward span and taper the support down to the existing chassis.
      const material = k.split('_')[1]
      // The articulated helmet and webbing replace the display props.
      if (
        k.startsWith('Body_') &&
        ['Crown', 'Visor', 'Bone', 'Blue'].includes(material)
      )
        continue
      if (
        k.startsWith('Body_') &&
        ['Halo', 'Carbon', 'Aero'].includes(material)
      ) {
        for (let i = 0; i < pos.length; i += 3) {
          const x = Math.abs(pos[i]),
            y = pos[i + 1],
            z = pos[i + 2]
          const hoop =
            material === 'Halo' ||
            (material === 'Carbon' &&
              x < 3160 &&
              y > 7470 &&
              z < 1600 &&
              z > -6500)
          const stanchion = material === 'Aero' && postVertex(x, y, z)
          if (hoop || stanchion) {
            const fade = stanchion
              ? T.MathUtils.smoothstep(y, 6010, 7390)
              : 1 - T.MathUtils.smoothstep(z, -2600, 2900)
            pos[i + 1] += Math.round(1950 * fade)
            // 20 mm across the bevels, using 0.1 mm mesh units.
            if (stanchion)
              pos[i] = Math.round(
                (pos[i] * 100) / (data === coarse ? 185 : 275),
              )
          }
        }
      }
      // Join the two moulded front-wing sections on the centreline.
      // The halves remain distinct for corner damage and front jack lifts.
      if (k.startsWith('WingL_') || k.startsWith('WingR_')) {
        for (let i = 0; i < pos.length; i += 3)
          if (Math.abs(pos[i]) <= 333) pos[i] = 0
      }
      // Shape the mirror fences around the housing. The old horizontal
      // splitter and vertical plate formed a rectangular frame around the glass.
      if (k === 'Body_Aero' || k === 'Body_Carbon') {
        for (let i = 0; i < pos.length; i += 3) {
          const x = Math.abs(pos[i]),
            y = pos[i + 1],
            z = pos[i + 2]
          if (z < -5100 || z > -3450) continue
          if (
            k === 'Body_Aero' &&
            x > 6990 &&
            x < 7360 &&
            y > 6610 &&
            y < 7600
          ) {
            const u = T.MathUtils.clamp((z + 4950) / 1140, 0, 1)
            pos[i] = Math.sign(pos[i]) * (6990 + (x - 7180) * 0.71)
            pos[i + 1] = Math.round(6735 + (y - 6635) * (0.46 + 0.25 * u))
            pos[i + 2] = Math.round(-4340 + (z + 4370) * 0.76)
          }
          if (
            k === 'Body_Carbon' &&
            x > 4640 &&
            x < 7370 &&
            y > 6600 &&
            y < 6740
          ) {
            pos[i] = Math.sign(pos[i]) * (5980 + (x - 6020) * 0.87)
            pos[i + 1] = Math.round(6730 + (y - 6670) * 0.55)
            pos[i + 2] = Math.round(-4350 + (z + 4200) * 0.75)
          }
        }
      }
      g.setAttribute(
        'position',
        new T.Float32BufferAttribute(
          Float32Array.from(pos, (n) => n * 0.0001),
          3,
        ),
      )
      g.setAttribute(
        'normal',
        new T.BufferAttribute(new Int8Array(bytes(b).buffer), 3, true),
      )
      g.setAttribute('color', new T.BufferAttribute(rgb, 3))
      g.setIndex(
        new T.BufferAttribute(
          f === 2
            ? new Uint16Array(bytes(d).buffer)
            : new Uint32Array(bytes(d).buffer),
          1,
        ),
      )
      if (k === 'Body_Halo') {
        const joined = sweptHalo(g, data === coarse)
        if (joined) {
          parts[k] = joined
          continue
        }
      }
      // The old gasket and both hinge pins share materials with the body.
      // Split the centre post out so only this mesh can fade at eye level.
      if (k === 'Body_Ink' || k === 'Body_Titanium' || k === 'Body_Aero') {
        const pillar = k === 'Body_Aero'
        const inside = (j) => {
          const i = j * 3,
            x = Math.abs(pos[i]),
            y = pos[i + 1],
            z = pos[i + 2]
          return pillar
            ? postVertex(x, y, z)
            : x <= 1625 && y >= 6550 && y <= 8480 && z >= -1390 && z <= 1990
        }
        const keep = [],
          removed = [],
          ix = g.index.array
        for (let n = 0; n < ix.length; n += 3) {
          const a = ix[n],
            b = ix[n + 1],
            c = ix[n + 2]
          const dest = inside(a) && inside(b) && inside(c) ? removed : keep
          dest.push(a, b, c)
        }
        g.setIndex(keep)
        if (pillar) {
          // Share vertex buffers and give each mesh its own index list.
          const post = new T.BufferGeometry()
          post.attributes = { ...g.attributes }
          post.setIndex(removed)
          parts.Body_Aero_Centre = post
        }
      }
      let uv = [],
        type = k.split('_')[1]
      for (let i = 0; i < pos.length; i += 3) {
        let x = pos[i] * 0.0001,
          y = pos[i + 1] * 0.0001,
          z = pos[i + 2] * 0.0001
        switch (type) {
          case 'Halo':
            {
              let right = Math.atan2(x, -z - 0.319)
              let nx = g.attributes.normal.getX(i / 3),
                ny = g.attributes.normal.getY(i / 3),
                nz = g.attributes.normal.getZ(i / 3)
              let facing = nz * Math.cos(right) - nx * Math.sin(right)
              let tilt = Math.atan2(ny, facing)
              uv.push(0.5 + right / 6.22, 0.5 + (tilt - 0.77) * 0.63)
            }
            break
          case 'Cowl': {
            const v = (y - 0.32) / 0.77 + Math.max(0, 0.1 - Math.abs(x)) * 0.85
            uv.push(
              (z - 0.096) / 1.86,
              (x > 0 ? 0 : 0.5) + Math.min(0.997, Math.max(0.003, v)) * 0.5,
            )
            break
          }
          case 'Pontoon':
            uv.push(
              (z + 0.545) / 2,
              (x > 0 ? 0 : 0.5) +
                Math.min(0.997, Math.max(0.003, (y - 0.1) / 0.54)) * 0.5,
            )
            break
          case 'Nose':
            uv.push(0.5 + x / 0.68, 1 - (z + 2.81) / 2.24)
            break
          case 'Fore':
            uv.push(
              0.5 + (x < 0 ? z + 1 : -(z + 1)) / 1.015,
              (y - 0.215) / 0.393,
            )
            break
          case 'Keel':
            uv.push(
              0.5 + (x < 0 ? z + 0.7 : -(z + 0.7)) / 0.575,
              (y - 0.056) / 0.253,
            )
            break
          case 'Flap':
            uv.push(0.5 + x / 2, 1 - (z + 2.67 - 0.14 * Math.abs(x)) / 0.33)
            break
          case 'Crown':
            uv.push(0.5 + x / 0.303, 0.5 - (z - 0.074) / 0.361)
            break
          case 'Side':
            uv.push(
              0.5 + (x > 0 ? -z : z) / 1.18,
              Math.min(1, (y - 0.46) / 0.17),
            )
            break
          case 'Pods':
            uv.push(
              0.5 + (x - Math.sign(x) * 0.598) / 0.218,
              0.5 - (z + 0.443) / 0.105,
            )
            break
          case 'Fin':
            uv.push(
              0.5 + (x - Math.sign(x) * 0.746) / 0.213,
              0.5 - (z + 1.822) / 0.255,
            )
            break
          case 'Vane': {
            let v = z > 0 ? (y - 0.244) / 0.804 : (y - 0.01) / 0.443
            uv.push(
              0.5 + ((x > 0 ? -1 : 1) * (z > 0 ? z - 2.35 : z + 2.375)) / 0.667,
              (z > 0 ? 0 : 0.5) + Math.min(0.997, Math.max(0.003, v)) * 0.5,
            )
            break
          }
          case 'Blade':
            uv.push(
              0.5 + (g.attributes.normal.getZ(i / 3) < 0 ? -x : x) / 1.08,
              (y - 0.844) / 0.169,
            )
            break
          case 'Rubber':
            uv.push(x * 1.24 + 0.5, Math.atan2(y, z) / TAU + 0.5)
            break
          default:
            uv.push(x + z * 0.47, y + z)
        }
      }
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      if (type === 'Rubber')
        unwrapTyre(g, k.startsWith('Front') ? 0.154 : 0.197)
      if (k === 'Body_Aero')
        parts.Body_Aero_Centre.setAttribute('uv', g.attributes.uv)
      parts[k] = g
    }
  for (const level of [library, smallParts]) bindUprights(level)
  const surface = slicks(wear)
  const matt = {},
    vinyl = {}
  const art = artwork(tex)
  let current = 0,
    selected = []
  function livery(color, number, vinylSet = vinyl, cinema = false) {
    const team = colors.indexOf(color),
      small = vinylSet !== vinyl
    if (!small) {
      current = team
      for (let o of selected) o.material = tyres[team][0]
    }
    function surface(n, w, h, draw) {
      if (n === 'Crown') return
      const scale = small ? 0.33 : 1
      const tx = paint(
        Math.ceil(w * scale),
        Math.ceil(h * scale),
        (c, W, H) => {
          c.scale(W / w, H / h)

          draw(c, w, h)
        },
      )
      if (!vinylSet[n]) {
        vinylSet[n] = new (
          small ? T.MeshStandardMaterial : T.MeshPhysicalMaterial
        )({
          ...(small ? { roughness: 0.29, metalness: 0.24 } : materials[n]),
          map: tx,
          color: 0xffffff,
          vertexColors: true,
          envMapIntensity: n === 'Halo' ? 0.53 : 1.16,
        })
      } else {
        vinylSet[n].map.dispose()
        vinylSet[n].map = tx
        refreshFinish(vinylSet[n])
      }
    }
    ;(cinema ? teamArt() : art).kit(team, number ?? numbers[team][0], surface)
    if (!small) {
      matt.Scarlet?.color.set(swatch[team])
      if (matt.Scarlet) refreshFinish(matt.Scarlet)
      if (matt.Tail) matt.Tail.emissiveIntensity = 0.82
    }
  }
  livery(colors[0])
  for (let [type, params] of Object.entries(materials)) {
    let m =
      vinyl[type] ??
      new T.MeshPhysicalMaterial({ ...params, vertexColors: true })
    if (type === 'Tail') {
      m.emissive.set('#ff1101')
      m.emissiveIntensity = 1.38
    }
    if (type === 'Rubber') {
      m.roughnessMap = tex.rubberR
      m.normalMap = tex.rubberN
      m.map = tex.rubber
      m.normalScale.set(0.22, 0.35)
      m.envMapIntensity = 0.76
    }
    if (type === 'Aero' || type === 'Carbon') {
      m.map = woven
      m.color.multiplyScalar(1.37)
      m.bumpMap = woven
      m.bumpScale = 0.00006
    }
    if (type === 'Aero' || type === 'Carbon') m.envMapIntensity = 0.34
    if (type === 'Carbon' || type === 'CarbonEdge') {
      m.roughness = 0.55
      m.specularIntensity = 0.49
      m.metalness = 0.21
    }
    // Inboard carbon lies under the overhang of the sidepods. Bake in
    // their sky occlusion so distant shadow cascades cannot light the floor.
    if (type === 'Carbon' || type === 'Aero') {
      m.onBeforeCompile = (shader) => {
        shader.vertexShader =
          'varying float recess;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            `
          #include <begin_vertex>
          recess = (1.-smoothstep(.092,.14,position.y)) *
             smoothstep(-1.,-.45,position.z) * (1.-smoothstep(1.,1.75,position.z)) *
             (1.-smoothstep(.66,.96,abs(position.x)));
          `,
          )
        shader.fragmentShader =
          'varying float recess;\n' +
          shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
          outgoingLight *= mix(1.,.23,recess);
          #include <opaque_fragment>
          `,
          )
      }
    }
    if (type === 'Scarlet') m.envMapIntensity = 1.04
    if (type === 'Aero') {
      m.roughness = 0.55
      m.envMapIntensity = 0.26
      m.clearcoat = 0.034
      m.specularIntensity = 0.32
      m.metalness = 0.36
    }
    matt[type] = m
  }
  const patches = Array.from(
    { length: 8 },
    (_, bits) =>
      new T.MeshBasicMaterial({
        map: shadow(bits),
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
  )
  function wheelsFor(tyre) {
    const decals = new T.MeshStandardMaterial({
      map: tyre,
      transparent: true,
      depthWrite: false,
      alphaTest: 0.035,
      roughness: 0.46,
      metalness: 0.13,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
    function swept(angle, steps) {
      const turning = decals.clone()
      turning.map = paint(512, 512, (c) => {
        c.translate(256, 256)
        c.globalCompositeOperation = 'lighter'
        c.globalAlpha = 1 / steps
        c.rotate(-angle * 0.5)
        for (let j = 0; j < steps; j++) {
          c.drawImage(tyre.image, -256, -256, 512, 512)
          c.rotate(angle / (steps - 1))
        }
      })
      return turning
    }
    return [decals, swept(0.143, 11), swept(0.664, 37)]
  }
  const tyres = colors.map((_, i) => wheelsFor(createRim(i)))
  const compounds = new Map()
  function compoundSet(team, choice) {
    if (choice == null) return tyres[team]
    const stock =
      tex.tyre && !globalThis.APEX_STORY && [1, 3].includes(team) ? 0 : 1
    if (choice === stock) return tyres[team]
    const key = team * 3 + choice
    if (!compounds.has(key))
      compounds.set(key, wheelsFor(createRim(team, choice)))
    return compounds.get(key)
  }
  // Conform the printed film to the curved shoulder. A flat square left
  // lettering and the outer rib hanging in space in grazing views.
  const tirePlane = new T.PlaneGeometry(0.744, 0.744, 48, 6)
  {
    const { position: p, uv } = tirePlane.attributes
    const rings = [
      [0.001, 0],
      [0.227, 0],
      [0.25, 0],
      [0.281, -0.0014],
      [0.315, -0.0055],
      [0.337, -0.011],
      [0.361, -0.017],
    ]
    for (let j = 0; j < rings.length; j++) {
      const [r, dz] = rings[j]
      for (let k = 0; k <= 48; k++) {
        const i = j * 49 + k,
          a = (k / 48) * TAU,
          x = r * Math.cos(a),
          y = r * Math.sin(a)
        p.setXYZ(i, x, y, dz)
        uv.setXY(i, 0.5 + x / 0.744, 0.5 + y / 0.744)
      }
    }
    tirePlane.computeVertexNormals()
  }
  function dress(wheel, name) {
    const obj = wheel.children.find((m) => m.name === 'Slick')
    const phase = { FrontL: 0, FrontR: 0.217, RearL: 0.892, RearR: 0.571 }[name]
    const tread = surface.fit(matt.Rubber, phase)
    obj.material = tread.material
    return tread.update
  }
  function create(paintCode, number = 27, cinema = false) {
    let root = new T.Group(),
      car = new T.Group(),
      wheels = {},
      levels = [],
      sidewalls = [],
      mirrors = [],
      parts = {}
    const fixed = colors.indexOf(paintCode),
      control = paintCode
        ? null
        : instruments(car, woven, art.badges, () => current)
    const shopTires = cinema ? wheelsFor(createRim(0, 1, true)) : null
    let pillar, eyeMaterial
    const decals = (shopTires ?? tyres[fixed < 0 ? current : fixed])[0]
    root.add(car)
    for (const name of panels) {
      const g = (parts[name] = new T.Group())
      car.add(g)
    }
    const links = {}
    for (const key of ['LinkFL', 'LinkFR', 'LinkRL', 'LinkRR']) {
      links[key] = new T.Group()
      car.add(links[key])
    }
    const parent = (name) => wheels[name] || parts[name] || links[name] || car
    for (let [group, p] of Object.entries(nodes))
      if (/^(Front|Rear)[RL]$/.test(group)) {
        let obj = new T.Group()
        const upright = new T.Group()
        upright.position.fromArray(p)
        upright.add(obj)
        car.add(upright)
        wheels[group] = obj
        let s = p[0] > 0 ? 1 : -1
        let decal = mesh(
          obj,
          tirePlane,
          decals,
          V((group.startsWith('Front') ? 0.161 : 0.204) * s, 0, 0),
        )
        sidewalls.push({ disk: decal, front: group.startsWith('Front') })
        if (!paintCode) selected.push(decal)
        decal.rotation.y = (PI * s) / 2
      }
    if (paintCode === undefined)
      for (let [k, g] of Object.entries(library)) {
        let [name, t] = k.split('_')
        if (t === 'Hands' || t === 'Yoke') continue
        // Open the driver's leg well in the otherwise solid display model.
        // Keep the original sills outside the arm envelope, and preserve
        // low-detail opponents, for which this pocket is never visible.
        if (
          name === 'Body' &&
          ['Pits', 'Scarlet', 'Nose', 'Side'].includes(t)
        ) {
          g = g.clone()
          const p = g.attributes.position
          for (let i = 0; i < p.count; i++) {
            const x = p.getX(i),
              y = p.getY(i),
              z = p.getZ(i)
            if (
              z < -0.655 ||
              z > 0.505 ||
              y < 0.345 ||
              y > 0.613 ||
              Math.abs(x) > 0.344
            )
              continue
            if (t === 'Side') {
              p.setX(
                i,
                x +
                  Math.sign(x) *
                    0.021 *
                    T.MathUtils.smoothstep(y, 0.341, 0.519),
              )
              continue
            }
            const taper =
              (1 - T.MathUtils.smoothstep(Math.abs(x), 0.213, 0.31)) *
              T.MathUtils.smoothstep(z, -0.635, -0.445) *
              (1 - T.MathUtils.smoothstep(z, 0.18, 0.47))
            p.setY(
              i,
              y - Math.max(0, y - (t === 'Pits' ? 0.408 : 0.391)) * taper,
            )
          }
          p.needsUpdate = true
        }
        let o = mesh(parent(name), g, matt[t])
        if (t === 'Rubber') o.name = 'Slick'
        if (k === 'Body_Aero_Centre') {
          pillar = o
          // A single camera blacks out a strip that the other eye can see.
          // Approximate binocular overlap only while looking through the visor.
          eyeMaterial = matt.Aero.clone()
          eyeMaterial.transparent = true
          eyeMaterial.opacity = 0.46
          eyeMaterial.depthWrite = false
          eyeMaterial.side = T.FrontSide
        }
        o.castShadow = o.receiveShadow = true
      }
    else {
      // Rivals use batched vertex paint and one set of common tyre meshes.
      const team = {}
      livery(paintCode, number, team, cinema)
      const groups = new Map()
      for (let parts of [smallParts, library]) {
        const bulk = {},
          red = new T.Color(swatch[fixed])
        for (let [k, geom] of Object.entries(parts)) {
          let [name, t] = k.split('_')
          if (team[t] || t === 'Rubber' || t === 'Tail') {
            if (parts === smallParts) groups.set(k, geom)
            else {
              let o = mesh(parent(name), geom, team[t] || matt[t])
              if (t === 'Rubber') o.name = 'Slick'
              o.castShadow = o.receiveShadow = true
              levels.push([o, groups.get(k), geom])
            }
            continue
          }
          let g = geom.clone(),
            c = g.attributes.color,
            p = g.attributes.position
          let col = t === 'Scarlet' ? red : new T.Color(materials[t].color)
          for (let i = 0; i < c.count; i++) {
            const v = c.getX(i)
            c.setXYZ(i, v * col.r, v * col.g, v * col.b)
          }
          ;(bulk[name] ??= []).push(g)
        }
        for (let [name, arr] of Object.entries(bulk)) {
          if (parts === smallParts) {
            groups.set(name, mergeGeometries(arr))
            continue
          }
          const o = mesh(
            parent(name),
            mergeGeometries(arr),
            new T.MeshStandardMaterial({
              roughness: name === 'Body' ? 0.398 : 0.68,
              metalness: 0.29,
              vertexColors: true,
            }),
          )
          o.castShadow = o.receiveShadow = true
          levels.push([o, groups.get(name), o.geometry])
        }
      }
    }
    if (!paintCode)
      for (let s of [-1, 1]) {
        const g = new T.PlaneGeometry(0.173, 0.048)
        let uv = g.attributes.uv
        for (let i = 0; i < 4; i++)
          uv.setX(i, (s > 0 ? 0.485 : 1) - uv.getX(i) * 0.485)
        const panel = mesh(
          car,
          g,
          new T.MeshBasicMaterial({ color: 0xdce9f7 }),
          V(s * 0.595, 0.71, -0.391),
        )
        panel.rotation.y = -s * 0.14
        panel.visible = false
        mirrors.push(panel)
      }
    let blob = mesh(
      root,
      new T.PlaneGeometry(3.4, 6.95),
      patches[0],
      V(0, 0.012, 0),
    )
    blob.rotation.x = -PI / 2
    // Keep the packaged wing components separate from the displayed LOD
    // and any temporary damage geometry. A detached piece belongs to this car.
    const panelGeometry = new Map()
    for (const group of Object.values(parts))
      for (const mesh of group.children)
        panelGeometry.set(mesh, [mesh.geometry, mesh.material])
    function panelSource(name) {
      const panel = new T.Group()
      for (const child of parts[name].children) {
        const [geo, finish] = panelGeometry.get(child)
        const o = child.clone(false)
        o.geometry = geo
        o.material = finish
        panel.add(o)
      }
      return panel
    }
    const rubber = {}
    for (const [name, wheel] of Object.entries(wheels))
      rubber[name] = dress(wheel, name)
    const showHardware = fitHardware(car, wheels)
    const damage = damageVisuals(car, links, levels, nodes, parts)
    const fitSuspension = suspension(car, links, wheels, nodes)
    const rigid = levels.filter(
      ([o]) =>
        o.parent !== car &&
        !Object.values(links).includes(o.parent) &&
        !Object.values(parts).includes(o.parent),
    )
    let spin = 0,
      frontSpin = 0
    const helmet = racingHelmet(car, fixed < 0)
    function inSeat(active) {
      helmet.visible = !active
      if (pillar) pillar.material = active ? eyeMaterial : matt.Aero
    }
    function move(
      speed,
      angle,
      dt,
      distance = 0,
      driver,
      elapsed,
      groundOffset = driver ? (fixed < 0 ? 0.012 : 0.01) : 0,
    ) {
      // Grid identity travels with the recorded frame, including a
      // championship start or replay entered without the paint selector.
      if (
        fixed < 0 &&
        driver &&
        Number.isInteger(driver.team) &&
        driver.team !== current
      )
        livery(colors[driver.team], driver.num)
      showHardware(distance)
      helmet.pose(
        fixed < 0 ? current : fixed,
        fixed < 0 ? numbers[current][0] : number,
        driver,
        dt,
        distance,
      )
      blob.material = patches[driver?.broken || 0]
      if (control) control.update(driver, dt, angle)
      for (const [o, low, high] of rigid)
        o.geometry = distance > 26 ? low : high
      damage.damage(driver, distance > 26, elapsed)
      for (let [i, name] of panels.entries()) {
        const section = parts[name]
        section.position.set(0, 0, 0)
        section.visible = !(driver?.broken & (1 << i))
        damage.panel(section, i, driver)
      }
      const set =
        shopTires ?? compoundSet(fixed < 0 ? current : fixed, driver?.compound)
      const frontVelocity = frontSpeed(speed, driver),
        rearVelocity = rearSpeed(speed, driver)
      for (const { disk, front } of sidewalls) {
        const velocity = Math.abs(front ? frontVelocity : rearVelocity)
        disk.material = set[velocity < 2 ? 0 : velocity < 14 ? 1 : 2]
      }
      spin = (driver?.rearRoll ?? spin - (rearVelocity * dt) / 0.363) % TAU
      frontSpin =
        (driver?.frontRoll ?? frontSpin - (frontVelocity * dt) / 0.363) % TAU
      if (!driver && speed === 0) spin = frontSpin = 0
      for (const [k, w] of Object.entries(wheels)) {
        const front = k.startsWith('Front')
        rubber[k](
          driver?.wear ?? 0,
          driver?.temperature ?? 80,
          front ? frontVelocity : rearVelocity,
        )
        damage.wheel(k, w, driver, front ? angle : 0, front ? frontSpin : spin)
      }
      fitSuspension(driver, groundOffset, distance < 60 ? roadY : null)
    }
    return {
      root,
      car,
      move,
      wheels,
      mirrors,
      parts,
      helmet,
      inSeat,
      panelSource,
      get team() {
        return fixed < 0 ? current : fixed
      },
    }
  }
  return {
    create,
    dress,
    wet: surface.wet,
    livery,
    badges: art.badges,
    tyre: (team, compound) => compoundSet(team, compound)[0],
  }
}
