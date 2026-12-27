// Sculpted from the MakeHuman CC0 base mesh, core modifiers and system assets.
// https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.md
// https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html
import * as T from 'three'
import occlusion from './face-source/occlusion.json' with { type: 'json' }
import { inflateSync, strFromU8 } from 'fflate'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
const V = (x, y, z) => new T.Vector3(x, y, z)
const sides = [-1, 1]
let bundle
const textures = new Map()
// The hosted rig stays off the network until a scene actually starts.
// Decode the compressed response off the main thread where supported,
// and wait for both portraits' texture maps before starting the film clock.
export async function prepareFaces(signal, retry = false) {
  if (bundle || !DATA.faceRig.startsWith('./')) return
  const response = await fetch(DATA.faceRig, {
    signal,
    mode: 'same-origin',
    cache: retry ? 'reload' : 'default',
  })
  if (!response.ok) throw Error('Face rig unavailable')
  let decoder
  if (response.body && typeof DecompressionStream !== 'undefined') {
    try {
      decoder = new DecompressionStream('deflate-raw')
    } catch {
      // Older implementations only support zlib-wrapped DEFLATE.
    }
  }
  const data = decoder
    ? await new Response(response.body.pipeThrough(decoder)).json()
    : JSON.parse(
        strFromU8(inflateSync(new Uint8Array(await response.arrayBuffer()))),
      )
  if (signal.aborted) return
  // A stale or partial package must be retryable before meshes are cached.
  const parts = ['skin', 'teeth', 'lashes', 'brows', 'hair', 'eye1', 'eye-1']
  for (const cast of [data?.mara, data?.nico]) {
    for (const name of parts) {
      const part = cast?.[name]
      if (!part?.pos?.length || !part.idx?.length || !part.uv?.length)
        throw Error('Invalid face rig')
    }
  }
  const keys = [
    'eye',
    'lashes',
    'teeth',
    'maraskin',
    'nicoskin',
    'browsMara',
    'browsNico',
    'hairMara',
    'hairNico',
  ]
  const loader = new T.TextureLoader()
  const maps = await Promise.all(
    keys.map(async (key) => {
      const bytes = data.maps?.[key]
      if (!bytes) throw Error('Incomplete face textures')
      const texture = await loader.loadAsync('data:image/webp;base64,' + bytes)
      return [key, finishMap(texture)]
    }),
  )
  // Commit only the current activation. A skipped scene never replaces
  // textures that a newer request may already be displaying.
  if (signal.aborted || bundle) return
  for (const [key, map] of maps) textures.set(key, map)
  bundle = data
}
function finishMap(map) {
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
function texture(key) {
  if (!textures.has(key)) {
    const t = new T.TextureLoader().load(
      'data:image/webp;base64,' + bundle.maps[key],
    )
    textures.set(key, finishMap(t))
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
    // change. Dense morph textures for these channels would duplicate the full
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
  const cavities = occlusion[fem ? 'mara' : 'nico']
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
      gauss(
        (x - 31) / 16,
        (y - (fem ? 5.1 : 6.6) - 0.016 * (x - 31) ** 2) / 3.4,
      ) * face
    const fold =
      gauss((x - (16 + 0.4 * Math.max(0, -h + 20))) / 2.7, (h - 8) / 16) * face
    const k =
      1 -
      (fem ? 0.11 : 0.096) * fatigue -
      0.068 * fold -
      0.09 * eye -
      0.19 * under -
      0.96 * mouth -
      0.6 * nostril -
      0.21 * temple
    // Local colour bleed in skin softens the blue channel less than
    // the red one. Keep the deepest occlusion out of the moving lips.
    const cavity =
      ((cavities[i] ?? 0) / 255) * (1 - 0.62 * lip) * (1 - 0.38 * eye)
    const flush = gauss((x - 8) / 16, (y + 15) / 11) * face
    const chin = gauss(x / 21, (h + 13) / 4) * face
    const tint = Math.max(0.018, k) * (1 - 0.087 * chin)
    shades.set(
      [
        tint * (1 + 0.033 * cheek - 0.053 * lip) * (1 - 0.54 * cavity),
        tint *
          (1 - 0.12 * cheek - 0.34 * lip - 0.095 * eye - 0.088 * flush) *
          (1 - 0.72 * cavity),
        tint *
          (1 - 0.13 * cheek - 0.31 * lip - 0.062 * eye - 0.096 * flush) *
          (1 - 0.78 * cavity),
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
      const moustache = gauss(x / 23, (h - 12 + 0.009 * x * x) / 5.4) * 0.83
      const burns =
        ramp(x, 47, 64) * (1 - ramp(y, -4, 21)) * (1 - ramp(d, 21, 58))
      stubble[i] =
        Math.max(
          burns * ramp(d, 6, 24),
          Math.min(1, beard + 1.08 * moustache) * ramp(d, 3, 35),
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
      `varying vec4 vSkin;
       uniform vec4 strainL, strainR;
       uniform float lipLine;
       float profile(float x){return exp(-x*x);}
       // Continuous grain in facial coordinates remains attached to the
       // surface during speech and fades before it aliases in medium shots.
       float cell(vec2 p) {
         vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
         q+=dot(q,q.yzx+33.33);
         return fract((q.x+q.y)*q.z);
       }
       float skinNoise(vec2 p){
         vec2 ij=floor(p),f=fract(p);
         f=f*f*(3.-2.*f);
         return mix(mix(cell(ij),cell(ij+vec2(1.,0.)),f.x),
                    mix(cell(ij+vec2(0.,1.)),cell(ij+1.),f.x),f.y);
       }
` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
    vec3 mm=vSkin.xyz*1000.;
    float x0=abs(mm.x), y0=mm.y, h0=mm.y+lipLine;
    float male=smoothstep(46.,51.,lipLine);
    float frontZ=mm.z-9.*male;
    float frontMask=smoothstep(47.,80.,frontZ);
    float footprint=length(fwidth(mm));
    float detail=1.-smoothstep(.26,.85,footprint);
    vec2 skinUv=mm.xy + vec2(-sign(mm.x)*.24,-.14)*(mm.z-100.)*smoothstep(27.,57.,x0);
    float pore=(skinNoise(skinUv*2.62)-.5)*detail;
    float grain=skinNoise(skinUv*.99)-.5;
    float undertone=skinNoise(skinUv*.255)-.5;
    float growth=vSkin.w;
    float whisker=(.38+smoothstep(.016,.29,pore)*.82)*growth*detail;
    float mark=1.-smoothstep(.19,.82,length(mm-vec3(32.,-18.,86.)));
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
    // Keep the broad beard shadow in wider views. At close range the
    // relief resolves into individual, differently tinted follicles.
    diffuseColor.rgb*=1.-vec3(.42,.395,.337)*growth-.19*whisker;
    diffuseColor.rgb*=1.+.112*pore+.048*grain;
    diffuseColor.rgb*=1.+vec3(.054,-.031,-.063)*undertone*frontMask;
    float freckles=smoothstep(.16,.39,grain)*(1.-smoothstep(9.,26.,abs(y0-1.)))*frontMask;
    // Small irregular flecks on the upper cheeks break up the even albedo.
    vec2 field=skinUv*.45;
    vec2 loc=floor(field);
    float seed=cell(loc+3.);
    vec2 offset=.62*(vec2(cell(loc),cell(loc-5.))-.5);
    float radius=.13+.16*cell(loc+2.);
    float spot=(1.-smoothstep(radius*.38,radius,length(fract(field)-.5-offset)))*
      smoothstep(.65,.99,seed)*frontMask*profile((y0+4.)/14.)*smoothstep(9.,21.,x0);
    diffuseColor.rgb*=1.-vec3(.12,.225,.256)*spot*detail;
    diffuseColor.rgb*=1.-vec3(.105,.13,.148)*freckles*detail;

    // Rest-space eyelid margins travel with the scan. The lower lid is a
    // shallow convex roll, with a fine wet edge and a crease below it.
    float sx=x0-30.5;
    float under=y0-(10.53+1.8*male+.0175*sx*sx-.035*sx);
    float arcMask=(1.-smoothstep(6.3,13.3,abs(sx)))*frontMask;
    float rim=profile((under+.27)/.65)*arcMask;
    float crease=profile((under+3.84+.42*sin(.35*sx))/.73)*arcMask;
    float foldPad=profile((under+1.94)/1.34)*arcMask;
    diffuseColor.rgb*=1.+vec3(.12,.04,.017)*foldPad-vec3(.096,.141,.15)*crease;
    diffuseColor.rgb*=1.+vec3(.18,-.073,-.082)*rim;

    // Let the colour of the nostril fade into the actual cavity depth.
    // No projected mask on the side of the nose or at grazing angles.
    float nares=x0-9.25;
    float nostrilY=y0+19.+7.55*male+.18*nares;
    float inlet=profile(nares/4.56)*profile(nostrilY/3.21)*
      smoothstep(94.,100.,frontZ)*(1.-smoothstep(104.,110.,frontZ));
    float nose=profile((x0-10.)/9.)*profile((y0+15.+7.*male)/10.)*frontMask;
    diffuseColor.rgb*=1.-vec3(.42,.62,.66)*inlet;
    diffuseColor.rgb*=1.+vec3(.035,-.044,-.03)*nose;

    // Follow the Cupid's bow, vermilion roll and labial furrows. The
    // lip boundary narrows towards the commissures on both actors.
    float arch=7.56+1.35*profile((x0-5.)/3.75)-.013*x0*x0;
    float base=8.78-.0154*x0*x0;
    float border=min(arch-h0,base+h0);
    float outer=smoothstep(91.,99.,frontZ+.019*x0*x0)*(1.-smoothstep(19.,25.,x0));
    float lipMask=smoothstep(-1.31,1.62,border+.48*grain)*outer;
    float seam=profile(h0/1.06)*outer;
    float lowerLip=smoothstep(-.6,1.05,-h0)*lipMask;
    float gloss=profile((h0+3.05)/2.31)*lowerLip;
    float vermilion=profile((border+.27)/.89)*outer;
    float furrow=sin(mm.x*3.72+.41*h0+1.38*sin(mm.x*1.77)+.87*sin(h0*.41)+1.3*grain);
    float lipCuts=pow(max(furrow,0.),4.)*lipMask*(1.-smoothstep(.26,.78,fwidth(mm.x)));
    diffuseColor.rgb*=1.+vec3(.035,-.096,-.053)*lipMask;
    diffuseColor.rgb*=1.+vec3(.076,.04,.036)*vermilion-.095*lipCuts;
    diffuseColor.rgb*=1.-vec3(.21,.27,.23)*seam;
    float corners=profile((x0-22.8)/3.6)*profile((h0-.55)/2.6)*frontMask;
    diffuseColor.rgb*=1.-vec3(.24,.31,.29)*corners;
    float oil=(1.-smoothstep(10.,27.,x0))*smoothstep(-36.,-16.,y0)*frontMask;
   `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor+=.038*growth+.11*pore+.046*grain-.061*oil-.088*lipMask-.085*gloss-.17*rim;`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      vec2 skinBump=vec2(dFdx(pore),dFdy(pore));
      vec2 relief=vec2(dFdx(lipCuts),dFdy(lipCuts));
      normal=normalize(normal+vec3(skinBump*.145+relief*.078,0.));
      `,
        )
        .replace(
          '#include <lights_physical_fragment>',
          `#include <lights_physical_fragment>
           material.specularColor*=.788+.24*lipMask+.18*rim;
           material.specularF90*=.8;`,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      // Keep a trace of warm scattered light across the shadow terminator.
      float edgeGlow=pow(clamp(1.-dot(normal,normalize(vViewPosition)),0.,1.),2.);
      // Soft colour transport around the helix and temple. Keep the
      // jawline occluded where it runs into the neck and collar.
      float ear=smoothstep(.055,.076,abs(vSkin.x))*(1.-smoothstep(.018,.05,vSkin.z));
      float neck=(1.-smoothstep(-.12,-.065,vSkin.y))*(1.-smoothstep(.028,.07,vSkin.z));
      // Warm diffuse wrap at the terminator. Direct reflections are
      // kept separate so the wet lower lid and lower lip stay distinct.
      vec3 scatter=vec3(0.);
      #if NUM_DIR_LIGHTS > 0
        for(int i=0;i<NUM_DIR_LIGHTS;i++){
          float NL=dot(normal,directionalLights[i].direction);
          float wrap=smoothstep(-.56,.11,NL)*(1.-smoothstep(.07,.62,NL));
          scatter+=directionalLights[i].color*wrap;
        }
      #endif
      outgoingLight+=diffuseColor.rgb*(vec3(.018,.016,.015)*scatter+
        vec3(.078,.046,.038)*(.54+edgeGlow+ear*1.34));
      outgoingLight*=1.-inlet*.36;
      outgoingLight+=vec3(.047,.034,.035)*rim;
      // The fringe lies close to the temple. Occlusion falls off before
      // the edge of the hair so the individual hairs read in soft light.
      float partX=mm.x-17.;
      float fringe=mix(65.-max(0.,-partX)*.50-max(0.,partX)*.64,
        71.-.005*x0*x0,male);
      float roots=smoothstep(fringe-12.,fringe+6.,mm.y+grain*1.12)*frontMask;
      outgoingLight*=1.-roots*vec3(.41,.465,.505);
      outgoingLight*=1.-.34*neck;
      float oral=(1.-smoothstep(0.,10.,abs(h0)))*(1.-smoothstep(16.,24.,x0))*
       (1.-smoothstep(79.,92.,mm.z-(lipLine-44.75)));
      // The inner-mouth UV island faces away from the key light. Keep
      // transmitted colour at the edges but occlude the deep palate.
      float palate=smoothstep(.586,.606,vMapUv.x)*smoothstep(.77,.806,vMapUv.y)*
        smoothstep(21.,53.,mm.z);
      outgoingLight*=1.-.72*oral;
      outgoingLight*=1.-vec3(.934,.959,.97)*palate;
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
// One procedural atlas for both characters. Each lane contains curved
// individual fibres with varied thickness, root density and split ends.
// Keeping colour and coverage together allows hardware mip filtering in
// wider shots without swapping to a separate, darker material.
function fibreAtlas() {
  if (textures.has('fibres')) return textures.get('fibres')
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  let state = 41913
  const sample = () =>
    (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296
  for (let lane = 0; lane < 6; lane++) {
    const size = lane >> 1
    const count = [72, 50, 34][size]
    for (let i = 0; i < count; i++) {
      const centre = lane * 128 + 64
      const x = (sample() - 0.5) * 83
      const bend = sample() - 0.5
      const length = 382 + sample() * 125 - 0.54 * Math.abs(x) - size * 8
      const tone = Math.round(86 + sample() * 166)
      ctx.lineWidth = 1.28 + sample() * (1.03 + size * 0.76)
      ctx.strokeStyle = 'rgb(' + tone + ',' + tone + ',' + tone + ')'
      ctx.beginPath()
      const root = 4 + sample() * 25
      ctx.moveTo(centre + x * 0.61, root)
      ctx.bezierCurveTo(
        centre + x * 1.16,
        132,
        centre + x + bend * 17,
        318,
        centre + x * 0.87 + bend * 24,
        length,
      )
      ctx.stroke()
    }
  }
  const map = new T.CanvasTexture(canvas)
  map.anisotropy = 2
  textures.set('fibres', map)
  return map
}

function locks(root, fem) {
  // Tapered bundles and fine isolated wisps share one geometry and draw call.
  let seed = fem ? 624927 : 15753
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const vertices = [],
    normals = [],
    fibres = [],
    colors = [],
    idx = []
  const v = (points) => points.map((p) => V(...p))
  const uv = [],
    movement = []
  // A curved strip follows each authored centreline. Its width axis tracks
  // the skull, not the camera. Carry the previous frame over curls so the
  // two sides cannot swap when a lock turns out from the surface.
  function strand(keys, radius, shade) {
    const line = new T.CatmullRomCurve3(v(keys))
    const broad = radius > 0.00118
    const n =
      fem && keys.length > 4 ? 17 : broad ? 16 : radius > 0.0004 ? 12 : 9
    const lanes = broad ? 3 : 2
    const base = vertices.length / 3
    const c = new T.Color(fem ? 0x412c22 : 0x2c201c).multiplyScalar(shade)
    const phase = base * 1.814
    const group = (broad ? 0 : radius > 0.0004 ? 2 : 4) + (base % 7 > 3 ? 1 : 0)
    const width = radius * (broad ? (fem ? 1.46 : 1.35) : fem ? 1.05 : 1.26)
    const path = line.getPoints(n)
    const axis = V(),
      prev = V(),
      across = V(),
      up = V(),
      p = V(),
      normal = V()
    for (let j = 0; j <= n; j++) {
      const u = j / n,
        center = path[j]
      axis
        .copy(path[Math.min(n, j + 1)])
        .sub(path[Math.max(0, j - 1)])
        .normalize()
      up.set(center.x, center.y - 0.025, center.z + 0.006).normalize()
      across.crossVectors(up, axis)
      if (across.lengthSq() < 0.003) across.copy(j ? prev : V(1, 0, 0))
      across.normalize()
      if (j) {
        if (across.dot(prev) < 0) across.negate()
        across
          .lerp(prev, 0.58)
          .addScaledVector(axis, -across.dot(axis))
          .normalize()
      }
      prev.copy(across)
      const s =
        (0.18 + 0.82 * Math.sin(Math.PI * Math.pow(u, 0.86)) ** 0.68) *
        (1 - 0.33 * u)
      const tip = u * u * (broad ? 0.45 : 0.94)
      const tint = 0.41 + 0.61 * Math.sin(Math.PI * 0.91 * u) + 0.22 * u
      for (let a = 0; a < lanes; a++) {
        const f = a / (lanes - 1),
          k = 2 * f - 1
        p.copy(center)
          .addScaledVector(
            across,
            width * s * (k + 0.093 * Math.sin(u * 7 + phase)),
          )
          .addScaledVector(up, radius * s * (0.71 - 0.2 * k * k))
        normal
          .copy(up)
          .addScaledVector(across, 0.36 * k)
          .normalize()
        vertices.push(p.x, p.y, p.z)
        normals.push(normal.x, normal.y, normal.z)
        fibres.push(axis.x, axis.y, axis.z, shade)
        movement.push(tip, Math.sin(phase))
        colors.push(c.r * tint, c.g * tint, c.b * tint)
        uv.push((group + 0.027 + f * 0.946) / 6, 1 - u)
        if (j && a) {
          const q = base + j * lanes + a
          idx.push(q - lanes - 1, q - lanes, q, q - lanes - 1, q, q - 1)
        }
      }
    }
  }
  function curl(points, width) {
    strand(points, width * (fem ? 0.91 : 0.74), 0.68 + rand() * 0.78)
    for (let a = 0; a < 2; a++) {
      const shift = (rand() - 0.5) * 0.006
      strand(
        points.map(([x, y, z], i) => [
          x + shift + (rand() - 0.5) * 0.005,
          y + 0.001 + rand() * 0.003,
          z + (0.001 + rand() * 0.003),
        ]),
        0.00032 + rand() * 0.00041,
        0.86 + rand() * 1.51,
      )
    }
  }
  if (!fem) {
    // Successive rows overlap from the occiput to the brow. Each guide
    // curls slightly differently, but all follow the same growth direction.
    const crown = (x, z) => {
      const d = Math.abs(x) / 0.07
      return 0.148 - 0.022 * d * d - 0.02 * d ** 6 - 0.024 * (z / 0.092) ** 2
    }
    for (let row = 0; row < 5; row++) {
      for (let i = 0; i < 57; i++) {
        const x = (i + rand() - 28.5) * 0.00236
        const d = x / 0.071
        const z = -0.076 + 0.031 * row + 0.014 * (rand() - 0.5) - 0.008 * d * d
        const lift = 0.006 * rand()
        const sweep = 0.014 - 0.008 * d - 0.007 * d * d
        const bend = 0.008 * (rand() - 0.5)
        const point = (dx, dz, dy) => [
          x + dx,
          crown(x + dx, z + dz) + lift + dy,
          z + dz,
        ]
        curl(
          [
            point(-0.004, -0.012, -0.026),
            point(-0.002, 0, -0.008),
            point(0.005 + bend, 0.013, 0.001),
            point(sweep + bend, 0.03, 0.003),
            point(sweep - 0.001, 0.046, -0.003),
            point(sweep - 0.006, 0.056, -0.016),
          ],
          0.0028 + rand() * 0.003,
        )
      }
    }
    for (const side of sides)
      for (let i = 0; i < 56; i++) {
        const z = 0.067 - rand() * 0.155
        const y = 0.115 - 0.019 * (z / 0.08) ** 2 + rand() * 0.008
        const x = 0.079 - 0.012 * (z / 0.075) ** 2
        curl(
          [
            [side * (x - 0.026), y + 0.002, z - 0.008],
            [side * (x - 0.012), y + 0.007, z + 0.003],
            [side * x, y - 0.008, z + 0.012],
            [side * (x + 0.004), y - 0.028, z + 0.018],
            [side * (x - 0.001), y - 0.041, z + 0.015],
          ],
          0.0016 + rand() * 0.0019,
        )
      }
    for (let i = 0; i < 95; i++) {
      const x = (i + rand() - 47.5) * 0.00136
      const d = x / 0.065
      const z = 0.105 - 0.03 * d * d + 0.003 * rand()
      const y = 0.115 - 0.023 * d * d + 0.005 * rand()
      const bend = 0.008 * Math.sin(7 * d) - 0.008 * d + 0.009 * rand()
      const end =
        0.057 + 0.019 * rand() - 0.007 * d * d - 0.016 * Math.sin(d * 6 + 0.5)
      curl(
        [
          [x - 0.02, y - 0.003, z - 0.048],
          [x - 0.014, y + 0.012, z - 0.028],
          [x - 0.002, y + 0.009, z - 0.008],
          [x + bend, y - 0.003, z + 0.005],
          [x + bend - 0.001, 0.5 * (y + end), z + 0.011],
          [x + bend - 0.012, end, z + 0.007],
        ],
        0.0016 + 0.0024 * rand(),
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

  // Crown to nape. Follow the two different cuts around the skull,
  // drawing the lengths inwards below the ear and feathering the ends.
  for (const side of sides) {
    const count = fem ? 113 : 94
    for (let i = 0; i < count; ++i) {
      const t = (i + rand()) / count
      const a = t * (fem ? 1.44 : 1.27)
      const sideDrop = Math.sin(a) ** 2
      const w = 0.007 * (rand() - 0.5)
      const length = rand() * 0.018
      const arc = (h, r, angle = 0) => {
        const phi =
          a + angle * Math.min(1, 6 * t) + 0.01 * Math.sin(43 * t + 13 * h)
        return [side * Math.sin(phi) * r, h, -Math.cos(phi) * r]
      }
      const lift = 0.002 * rand() + w
      if (fem) {
        const radius =
          0.113 - 0.026 * sideDrop + lift + 0.006 * Math.sin(a * 3) ** 2
        const y = -0.065 - 0.014 * sideDrop - length
        const points = [
          arc(0.119, 0.065, 0.03),
          arc(0.097, radius - 0.014, 0.04),
          arc(0.052, radius + 0.003, 0.04),
          arc(0.012, radius + 0.006, 0.019),
          arc(-0.028, radius - 0.002, -0.009),
          arc(y + 0.013, radius - 0.018, 0.001),
          arc(y, radius - 0.024 + lift, -0.012),
        ]
        strand(points, 0.0016 + rand() * 0.0014, 0.88 + rand() * 0.85)
        strand(
          points.map(([x, y, z]) => [x + side * 0.002, y + lift, z - 0.002]),
          0.00037,
          1.3 + rand() * 0.95,
        )
      } else {
        const radius = 0.107 - 0.027 * sideDrop + lift
        const y = -0.042 + 0.016 * sideDrop - length
        strand(
          [
            arc(0.112, radius - 0.018, 0.04),
            arc(0.084, radius + 0.001, 0.022),
            arc(0.047, radius + 0.003, 0.032),
            arc(0.012, radius - 0.006, 0.021),
            arc(y + 0.017, radius - 0.019, -0.009),
            arc(y, radius - 0.032, 0),
          ],
          0.00046 + rand() * 0.00059,
          0.92 + rand() * 0.93,
        )
      }
    }
    if (fem) {
      // A few longer, fine lengths curve down in front of the comms cups.
      for (let i = 0; i < 52; i++) {
        const p = rand(),
          curl = 0.004 * Math.sin(7 * p) + rand() * 0.0018
        const end = -0.068 - 0.027 * rand()
        const x = 0.064 + 0.008 * p,
          z = 0.061 - 0.013 * p
        strand(
          [
            [side * 0.053, 0.075, 0.061],
            [side * (x - 0.004), 0.041, z + 0.006],
            [side * (x + 0.002), 0.008, z + 0.007],
            [side * (x + 0.003), -0.027, z + 0.004],
            [side * (x + curl), -0.061, z - 0.001],
            [side * (x - 0.009 + curl), end, z + 0.005],
          ],
          0.00035 + rand() * 0.0007,
          0.87 + 1.25 * rand(),
        )
      }
    }
  }
  for (const side of sides) {
    if (fem) {
      for (let i = 0; i < 75; i++) {
        const t = rand(),
          w = rand() * 0.004,
          x = 0.075 - 0.006 * t + w,
          z = -0.025 + 0.074 * t
        strand(
          [
            [side * (x - 0.015), 0.092, z + 0.005],
            [side * (x + 0.001), 0.069, z + 0.006],
            [side * (x + 0.004), 0.027, z + 0.004],
            [side * (x + 0.004), -0.024, z],
            [side * (x + 0.002), -0.051, z - 0.006],
            [
              side * (x - 0.006),
              -0.072 - 0.011 * t - rand() * 0.009,
              z - 0.006,
            ],
          ],
          0.00082 + rand() * 0.001,
          0.95 + rand() * 0.83,
        )
      }
      // A layer over the temples bridges the crown and the radio band.
      for (let i = 0; i < 49; i++) {
        const t = rand(),
          z = 0.063 * t,
          w = rand() * 0.007
        strand(
          [
            [side * 0.01, 0.133, z + 0.003],
            [side * 0.044, 0.133 - 0.013 * t, z + 0.014],
            [side * (0.071 + w - 0.008 * t), 0.105 - 0.007 * t, z + 0.012],
            [side * (0.084 + w - 0.013 * t), 0.071, z + 0.001],
            [side * (0.08 - 0.01 * t), 0.03, z - 0.012],
          ],
          0.001 + rand() * 0.0016,
          0.68 + rand() * 0.83,
        )
      }
    } else {
      // Shorter growth above the ears blends into the curl line.
      for (let i = 0; i < 159; i++) {
        const t = rand(),
          z = -0.042 + 0.098 * t
        const x = 0.081 - Math.max(0, z - 0.006) * 0.29 + rand() * 0.003
        const h = 0.011 + 0.022 * rand() + 0.015 * Math.sin(t * 3.14159)
        strand(
          [
            [side * (x - 0.011), 0.086, z + 0.008],
            [side * (x - 0.002), 0.072, z + 0.009],
            [side * x, 0.054, z + 0.005],
            [side * (x - 0.002), h, z - 0.003],
            [side * (x - 0.007), h - 0.014, z - 0.007],
          ],
          0.00041 + rand() * 0.00043,
          0.64 + rand() * 0.68,
        )
      }
    }
  }
  // Break the hard line at the part or fringe with a veil of short,
  // separated hairs. Tips follow each lock with slightly different curves.
  for (let i = 0; i < (fem ? 80 : 125); i++) {
    const n = rand() - 0.5
    if (fem) {
      const dx = rand() * 0.008 - 0.004
      strand(
        [
          [0.018 + dx, 0.102, 0.075],
          [0.029 + dx, 0.096 + 0.017 * n, 0.097],
          [0.048 + dx, 0.078 + 0.023 * n, 0.091],
          [0.06 + dx, 0.06 + 0.024 * n, 0.076],
          [0.065 + dx, 0.03 + 0.032 * n, 0.061],
          [0.069 + dx, 0.004 + 0.029 * n, 0.055],
        ],
        0.00022 + rand() * 0.00061,
        0.9 + rand() * 1.58,
      )
    } else {
      const x = 0.125 * n
      const z = 0.105 - 0.132 * n * n,
        y = 0.105 - 0.096 * n * n
      const b = rand() * 0.012 - 0.006
      strand(
        [
          [x - 0.009, y - 0.012, z - 0.031],
          [x - 0.012, y + 0.012 + b, z - 0.016],
          [x + b, y, z + 0.004],
          [x + 0.003 + b, y - 0.016, z + 0.009],
          [x + 0.01 + b, y - 0.025 - rand() * 0.015, z + 0.003],
        ],
        0.00021 + rand() * 0.00042,
        0.83 + rand() * 1.7,
      )
    }
  }
  // Hair grows out of the temples on a slight diagonal. Blend back into
  // the shorter cut above the ears, keeping the headband clear on Mara.
  if (!fem)
    for (const side of sides) {
      for (let i = 0; i < 124; i++) {
        const t = rand(),
          z = 0.074 - 0.147 * t
        const x = 0.082 - 0.014 * (z / 0.073) ** 2
        const y = 0.118 - 0.018 * (z / 0.075) ** 2 + rand() * 0.012
        const height = 0.018 + rand() * 0.021
        const du = rand() * 0.006 - 0.003
        const dz = 0.013 * Math.sin(6 * t)
        strand(
          [
            [side * (x - 0.035), y - 0.006, z - 0.009],
            [side * (x - 0.021), y + 0.006, z - 0.007],
            [side * (x - 0.007), y - 0.007, z + 0.006],
            [side * (x + du), y - 0.027, z + 0.006 + dz],
            [side * (x + du + 0.002), y - 0.052, z + dz],
            [side * (x - 0.005), height, z - 0.009 + dz],
          ],
          0.0013 + rand() * 0.00166,
          0.64 + rand() * 0.92,
        )
      }
      for (let i = 0; i < 92; i++) {
        const x = side * rand() * 0.062
        const w = x / 0.062
        const end =
          0.069 + 0.019 * rand() - 0.012 * w * w - 0.008 * Math.cos(8 * w)
        const z = 0.103 - 0.029 * w * w
        const sweep = 0.009 * Math.sin(w * 8) + 0.011 * rand() - 0.007 * w
        const width = 0.00045 + rand() * 0.00163
        strand(
          [
            [x - 0.012, 0.108 - 0.022 * w * w, z - 0.025],
            [x - 0.008, 0.106 - 0.025 * w * w, z - 0.002],
            [x, 0.096 - 0.019 * w * w, z + 0.004],
            [x + sweep, 0.078 - 0.016 * w * w, z + 0.008],
            [x + sweep - 0.012, end, z + 0.006],
          ],
          width,
          0.75 + rand() * 0.76,
        )
      }
    }
  // Short new growth either side of the part and small wisps in front
  // of the temples. Vary their direction and length independently.
  if (fem) {
    for (let i = 0; i < 91; i++) {
      const j = rand() - 0.5,
        dx = 0.013 * j
      const h = rand() - 0.5
      const air = rand() * 0.008
      strand(
        [
          [0.02 + dx, 0.113, 0.071],
          [0.018 + dx, 0.089 + air, 0.102],
          [0.002 + dx, 0.065 + h * 0.029, 0.109 + air],
          [-0.023 + dx, 0.048 + h * 0.033, 0.109],
          [-0.043 + dx, 0.037 + h * 0.029, 0.101],
          [-0.063 + dx, 0.008 + h * 0.022, 0.064],
        ],
        0.00016 + rand() * 0.0003,
        0.78 + rand() * 1.11,
      )
    }
    for (let i = 0; i < 82; i++) {
      const x = 0.018 + rand() * 0.014
      const p = rand()
      const k = rand() * 0.011 - 0.005
      strand(
        [
          [x, 0.115, 0.062],
          [x - 0.003, 0.087 + p * 0.02, 0.092],
          [x + 0.007, 0.07 + p * 0.016, 0.103 + k],
          [x + 0.022, 0.058 + p * 0.016, 0.093],
          [x + 0.029 + k, 0.038 + p * 0.014, 0.083],
          [x + 0.034 + k, 0.001 + p * 0.014, 0.06],
        ],
        0.00018 + 0.00023 * rand(),
        0.83 + rand() * 1.1,
      )
    }
  }

  if (fem) {
    // Sweep over the crown in front of the comms band. Looser fibres
    // cross the part in both directions and lift at the temples.
    for (let i = 0; i < 84; i++) {
      const p = rand(),
        x = 0.01 * rand(),
        z = 0.065 * p
      const d = 0.004 * rand()
      strand(
        [
          [0.014 + x, 0.118, z - 0.006],
          [0.026 + x, 0.137 + d - 0.017 * p, z + 0.011],
          [0.055 + x, 0.126 + d - 0.019 * p, z + 0.028],
          [0.077 - 0.009 * p, 0.095 + d - 0.028 * p, z + 0.024],
          [0.079 - 0.009 * p, 0.048, z + 0.009],
          [0.07 - 0.005 * p, 0.017, z - 0.014],
        ],
        0.00084 + rand() * 0.00184,
        0.58 + rand() * 0.9,
      )
    }
  } else {
    for (let i = 0; i < 87; i++) {
      const x = 0.112 * (rand() - 0.5),
        d = x / 0.055
      const z = 0.105 - 0.012 * d * d + 0.005 * rand(),
        h = 0.121 - 0.022 * d * d + 0.012 * rand()
      const dx = rand() * 0.028 - 0.009 * d
      strand(
        [
          [x - 0.009, h - 0.008, z - 0.039],
          [x - 0.002, h + 0.008, z - 0.021],
          [x + dx, h + 0.004, z - 0.009],
          [x + dx + 0.002, h - 0.006, z + 0.004],
          [x + dx - 0.009, h - 0.024, z + 0.011],
          [x + dx - 0.017, h - 0.033 - 0.024 * rand(), z + 0.01],
        ],
        0.00043 + rand() * 0.00127,
        0.99 + rand() * 0.92,
      )
    }
    // Layer shorter curls into the crown where the part turns towards the back.
    for (const side of sides)
      for (let i = 0; i < 55; i++) {
        const z = -0.073 + 0.119 * rand(),
          x = 0.072 + rand() * 0.006
        const d = 0.014 * (z / 0.072) ** 2,
          h = 0.119 - d + 0.006 * rand()
        strand(
          [
            [side * 0.031, h - 0.012, z - 0.013],
            [side * 0.052, h + 0.008, z],
            [side * (x - 0.011), h + 0.003, z + 0.012],
            [side * (x - 0.003), h - 0.016, z + 0.017],
            [side * x, h - 0.041, z + 0.01],
            [side * (x - 0.006), h - 0.051, z + 0.005],
          ],
          0.0018 + rand() * 0.0018,
          0.63 + rand() * 0.84,
        )
      }
  }

  if (fem) {
    for (let i = 0; i < 45; i++) {
      const h = rand() * 0.01,
        x = rand() * 0.007
      strand(
        [
          [0.014 + x, 0.116, 0.067],
          [0.023 + x, 0.091, 0.093],
          [0.021 + x, 0.077 + h, 0.102],
          [0.013 + x, 0.062 + h, 0.107],
          [-0.002 + x, 0.054 + h, 0.109],
          [-0.008 + x, 0.043 + h, 0.109],
        ],
        0.00024 + rand() * 0.00034,
        0.75 + rand() * 0.84,
      )
    }
  } else {
    for (const side of sides)
      for (let i = 0; i < 36; i++) {
        const x = 0.046 + rand() * 0.016
        const z = 0.072 + rand() * 0.013
        strand(
          [
            [side * (x - 0.014), 0.101, z - 0.013],
            [side * x, 0.108, z - 0.004],
            [side * (x + 0.004), 0.097, z + 0.004],
            [side * (x + 0.006), 0.085, z + 0.008],
            [side * (x + 0.002), 0.052 + 0.017 * rand(), z + 0.01],
          ],
          0.001 + rand() * 0.00168,
          0.65 + rand() * 0.85,
        )
      }
  }
  // Short hairs and loose ends cross the front of the main bundles.
  // The irregular curl lengths break up the line where the groom meets
  // the forehead. Reuse the same atlas, shading and motion as the rest.
  if (fem) {
    for (let i = 0; i < 44; i++) {
      const s = rand(),
        h = rand() * 0.012,
        o = 0.007 * (rand() - 0.5)
      strand(
        [
          [0.021 + o, 0.1, 0.084],
          [0.019 + o, 0.082 + h, 0.101],
          [0.006 + o, 0.062 + h, 0.11],
          [-0.017 + o, 0.049 + h - 0.012 * s, 0.11],
          [-0.039 + o, 0.037 + h - 0.012 * s, 0.101],
          [-0.052 + o, 0.019 + h - 0.019 * s, 0.082],
        ],
        0.00016 + 0.0003 * rand(),
        0.65 + 0.95 * rand(),
      )
    }
    for (let i = 0; i < 28; i++) {
      const k = rand() * 0.014
      strand(
        [
          [0.015 + k, 0.092, 0.094],
          [0.024 + k, 0.079, 0.097],
          [0.032 + k, 0.061 + 0.52 * k, 0.097],
          [0.051 + k, 0.041 + k, 0.081],
          [0.057 + k, 0.014 + k, 0.069],
        ],
        0.00014 + 0.00029 * rand(),
        0.63 + 1.25 * rand(),
      )
    }
  } else {
    for (let j = 0; j < 78; j++) {
      const x = 0.112 * (rand() - 0.5),
        u = x / 0.061
      const z = 0.115 - 0.026 * u * u
      const h = 0.059 + 0.022 * rand() - 0.006 * u * u
      const bend = 0.014 * (rand() - 0.5)
      strand(
        [
          [x - 0.005, h + 0.039, z - 0.021],
          [x + 0.01, h + 0.028, z - 0.006],
          [x + 0.012 + bend, h + 0.011, z],
          [x + 0.005 + bend, h + 0.004, z + 0.002],
          [x - 0.002 + bend, h - 0.002 * rand(), z - 0.004],
        ],
        0.00018 + 0.00038 * rand(),
        0.86 + 1.45 * rand(),
      )
    }
    for (const side of sides)
      for (let j = 0; j < 44; j++) {
        const z = 0.03 + 0.026 * rand()
        const x = 0.072 - 0.35 * (z - 0.04)
        const h = 0.004 + 0.025 * rand()
        strand(
          [
            [side * (x - 0.006), 0.076, z + 0.013],
            [side * (x + 0.004), 0.055, z + 0.007],
            [side * x, 0.031, z],
            [side * (x - 0.001), h, z - 0.008],
          ],
          0.00022 + 0.00039 * rand(),
          0.86 + 0.84 * rand(),
        )
      }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setAttribute('fibre', new T.Float32BufferAttribute(fibres, 4))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('motion', new T.Float32BufferAttribute(movement, 2))
  g.setIndex(idx)
  const cap = new T.Mesh(
    g,
    new T.MeshStandardMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      roughness: 0.84,
      map: fibreAtlas(),
      alphaTest: 0.31,
      alphaToCoverage: true,
    }),
  )
  // A change in head direction pulls the roots along first. The ends
  // follow the head with a few centimetres of angular lever arm. Share
  // the same deformation with the shadow pass and reset across cuts.
  const lag = V(),
    prior = new T.Quaternion(),
    rotation = new T.Quaternion()
  let previous = -1
  function follow(t) {
    const dt = t - previous
    if (dt < 0 || dt > 0.14 || previous < 0) prior.copy(root.quaternion)
    else prior.slerp(root.quaternion, 1 - Math.exp(-dt * (fem ? 13 : 19)))
    rotation.copy(root.quaternion).invert().multiply(prior)
    lag
      .set(rotation.x, rotation.y, rotation.z)
      .multiplyScalar(Math.sign(rotation.w) * (fem ? 1.23 : 0.9))
      .clampLength(0, fem ? 0.049 : 0.031)
    previous = t
  }
  function followShader(shader) {
    shader.uniforms.hairLag = { value: lag }
    shader.vertexShader =
      'attribute vec2 motion; uniform vec3 hairLag;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        transformed += cross(hairLag,position-vec3(0.,.035,0.)) * motion.x*(.85+.15*motion.y);
      `,
      )
  }
  cap.customDepthMaterial = new T.MeshDepthMaterial({
    depthPacking: T.RGBADepthPacking,
    map: cap.material.map,
    alphaTest: cap.material.alphaTest,
    side: T.DoubleSide,
  })
  cap.customDepthMaterial.onBeforeCompile = followShader
  // The narrow glint follows the cuticle and a softer, coloured band
  // follows the light refracted through a fibre. Use the garage lights in
  // view space so the highlights move with the actor and camera.
  cap.material.onBeforeCompile = (shader) => {
    followShader(shader)
    shader.vertexShader =
      'attribute vec4 fibre; varying vec4 vFibre;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vFibre=vec4(normalMatrix*fibre.xyz,fibre.w);',
      )
    shader.fragmentShader =
      'varying vec4 vFibre;\n' +
      shader.fragmentShader
        .replace(
          '#include <normal_fragment_begin>',
          '#include <normal_fragment_begin>\n normal=normalize(vNormal);',
        )
        .replace(
          '#include <opaque_fragment>',
          `
        #if NUM_DIR_LIGHTS > 0
          vec3 axis=normalize(vFibre.xyz);
          vec3 viewDir=normalize(vViewPosition);
          float shift=.018*(vFibre.w-1.);
          for(int i=0;i<NUM_DIR_LIGHTS;i++){
            vec3 lightDir=directionalLights[i].direction;
            vec3 halfDir=normalize(lightDir+viewDir);
            float t=dot(axis,halfDir)+shift;
            float primary=exp(-57.*(t+.08)*(t+.08));
            float secondary=exp(-21.*(t-.13)*(t-.13));
            float wrap=smoothstep(-.38,.74,dot(normal,lightDir));
            outgoingLight+=wrap*directionalLights[i].color*
              (.0048*primary+diffuseColor.rgb*.34*secondary);
          }
        #endif
        #include <opaque_fragment>`,
        )
  }
  cap.receiveShadow = cap.castShadow = true
  root.add(cap)
  return follow
}

// Follow the actual lid margins through each captured expression. Reference
// points are millimetres on the neutral head, mirrored for the other socket.
// Fitting a curve to three moving samples per lid keeps the shadow on the
// eyelid as the globe rotates independently of the lashes and skin.
function cornea(eye, skin, fem, side) {
  const { position, bindPosition: rest } = skin.geometry.attributes
  const near = (x, y, z) => {
    let idx = 0,
      d = Infinity
    for (let i = 0; i < rest.count; i++) {
      const r =
        (rest.getX(i) * 1000 - side * x) ** 2 +
        (rest.getY(i) * 1000 - y) ** 2 +
        (rest.getZ(i) * 1000 - z) ** 2
      if (r < d) {
        idx = i
        d = r
      }
    }
    return idx
  }
  const upper = fem
    ? [
        near(21.95, 17.46, 84.44),
        near(29.51, 19.32, 85.96),
        near(38.25, 18.33, 84.56),
      ]
    : [
        near(23.91, 17.96, 96.04),
        near(31.27, 19.8, 97.08),
        near(40.44, 18.87, 94.79),
      ]
  const lower = fem
    ? [near(21.8, 12, 83.2), near(29.63, 10.56, 84.95), near(38, 11.35, 82.9)]
    : [near(24, 13.1, 94.9), near(31.65, 12.26, 96.1), near(40, 12.86, 91.3)]
  const top = V(),
    bottom = V()
  function curve(points, coeff) {
    const [a, b, c] = points
    const x = (i) => side * position.getX(i) * 1000 - 31
    const y = (i) => position.getY(i) * 1000
    const u = x(a),
      v = x(b),
      w = x(c)
    const slope = (y(b) - y(a)) / (v - u)
    const k = ((y(c) - y(b)) / (w - v) - slope) / (w - u)
    const m = slope - k * (v + u)
    coeff.set(y(b) - v * (m + k * v), m, k)
  }
  eye.material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      orbit: { value: eye.matrix },
      topLid: { value: top },
      lowerLid: { value: bottom },
      irisTone: {
        value: fem ? V(0.076, 0.07, 0.053) : V(0.094, 0.048, 0.022),
      },
    })
    shader.vertexShader =
      'uniform mat4 orbit; varying vec2 vSocket; varying vec3 vCornea;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvSocket=(orbit*vec4(position,1.)).xy*1000.;\nvCornea=normalMatrix*vec3(position.xy+vec2(0.,.00112), .0105);',
      )
    shader.fragmentShader =
      'uniform vec3 topLid,lowerLid,irisTone; varying vec2 vSocket; varying vec3 vCornea;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
      float sx=abs(vSocket.x)-31.;
      vec3 axis=vec3(1.,sx,sx*sx);
      float topGap=dot(topLid,axis)-vSocket.y;
      float gap=vSocket.y-dot(lowerLid,axis);
      float ao=(.29+.71*smoothstep(-.38,3.65,topGap))*
        (.58+.42*smoothstep(-.35,1.65,gap))*(1.-.58*smoothstep(6.,13.,abs(sx)));
      float corner=1.-smoothstep(0.,5.2,sx+13.);
      // The two irises occupy separate tiles in the eye map. Preserve
      // the fine fibres and scleral veins, with a dark limbal ring.
      vec2 a=vMapUv-vec2(.29167,.29167);
      vec2 b=vMapUv-vec2(.70833,.702);
      vec2 disk=dot(a,a)<dot(b,b)?a:b;
      float radius=length(disk)/.115;
      float edge=clamp(fwidth(radius),.013,.19);
      float pupil=smoothstep(.357-edge,.405+edge,radius);
      float ring=1.-smoothstep(.78-edge,.94+edge,radius);
      float iris=1.-smoothstep(.96-edge,1.03+edge,radius);
      float fibre=sqrt(max(0.,diffuseColor.r));
      float grain=clamp(.14+fibre*2.53,.35,1.52);
      // Radial fibres fall off before they reach the limbal ring.
      float theta=atan(disk.y,disk.x+.00001);
      float radial=sin(63.*theta+.48*sin(37.*theta)+radius*6.6)+.51*sin(103.*theta);
      radial*=1.-smoothstep(.029,.14,edge);
      vec3 stroma=irisTone*grain*(1.08-.66*disk.y/.115+.19*radial);
      stroma+=vec3(.046,.019,.006)*(1.-smoothstep(.36,.69,radius));
      vec3 pigment=mix(vec3(.006,.005,.006),mix(vec3(.012,.01,.009),stroma,ring),pupil);
      vec3 white=mix(diffuseColor.rgb,vec3(.47,.407,.38),.48);
      white=mix(white,vec3(.38,.134,.13),corner*.89);
      white*=1.-vec3(.13,.19,.15)*(1.-smoothstep(.23,2.2,gap));
      diffuseColor.rgb=mix(white,pigment,iris);
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      // Reflections belong to the wet cornea. Anchor two garage light
      // strips to view space, separately from the turning iris texture.
      vec3 viewDir=normalize(vViewPosition);
      vec3 reflected=reflect(-viewDir,normalize(vCornea));
      float filterWidth=clamp(length(fwidth(reflected.xy))*.38,.008,.13);
      vec2 d=reflected.xy-vec2(-.291,.217);
      float glint=1.-smoothstep(.87-filterWidth*4.,1.1+filterWidth*4.,length(d*vec2(6.92,12.8)));
      float seam=1.-.52*(1.-smoothstep(.003,.008+filterWidth,abs(d.x+.043)));
      vec2 strip=abs(reflected.xy-vec2(.495,.12));
      float bounce=(1.-smoothstep(.019,.04+filterWidth,strip.y))*(1.-smoothstep(.035,.145,strip.x));
      float tear=(1.-smoothstep(.045,.22+fwidth(gap),abs(gap-.38)))*
         smoothstep(1.,2.5,topGap)*(1.-smoothstep(6.,12.,abs(sx)));
      float sky=smoothstep(-.4,.49,reflected.y)*.03;
      outgoingLight=(outgoingLight-.44*reflectedLight.indirectSpecular)*ao+diffuseColor.rgb*ao*.15;
      outgoingLight+=vec3(.55,.69,.91)*sky*ao;
      outgoingLight+=smoothstep(-.42,1.32,topGap)*smoothstep(.18,.72,reflected.z)*
        (vec3(1.71,1.62,1.45)*seam*glint+vec3(.32,.4,.48)*bounce+.23*tear*(.67+.33*sin(sx*2.3)));
      #include <opaque_fragment>`,
        )
  }
  return () => {
    curve(upper, top)
    curve(lower, bottom)
  }
}

// The original rig pulls the mouth corners independently of the cheek.
// Supply local correctives to the same sparse solver. Dimensions here are
// millimetres in the bind pose, measured from each actor's resting lip seam.
function articulation(skin, fem, brows) {
  const cheekLeft = [],
    cheekRight = [],
    jawCheek = [],
    lipRound = []
  const archLeft = [],
    archRight = []
  // Add the eyelid roll and nasal rim in neutral space before computing
  // all the pose normals. The eye opening and lip contacts stay anchored.
  const pos = skin.pos.slice()
  const bell = (x, y) => Math.exp(-x * x - y * y)
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i] * 0.01,
      a = Math.abs(x),
      side = Math.sign(x)
    const y = pos[i + 1] * 0.01,
      h = y + (fem ? 44.75 : 52.55)
    const d = pos[i + 2] * 0.01 - (fem ? 0 : 9)
    const mask = T.MathUtils.smoothstep(d, 46, 76)
    if (!mask || y > 60 || h < -40) continue
    // Encode single-vertex runs in the same 10-micron units as faceRig.
    const delta = (out, u, v, w) => {
      const f = 100 * mask
      if (f * Math.max(Math.abs(u), Math.abs(v), Math.abs(w)) >= 1)
        out.push(
          i / 3,
          1,
          Math.round(u * f),
          Math.round(v * f),
          Math.round(w * f),
        )
    }
    // Lift the medial ends with the forehead, and draw them back
    // towards the bridge on a frown. Drive skin and brow cards together.
    const arch =
      bell((a - 18) / 12, (y - 34) / 10) * T.MathUtils.smoothstep(a, 2, 12)
    // Lift the inner brow and soften the bend into the tail. The strip
    // of brow hairs and the skin beneath it share this rest adjustment.
    if (fem) {
      const tail = bell((a - 38) / 10, (y - 36) / 8)
      pos[i + 1] += Math.round(mask * (132 * arch - 84 * tail))
    }
    delta(
      side > 0 ? archLeft : archRight,
      0.84 * side * arch,
      2.18 * arch,
      0.25 * arch,
    )
    if (brows) continue
    const offset = a - 30.5
    const under =
      y - (fem ? 10.53 : 12.32) - 0.0175 * offset * offset + 0.035 * offset
    const rim = bell(offset / 10.1, (under + 1.83) / 1.48)
    const trough = bell(offset / 12.1, (under + 4.17) / 1.36)
    const nostrilX = a - 9
    const nostrilY = y + (fem ? 19 : 26.55) + 0.18 * nostrilX
    const nasal = bell(nostrilX / 5.25, nostrilY / 3.57)
    const depth = T.MathUtils.smoothstep(d, 99, 108)
    pos[i + 1] += Math.round(100 * nasal * (depth - 0.57) * (fem ? 1.05 : 2.56))
    pos[i + 2] += Math.round(
      100 * mask * (0.43 * rim - 0.22 * trough - 0.91 * nasal * (1 - depth)),
    )
    if (h > 52) continue
    const pad = bell((a - 35) / 15, (h - 26) / 14)
    const wing = bell((a - 13.5) / 6, (h - 24) / 7)
    const dimple = bell((a - 29) / 4.8, (h - 3) / 5.9)
    const fold = bell((a - 26 + 0.38 * h) / 3.8, (h - 9) / 12)
    delta(
      side > 0 ? cheekLeft : cheekRight,
      side * (0.94 * pad + 0.66 * wing),
      2.24 * pad + 0.53 * wing,
      2.37 * pad - 1.21 * fold - 0.8 * dimple,
    )
    const draw =
      bell((a - 35) / 17, (h + 5) / 17) * T.MathUtils.smoothstep(a, 15, 30)
    delta(jawCheek, -side * draw, -3.15 * draw, -1.9 * draw)
    // Draw in the corners more than the centre on rounded vowels.
    const roll = bell((a - 19) / 13, h / 9) * T.MathUtils.smoothstep(a, 1, 14)
    delta(lipRound, -4.4 * side * roll, -0.23 * h * roll, 1.7 * roll)
  }
  return brows
    ? { ...skin, pos, archLeft, archRight }
    : {
        ...skin,
        pos,
        archLeft,
        archRight,
        cheekLeft,
        cheekRight,
        jawCheek,
        lipRound,
      }
}

// A short refixation between longer holds. Use performance time directly
// so a pause, rewind or dropped frame never changes the gaze at a cue.
function fixation(t, phase) {
  const beat = t * 1.48 + 0.14 * Math.sin(t * 2.59 + phase)
  const i = Math.floor(beat)
  const hold = (k) =>
    0.7 * Math.sin(k * 1.83 + phase) + 0.3 * Math.sin(k * 0.67 - phase)
  return T.MathUtils.lerp(
    hold(i),
    hold(i + 1),
    T.MathUtils.smoothstep(beat - i, 0.03, 0.12),
  )
}

// Model near-field occlusion inside the mouth using the moving lip edges.
// The same teeth therefore read differently in an open vowel and a smile.
function enamel(teeth, skin, fem) {
  const { position, bindPosition: rest } = skin.geometry.attributes
  const points = [[], []]
  for (const side of [-1, 0, 1])
    for (let low = 0; low < 2; low++) {
      const x = side * 13
      const y =
        (fem ? -44.75 : -52.55) + (low ? -0.81 : 0.79) + Math.abs(side) * 0.42
      const z = (fem ? 99.9 : 108.6) - 3.7 * Math.abs(side)
      let best = Infinity,
        idx = 0
      for (let i = 0; i < rest.count; i++) {
        const d =
          (rest.getX(i) * 1000 - x) ** 2 +
          2 * (rest.getY(i) * 1000 - y) ** 2 +
          (rest.getZ(i) * 1000 - z) ** 2
        if (d < best) {
          best = d
          idx = i
        }
      }
      points[low].push(idx)
    }
  const high = V(),
    low = V()
  teeth.material.onBeforeCompile = (shader) => {
    shader.uniforms.lipTop = { value: high }
    shader.uniforms.lipBottom = { value: low }
    shader.uniforms.enamelDepth = { value: fem ? 0 : 9 }
    shader.vertexShader =
      'varying vec3 vTooth;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvTooth=position*1000.;',
      )
    shader.fragmentShader =
      'varying vec3 vTooth; uniform vec3 lipTop,lipBottom; uniform float enamelDepth;\n' +
      shader.fragmentShader
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance*=vColor.rgb;',
        )
        .replace(
          '#include <opaque_fragment>',
          `
        float s=clamp(.5+vTooth.x/8.,0.,1.);
        float d=smoothstep(0.,17.,abs(vTooth.x));
        vec3 weights=vec3(d*(1.-s),1.-d,d*s);
        float above=dot(lipTop,weights)-vTooth.y;
        float below=vTooth.y-dot(lipBottom,weights);
        float light=smoothstep(-2.,4.4,above)*smoothstep(-1.,4.5,below)*
          (1.-.57*smoothstep(8.,19.,abs(vTooth.x)));
        outgoingLight*=mix(vec3(.384,.31,.275),vec3(1.04,1.,.94),light);
        outgoingLight*=1.-.98*smoothstep(13.1,20.8,abs(vTooth.x));
        outgoingLight*=.045+.955*smoothstep(69.,79.,vTooth.z-enamelDepth);
        #include <opaque_fragment>`,
        )
  }
  function sample(indices, v) {
    v.set(
      position.getY(indices[0]) * 1000,
      position.getY(indices[1]) * 1000,
      position.getY(indices[2]) * 1000,
    )
  }
  return () => {
    sample(points[0], high)
    sample(points[1], low)
  }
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
    eyes = [],
    sockets = []
  const make = (part, key, traits) => {
    const data = bundle[who][part]
    const geo = loadGeometry(
      part === 'skin' || part === 'brows'
        ? articulation(data, fem, part === 'brows')
        : data,
    )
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
    roughness: 0.556,
    color: fem ? 0xf7e6d9 : 0xf2d9c9,
  })
  const creases = complexion(skin, fem)
  const bend = collar(skin.geometry, root)
  const settleHair = locks(root, fem)
  const teeth = make('teeth', 'teeth', {
    roughness: 0.424,
    color: 0xf6ebdf,
    emissiveMap: texture('teeth'),
    emissive: 0x857970,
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
    const light = a * (teethColor.getY(j) < (fem ? -0.046 : -0.054) ? 0.732 : 1)
    shades.push(light, light * 0.95, light * 0.92)
  }
  teeth.geometry.setAttribute('color', new T.Float32BufferAttribute(shades, 3))
  teeth.material.vertexColors = true
  const lightTeeth = enamel(teeth, skin, fem)
  const throat = new T.Mesh(
    new T.SphereGeometry(1, 20, 16),
    new T.MeshStandardMaterial({ color: 0x280c11, roughness: 1 }),
  )
  throat.position.set(0, fem ? -0.049 : -0.056, fem ? 0.061 : 0.07)
  throat.scale.set(0.027, 0.018, 0.011)
  root.add(throat)
  // A soft central groove breaks up the tongue's silhouette behind the
  // incisors. The tip follows articulation while the back follows the jaw.
  const muscle = new T.SphereGeometry(1, 24, 16)
  const p = muscle.attributes.position
  const tongueColor = []
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i)
    const warmth = 0.31 + 0.69 * T.MathUtils.smoothstep(p.getZ(i), -0.32, 0.92)
    tongueColor.push(warmth, warmth * 0.94, warmth * 0.92)
    p.setY(i, y - 0.14 * Math.exp(-x * x * 24) * Math.max(y, 0))
  }
  muscle.setAttribute('color', new T.Float32BufferAttribute(tongueColor, 3))
  muscle.computeVertexNormals()
  const tongue = new T.Mesh(
    muscle,
    new T.MeshStandardMaterial({
      color: 0x812a32,
      vertexColors: true,
      emissive: 0x531d26,
      roughness: 0.64,
    }),
  )
  tongue.scale.set(0.0195, 0.0079, 0.0165)
  // Only indirect light reaches the tongue. Its tip follows the teeth,
  // and the sides disappear gradually into the shadow of the cheeks.
  tongue.material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
        outgoingLight=(totalEmissiveRadiance+reflectedLight.indirectDiffuse*.66+
          reflectedLight.directDiffuse*.11)*vColor.rgb;
        #include <opaque_fragment>`,
    )
  }
  tongue.receiveShadow = true
  root.add(tongue)

  const brows = make('brows', 'brows' + name, {
    roughness: 0.76,
    color: 0x4c3630,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  })
  const lashes = make('lashes', 'lashes', {
    roughness: 0.74,
    color: 0x2b1712,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  })
  for (const strip of [brows, lashes]) {
    strip.material.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'attribute vec3 bindPosition; varying vec2 vHairAnchor;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvHairAnchor=bindPosition.xy*1000.;',
        )
      shader.fragmentShader =
        'varying vec2 vHairAnchor;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `
          #include <color_fragment>
          float base=smoothstep(8.,18.5,abs(vHairAnchor.x));
          float top=smoothstep(11.5,17.,vHairAnchor.y);
          diffuseColor.a*=mix(.66,.985,top)*(.34+.66*base);`,
        )
    }
  }

  const undercoat = make('hair', 'hair' + name, {
    roughness: 0.9,
    color: fem ? 0x46342d : 0x967568,
    alphaTest: 0.31,
    alphaToCoverage: true,
    side: T.DoubleSide,
  })
  undercoat.material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      diffuseColor.rgb=diffuseColor.rgb*.72 + vec3(.006,.0038,.0028);`,
    )
  }
  const scalp = undercoat.geometry.attributes.position
  for (let i = 0; i < scalp.count; i++) {
    const x = scalp.getX(i),
      y = scalp.getY(i),
      z = scalp.getZ(i)
    const w = T.MathUtils.smoothstep(y, 0.07, 0.107) * (fem ? 0.12 : 0.17)
    scalp.setXYZ(
      i,
      x * (1 - w * 0.09),
      0.027 + (y - 0.027) * (1 - w * 0.095),
      z * (1 - w * 0.105),
    )
  }
  undercoat.geometry.computeVertexNormals()
  for (const s of sides) {
    const eye = make('eye' + s, 'eye', {
      roughness: 0.325,
      color: 0xf1eadd,
      alphaTest: 0.28,
    })
    const center = fem
      ? V(0.02993 * s, 0.016, 0.06991)
      : V(0.0305 * s, 0.0182, 0.0805)
    eye.geometry.translate(-center.x, -center.y, -center.z)
    eye.position.copy(center)
    sockets.push(cornea(eye, skin, fem, s))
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
    const rounded = unit(funnel + pucker)
    const down = unit(-eyeY),
      up = unit(eyeY)
    weights.jawCheek = jaw
    weights.lipRound = rounded * part
    weights.jawOpen = jaw
    weights.jawSlide = unit(c.jawLeft) - unit(c.jawRight)
    weights.jawForward = unit(c.jawForward)
    weights.mouthSlide = unit(c.mouthLeft) - unit(c.mouthRight)
    weights.mouthSeal = jaw * seal
    weights.mouthFunnel = (funnel / budget) * part
    weights.mouthPucker = (pucker + funnel * seal) / budget
    weights.mouthRollUpper = unit(c.mouthRollUpper)
    weights.mouthRollLower = unit(1.23 * unit(c.mouthRollLower))
    weights.mouthShrugUpper = unit(c.mouthShrugUpper) * part
    weights.mouthShrugLower = unit(c.mouthShrugLower)
    weights.cheekPuff = unit(c.cheekPuff)
    for (const side of sideNames) {
      const smilePull = unit(c['mouthSmile' + side] ?? smile)
      const frown = unit(c['mouthFrown' + side] ?? -smile)
      const lid = unit(
        c['eyeBlink' + side] ?? blink + (1 - blink) * 0.11 * smilePull,
      )
      // The upper lid follows a downward glance. Keep squint out of a
      // full blink and prevent partial blinks closing the smaller sockets.
      const shut = lid * (0.64 + 0.36 * T.MathUtils.smoothstep(lid, 0.24, 0.78))
      const squint = unit(c['eyeSquint' + side]) * (1 - shut)
      const pad = unit(
        unit(c['cheekSquint' + side]) + 0.27 * smilePull + 0.055 * squint,
      )
      weights['cheek' + side] = unit(smilePull + 0.27 * pad)
      const lift = unit(brow + 0.17)
      weights['browInnerUp' + side] = unit(
        c['browInnerUp' + side] ?? c.browInnerUp ?? lift,
      )
      weights['browOuterUp' + side] = unit(c['browOuterUp' + side] ?? lift)
      weights['browDown' + side] = unit(c['browDown' + side] ?? -brow - 0.17)
      weights['arch' + side] =
        0.94 * weights['browInnerUp' + side] - 1.24 * weights['browDown' + side]
      weights['eyeBlink' + side] =
        (shut + (1 - shut) * 0.3 * down) * (fem ? 1 : 0.933)
      weights['eyeSquint' + side] = squint
      weights['eyeWide' + side] =
        unit(
          (fem ? 0.12 : 0.49) + 0.48 * up + 1.1 * unit(c['eyeWide' + side]),
        ) *
        (1 - shut) *
        (1 - squint) *
        (1 - down)
      weights['cheekSquint' + side] = pad
      weights['noseSneer' + side] = unit(c['noseSneer' + side])
      weights['mouthSmile' + side] =
        smilePull * (1 - 0.2 * jaw - 0.22 * rounded)
      weights['mouthFrown' + side] = frown
      weights['mouthUpperUp' + side] =
        unit(unit(c['mouthUpperUp' + side]) + 0.34 * weights.mouthRollLower) *
        part
      weights['mouthLowerDown' + side] =
        unit(unit(c['mouthLowerDown' + side]) + 0.13 * weights.mouthRollLower) *
        part
      weights['mouthStretch' + side] =
        unit(c['mouthStretch' + side] ?? wide) *
        (1 - 0.38 * smilePull - 0.27 * rounded)
      weights['mouthPress' + side] = unit(c['mouthPress' + side])
      weights['mouthDimple' + side] = unit(c['mouthDimple' + side])
    }
    teeth.material.emissiveIntensity = 0.85 + 0.74 * jaw
    tongue.position.set(
      weights.jawSlide * 0.003,
      (fem ? -0.051 : -0.059) - jaw * 0.0107,
      (fem ? 0.066 : 0.075) - jaw * 0.0084,
    )
    tongue.rotation.x = 0.05 + 0.27 * jaw - 0.22 * weights.mouthRollLower
    creases(weights)
    for (const pose of moving) pose(weights)
    lightTeeth()
    if (root.parent) bend()
    settleHair(t)
    for (const step of sockets) step()
    const focus = fixation(t, fem ? 1.04 : 4.27)
    const pitch =
      -eyeY * 0.245 + (fem ? 0.016 : 0.043) + 0.008 * fixation(t, 2.19)
    const gaze = eyeX * 0.28 + 0.017 * focus * (1 - 0.68 * unit(Math.abs(eyeX)))
    const convergence = 0.017 + 0.009 * Math.abs(eyeX) + 0.019 * down
    for (const eye of eyes)
      eye.rotation.set(
        pitch,
        gaze - convergence * Math.sign(eye.position.x),
        0,
        'YXZ',
      )
  }
  act()
  return { root, act }
}
