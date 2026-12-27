import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { V, mesh, paint, label, clamp, mix, TAU } from './base.js'
import { revs } from './engine.js'
import { driversArms, lining } from './drivers-arms.js'

// A single batch of machined parts. Rings describe the tool path from
// outside to inside, including undercuts, polished edges and recessed bores.
function hardware(pivot, woven) {
  const hard = [],
    carbon = []
  const shadow = 0x05070a,
    gunmetal = 0x2c303a,
    edge = 0x818994,
    steel = 0xadb4bf
  function part(g, x, y, z, col) {
    if (g.index) g = g.toNonIndexed()
    g.translate(x, y, z)
    if (col === undefined) {
      // Project one diagonal twill through the shell and its spokes, so
      // the front plies meet without a visible change in weave density.
      const p = g.attributes.position,
        uv = g.attributes.uv
      const tile = 21 * woven.repeat.x
      for (let j = 0; j < p.count; j++) {
        const x = p.getX(j),
          y = p.getY(j),
          z = p.getZ(j)
        uv.setXY(
          j,
          (0.94 * x - 0.342 * y + 0.38 * z) / tile,
          (0.342 * x + 0.94 * y + 0.29 * z) / tile,
        )
      }
      carbon.push(g)
      return
    }
    const color = new T.Color(col),
      data = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < data.length; i += 3) color.toArray(data, i)
    g.setAttribute('color', new T.BufferAttribute(data, 3))
    hard.push(g)
  }
  function box(x, y, z, w, h, d, r, col, rotation = 0) {
    part(new RoundedBoxGeometry(w, h, d, 1, r).rotateZ(rotation), x, y, z, col)
  }
  // Rotational sections can be fluted or offset to form the moulded
  // elastomer grips. Indexed normals retain the cylindrical highlights.
  function turn(x, y, z, profile, n = 24, vertical = false) {
    const pos = [],
      colors = [],
      idx = []
    for (let i = 0; i < profile.length; i++) {
      const [r, height, colour, flute = 0, dx = 0, depth = 1] = profile[i]
      const tint = new T.Color(colour)
      for (let j = 0; j < n; j++) {
        const a = (j * TAU) / n,
          k = i * n + j,
          l = i * n + ((j + 1) % n)
        const radius = r + (j % 2 ? flute : 0)
        const xx = radius * Math.cos(a) + dx,
          yy = radius * Math.sin(a) * depth
        if (vertical) pos.push(x + xx, y + height, z - yy)
        else pos.push(x + xx, y + yy, z + height)
        // Break the uniform highlight on proud knurl teeth and scuffed
        // edges. Local coordinates keep wear fixed during wheel movement.
        const nick = Math.sin(28.81 * j + 13.07 * i + 7.24 * x + 1.39 * y)
        const f = flute && j % 2 ? 0.38 : 1 + 0.18 * nick
        colors.push(tint.r * f, tint.g * f, tint.b * f)
        if (i) idx.push(k - n, l - n, k, l - n, l, k)
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    // The machined batch has no UVs or per-part material switches.
    hard.push(g.toNonIndexed())
  }
  function bolt(x, y, z) {
    turn(
      x,
      y,
      z,
      [
        [3.4, 0, shadow],
        [3.1, 0.65, gunmetal],
        [2.65, 1.1, steel],
        [1.7, 1.1, edge],
      ],
      12,
    )
    turn(
      x,
      y,
      z,
      [
        [2, 0.93, edge],
        [1.42, 1.18, steel],
        [1.29, 1.17, shadow],
        [0, 0.15, shadow],
      ],
      6,
    )
  }
  // The outer shell broadens at the control shoulders and narrows beside
  // the selectors. The lower lip leaves room for their printed key.
  const side = [
    [68, 77],
    [73, 75],
    [78, 70],
    [100, 70],
    [105, 68],
    [108, 64],
    [108, 42],
    [105, 29],
    [105, -23],
    [104, -61],
    [102, -66],
    [99, -68],
    [82, -69],
    [63, -76],
    [59, -77],
  ]
  const shell = new T.Shape()
  shell.moveTo(...side[0])
  for (let i = 1; i < side.length; i++) shell.lineTo(...side[i])
  for (let i = side.length - 1; i >= 0; i--)
    shell.lineTo(-side[i][0], side[i][1])
  shell.closePath()
  part(
    new T.ExtrudeGeometry(shell, {
      depth: 32,
      bevelThickness: 3,
      bevelSize: 2,
      bevelSegments: 2,
    }),
    0,
    0,
    -16,
  )
  // Screen gasket, milled aluminium reveal and inset LCD.
  box(0, 16, 19, 146, 90, 8, 4, shadow)
  box(0, 16, 22, 143, 87, 5, 2.45, edge)
  box(0, 16, 24, 141, 85, 3.1, 1.5, gunmetal)
  box(0, 16, 25, 137, 82, 2.5, 1.2, shadow)
  // Blackened top rail holds the shift lamps clear of the LCD.
  box(0, 68, 19.4, 141, 13, 5, 2.45, 0x444a55)
  box(0, 68, 21, 139, 11.5, 4, 1.9, shadow)
  const face = printwork(pivot)
  for (let i = 0; i < 15; i++) {
    const x = (i - 7) * 9.1
    turn(
      x,
      68,
      23,
      [
        [4.3, -0.2, shadow],
        [3.95, 0.42, edge],
        [3.55, 0.8, gunmetal],
        [2.97, 0.82, shadow],
        [0, 0.6, shadow],
      ],
      12,
    )
    face.light(x, 68, 24, 11.3)
  }
  for (const s of [-1, 1]) {
    for (const end of [-1, 1]) {
      box(114 * s, end * 55, -2, 66, 33, 32, 8, undefined, 0.068 * s * end)
      // Finger-operated scroll barrels inset into the ends of the spokes.
      const x = 119 * s,
        y = end * 55
      box(x, y, 12, 16, 27, 7, 3, shadow)
      turn(
        x,
        y,
        15,
        [
          [0.5, -11, shadow],
          [7, -10, shadow],
          [7, -9, edge],
          [8, -7, 0x555960, -1],
          [8, 7, 0x555960, -1],
          [7, 9, edge],
          [7, 10, shadow],
          [0.5, 11, shadow],
        ],
        24,
        true,
      )
      turn(
        x,
        y,
        15,
        [
          [8, -1.1, gunmetal],
          [8.15, -0.69, steel],
          [8.15, 0.69, steel],
          [8, 1.1, gunmetal],
        ],
        16,
        true,
      )
    }
    const pad = 0x26282d,
      wear = 0x393b42
    turn(
      144 * s,
      0,
      3,
      [
        [0, -77, gunmetal, 0, -6 * s],
        [11, -76, pad, 0, -5 * s, 1.23],
        [15, -71, pad, 0, -4 * s, 1.19],
        [16, -65, wear, 0, -3 * s, 1.17],
        [16.4, -55, pad, 0, -2 * s, 1.18],
        [15.7, -52, shadow, 0, -s, 1.17],
        [16.5, -51, pad, 0, -s, 1.2],
        [17.5, -43, wear, 0, 0, 1.22],
        [17.5, -23, pad, 0, s, 1.25],
        [17, 0, pad, 0, s, 1.28],
        [17.5, 26, pad, 0, 0, 1.25],
        [18, 38, wear, 0, -s, 1.25],
        [17.8, 44, pad, 0, -s, 1.23],
        [16.6, 45, shadow, 0, -s, 1.23],
        [17.2, 46, pad, 0, -s, 1.23],
        [17.2, 48, wear, 0, -2 * s, 1.21],
        [16.7, 54, pad, 0, -2 * s, 1.17],
        // Moulded grip ribs and a worn raised edge by the thumb roller.
        [16.2, 55, shadow, 0, -2 * s, 1.16],
        [16.6, 56, wear, 0, -2 * s, 1.18],
        [16.45, 58, pad, 0, -2.3 * s, 1.18],
        [16.1, 58.9, shadow, 0, -2.4 * s, 1.16],
        [16.4, 60, wear, 0, -2.5 * s, 1.18],
        [16.3, 62, pad, 0, -2.7 * s, 1.18],
        [15.9, 62.9, shadow, 0, -2.8 * s, 1.16],
        [16.2, 64, wear, 0, -2.9 * s, 1.18],
        [16, 66, pad, 0, -3 * s, 1.18],
        [15.4, 71, wear, 0, -4 * s, 1.15],
        [11, 76, pad, 0, -6 * s, 1.13],
        [0, 77, gunmetal, 0, -7 * s],
      ],
      24,
      true,
    )
    // Paddles pivot on these shanks. The moving tabs themselves live in
    // the fingertip rig so that a shift travels with the curled index.
    box(s * 86, 24, -23, 47, 12, 9, 1.5, 0x252832)
    box(s * 102, 25, -29, 8, 9, 11, 1.6, gunmetal)
    turn(
      s * 102,
      25,
      -39,
      [
        [0, 0, steel],
        [2.7, 0, edge],
        [2.7, 12, gunmetal],
      ],
      12,
    )
    part(new T.BoxGeometry(33, 14, 5), s * 108, -35, -25, 0x1b1d21)
    turn(
      84 * s,
      25,
      -31,
      [
        [0, 0, steel],
        [4, 0, gunmetal],
        [4, 8, gunmetal],
      ],
      12,
    )
    for (const [x, y] of [
      [76, 64.5],
      [100, 63.5],
      [74, -66],
      [99, -62],
    ])
      bolt(s * x, y, 18.93)
    for (let j = 0; j < 4; j++) {
      const x = s * [90, 91, 91, 87][j],
        y = 49 - j * 30.7
      const color = (
        s < 0
          ? [0xf31b30, 0x159cf3, 0xffc52c, 0x1dbd76]
          : [0x1fc575, 0xf21c35, 0x178adf, 0xfcb311]
      )[j]
      // Safety collar, anodised rim, black rubber boot, concave switch.
      turn(
        x,
        y,
        19,
        [
          [13.3, -0.15, shadow],
          [12.8, 1.5, gunmetal],
          [12.15, 2.7, edge],
          [11.5, 2.9, shadow],
          [10.5, 3.7, color],
          [9.2, 4.9, color],
          [8.7, 5.1, shadow],
          [7.8, 6.55, gunmetal],
          [7, 7.1, 0x11151a],
          [0, 7, 0x090a12],
        ],
        24,
      )
      face.button(x, y, 26.45, (s > 0 ? 4 : 0) + j)
    }
    for (let j = 0; j < 3; j++) {
      const x = s * (76 + j * 8)
      turn(
        x,
        -59,
        19,
        [
          [3.4, -0.2, shadow],
          [3.1, 0.5, edge],
          [2.7, 0.85, gunmetal],
          [2.3, 1, shadow],
          [0, 0.8, shadow],
        ],
        12,
      )
      face.light(x, -59, 20.3, 9.6)
    }
  }
  for (let i = -1; i <= 1; i++) {
    const x = i * 49,
      y = -48
    const color = [0x258fdf, 0xffce1e, 0xf23a41][i + 1]
    turn(
      x,
      y,
      19,
      [
        [21.4, -0.17, shadow],
        [20.8, 0.9, shadow],
        [20.2, 1.25, edge],
        [19.9, 1.6, shadow],
        [19.55, 1.85, color],
        [18.5, 1.87, color],
        [18.25, 1.89, shadow],
        [11, 1.9, 0x0d0e11],
        [0, 1.8, shadow],
      ],
      32,
    )
    face.encoder(x, y, 21.05, i + 1)
    // Fluted thumb wheel and a contrasting witness stripe on the vane.
    turn(
      x,
      y,
      21,
      [
        [11.6, 0, shadow],
        [10.5, 2, gunmetal],
        [10.1, 3.1, edge, -0.85],
        [10.1, 8.4, gunmetal, -0.85],
        [9.8, 9, edge],
        [9.3, 9.5, gunmetal],
        [8.3, 9.65, shadow],
        [0, 9.65, gunmetal],
      ],
      40,
    )
    const rot = (-i * Math.PI) / 3
    box(x, y, 31.5, 7.8, 21.4, 7, 2.6, shadow, rot)
    box(x, y, 34.9, 5.4, 18, 1.6, 0.74, gunmetal, rot)
    box(
      x - 6 * Math.sin(rot),
      y + 6 * Math.cos(rot),
      35.6,
      2.3,
      7.6,
      1,
      0.48,
      0xfffce7,
      rot,
    )
  }
  for (const g of hard) g.deleteAttribute('uv')
  const model = mesh(
    pivot,
    mergeGeometries(hard),
    new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.46,
      metalness: 0.29,
      envMapIntensity: 0.71,
    }),
  )
  model.name = 'Wheel hardware'
  model.receiveShadow = true
  const shellMesh = mesh(
    pivot,
    mergeGeometries(carbon),
    new T.MeshStandardMaterial({
      map: woven,
      color: 0x292a32,
      roughness: 0.39,
      metalness: 0.26,
      envMapIntensity: 0.58,
    }),
  )
  shellMesh.name = 'Wheel shell'
  shellMesh.receiveShadow = true
  return face.finish()
}

// Enamel, engraved type and lamp lenses share a single small static atlas.
// Revs and annunciators change vertex colours only, never its pixels.
function printwork(pivot) {
  const W = 768,
    H = 448
  const atlas = paint(W, H, (c) => {
    const white = '#f3f4ee'
    for (const [i, name] of [
      'N',
      'P',
      '−',
      'R',
      '+',
      'OT',
      'D',
      'B',
    ].entries()) {
      const x = 48 + 96 * i
      c.font = '850 66px inter'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillStyle = white
      c.fillText(name, x, 36, 76)
    }
    for (let i = 0; i < 3; i++) {
      const x = 128 + 256 * i
      c.save()
      c.translate(x, 202)
      for (let j = 0; j < 12; j++) {
        const a = (TAU * j) / 12
        c.save()
        c.rotate(a)
        c.fillStyle = white
        c.fillRect(-1.8, -121, 3.6, 6)
        c.rotate(TAU / 24)
        c.fillStyle = '#a3abb2'
        c.fillRect(-1, -121, 2, 6)
        c.restore()
        const u = Math.sin(a) * 98,
          v = -Math.cos(a) * 98
        label(
          c,
          String(j + 1),
          u,
          v,
          34,
          j === 0 ? '#fff6b0' : white,
          'tall',
          31,
        )
      }
      c.restore()
      label(c, ['DIFF', 'STRAT', 'ERS'][i], x, 357, 51, white, 'tall', 215)
    }
    // A convex clear lens: soft flare, opaque die and a small glint at
    // the upper edge. Its tinted quad sits on a real recessed ferrule.
    const gradient = c.createRadialGradient(32, 416, 0, 32, 416, 31)
    for (const [at, value] of [
      [0, 'white'],
      [0.31, '#ffffff'],
      [0.47, '#e2ebf0'],
      [0.51, '#a3a7aaed'],
      [0.54, '#b1b1b156'],
      [0.78, '#fffffe25'],
      [1, '#ffffff00'],
    ])
      gradient.addColorStop(at, value)
    c.fillStyle = gradient
    c.fillRect(0, 384, 64, 64)
    c.fillStyle = '#ffffff'
    c.beginPath()
    c.ellipse(27, 407, 6, 2, -0.4, 0, TAU)
    c.fill()
  })
  const decals = [],
    lights = []
  function tile(x, y, z, w, h, u, v, width, height) {
    const g = new T.PlaneGeometry(w, h).translate(x, y, z)
    const uv = g.attributes.uv
    for (let i = 0; i < 4; i++)
      uv.setXY(
        i,
        (u + uv.getX(i) * width) / W,
        1 - (v + (1 - uv.getY(i)) * height) / H,
      )
    decals.push(g)
  }
  function light(x, y, z, size) {
    lights.push(decals.length * 4)
    tile(x, y, z, size, size, 0, 384, 64, 64)
  }
  function button(x, y, z, id) {
    tile(x, y, z, 13.5, 10.4, 96 * id, 0, 96, 74)
  }
  function encoder(x, y, z, id) {
    tile(x, y, z, 37.6, 37.6, id * 256, 74, 256, 256)
    tile(x, -72.1, 19.35, 33, 6.96, id * 256, 330, 256, 54)
  }
  function finish() {
    const g = mergeGeometries(decals)
    const rgb = new T.Float32BufferAttribute(
      new Float32Array(decals.length * 12).fill(1),
      3,
    ).setUsage(T.DynamicDrawUsage)
    g.setAttribute('color', rgb)
    const mat = new T.MeshBasicMaterial({
      map: atlas,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      alphaTest: 0.015,
    })
    const markings = mesh(pivot, g, mat)
    markings.renderOrder = 2
    const colors = [
      0x31ff79, 0xff2912, 0x976aff, 0x33ffe1, 0xffb21c, 0xff2741, 0x343947,
    ].map((col) => new T.Color(col))
    const last = new Int8Array(lights.length).fill(-1)
    return (n, deploy, warning, danger) => {
      for (let i = 0; i < lights.length; i++) {
        const status = (i - 15) % 3
        const active =
          i < 15
            ? i < n
            : status === 0
              ? deploy
              : status === 1
                ? warning
                : danger
        const id = !active
          ? 6
          : i >= 15
            ? status + 3
            : i < 6
              ? 0
              : i < 11
                ? 1
                : 2
        if (last[i] === id) continue
        last[i] = id
        const c = colors[id]
        const f = active ? 1.75 : 0.74
        for (let j = 0; j < 4; j++)
          rgb.setXYZ(lights[i] + j, c.r * f, c.g * f, c.b * f)
        rgb.needsUpdate = true
      }
    }
  }
  return { button, encoder, light, finish }
}

// All dimensions up to the mounting plate are in millimetres.
export function instruments(car, woven, badges, getTeam) {
  const mount = new T.Group(),
    pivot = new T.Group()
  mount.position.set(0, 0.619, -0.397)
  mount.rotation.x = -0.275
  mount.scale.setScalar(0.001)
  car.add(mount)
  mount.add(pivot)
  const lamps = hardware(pivot, woven)
  lining(car, woven)
  const arms = driversArms(mount, pivot, badges, getTeam)
  // Real lamp colours live on the rail above this panel so tachometer
  // changes alone don't trigger an upload of the whole display.
  const dial = paint(640, 368, () => {})
  mesh(
    pivot,
    new T.PlaneGeometry(132, 78),
    new T.MeshBasicMaterial({ map: dial }),
    V(0, 16, 26.6),
  )
  const glass = mesh(
    pivot,
    new T.PlaneGeometry(132.1, 78.1),
    new T.MeshStandardMaterial({
      color: 0x17243a,
      metalness: 0.68,
      roughness: 0.22,
      transparent: true,
      opacity: 0.081,
      depthWrite: false,
      envMapIntensity: 0.55,
    }),
    V(0, 16, 26.8),
  )
  glass.renderOrder = 1
  const ctx = dial.image.getContext('2d')
  const white = '#f8ffff',
    mint = '#55ffc2',
    pale = '#b5d0df'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  function number(value, x, y, size, w, col = white) {
    ctx.font = '760 ' + size + 'px inter'
    ctx.fillStyle = col
    ctx.fillText(value, x, y, w)
  }
  function rect(x, y, w, h, col) {
    ctx.fillStyle = col
    ctx.fillRect(x, y, w, h)
  }
  function pedal(x, active, col) {
    rect(x, 220, 176, 28, '#293341')
    if (active) rect(x, 220, active * 15 - 4, 28, col)
    for (let i = 1; i < 12; i++) rect(x + i * 15 - 4, 220, 4, 28, '#08111b')
  }
  let lastKey = ''

  function update(p, dt, angle) {
    const steer = clamp(
      Number.isFinite(p?.wheelAngle) ? p.wheelAngle : angle * 7.5,
      -1.94,
      1.94,
    )
    pivot.rotation.z =
      dt && !Number.isFinite(p?.wheelAngle)
        ? mix(pivot.rotation.z, steer, dt * 31)
        : steer
    arms(p, dt)
    if (!p) {
      if (lastKey !== 'park') {
        lastKey = 'park'
        lamps(0, false, false, false)
        rect(0, 0, 640, 368, '#060a11')
        label(ctx, 'APEX GP', 320, 154, 103, '#e0e8f4')
        label(ctx, 'S T A N D B Y', 320, 246, 34, '#84b6cb', 'tall')
        dial.needsUpdate = true
      }
      return
    }
    const speed = Math.round(p.v * 3.6),
      gear = p.retired ? 'N' : p.reverse ? 'R' : p.gear,
      n = Math.round(revs(p, p.s < 0 && p.v < 0.3) * 15)
    const mode = p.retired
      ? 'OFF'
      : p.pit
        ? 'PIT'
        : p.limiter
          ? 'SHIFT'
          : p.manual
            ? 'MAN'
            : 'AUTO'
    const temp = Math.round(p.temperature),
      life = clamp(Math.round(100 * (1 - p.wear)), 0, 100),
      energy = Math.floor(p.boost),
      throttle = Math.round(p.throttle * 12),
      brake = Math.round(p.pressure * 12)
    lamps(
      n,
      p.firing,
      p.flag || p.pit || p.lock > 0.18,
      p.retired || p.limiter || life <= 10,
    )
    const key = [
      speed,
      gear,
      energy,
      mode,
      temp,
      life,
      p.laps,
      throttle,
      brake,
      p.firing,
    ].join(',')
    if (lastKey === key) return
    lastKey = key
    rect(0, 0, 640, 368, '#05090f')
    rect(0, 0, 212, 271, '#101b27')
    rect(428, 0, 212, 271, p.firing ? '#094136' : '#101b27')
    if (p.limiter) rect(212, 0, 216, 271, '#dd091a')
    else if (p.pit) rect(212, 0, 216, 271, '#6e4410')
    label(ctx, 'KM/H', 106, 36, 46, pale, 'tall')
    label(
      ctx,
      p.firing ? 'DEPLOY' : 'ERS %',
      534,
      36,
      46,
      p.firing ? white : pale,
      'tall',
    )
    number(speed, 106, 137, 122, 191)
    number(gear, 320, 115, 248, 187)
    number(energy, 534, 137, 122, 191, mint)
    label(
      ctx,
      mode,
      320,
      240,
      46,
      p.limiter || p.pit ? white : '#ffcd42',
      'tall',
    )
    pedal(20, throttle, mint)
    pedal(446, brake, '#ff3642')
    rect(0, 271, 640, 3, '#607787')
    for (const x of [211, 426]) rect(x, 288, 3, 64, '#33424f')
    label(
      ctx,
      'TYRE ' + temp + '°',
      106,
      320,
      51,
      temp > 114 ? '#ff9e39' : white,
      'tall',
      189,
    )
    label(ctx, 'LAP ' + (p.laps + 1), 320, 320, 51, white, 'tall', 186)
    label(
      ctx,
      'LIFE ' + life + '%',
      534,
      320,
      51,
      life <= 10 ? '#ff5e50' : white,
      'tall',
      190,
    )
    dial.needsUpdate = true
  }
  return { update }
}
