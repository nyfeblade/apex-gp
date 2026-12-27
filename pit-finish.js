// Close-up moulds and textile finishes for the pit crew. All parts use the
// same local helmet and suit frames as the low-detail rig.
import * as T from 'three'
import { paint, label, V } from './base.js'
import { helmet } from './pit-hardware.js'

// The shell's UV seam runs through its left side. Blend the normals here
// so a long highlight can travel across the paint without a visible step.
export const shell = helmet.clone()
{
  const { normal, position } = shell.attributes
  const shade = []
  for (let j = 0; j < position.count; j += 57) {
    const n = V()
      .fromBufferAttribute(normal, j)
      .add(V().fromBufferAttribute(normal, j + 56))
      .normalize()
    for (const k of [j, j + 56]) normal.setXYZ(k, n.x, n.y, n.z)
    for (let i = j; i <= j + 56; i++) {
      const x = Math.abs(position.getX(i)),
        y = position.getY(i),
        z = position.getZ(i)
      const hinge = Math.exp(-1050 * ((z - 0.027) ** 2 + y * y))
      const jaw = T.MathUtils.smoothstep(y, -0.14, -0.069)
      const vents =
        Math.exp(-960 * ((x - 0.056) ** 2 + (z - 0.052) ** 2)) *
        Math.max(0, y) *
        6
      const v = 0.58 + 0.42 * jaw - 0.52 * hinge - 0.48 * vents
      shade.push(v, v, v)
      if (y > 0.152) normal.setXYZ(i, 0, 1, 0)
    }
  }
  shell.setAttribute('color', new T.Float32BufferAttribute(shade, 3))
}

// Separate curved cross sections for the roof ducts, recessed grilles and
// collar. Reuse one indexed batch per surface instead of many small boxes.
function mould(draw) {
  const xyz = [],
    rgb = [],
    uv = [],
    indices = []
  function sheet(nx, ny, point) {
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const k = xyz.length / 3
        const [x, y, z, tone, u = i / nx, v = j / ny] = point(i / nx, j / ny, j)
        xyz.push(x, y, z)
        rgb.push(tone, tone, tone)
        uv.push(u, v)
        if (i < nx && j < ny)
          indices.push(k, k + 1, k + nx + 1, k + 1, k + nx + 2, k + nx + 1)
      }
  }
  draw(sheet)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

export const vents = mould((sheet) => {
  // Intake lips roll back into deep black throats. The bottom of each
  // profile extends into the shell so no air gaps open at a grazing angle.
  const rows = [
    [-0.001, -0.006, 0.91, 0.13],
    [0.003, 0.002, 0.99, 0.42],
    [0.004, 0.008, 1, 0.76],
    [0.003, 0.016, 0.95, 1.12],
    [0, 0.019, 0.89, 1],
    [-0.01, 0.018, 0.78, 0.87],
    [-0.038, 0.011, 0.66, 0.77],
    [-0.059, 0.005, 0.45, 0.48],
    [-0.065, -0.004, 0.38, 0.12],
  ]
  const height = (x, z) =>
    0.1525 *
    Math.sqrt(Math.max(0.13, 1 - (x / 0.143) ** 2 - ((z + 0.008) / 0.156) ** 2))
  for (const side of [0, -1, 1]) {
    const ox = side * 0.051,
      oz = side ? 0.072 : 0.051,
      w = side ? 0.018 : 0.024
    const top = (s, z, dy) => {
      const x = ox + s * w - side * 0.12 * z
      return [x, height(x, z + oz) + dy, 0.001 + z + oz]
    }
    sheet(8, rows.length - 1, (u, v, j) => {
      const [z, h, scale, tone] = rows[j],
        s = 2 * u - 1
      return [
        ...top(s * scale, z, h - 0.018 * s ** 6),
        tone * (1 - 0.55 * s * s),
      ]
    })
    sheet(6, 1, (u, v) => [
      ...top((u * 2 - 1) * 0.69, 0.0047, 0.003 + v * 0.0085),
      0.048,
    ])
    sheet(6, 1, (u, v) => [
      ...top((u * 2 - 1) * 0.61, 0.0052, 0.004 + v * 0.0016),
      0.61,
    ])
  }
  // A moulded recessed jaw vent follows the curved chin, with a raised
  // outer lip and separate ribs over two dark air paths.
  const chin = (x, y, z) => [
    x,
    y,
    0.1904 + z - 4.3 * x * x - 2.21 * (y + 0.106) ** 2,
  ]
  const rows2 = [
    [0.97, -0.009, 0.07],
    [1, 0, 0.52],
    [0.95, 0.006, 0.86],
    [0.89, 0.008, 0.97],
    [0.79, 0.007, 0.45],
    [0.75, 0.003, 0.12],
    [0, 0.002, 0.032],
  ]
  sheet(20, rows2.length - 1, (u, v, j) => {
    const [r, z, value] = rows2[j],
      a = u * 2 * Math.PI
    const power = (x) => Math.sign(x) * Math.abs(x) ** 0.56
    const y = power(Math.sin(a))
    return [
      ...chin(
        0.052 * r * power(Math.cos(a)) * (1 + 0.13 * y),
        -0.098 + 0.024 * y * r,
        z,
      ),
      value,
    ]
  })
  for (let j = -1; j <= 1; j++)
    sheet(6, 2, (u, v) => [
      ...chin(
        (u * 2 - 1) * (0.04 + 0.003 * j),
        -0.099 + 0.009 * j + 0.003 * v,
        0.004 + v * 0.003,
      ),
      0.59 + v * 2.7,
    ])
  sheet(1, 1, (u, v) => [
    ...chin(0.006 * (u - 0.5), -0.118 + 0.039 * v, 0.008),
    0.66,
  ])
})

export const collarRing = mould((sheet) => {
  const rows = [
    [-0.071, 0.102, 0.112, 0.16],
    [-0.047, 0.113, 0.128, 0.65],
    [-0.038, 0.118, 0.131, 0.92],
    [-0.032, 0.117, 0.13, 0.69],
    [-0.029, 0.113, 0.128, 0.28],
    [-0.023, 0.116, 0.126, 0.75],
    [-0.004, 0.115, 0.125, 0.89],
    [0.008, 0.109, 0.123, 0.68],
    [0.015, 0.111, 0.122, 1],
    [0.024, 0.108, 0.117, 0.79],
    [0.031, 0.099, 0.11, 0.35],
    [0.03, 0.072, 0.089, 0.085],
  ]
  sheet(32, rows.length - 1, (u, v, j) => {
    const [y, w, d, tone] = rows[j],
      a = u * 2 * Math.PI - Math.PI
    const c = Math.cos(a),
      s = Math.sin(a)
    const fold =
      0.003 * Math.sin(5 * a + v * 5) + 0.002 * Math.cos(8 * a - v * 8)
    return [
      s * (w + fold),
      y + 0.004 * Math.sin(a * 3 + v * 1.5) - 0.014 * c + 0.008 * Math.abs(s),
      c * (d + fold),
      tone * (1 + 34 * fold),
    ]
  })
})

function collar() {
  const map = paint(768, 128, (c, w, h) => {
    c.fillStyle = '#1e222b'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#11141c'
    c.fillRect(0, 7, w, 32)
    c.fillStyle = '#353b45'
    c.fillRect(0, 27, w, 3)
    for (const y of [34, 85, 91])
      for (let x = 0; x < w; x += 7) {
        c.fillStyle = '#080813'
        c.fillRect(x, y, 5, 3)
        c.fillStyle = '#abb7c6ae'
        c.fillRect(x, y, 4, 1)
      }
    c.fillStyle = '#0e1017'
    c.fillRect(308, 27, 186, 64)
    c.fillStyle = '#353d48'
    c.fillRect(314, 31, 170, 53)
    c.fillStyle = '#131922'
    c.fillRect(317, 33, 166, 50)
    for (let i = 0; i < 5; i++) {
      c.fillStyle = '#e5eaf5b0'
      c.fillRect(424 + i * 9, 45, 5, 22)
    }
  })
  return new T.MeshStandardMaterial({
    map,
    bumpMap: map,
    bumpScale: 0.38,
    roughness: 0.81,
    vertexColors: true,
  })
}

// The environment probe contains the distant circuit. The nearby gantry,
// garage strip lights and trolleys are reflected separately. Sample in
// reflection space so that a head turn actually moves the light on the lens.
function garage() {
  const map = paint(1536, 512, (c, w, h) => {
    const band = (x, y, dx, dy, col) => {
      c.fillStyle = col
      c.fillRect(x, y, dx, dy)
    }
    const g = c.createLinearGradient(0, 0, 0, h)
    for (const [p, col] of [
      [0, '#23375b'],
      [0.31, '#668aaa'],
      [0.48, '#abc8d6'],
      [0.49, '#313947'],
      [0.61, '#161922'],
      [1, '#33333a'],
    ])
      g.addColorStop(p, col)
    band(0, 0, w, h, g)
    for (let i = 0; i < 16; i++) {
      const x = i * 96,
        y = 194 - 32 * Math.cos(((i + 0.5) * Math.PI) / 4)
      band(x, y, 96, 69, '#142034')
      band(x, y + 2, 93, 14, '#77808e')
      band(x + 1, y + 5, 90, 9, '#283042')
      band(x + 1, y + 14, 91, 3, '#d9ebf4')
      band(x + 6, y + 21, 80, 255 - y, '#0e1721')
      for (let j = 0; j < 3; j++) {
        band(x + 10, y + 24 + 7 * j, 57 - j * 5, 2, '#bacdd9')
      }
      band(x + 11, y - 8, 4, 8, '#434954')
      band(x + 26, 245, 32, 14, '#925045')
      band(x + 19, 249, 55, 1, '#f4d5ae')
      if (i % 3 === 2) {
        band(x + 65, 173, 7, 100, '#152038')
        band(x + 45, 185, 51, 4, '#293043')
      }
      if (i % 8 < 3) {
        band(x, 96, 96, 11, '#0a1322')
        band(x + 3, 101, 90, 4, '#e5ffff')
        band(x + 3, 113, 90, 3, '#b6fafa')
      }
      band(x, 308, 96, 6, '#88919d')
      band(x, 320, 96, 2, '#576e72')
    }
    for (const x of [50, 263, 317, 505, 884, 1240, 1350]) {
      c.fillStyle = '#121725'
      c.beginPath()
      c.ellipse(x, 296, 25, 49, 0, 0, 2 * Math.PI)
      c.fill()
      c.beginPath()
      c.ellipse(x, 242, 16, 21, 0, 0, 2 * Math.PI)
      c.fill()
      band(x - 12, 240, 23, 4, '#54647e')
    }
  })
  map.wrapS = T.RepeatWrapping
  return map
}
// One atlas row per operator. The fixed wheel, jack and wing team order
// gives each helmet the same radio identifier across replays and seeks.
function callSigns() {
  return paint(192, 1280, (c) => {
    for (let i = 0; i < 19; i++) {
      const y = 64 * i,
        job =
          i < 12
            ? ['GUN', 'OFF', 'ON'][i % 3]
            : i < 16
              ? i % 2
                ? 'SIDE'
                : 'JACK'
              : 'WING'
      label(
        c,
        String(i + 1).padStart(2, '0'),
        51,
        y + 33,
        62,
        '#f8fafc',
        'barlow',
        83,
      )
      c.fillStyle = '#151724'
      c.fillRect(103, y + 16, 77, 33)
      c.fillStyle = '#fff'
      c.fillRect(94, y + 12, 3, 41)
      label(c, job, 142, y + 32, 27, '#e0e5eb', 'cond', 69)
    }
  })
}
function reflect(material, environment, lens, ids) {
  material.customProgramCacheKey = () => (lens ? 'pitOptics3' : 'pitEnamel3')
  material.onBeforeCompile = (s) => {
    if (ids) {
      s.uniforms.idStrip = { value: ids }
      s.vertexShader =
        'varying float crewSlot;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          `
    #include <begin_vertex>
    crewSlot=float(gl_InstanceID);
   `,
        )
      s.fragmentShader =
        'uniform sampler2D idStrip;\nvarying float crewSlot;\n' +
        s.fragmentShader.replace(
          '#include <map_fragment>',
          `
    #include <map_fragment>
    vec2 panel=(vMapUv-vec2(vMapUv.x>.75?.929:.571,.706))*vec2(9.5,8.6);
    float panelEdge=max(abs(panel.x),abs(panel.y));
    vec2 tagUV=vec2(panel.x+.5,1.-(crewSlot+.5-panel.y)/20.);
    vec2 gradX=dFdx(tagUV),gradY=dFdy(tagUV);
    if(panelEdge<.5){
      vec4 mark=textureGrad(idStrip,tagUV,gradX,gradY);
      float coverage=mark.a*(1.-smoothstep(.42,.5,panelEdge));
      diffuseColor.rgb=mix(diffuseColor.rgb,mark.rgb,coverage);
    }
   `,
        )
    }
    s.uniforms.serviceBay = { value: environment }
    s.fragmentShader =
      'uniform sampler2D serviceBay;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
   vec3 ray=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
   vec2 hit=vec2(.5+.159155*atan(ray.z,ray.x),.5+.5*ray.y);
   vec3 garageColor=texture2D(serviceBay,hit,${lens ? '0.' : '1.9'}).rgb;
   float strips=smoothstep(.76,1.,garageColor.g);
   float grazing=1.-clamp(dot(normalize(vViewPosition),normal),0.,1.);
   ${
     lens
       ? `
    float viewArea=smoothstep(.012,.048,vMapUv.y)*(1.-smoothstep(.807,.848,vMapUv.y));
    float sideEdge=smoothstep(.36,.5,abs(vMapUv.x-.5));
    vec3 tint=mix(vec3(.48,.77,.95),vec3(1.12,.53,.19),smoothstep(.025,.39,grazing));
    tint=mix(tint,vec3(.39,.27,.75),smoothstep(.38,.78,grazing));
    tint*=vColor;
   vec3 sheen=mix(vec3(.05,.22,.31),vec3(.26,.10,.036),smoothstep(.04,.38,grazing));
   float band=.89+.23*smoothstep(-.15,.25,ray.y);
   float depth=1.-abs(vMapUv.y-.62)*1.49;
   float cutoff=smoothstep(.075,.65,vMapUv.y);
   float skyBand=1.-smoothstep(.07,.3,abs(vMapUv.y-.575+.068*ray.y));
   vec3 coating=depth*(.095+.38*skyBand)*vColor*sheen*cutoff;

    outgoingLight=mix(outgoingLight,outgoingLight*.76+coating+garageColor*tint*band*(1.13+1.32*strips),viewArea*(1.-sideEdge*.81));
   `
       : `
    outgoingLight+=garageColor*(.036+.07*grazing+.21*strips);
   `
   }
   #include <opaque_fragment>`,
      )
  }
  return material
}

function lensMaterial() {
  // Opaque visor, with the lip, anti-fog insert and tear-off tabs on the
  // surface. Keep its reflection distinct from the team paint.
  const map = paint(1024, 256, (c, w, h) => {
    c.fillStyle = '#0c1726'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#0a0c14'
    c.fillRect(0, 0, w, 42)
    label(c, 'P I T    /    C R E W', 512, 20, 23, '#e0e7ed', 'cond')
    for (let i of [-1, 1]) {
      c.save()
      if (i === 1) {
        c.translate(w, 0)
        c.scale(-1, 1)
      }
      c.fillStyle = '#acbdc8'
      c.fillRect(172, 21, 192, 3)
      for (let j = 0; j < 8; j++) {
        c.fillStyle = '#8196a0'
        c.fillRect(177 + j * 7, 31, 4, 3)
      }
      c.beginPath()
      c.moveTo(40, 86)
      c.lineTo(104, 103)
      c.lineTo(105, 127)
      c.lineTo(35, 111)
      c.closePath()
      c.fillStyle = '#608498'
      c.fill()
      c.restore()
    }
    for (const [y, col] of [
      [41, '#7898bd'],
      [47, '#5e789d'],
      [242, '#38476c'],
      [249, '#94a5b9'],
    ]) {
      c.fillStyle = col
      c.fillRect(0, y, w, 1.6)
    }
  })
  return new T.MeshPhysicalMaterial({
    map,
    roughness: 0.053,
    metalness: 0.78,
    clearcoat: 0.95,
    clearcoatRoughness: 0.064,
    envMapIntensity: 1.32,
  })
}
// Project sleeves and torso folds in garment coordinates so thread and
// creases bend with the elbows. Darken compressed valleys independently
// of the albedo: team art should not displace or emboss the suit.
function weave(body) {
  const map = paint(
    body ? 1024 : 512,
    768,
    (c, w, h) => {
      c.fillStyle = '#888888'
      c.fillRect(0, 0, w, h)
      const ridge = (x, y, angle, span, size, strength) => {
        c.save()
        c.translate(x, y)
        c.rotate(angle)
        c.scale(span, size)
        c.globalAlpha = strength
        const g = c.createLinearGradient(0, -1, 0, 1)
        for (const [t, color] of [
          [0, '#8a8a8a00'],
          [0.27, '#c5c5c588'],
          [0.46, '#d2d2d2'],
          [0.58, '#424242'],
          [0.72, '#68686890'],
          [1, '#89898900'],
        ])
          g.addColorStop(t, color)
        c.fillStyle = g
        c.beginPath()
        c.moveTo(-1, 0)
        c.bezierCurveTo(-0.32, -0.89, -0.24, -1.17, 1, 0.18)
        c.bezierCurveTo(0.23, 0.37, 0.18, 1.38, -1, 0)
        c.closePath()
        c.fill()
        c.restore()
      }
      const pinch = body
        ? [62, 272, 356, 474, 524, 675]
        : [70, 159, 299, 376, 412, 478, 551, 683, 741]
      for (let j = 0; j < pinch.length; j++) {
        for (let i = 0; i < (body ? 11 : 7); i++) {
          const a = 27.89 * i + 72.494 * j
          const x = ((i + 0.6 + 0.49 * Math.sin(a)) * w) / (body ? 11 : 7)
          const y = pinch[j] + 24 * Math.cos(a * 3.1)
          const width = 54 + 22 * Math.cos(a * 0.65)
          const angle = 0.39 * Math.sin(2.35 * a)
          const scale = j === 1 ? 0.48 : 0.76
          for (const X of [x, x > w / 2 ? x - w : x + w]) {
            ridge(X, y, angle, width, 17 + 6 * Math.sin(a), scale)
            ridge(X + 5, y - 9, angle + 0.14, width * 0.75, 8, scale * 0.62)
          }
        }
      }
      // Ripstop flash and stitched panel joins. Gentle rather than a grid.
      for (let x = 0; x < w; x += 4) {
        c.fillStyle = '#ababab32'
        c.fillRect(x, 0, 2, h)
        c.fillStyle = '#55555530'
        c.fillRect(x + 1, 0, 1, h)
      }
      for (let y = 0; y < h; y += 3) {
        c.fillStyle = '#39393918'
        c.fillRect(0, y, w, 1)
      }
      for (const y of body ? [67, 550, 666] : [89, 311, 508, 702]) {
        c.fillStyle = '#535353'
        c.fillRect(0, y - 2, w, 2)
        c.fillStyle = '#bbb'
        c.fillRect(0, y, w, 2)
        for (let j = 0; j < w; j += 8) {
          c.fillStyle = '#ddd'
          c.fillRect(j, y - 5, 5, 2)
          c.fillStyle = '#444'
          c.fillRect(j, y + 3, 5, 2)
        }
      }
    },
    true,
  )
  map.wrapS = T.RepeatWrapping
  return map
}
function fabric(mat, bumpMap) {
  const cloth = mat.clone()
  cloth.bumpMap = bumpMap
  cloth.bumpScale = 0.87
  cloth.roughness = 0.93
  cloth.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <map_fragment>',
      `
    #include <map_fragment>
    float fold=texture2D(bumpMap,vBumpMapUv).r;
    diffuseColor.rgb*=clamp(.91+(fold-.535)*1.54,.43,1.18);
   `,
    )
  }
  return cloth
}

export function finishKit() {
  const environment = garage(),
    ids = callSigns()
  const cache = new Map(),
    body = weave(true),
    arm = weave(false)
  const lens = reflect(lensMaterial(), environment, true)
  const trim = new T.MeshStandardMaterial({
    roughness: 0.39,
    metalness: 0.24,
    vertexColors: true,
  })
  const wrap = collar()
  return {
    lens,
    trim,
    wrap,
    coat(kit) {
      if (!cache.has(kit)) {
        const lid = kit.shell.clone()
        lid.roughness = 0.23
        lid.clearcoat = 0.92
        lid.clearcoatRoughness = 0.116
        lid.vertexColors = true
        cache.set(kit, {
          shell: reflect(lid, environment, false, ids),
          suit: fabric(kit.suit, body),
          sleeve: fabric(kit.sleeve, arm),
          pants: fabric(kit.pants, arm),
        })
      }
      return cache.get(kit)
    },
  }
}
