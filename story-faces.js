// Sculpted from the MakeHuman CC0 base mesh, core modifiers and system assets.
// https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.md
// https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html
import * as T from 'three'
import { inflateSync, strFromU8 } from 'fflate'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
const V = (x, y, z) => new T.Vector3(x, y, z)
const sides = [-1, 1]
let bundle
const textures = new Map()
function texture(key) {
  if (!textures.has(key)) {
    const t = new T.TextureLoader().load(
      'data:image/webp;base64,' + bundle.maps[key],
    )
    t.colorSpace = T.SRGBColorSpace
    t.anisotropy = 4
    textures.set(key, t)
  }
  return textures.get(key)
}
function loadGeometry(data) {
  const { pos, idx, uv, ...motion } = data
  const geo = new T.BufferGeometry()
  const attribute = (values) =>
    new T.BufferAttribute(
      Float32Array.from(values, (x) => x * 0.00001),
      3,
    )
  geo.setAttribute('position', attribute(pos))
  geo.setIndex(idx)
  geo.setAttribute(
    'uv',
    new T.BufferAttribute(
      Float32Array.from(uv, (x) => x / 65535),
      2,
    ),
  )
  geo.computeVertexNormals()
  const shapes = Object.entries(motion)
  if (shapes.length) {
    const { position, normal } = geo.attributes
    const base = position.array.slice(),
      rest = normal.array.slice()
    const moving = []
    // Only store vertices reached by this shape, plus neighbours whose normals
    // change. Dense morph textures for 42 channels would duplicate the full
    // head for each target, including ears, scalp and neck.
    for (const [key, runs] of shapes) {
      position.array.set(base)
      for (let j = 0; j < runs.length;) {
        let offset = 3 * runs[j++]
        const end = offset + 3 * runs[j++]
        while (offset < end) position.array[offset++] += runs[j++] * 0.00001
      }
      geo.computeVertexNormals()
      const active = []
      for (let i = 0; i < base.length; i += 3) {
        const x = position.array[i] - base[i],
          y = position.array[i + 1] - base[i + 1],
          z = position.array[i + 2] - base[i + 2]
        const u = normal.array[i] - rest[i],
          v = normal.array[i + 1] - rest[i + 1],
          w = normal.array[i + 2] - rest[i + 2]
        if (x || y || z || u || v || w) active.push(i, x, y, z, u, v, w)
      }
      moving.push({ key, table: new Float32Array(active), weight: NaN })
    }
    position.array.set(base)
    normal.array.set(rest)
    position.setUsage(T.DynamicDrawUsage)
    normal.setUsage(T.DynamicDrawUsage)
    geo.computeBoundingSphere()
    geo.boundingSphere.radius += 0.035
    geo.setAttribute('bindPosition', new T.BufferAttribute(base, 3))
    const xyz = position.array,
      n = normal.array
    geo.pose = (weights) => {
      let dirty = false
      for (const channel of moving) {
        const next = weights[channel.key] || 0
        if (next !== channel.weight) dirty = true
        channel.weight = next
      }
      if (!dirty && !geo.bendNeck) return
      xyz.set(base)
      n.set(rest)
      for (const { weight, table } of moving) {
        if (!weight) continue
        for (let j = 0; j < table.length; j += 7) {
          const i = table[j]
          xyz[i] += table[j + 1] * weight
          xyz[i + 1] += table[j + 2] * weight
          xyz[i + 2] += table[j + 3] * weight
          n[i] += table[j + 4] * weight
          n[i + 1] += table[j + 5] * weight
          n[i + 2] += table[j + 6] * weight
        }
      }
      position.needsUpdate = normal.needsUpdate = true
    }
  }
  return geo
}
// Anchor the base of the neck to the suit and let rotation taper through
// the cervical spine. Include this in the shadow pass by updating geometry.
// The chin is deliberately excluded, so a deep nod preserves articulation.
function collar(geo, head) {
  const { position, normal, bindPosition } = geo.attributes
  const mix = T.MathUtils.smoothstep
  const rows = []
  for (let i = 0; i < position.count; i++) {
    const y = bindPosition.getY(i),
      z = bindPosition.getZ(i)
    const nape = 1 - mix(z, 0.037, 0.066)
    const amount = nape * mix(-y, 0.038, 0.104)
    if (amount > 0.0001) rows.push([i, amount])
  }
  geo.bendNeck = true
  const inverse = new T.Quaternion(),
    a = V(),
    b = V(),
    offset = V()
  return () => {
    inverse.copy(head.quaternion).invert()
    offset.set(0, 0.609, 0).sub(head.position)
    for (const [i, w] of rows) {
      a.fromBufferAttribute(position, i)
      b.copy(a).add(offset).applyQuaternion(inverse)
      a.lerp(b, w)
      position.setXYZ(i, a.x, a.y, a.z)
      a.fromBufferAttribute(normal, i)
      b.copy(a).applyQuaternion(inverse)
      a.lerp(b, w).normalize()
      normal.setXYZ(i, a.x, a.y, a.z)
    }
  }
}
function radio(root) {
  const parts = new Map()
  const mat = (color, roughness, metalness) =>
    new T.MeshStandardMaterial({ color, roughness, metalness })
  const rubber = mat(0x12151b, 0.62, 0.03),
    shell = mat(0x25282e, 0.31, 0.29),
    alloy = mat(0x606369, 0.29, 0.75),
    steel = mat(0xc5cacf, 0.33, 0.84),
    leather = mat(0x0a0d11, 0.89, 0.05),
    scarlet = mat(0xc01b23, 0.42, 0.02)
  function add(m, g, p) {
    const mesh = new T.Mesh(g, m)
    mesh.position.set(...p)
    if (!parts.has(m)) parts.set(m, [])
    parts.get(m).push(mesh)
    return mesh
  }
  const rounded = (m, p, w, h, d, r) =>
    add(m, new RoundedBoxGeometry(w, h, d, 3, r), p)
  const arc = (m, pts, r, n = 32) =>
    add(
      m,
      new T.TubeGeometry(
        new T.CatmullRomCurve3(pts.map((p) => V(...p))),
        n,
        r,
        8,
      ),
      [0, 0, 0],
    )
  const disc = (m, p, r, l, vertical = 1) => {
    const o = add(m, new T.CylinderGeometry(r, r, l, 40), p)
    o.rotation.z = Math.PI / 2
    o.scale.x = vertical
    return o
  }
  for (const s of sides) {
    const ear = (m, x, w, h, d, r) =>
      (rounded(m, [x * s, 0.001, 0], w, h, d, r).rotation.x = -0.19)
    ear(leather, 0.083, 0.028, 0.103, 0.084, 0.021)
    ear(shell, 0.097, 0.014, 0.097, 0.078, 0.02)
    ear(rubber, 0.106, 0.016, 0.088, 0.074, 0.014)
    ear(shell, 0.113, 0.016, 0.077, 0.063, 0.018)
    disc(rubber, [0.122 * s, 0.001, 0.001], 0.024, 0.004, 1.29)
    disc(alloy, [0.124 * s, 0.001, 0.001], 0.019, 0.001, 1.29)
    disc(shell, [0.125 * s, 0.001, 0.001], 0.0184, 0.002, 1.29)
    for (let j = -3; j <= 3; j++)
      rounded(
        leather,
        [s * 0.126, 0.001 + j * 0.003, 0],
        0.0015,
        0.001,
        0.021 - Math.abs(j) * 0.002,
        0.0003,
      )
    for (const k of sides) {
      arc(
        alloy,
        [
          [0.102 * s, 0.007, 0.034 * k],
          [0.104 * s, 0.039, 0.029 * k],
          [0.105 * s, 0.06, 0.013 * k],
          [0.097 * s, 0.084, 0.008 * k],
        ],
        0.00175,
      )
      disc(steel, [0.105 * s, 0.007, 0.034 * k], 0.004, 0.008)
      disc(rubber, [0.109 * s, 0.007, 0.034 * k], 0.002, 0.002)
    }
    rounded(
      rubber,
      [s * 0.099, 0.078, 0],
      0.014,
      0.026,
      0.033,
      0.005,
    ).rotation.z = s * 0.35
    rounded(
      scarlet,
      [s * 0.102, 0.072, 0.001],
      0.012,
      0.002,
      0.032,
      0.001,
    ).rotation.z = s * 0.35
  }
  const band = [
    [-0.098, 0.08, 0],
    [-0.08, 0.122, 0],
    [-0.046, 0.14, 0],
    [0, 0.148, 0],
    [0.046, 0.14, 0],
    [0.08, 0.122, 0],
    [0.098, 0.08, 0],
  ]
  for (let j = -2; j <= 2; j++)
    arc(
      j === -2 || j === 2 ? shell : rubber,
      band.map(([x, y]) => [x, y, j * 0.006]),
      0.006,
    )
  disc(shell, [0.108, -0.016, 0.027], 0.01, 0.015)
  arc(
    rubber,
    [
      [0.108, -0.016, 0.027],
      [0.1, -0.018, 0.059],
      [0.079, -0.032, 0.102],
      [0.055, -0.043, 0.125],
      [0.051, -0.052, 0.115],
    ],
    0.003,
  )
  rounded(leather, [0.046, -0.051, 0.114], 0.035, 0.021, 0.021, 0.01)
  for (const [m, list] of parts) {
    const all = list.map((o) => {
      o.updateMatrix()
      return (
        o.geometry.index ? o.geometry.toNonIndexed() : o.geometry
      ).applyMatrix4(o.matrix)
    })
    const mesh = new T.Mesh(mergeGeometries(all), m)
    mesh.castShadow = mesh.receiveShadow = true
    root.add(mesh)
  }
}
// Head-local masks stay pinned to the unposed surface as it moves.
function complexion(mesh, fem) {
  const g = mesh.geometry,
    p = g.attributes.position,
    n = g.attributes.normal
  const shades = new Float32Array(p.count * 3),
    stubble = new Float32Array(p.count)
  const ramp = (x, a, b) => T.MathUtils.smoothstep(x, a, b)
  const gauss = (x, y) => Math.exp(-x * x - y * y)
  for (let i = 0; i < p.count; i++) {
    const x = Math.abs(p.getX(i) * 1000),
      y = p.getY(i) * 1000,
      z = p.getZ(i) * 1000
    const h = y + (fem ? 44 : 52),
      d = z - (fem ? 0 : 9)
    const face = ramp(d, 24, 64)
    const eye = gauss((x - 30) / 21, (y - 18) / 14) * face
    const cheek = gauss((x - 35) / 17, (y + 10) / 17) * face
    const lip = gauss(x / 24, h / 9) * ramp(d, 90, 100)
    const mouth =
      (1 - ramp(d, 80 - x * 0.16, 95 - x * 0.16)) *
      (1 - ramp(x, 18, 31)) *
      (1 - ramp(Math.abs(h), 11, 24)) *
      face
    const nostril =
      gauss((x - 9) / 5.9, (y + (fem ? 20 : 26)) / 4.7) *
      ramp(d, 92, 102) *
      Math.max(0, -n.getY(i))
    const under = 1 - ramp(y, -104, -70)
    const temple = ramp(x, 45, 68) * ramp(y, 21, 44)
    const fatigue =
      gauss((x - 31) / 17, (y - 7 + 0.021 * (x - 31) ** 2) / 2.4) * face
    const fold =
      gauss((x - (16 + 0.4 * Math.max(0, -h + 20))) / 2.7, (h - 8) / 16) * face
    const k =
      1 -
      (fem ? 0.11 : 0.096) * fatigue -
      0.068 * fold -
      0.135 * eye -
      0.19 * under -
      0.96 * mouth -
      0.69 * nostril -
      0.21 * temple
    shades.set(
      [
        k * (1 + 0.033 * cheek - 0.053 * lip),
        k * (1 - 0.097 * cheek - 0.36 * lip - 0.095 * eye),
        k * (1 - 0.11 * cheek - 0.32 * lip - 0.062 * eye),
      ],
      3 * i,
    )
    if (!fem) {
      const beard =
        ramp(
          -h,
          1 - Math.max(0, x - 18) * 0.97,
          19 - Math.max(0, x - 18) * 0.76,
        ) *
        (1 - ramp(-y, 90, 119))
      const moustache = gauss(x / 23, (h - 12 + 0.009 * x * x) / 5.4) * 1.21
      const burns =
        ramp(x, 47, 64) * (1 - ramp(y, -4, 21)) * (1 - ramp(d, 21, 58))
      stubble[i] =
        Math.max(
          burns * ramp(d, 6, 24),
          Math.min(1, beard + 1.26 * moustache) * ramp(d, 3, 35),
        ) *
        (1 - ramp(lip, 0.21, 0.58)) *
        (1 - mouth) *
        (1 - ramp(x, 64, 73)) *
        (1 - ramp(-y, 78, 105))
    }
  }
  g.setAttribute('color', new T.BufferAttribute(shades, 3))
  g.setAttribute('growth', new T.BufferAttribute(stubble, 1))
  mesh.material.vertexColors = true
  // Fine compression lines follow the unmorphed surface independently on
  // the two halves of the face. They soften again when the muscle releases.
  const left = new T.Vector4(0, 0, 0, 0),
    right = left.clone()
  mesh.material.onBeforeCompile = (shader) => {
    shader.uniforms.strainL = { value: left }
    shader.uniforms.strainR = { value: right }
    shader.uniforms.lipLine = { value: fem ? 44.75 : 52.55 }
    shader.vertexShader =
      'attribute vec3 bindPosition; attribute float growth; varying vec4 vSkin;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvSkin=vec4(bindPosition,growth);',
      )
    shader.fragmentShader =
      'varying vec4 vSkin; uniform vec4 strainL, strainR; uniform float lipLine;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
    vec3 q=fract(floor(vSkin.xyz*vec3(3530.,2390.,2700.))*.1031);
    q+=dot(q,q.yzx+33.33);
    float pore=fract((q.x+q.y)*q.z);
    // Fade subpixel detail as the lens pulls away. Anchor pores and stubble
    // in rest space so neither crawls across the lips during a performance.
    float detail=1.-smoothstep(.42,1.25,length(fwidth(vSkin.xyz))*1000.);
    pore=mix(.5,pore,detail);
    float whisker=smoothstep(.60,.94,pore)*vSkin.w;
    float mark=1.-smoothstep(.00019,.00082,length(vSkin.xyz-vec3(.032,-.018,.086)));
    vec3 mm=vSkin.xyz*1000.;
    float x0=abs(mm.x), y0=mm.y, h0=mm.y+lipLine;
    vec4 compression=mix(strainR,strainL,smoothstep(-8.,8.,mm.x));
    float forehead=y0+.0031*x0*x0-.62*sin(mm.x*.18);
    float arc=min(abs(forehead-52.),abs(forehead-57.));
    float lift=(1.-smoothstep(0.,1.1,arc))*(1.-smoothstep(9.,39.,x0));
    float browPinch=abs(x0-3.2-max(0.,y0-31.)*.21);
    float knit=(1.-smoothstep(0.,1.5,browPinch))*(1.-smoothstep(1.,12.,abs(y0-35.)));
    float crows=abs(abs(y0-15.)-.26*(x0-43.));
    float lid=(1.-smoothstep(0.,1.2,crows))*(1.-smoothstep(2.,9.,abs(x0-51.)));
    float valley=abs(x0-26.+.38*h0+.005*(h0-11.)*(h0-11.));
    float smile=(1.-smoothstep(0.,2.7,valley))*(1.-smoothstep(3.,18.,abs(h0-10.)));
    float lines=dot(compression,vec4(.145*lift,.21*knit,.215*lid,.24*smile));
    diffuseColor.rgb*=1.-mark*.43-lines*smoothstep(38.,68.,mm.z);
    diffuseColor.rgb*=vec3(.96+pore*.08)*(1.0-vec3(.5,.47,.4)*vSkin.w-whisker*.21);
    float central=(1.-smoothstep(12.,32.,x0)) * smoothstep(-45.,-20.,y0);
    float mouthGloss=(1.-smoothstep(4.,9.,abs(h0))) * (1.-smoothstep(17.,29.,x0));
    float skinOil=max(central,mouthGloss)*smoothstep(68.,84.,mm.z);
   `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor+=.055*vSkin.w+.066*(pore-.5)-.14*skinOil;`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      vec2 skinBump=vec2(dFdx(pore),dFdy(pore));
      normal=normalize(normal+vec3(skinBump*.064*detail,0.));
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      // Keep a trace of warm scattered light across the shadow terminator.
      float edgeGlow=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),2.);
      // Soft colour transport around the helix and temple. Keep the
      // jawline occluded where it runs into the neck and collar.
      float ear=smoothstep(.055,.076,abs(vSkin.x))*(1.-smoothstep(.018,.05,vSkin.z));
      float neck=(1.-smoothstep(-.12,-.065,vSkin.y))*(1.-smoothstep(.028,.07,vSkin.z));
      outgoingLight+=diffuseColor.rgb*vec3(.102,.052,.047)*(.55+edgeGlow+ear*1.34);
      outgoingLight*=1.-.28*neck;
      #include <opaque_fragment>`,
        )
  }
  return (weights) => {
    for (const side of ['Left', 'Right']) {
      const target = side === 'Left' ? left : right
      target.set(
        0.6 * weights['browInnerUp' + side] +
          0.4 * weights['browOuterUp' + side],
        weights['browDown' + side],
        0.65 * weights['eyeSquint' + side] +
          0.35 * weights['cheekSquint' + side],
        Math.min(
          1,
          weights['mouthSmile' + side] + 0.4 * weights['noseSneer' + side],
        ),
      )
    }
  }
}
function locks(root, fem) {
  // Tapered bundles, a few fine fibres and shorter wisps break up the hairline.
  let seed = fem ? 624927 : 15753
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const vertices = [],
    normals = [],
    colors = [],
    idx = []
  const v = (points) => points.map((p) => V(...p))
  function strand(keys, radius, shade) {
    const line = new T.CatmullRomCurve3(v(keys))
    const n = radius < 0.0004 ? 9 : radius < 0.0011 ? 16 : 24,
      k = radius < 0.0011 ? 3 : 5
    line.arcLengthDivisions = n * 2
    const frames = line.computeFrenetFrames(n, false)
    const base = vertices.length / 3,
      c = new T.Color(fem ? 0x37211b : 0x201718).multiplyScalar(shade)
    for (let j = 0; j <= n; j++) {
      const u = j / n,
        center = line.getPointAt(u),
        r =
          radius *
          (0.12 +
            0.88 * Math.pow(Math.sin(Math.PI * Math.pow(u, 1.16)), 0.66)) *
          (1 - u * 0.67)
      const tint = 0.55 + 0.51 * Math.sin(Math.PI * u) + 0.36 * u
      for (let a = 0; a < k; a++) {
        const m = (a * 2 * Math.PI) / k
        const normal = frames.normals[j]
          .clone()
          .multiplyScalar(Math.sin(m))
          .addScaledVector(frames.binormals[j], Math.cos(m))
        vertices.push(...center.clone().addScaledVector(normal, r).toArray())
        normals.push(...normal.toArray())
        colors.push(c.r * tint, c.g * tint, c.b * tint)
        if (j) {
          const i = base + (j - 1) * k + a,
            l = base + (j - 1) * k + ((a + 1) % k)
          idx.push(i, i + k, l, l, i + k, l + k)
        }
      }
    }
  }
  function curl(points, width) {
    strand(points, width, 0.54 + rand() * 0.77)
    for (let a = 0; a < 2; a++) {
      const shift = (rand() - 0.5) * 0.006
      strand(
        points.map(([x, y, z], i) => [
          x + shift + (rand() - 0.5) * 0.005,
          y + 0.001 + rand() * 0.003,
          z + (0.001 + rand() * 0.003),
        ]),
        0.00045 + rand() * 0.00047,
        0.86 + rand() * 1.51,
      )
    }
  }
  if (!fem) {
    for (let i = 0; i < 139; i++) {
      const x = (rand() - 0.5) * 0.14,
        w = Math.abs(x) / 0.07,
        z = rand() * 0.096 - 0.037,
        k = rand() - 0.5
      const y =
        0.132 -
        0.044 * w * w -
        0.021 * ((z - 0.026) / 0.07) ** 2 +
        rand() * 0.01
      curl(
        [
          [x, y - 0.017, z],
          [x - 0.009, y + 0.001, z + 0.007],
          [x + 0.025 * k, y + 0.008, z + 0.023],
          [x + 0.011, y - 0.001, z + 0.037],
          [x + 0.008, y - 0.021, z + 0.041],
        ],
        0.0041 + rand() * 0.0042,
      )
    }
    for (const side of sides)
      for (let i = 0; i < 26; i++) {
        const z = 0.063 - rand() * 0.143,
          y = 0.105 - Math.abs(z) * 0.426 + rand() * 0.014
        const r = 0.074 - z * z * 2.9
        curl(
          [
            [side * (r - 0.024), y - 0.002, z - 0.007],
            [side * (r - 0.009), y + 0.01, z - 0.016],
            [side * r, y, z],
            [side * (r + 0.003), y - 0.014, z + 0.014],
            [side * (r - 0.002), y - 0.023, z + 0.004],
          ],
          0.0026 + rand() * 0.0022,
        )
      }
    // Irregular overlapping arcs carry the curls from crown to fringe.
    for (let i = 0; i < 76; ++i) {
      const x = (rand() - 0.5) * 0.131,
        w = x / 0.07,
        y = 0.124 - 0.037 * w * w + rand() * 0.012,
        z = 0.088 - 0.036 * w * w + rand() * 0.01,
        turn = (rand() - 0.36) * 0.033
      curl(
        [
          [x, y - 0.021, z - 0.046],
          [x - 0.008, y, z - 0.034],
          [x - turn * 0.6, y + 0.004, z - 0.016],
          [x + turn, y - 0.011, z + 0.006],
          [x + turn * 0.94 - 0.004, y - 0.03, z + 0.008],
          [x - 0.002, y - 0.034, z - 0.002],
        ],
        0.0045 + rand() * 0.0042,
      )
    }
    for (let i = 0; i < 59; i++) {
      const x = (i / 58 - 0.5) * 0.12,
        w = x / 0.06,
        z = 0.101 - 0.035 * w * w,
        y = 0.105 - 0.029 * w * w + rand() * 0.008,
        k = rand() - 0.5
      const end = 0.064 + rand() * 0.026 - 0.01 * w * w
      curl(
        [
          [x - 0.009, y - 0.006, z - 0.033],
          [x - 0.013, y + 0.004, z - 0.02],
          [x + 0.021 * k, y - 0.007, z - 0.003],
          [x + 0.016 * k + 0.004, (y + end) / 2, z + 0.006],
          [x + 0.02 * k, end, z + 0.006],
          [x + 0.015 * k - 0.004, end - 0.001, z + 0.003],
        ],
        0.0026 + rand() * 0.0029,
      )
    }
  } else {
    // The part continues over the crown underneath the comms band.
    for (let i = 0; i < 44; ++i) {
      const u = i / 43,
        z = 0.008 + 0.047 * u,
        x = 0.013 * u
      curl(
        [
          [0.03, 0.126 - 0.018 * u, z],
          [0.007, 0.144 - 0.022 * u, z + 0.015],
          [-0.033 + x, 0.134 - 0.026 * u, z + 0.032],
          [-0.065 + x, 0.112 - 0.026 * u, z + 0.039],
          [-0.081 + x, 0.071 - 0.026 * u, z + 0.028],
        ],
        0.002 + rand() * 0.002,
      )
    }
    for (let i = 0; i < 79; i++) {
      const h = rand() * 0.054 - 0.04,
        k = rand() * 0.018 - 0.006,
        w = rand()
      curl(
        [
          [0.025 + k, 0.115 + h * 0.35, 0.06],
          [0.008 + k, 0.108 + h * 0.66, 0.091 - h * 0.36],
          [-0.017 + k, 0.093 + h * 0.84, 0.097 - h * 0.26],
          [-0.046 + k, 0.073 + h * 0.87, 0.092 - h * 0.29],
          [-0.067 + k * 0.49, 0.043 + h * 0.72, 0.066 + k],
          [-0.074 + k * 0.46, 0.011 + h, 0.048 + k],
        ],
        0.0016 + w * 0.0031,
      )
    }
    for (let i = 0; i < 16; i++) {
      const h = rand() * 0.022 - 0.014,
        k = rand() * 0.011 - 0.005
      strand(
        [
          [0.027 + k, 0.111, 0.074],
          [0.003 + k, 0.089 + h, 0.105],
          [-0.028 + k, 0.066 + h, 0.104],
          [-0.057 + k, 0.045 + h, 0.083],
          [-0.064 + k, 0.013 + h, 0.061],
          [-0.064 + k, -0.016 + h, 0.061],
        ],
        0.00042 + rand() * 0.0008,
        0.88 + rand() * 0.68,
      )
    }
    for (let i = 0; i < 37; i++) {
      const h = rand() * 0.033 - 0.024,
        k = rand() * 0.015 - 0.007
      curl(
        [
          [0.019 + k, 0.117 + h * 0.6, 0.066],
          [0.037 + k, 0.107 + h, 0.081 - h * 0.52],
          [0.058 + k, 0.086 + h, 0.074 - h * 0.46],
          [0.073 + k, 0.054 + h, 0.043],
          [0.073 + k, 0.032 + h, 0.021],
        ],
        0.0022 + rand() * 0.0029,
      )
    }
  }
  // Fine tapered hairs soften the silhouette where the groom meets the skin.
  // Keep these in the same draw call as the larger locks.
  for (const side of sides) {
    if (fem) {
      for (let i = 0; i < 74; i++) {
        const span = rand(),
          x = 0.057 + span * 0.009,
          z = 0.063 - span * 0.013
        const offset = 0.006 * (rand() - 0.5)
        strand(
          [
            [side * (x - 0.008), 0.066 + offset, z],
            [side * (x + 0.0005), 0.048 + offset, z + 0.004],
            [side * (x + 0.003), 0.017, z + 0.002],
            [side * (x + 0.006), -0.016, z + offset],
            [side * (x + 0.009), -0.043 + offset, z - 0.006],
            [side * (x + 0.005), -0.052 - rand() * 0.034, z - 0.016],
          ],
          0.00017 + rand() * 0.00021,
          1.1 + rand() * 1.9,
        )
      }
    } else {
      for (let i = 0; i < 180; i++) {
        const t = rand(),
          y = 0.002 + t * 0.075
        const z = 0.041 + 0.038 * t * t - rand() * 0.024
        const x = 0.074 - Math.max(0, z - 0.031) * 0.35
        const k = rand() * 0.004
        strand(
          [
            [side * (x - 0.004), y + 0.011, z - 0.007],
            [side * (x + 0.001), y + 0.006, z],
            [side * (x + k), y, z + 0.002],
            [side * (x + k - 0.002), y - 0.006 - rand() * 0.008, z + 0.003],
          ],
          0.00018 + rand() * 0.00021,
          0.75 + rand() * 2.4,
        )
      }
    }
  }
  if (fem)
    for (let i = 0; i < 55; i++) {
      const d = rand() - 0.91
      const edge = 0.007 * d
      strand(
        [
          [0.025 + edge, 0.099, 0.07],
          [0.012 + edge, 0.081 + 0.018 * d, 0.107],
          [-0.009 + edge, 0.062 + 0.022 * d, 0.115],
          [-0.036 + edge, 0.048 + 0.026 * d, 0.11],
          [-0.056 + edge, 0.03 + 0.032 * d, 0.083],
          [-0.06 + edge, 0.006 + 0.025 * d, 0.061],
        ],
        0.00015 + rand() * 0.00024,
        0.9 + rand() * 1.7,
      )
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(idx)
  const cap = new T.Mesh(
    g,
    new T.MeshStandardMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      roughness: 0.74,
    }),
  )
  cap.receiveShadow = cap.castShadow = true
  root.add(cap)
}

export function face(who) {
  if (!bundle)
    bundle = JSON.parse(
      strFromU8(
        inflateSync(
          Uint8Array.from(atob(DATA.faceRig), (c) => c.charCodeAt(0)),
        ),
      ),
    )
  const fem = who === 'mara',
    name = fem ? 'Mara' : 'Nico'
  const root = new T.Group(),
    moving = [],
    eyes = []
  const make = (part, key, traits) => {
    const geo = loadGeometry(bundle[who][part])
    const mesh = new T.Mesh(
      geo,
      new T.MeshStandardMaterial({ map: texture(key), ...traits }),
    )
    mesh.receiveShadow = true
    mesh.castShadow = part === 'skin' || part === 'hair'
    if (geo.pose) moving.push(geo.pose)
    root.add(mesh)
    return mesh
  }
  const skin = make('skin', who + 'skin', {
    roughness: 0.59,
    color: fem ? 0xf7e6d9 : 0xf2d9c9,
  })
  const creases = complexion(skin, fem)
  const bend = collar(skin.geometry, root)
  locks(root, fem)
  const teeth = make('teeth', 'teeth', {
    roughness: 0.52,
    color: 0xf4e7d6,
    emissiveMap: texture('teeth'),
    emissive: 0x2e2725,
  })
  const teethColor = teeth.geometry.attributes.position
  const shades = []
  for (let j = 0; j < teethColor.count; j++) {
    const a =
      0.27 +
      0.73 *
        T.MathUtils.smoothstep(
          teethColor.getZ(j),
          fem ? 0.074 : 0.083,
          fem ? 0.091 : 0.1,
        )
    const light = a * (teethColor.getY(j) < (fem ? -0.046 : -0.054) ? 0.77 : 1)
    shades.push(light, light * 0.92, light * 0.91)
  }
  teeth.geometry.setAttribute('color', new T.Float32BufferAttribute(shades, 3))
  teeth.material.vertexColors = true
  const throat = new T.Mesh(
    new T.SphereGeometry(1, 20, 16),
    new T.MeshStandardMaterial({ color: 0x280c11, roughness: 1 }),
  )
  throat.position.set(0, fem ? -0.049 : -0.056, fem ? 0.068 : 0.076)
  throat.scale.set(0.027, 0.018, 0.011)
  root.add(throat)

  make('brows', 'brows' + name, {
    roughness: 0.76,
    color: 0x4c3630,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  })
  make('lashes', 'lashes', {
    roughness: 0.74,
    color: 0x2b1712,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  })
  make('hair', 'hair' + name, {
    roughness: 0.9,
    color: fem ? 0x342620 : 0x775948,
    alphaTest: 0.36,
    side: T.DoubleSide,
  })
  for (const s of sides) {
    const eye = make('eye' + s, 'eye', {
      roughness: 0.235,
      color: 0xe5edf3,
      emissiveMap: texture('eye'),
      emissive: 0x5e6264,
      alphaTest: 0.28,
    })
    // The baked eye map is strongly red under the garage practicals. Keep
    // the pupil dark and bring out a hazel iris and a cooler sclera.
    eye.material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        float eyeLight=dot(diffuseColor.rgb,vec3(.30,.59,.11));
        float iris=1.-smoothstep(.08,.32,eyeLight);
        diffuseColor.rgb=mix(diffuseColor.rgb,eyeLight*vec3(1.19,1.05,.85),iris*.66);
      `,
      )
    }
    const center = fem
      ? V(0.02993 * s, 0.016, 0.06991)
      : V(0.0305 * s, 0.0182, 0.0805)
    eye.geometry.translate(-center.x, -center.y, -center.z)
    eye.position.copy(center)
    const glint = new T.Mesh(
      new T.SphereGeometry(0.00072, 10, 8),
      new T.MeshBasicMaterial({ color: 0xfff4dd }),
    )
    glint.scale.set(1.42, 0.68, 1)
    glint.position.set(-0.0025, 0.002, 0.01689)
    eye.add(glint)
    eyes.push(eye)
  }
  if (fem) {
    const set = new T.Group()
    radio(set)
    set.position.y = -0.004
    root.add(set)
  }
  // ARKit ordering is anatomical: Left is +X in the actor's local space.
  // A partial performance can drive individual regions alongside the existing
  // dialogue, gaze, emotional direction and procedural blink tracks.
  const weights = {}
  const sideNames = ['Left', 'Right']
  const unit = (x) => (Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0)
  function act({
    t = 0,
    open = 0,
    round = 0,
    wide = 0,
    blink = 0,
    eyeX = 0,
    eyeY = 0,
    brow = 0,
    smile = 0,
    capture,
  } = {}) {
    const c = capture || {}
    const seal = unit(c.mouthClose)
    const part = 1 - seal
    const jaw = unit(c.jawOpen ?? open) * (1 - 0.64 * seal)
    const funnel = unit(c.mouthFunnel ?? round)
    const pucker = unit(c.mouthPucker)
    const budget = Math.max(1, funnel + pucker)
    weights.jawOpen = jaw
    weights.jawSlide = unit(c.jawLeft) - unit(c.jawRight)
    weights.jawForward = unit(c.jawForward)
    weights.mouthSlide = unit(c.mouthLeft) - unit(c.mouthRight)
    weights.mouthSeal = jaw * seal
    weights.mouthFunnel = (funnel / budget) * part
    weights.mouthPucker = (pucker + funnel * seal) / budget
    weights.mouthRollUpper = unit(c.mouthRollUpper)
    weights.mouthRollLower = unit(c.mouthRollLower)
    weights.mouthShrugUpper = unit(c.mouthShrugUpper) * part
    weights.mouthShrugLower = unit(c.mouthShrugLower)
    weights.cheekPuff = unit(c.cheekPuff)
    for (const side of sideNames) {
      const smilePull = unit(c['mouthSmile' + side] ?? smile)
      const frown = unit(c['mouthFrown' + side] ?? -smile)
      const shut = unit(
        c['eyeBlink' + side] ??
          blink + (1 - blink) * (0.11 * smilePull + 0.21 * Math.max(0, -eyeY)),
      )
      const squint = unit(c['eyeSquint' + side]) * (1 - shut)
      const lift = unit(brow + 0.17)
      weights['browInnerUp' + side] = unit(
        c['browInnerUp' + side] ?? c.browInnerUp ?? lift,
      )
      weights['browOuterUp' + side] = unit(c['browOuterUp' + side] ?? lift)
      weights['browDown' + side] = unit(c['browDown' + side] ?? -brow - 0.17)
      weights['eyeBlink' + side] = shut
      weights['eyeSquint' + side] = squint
      weights['eyeWide' + side] =
        unit(c['eyeWide' + side]) * (1 - shut) * (1 - squint)
      weights['cheekSquint' + side] = unit(c['cheekSquint' + side])
      weights['noseSneer' + side] = unit(c['noseSneer' + side])
      weights['mouthSmile' + side] = smilePull
      weights['mouthFrown' + side] = frown
      weights['mouthUpperUp' + side] = unit(c['mouthUpperUp' + side]) * part
      weights['mouthLowerDown' + side] = unit(c['mouthLowerDown' + side]) * part
      weights['mouthStretch' + side] = unit(c['mouthStretch' + side] ?? wide)
      weights['mouthPress' + side] = unit(c['mouthPress' + side])
      weights['mouthDimple' + side] = unit(c['mouthDimple' + side])
    }
    creases(weights)
    for (const pose of moving) pose(weights)
    if (root.parent) bend()
    for (const eye of eyes)
      eye.rotation.set(
        -eyeY * 0.2 + 0.004 * Math.sin(3.81 * t),
        eyeX * 0.235 -
          0.027 * Math.sign(eye.position.x) +
          0.006 * Math.tanh(Math.sin(2.18 * t) * 6),
        0,
        'YXZ',
      )
  }
  act()
  return { root, act }
}
