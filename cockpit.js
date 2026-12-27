import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { V, mesh, paint, label, clamp, mix, TAU } from './base.js'
import { hardwareFinish, shellFinish } from './wheel-finish.js'
import { driverDisplay } from './wheel-display.js'
import { driversArms, lining } from './drivers-arms.js'

// A single batch of machined parts. Rings describe the tool path from
// outside to inside, including undercuts, polished edges and recessed bores.
function hardware(pivot, woven) {
  const hard = [],
    carbon = []
  const shadow = 0x05070a,
    gunmetal = 0x2c303a,
    edge = 0x737a85,
    steel = 0xbcc7d0
  // Separate the specular response of the paint, soft inserts and metal.
  function finish(code) {
    switch (code) {
      case steel:
        return [0.185, 0.86]
      case edge:
        return [0.265, 0.72]
      case gunmetal:
        return [0.32, 0.61]
      case shadow:
        return [0.59, 0.06]
      case 0x26282d:
      case 0x393b42:
        return [0.705, 0.034]
      case 0xfffce7:
        return [0.32, 0.09]
      default:
        return [0.315, 0.27]
    }
  }
  function part(g, x, y, z, col) {
    if (!g.index)
      g.setIndex(
        Array.from({ length: g.attributes.position.count }, (_, i) => i),
      )
    g.translate(x, y, z)
    if (col === undefined) {
      // Project one diagonal twill through the shell and its spokes, so
      // the front plies meet without a visible change in weave density.
      const p = g.attributes.position,
        uv = g.attributes.uv
      const tile = 16 * woven.repeat.x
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
    const [roughness, metalness] = finish(col)
    const uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) {
      color.toArray(data, 3 * i)
      uv.setXY(i, roughness, metalness)
    }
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
      finishes = [],
      idx = []
    for (let i = 0; i < profile.length; i++) {
      const [r, height, colour, flute = 0, dx = 0, depth = 1] = profile[i]
      const tint = new T.Color(colour)
      const [roughness, metalness] = finish(colour)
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
        const cut = flute && j % 2
        const f = cut ? 0.27 : 1 + 0.2 * nick
        finishes.push(roughness + (cut ? 0.16 : nick * 0.042), metalness)
        colors.push(tint.r * f, tint.g * f, tint.b * f)
        if (i) idx.push(k - n, l - n, k, l - n, l, k)
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    g.setAttribute('uv', new T.Float32BufferAttribute(finishes, 2))
    hard.push(g)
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
        [4.17, -0.2, shadow],
        [3.72, 0.47, edge],
        [3.58, 0.64, gunmetal],
        [3.12, 0.69, shadow],
        [2.65, 0.4, shadow],
        [0, 0.28, shadow],
      ],
      14,
    )
    face.light(x, 68, 24, 14.8)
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
          [6.9, -10, shadow],
          [7.5, -9, edge],
          [7.7, -8.6, steel],
          [7.92, -7.4, edge, -1],
          [8, -6.6, gunmetal, -1.23],
          [8, 6.6, gunmetal, -1.23],
          [7.92, 7.4, edge, -1],
          [7.7, 8.6, steel],
          [7.5, 9, edge],
          [6.9, 10, shadow],
          [0.5, 11, shadow],
        ],
        28,
        true,
      )
      turn(
        x,
        y,
        15,
        [
          [8, -1.43, shadow],
          [8.22, -1.19, steel],
          [8.27, -0.92, edge],
          [8.28, -0.76, end > 0 ? 0xffc224 : 0x28abd1],
          [8.28, 0.76, end > 0 ? 0xffc224 : 0x28abd1],
          [8.27, 0.92, edge],
          [8.22, 1.19, steel],
          [8, 1.43, shadow],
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
          [13.46, -0.2, shadow],
          [13.18, 0.64, gunmetal],
          [12.65, 1.91, edge],
          [12.38, 2.2, steel],
          [11.74, 2.32, shadow],
          [11.41, 3.49, color],
          [10.95, 3.85, color],
          [9.75, 3.89, color],
          [9.3, 3.58, shadow],
          [8.48, 4.36, gunmetal],
          [8.46, 5.05, shadow],
          [8.22, 6.49, gunmetal],
          [7.77, 7.36, gunmetal],
          [7.26, 7.4, 0x161c23],
          [0, 6.88, 0x07090e],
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
      face.light(x, -59, 20.3, 11.8)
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
        [21.1, 0.66, shadow],
        [20.68, 1.06, edge],
        [20.4, 1.37, steel],
        [20.18, 1.39, gunmetal],
        [19.9, 1.6, shadow],
        [19.55, 1.85, color],
        [18.5, 1.87, color],
        [18.25, 1.89, shadow],
        [11, 1.9, 0x10151a],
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
        [11.9, 0, shadow],
        [11.64, 0.77, gunmetal],
        [10.34, 1.07, steel],
        [9.3, 1.49, shadow],
        [10.06, 2.08, edge, -0.9],
        [10.17, 2.34, steel, -1.08],
        [10.2, 3, gunmetal, -1.1],
        [10.2, 8.12, gunmetal, -1.1],
        [9.75, 8.87, edge, -0.84],
        [9.39, 9.25, gunmetal],
        [8.3, 9.44, color],
        [7.56, 9.44, color],
        [7.2, 9.48, shadow],
        [0, 9.48, gunmetal],
      ],
      32,
    )
    const rot = (-i * Math.PI) / 3
    box(x, y, 31.5, 7.8, 21.4, 7, 2.6, shadow, rot)
    box(x, y, 34.9, 5.4, 18, 1.6, 0.74, gunmetal, rot)
    // A ridged tail differentiates the finger pad from the indicator end.
    for (const offset of [2.6, 4.85, 7.1])
      part(
        new T.BoxGeometry(4.4, 0.78, 0.53).rotateZ(rot),
        x + offset * Math.sin(rot),
        y - offset * Math.cos(rot),
        35.68,
        edge,
      )
    box(
      x - 6 * Math.sin(rot),
      y + 6 * Math.cos(rot),
      35.6,
      2.34,
      7.55,
      1,
      0.48,
      0xfffce7,
      rot,
    )
  }

  const model = mesh(pivot, mergeGeometries(hard), hardwareFinish())
  model.name = 'Wheel hardware'
  model.receiveShadow = true
  const shellMesh = mesh(pivot, mergeGeometries(carbon), shellFinish(woven))
  shellMesh.name = 'Wheel shell'
  shellMesh.receiveShadow = true
  return face.finish()
}

// Enamel, engraved type and lamp lenses share a single small static atlas.
// Revs and annunciators change vertex colours only, never its pixels.
function printwork(pivot) {
  const W = 768,
    H = 544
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
      c.font = '790 65px inter'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillStyle = white
      c.fillText(name, x, 36, 73)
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
        c.fillRect(-2.1, -123, 4.2, 6)
        c.rotate(TAU / 24)
        c.fillStyle = '#a3abb2'
        c.fillRect(-1, -123, 2, 7)
        c.restore()
        const u = Math.sin(a) * 102,
          v = -Math.cos(a) * 102
        label(
          c,
          String(j + 1),
          u,
          v,
          33,
          j === 0 ? '#fff6b0' : j % 3 === 0 ? white : '#c3cbd3',
          'tall',
          29,
        )
      }
      c.restore()
      label(c, ['DIFF', 'STRAT', 'ERS'][i], x, 357, 51, white, 'tall', 215)
    }
    // A convex clear lens: soft flare, opaque die and a small glint at
    // the upper edge. Its tinted quad sits on a real recessed ferrule.
    const gradient = c.createRadialGradient(80, 464, 0, 80, 464, 79)
    for (const [at, value] of [
      [0, 'white'],
      [0.22, '#fcffff'],
      [0.302, '#dce5ed'],
      [0.366, '#8693ad'],
      [0.38, '#514f62'],
      [0.395, '#8186998f'],
      [0.432, '#a4b3c54c'],
      [0.47, '#e7eff233'],
      [0.63, '#f4feff15'],
      [1, '#ffffff00'],
    ])
      gradient.addColorStop(at, value)
    c.fillStyle = gradient
    c.fillRect(0, 384, 160, 160)
    c.beginPath()
    c.arc(80, 465, 21, 3.74, 5.28)
    c.lineWidth = 4
    c.strokeStyle = '#ffffffab'
    c.stroke()
    c.fillStyle = 'white'
    c.beginPath()
    c.ellipse(71, 449, 6, 3, -0.47, 0, TAU)
    c.fill()
  })
  const decals = [],
    lights = [],
    buttons = []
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
    tile(x, y, z, size, size, 0, 384, 160, 160)
  }
  function button(x, y, z, id) {
    buttons[id] = decals.length * 4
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
      alphaTest: 0.001,
    })
    const markings = mesh(pivot, g, mat)
    markings.name = 'Control legends and lamps'
    markings.renderOrder = 3
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        if(vMapUv.y<.291){
          float die=max(max(vColor.r,vColor.g),vColor.b);
          vec2 delta=(vMapUv-vec2(80./768.,80./544.))*vec2(768.,544.);
          float radius=length(delta);
          float clean=1.-smoothstep(4.,17.,radius);
          float spec=1.-smoothstep(1.3,5.8,length(delta-vec2(-8.,14.)));
          float lens=1.-smoothstep(26.,31.,radius);
          // Keep each lamp seated in its own ferrule. The post pass
          // supplies the bright core's lens bloom at race distance.
          diffuseColor.a*=mix(.17,1.,lens);
          diffuseColor.rgb*=.14+.86*lens;
          diffuseColor.rgb+=min(1.,die*.25)*clean*.78+spec*.65;
        }
      `,
      )
    }
    const colors = [
      0x1bff62, 0xff1809, 0x5b39ff, 0x12ffdd, 0xff8f0a, 0xff1832, 0x282f35,
    ].map((col) => new T.Color(col))
    const last = new Int8Array(lights.length).fill(-1)
    let illuminated = -1
    const lettering = new T.Color(0xdedfd8)
    return (n, deploy, warning, danger, box, neutral) => {
      // Backlight only the switches currently in use. Keep the other
      // legends a little dimmer than the emissive telemetry panel.
      const mask = +!!neutral | (+!!box << 1) | (+!!deploy << 5)
      if (mask !== illuminated) {
        illuminated = mask
        for (let i = 0; i < buttons.length; i++) {
          const c =
            mask & (1 << i) ? colors[i === 5 ? 3 : i === 1 ? 4 : 5] : lettering
          for (let j = 0; j < 4; j++) rgb.setXYZ(buttons[i] + j, c.r, c.g, c.b)
        }
        rgb.needsUpdate = true
      }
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
        const f = active ? 4.05 : 0.75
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
  const display = driverDisplay(pivot, lamps)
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
    display(p)
  }
  return { update }
}
