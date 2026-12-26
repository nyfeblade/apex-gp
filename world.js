import {
  layout,
  station,
  gridSpacing,
  worldScale as scale,
  edge,
} from './course-data.js'
import { lineAt } from './race.js'
import * as T from 'three'
import {
  V,
  mesh,
  PI,
  TAU,
  paint,
  tile,
  label,
  clamp,
  lerp,
  sun,
  rnd,
  point,
  at,
  road,
  length,
  bend,
  mod,
} from './base.js'
const C = (c) => new T.Color(c)
const up = V(0, 1, 0),
  right = V(1, 0, 0),
  front = V(0, 0, -1)
const white = 0xffffff,
  red = 0xe52025,
  grey = 0x93999f,
  ink = 0x20242c,
  cream = 0xd9dade
const signText = [
  'APEX',
  'V E L O C E',
  'N O V A',
  'VOLT',
  'AZUR',
  'APEX GP',
  'PULSE',
  'CHRONO',
]
const signColors = [
  '#ee172b',
  '#171b26',
  '#f9bc0c',
  '#0c423b',
  '#1260b9',
  '#191a22',
  '#472bc7',
  '#042638',
]
function atlas() {
  return paint(1024, 2048, (c, w, h) => {
    for (let i = 0; i < 8; i++) {
      c.fillStyle = signColors[i]
      c.fillRect(0, i * 256, w, 256)
      let color = i === 2 ? '#121318' : 'white'
      label(
        c,
        signText[i],
        i === 0 ? 590 : 512,
        256 * i + 120,
        i === 0 ? 214 : 172,
        color,
        i === 3 || i === 7 ? 'cond' : 'barlow',
        824,
      )
      if (i === 0) {
        c.fillStyle = 'white'
        for (let j = 0; j < 3; j++) {
          let x = 98 + j * 52
          c.beginPath()
          c.moveTo(x, 197)
          c.lineTo(x + 92, 43)
          c.lineTo(x + 139, 43)
          c.lineTo(x + 45, 197)
          c.fill()
        }
      }
    }
  })
}
function makeMat(params) {
  return new T.MeshStandardMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    roughness: 0.79,
    ...params,
  })
}
const vertex = new T.Vector3(),
  colm = C(white)
class Buff {
  constructor(mat, shadows = true) {
    this.pos = []
    this.uv = []
    this.col = []
    this.ix = []
    this.mat = mat
    this.shadows = shadows
  }
  quad(a, b, c, d, color = white, uv = [0, 0, 1, 1], dark = 1) {
    let k = this.pos.length / 3
    this.pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, d.x, d.y, d.z)
    this.ix.push(k, k + 1, k + 2, k, k + 2, k + 3)
    this.uv.push(uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3])
    colm.set(color)
    let { r, g, b: blue } = colm
    this.col.push(
      r * dark,
      g * dark,
      blue * dark,
      r * dark,
      g * dark,
      blue * dark,
      r,
      g,
      blue,
      r,
      g,
      blue,
    )
  }
  finish(scene) {
    if (!this.pos.length) return
    let g = new T.BufferGeometry()
    for (let [id, arr, size] of [
      ['position', this.pos, 3],
      ['uv', this.uv, 2],
      ['color', this.col, 3],
    ])
      g.setAttribute(id, new T.Float32BufferAttribute(arr, size))
    g.setIndex(this.ix)
    g.computeVertexNormals()
    g.computeBoundingSphere()
    let o = mesh(scene, g, this.mat)
    o.castShadow = this.shadows
    o.receiveShadow = this.shadows
    return o
  }
}
function cube(buf, p, x, y, z, c, R = right, F = front, U = up) {
  const a = (i, j, k) =>
    p
      .clone()
      .addScaledVector(R, i * x * 0.5)
      .addScaledVector(U, j * y * 0.5)
      .addScaledVector(F, k * z * 0.5)
  let A = a(-1, -1, -1),
    B = a(1, -1, -1),
    D = a(-1, 1, -1),
    E = a(1, 1, -1),
    H = a(-1, -1, 1),
    I = a(1, -1, 1),
    J = a(-1, 1, 1),
    K = a(1, 1, 1)
  buf.quad(A, B, E, D, c, undefined, 0.73)
  buf.quad(I, H, J, K, c, undefined, 0.73)
  buf.quad(H, A, D, J, c, undefined, 0.73)
  buf.quad(B, I, K, E, c, undefined, 0.73)
  buf.quad(D, E, K, J, c)
  buf.quad(H, I, B, A, c)
}
function pole(buf, a, b, r, c, n = 5, r2 = r) {
  let f = b.clone().sub(a).normalize(),
    u = V()
      .crossVectors(f, Math.abs(f.y) < 0.9 ? up : right)
      .normalize(),
    v = V().crossVectors(f, u)
  const off = (t) =>
    V().addScaledVector(u, Math.cos(t)).addScaledVector(v, Math.sin(t))
  let d = u
  for (let i = 1; i <= n; i++) {
    let e = off((i * TAU) / n)
    buf.quad(
      a.clone().addScaledVector(d, r),
      a.clone().addScaledVector(e, r),
      b.clone().addScaledVector(e, r2),
      b.clone().addScaledVector(d, r2),
      c,
      undefined,
      0.68,
    )
    d = e
  }
}
function skybox(scene, tex, pano) {
  pano.colorSpace = T.SRGBColorSpace
  pano.wrapS = T.RepeatWrapping
  const sky = new T.Mesh(
    new T.SphereGeometry(1850, 48, 28),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: {
        pano: { value: pano },
        tex: { value: tex },
        sun: { value: sun },
      },
      vertexShader:
        'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: `uniform sampler2D pano;uniform sampler2D tex;uniform vec3 sun;varying vec3 v;
 void main(){
 vec3 d=normalize(v);
 float az=atan(d.x*sun.z-d.z*sun.x,d.x*sun.x+d.z*sun.z);
 float angle=asin(d.y);
 float altitude=.053+angle*.693;
 vec2 skyUV=vec2(fract(.599-az*.159155),clamp(altitude,0.,1.));
 vec3 field=textureLod(pano,skyUV,.46).rgb;
 vec3 cloud=textureLod(tex,vec2(fract(.597-az*.159155),clamp(.025+angle*.78,0.,1.)),.36).rgb;
 float dist=length(d-sun);
 float warm=exp(-dist*1.8);
 vec3 col=field*1.27+vec3(.03,.031,.033);
 float air=smoothstep(.455,.666,altitude);
 float mist=(1.-smoothstep(-.02,.17,d.y))*.13;
 col=mix(col,vec3(.69,.77,.87),mist);
 col=mix(col,cloud*cloud*vec3(4.,4.47,5.6),.38*air);
 col=mix(col,vec3(.75,.83,.9),1.-smoothstep(-.03,.04,d.y));
 col+=vec3(1.,.76,.47)*(.032/(.005+dist*dist)+.24*warm);
 col+=vec3(32.,31.,27.)*(1.-smoothstep(.008,.011,dist));
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
    }),
  )
  sky.renderOrder = -5
  scene.add(sky)
  return sky
}
function landscape(scene, tex) {
  // Layered coast ridges with rocky silhouettes
  let buf = new Buff(
    makeMat({
      map: tile(tex.rock),
      normalMap: tile(tex.rockN),
      normalScale: new T.Vector2(0.44, 0.44),
    }),
    false,
  )
  for (let layer = 0; layer < 3; layer++) {
    const n = 680
    let contour = []
    const base = (730 + layer * 248) * scale
    for (let i = 0; i <= n; i++) {
      let k = i % n,
        a = (TAU * k) / n,
        rad = base + 55 * Math.sin(a * 7 + layer)
      let h =
        (104 +
          37 * Math.sin(5 * a + layer * 5) +
          20 * Math.sin(13 * a + layer) +
          7 * Math.sin(33 * a) +
          5 * Math.cos(a * 54) +
          rnd() * 8) *
        (1 + layer * 0.35) *
        0.135 *
        clamp((Math.sin(a) + 0.86) * 1.26, 0.01, 1)
      contour.push({ x: Math.cos(a) * rad, z: Math.sin(a) * rad, h })
    }
    for (let j = 0; j < 9; j++) {
      let k = j / 8
      let row = contour.map(({ x, z, h }) =>
        V(
          324 * scale + x * (0.77 + 0.23 * k),
          -38 + (h + 38) * k,
          z * (0.77 + 0.23 * k),
        ),
      )
      if (j > 0)
        for (let i = 0; i < n; i++)
          buf.quad(
            old[i],
            old[i + 1],
            row[i + 1],
            row[i],
            C([0x494e45, 0x686682, 0x8d8192][layer]).multiplyScalar(
              4.68 + 1.8 * rnd() + k * 2.64,
            ),
            [i * 0.22, j * 0.25, i * 0.22 + 0.22, j * 0.25 + 0.25],
          )
      var old = row
    }
  }
  buf.finish(scene)
  let sea = mesh(
    scene,
    new T.PlaneGeometry(3000, 1600),
    new T.ShaderMaterial({
      uniforms: { sun: { value: sun }, time: { value: 0 } },
      vertexShader:
        'varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
      fragmentShader: `varying vec3 p;uniform vec3 sun;uniform float time;
 void main(){vec3 dir=normalize(p-cameraPosition);float a=p.z*4.+2.*sin(p.x*1.2+time*.4)+time;
 float f=sin(a)*sin(p.x*2.-p.z*3.+time);
 float k=dot(dir,reflect(sun,vec3(0.,1.,0.)));
 vec3 c=mix(vec3(.015,.21,.31),vec3(.4,.63,.76),pow(max(0.,1.+dir.y),8.));
 c+=pow(max(0.,k),62.)*vec3(1.,.63,.31)*(.22+2.*pow(abs(f),9.))+.041*f;
 gl_FragColor=vec4(mix(c,vec3(.98,.89,.78),smoothstep(80.,780.,distance(p,cameraPosition))),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
    }),
    V(330 * scale, -2, -354 * scale - 800),
  )
  sea.rotation.x = -PI / 2
  let ground = new T.PlaneGeometry(1570 * scale, 1370 * scale, 180, 165)
  ground.rotateX(-PI / 2)
  let pos = ground.attributes.position
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i) / scale + 345,
      z = pos.getZ(i) / scale
    let y =
      -0.76 +
      (1 - Math.cos(Math.min(PI, Math.max(0, x - 8) * 0.006))) *
        (0.8 + 3 * (1 + Math.sin(x * 0.013 + z * 0.011)))
    y -= Math.min(2.15, Math.max(0, x - 10) * 0.008)
    if (z < -354 - Math.cos(x * 0.01) * 27)
      y -= clamp((-354 - z - Math.cos(x * 0.01) * 27) * 0.36, 0, 32)
    pos.setXYZ(i, x * scale, y, z * scale)
  }
  ground.computeVertexNormals()
  mesh(
    scene,
    ground,
    new T.MeshStandardMaterial({
      color: 0xbdffbf,
      map: tile(tex.grass, 136, 120),
      roughness: 1,
    }),
  ).receiveShadow = true
  return sea.material.uniforms.time
}
function roadMat(tex) {
  tile(tex.road)
  tex.road.colorSpace = T.SRGBColorSpace
  tile(tex.bump)
  tile(tex.rough)
  for (let t of [
    tex.track,
    tex.wall,
    tex.grass,
    tex.pits,
    tex.rubber,
    tex.rock,
  ])
    t.colorSpace = T.SRGBColorSpace
  for (let t of [
    tex.track,
    tex.trackNormal,
    tex.rubber,
    tex.wall,
    tex.pits,
    tex.wallN,
    tex.rubberN,
    tex.rubberR,
  ])
    tile(t)
  const mat = makeMat({
    map: tex.road,
    normalMap: tex.bump,
    normalScale: new T.Vector2(0.62, 0.62),
    roughnessMap: tex.rough,
    roughness: 1.12,
    metalness: 0.02,
  })
  mat.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying float lane;\n' +
      s.vertexShader.replace(
        '#include <color_vertex>',
        'lane=color.r;vColor=vec3(1.);',
      )
    s.fragmentShader = 'varying float lane;\n' + s.fragmentShader
    s.uniforms.raceAsphalt = { value: tex.track }
    s.uniforms.raceN = { value: tex.trackNormal }
    s.fragmentShader =
      'uniform sampler2D raceAsphalt;uniform sampler2D raceN;\n' +
      s.fragmentShader
    s.fragmentShader = s.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      T.ShaderChunk.normal_fragment_maps.replace(
        'mapN.xy *= normalScale;',
        'mapN.xy *= normalScale; mapN.xy += (texture2D(raceN,vMapUv*.78).xy-.5)*1.45;',
      ),
    )
    s.fragmentShader = s.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
    roughnessFactor=clamp(roughnessFactor-.078*build+.61*(lines-.05)+side*.055,.44,.95);`,
    )
    s.fragmentShader = s.fragmentShader.replace(
      '#include <map_fragment>',
      `
 vec4 t = texture2D(map,vMapUv);
 float x=(vMapUv.x*3.68);
 float z=vMapUv.y*3.68;
 float racepath = x-lane;
 float striation=texture2D(map,vec2(racepath*.23,z*.014)).g;
 float build=1.-smoothstep(1.6,3.7,abs(racepath)+2.*striation);
 float burn=1.-.235*build-.22*exp(-pow(abs(abs(racepath)-.88),2.)*5.);
 float lines=texture2D(map,vec2(x*.81,z*.018)).r;
 float patches=texture2D(map,vMapUv*.113).r;
 float side=smoothstep(5.55,7.5,abs(x));
 float joint=fract(x*.239+.54+.00088*sin(z*1.62));
 float grid=1.-smoothstep(.002,.013,min(joint,1.-joint));
 float aggregate=texture2D(raceAsphalt,vMapUv*.88).r;
 float rubber=texture2D(raceAsphalt,vec2(racepath*.81,z*.013)).r;
 vec3 surface=vec3(.97,.98,1.)*(t.g*.78+aggregate*1.26);
 float longGrain=texture2D(map,vec2(x*.257,z*.027)).g;
 float contrast=clamp(.321+patches*3.+lines*2.66+rubber*4.+striation*1.78+longGrain*3.38,.46,1.79);
 float grooves=1.-.12*(1.-smoothstep(.007,.021,abs(fract(z*.057+.006*sin(x))-.5)));
 contrast*=grooves;
 diffuseColor.rgb*=surface*contrast*burn*(1.+.154*side)*(1.-.43*grid);
 
 `,
    )
  }
  return mat
}
function circuit(scene, tex) {
  const m = roadMat(tex),
    solid = makeMat({
      map: tex.wall,
      normalMap: tex.wallN,
      color: C(white).multiplyScalar(3.16),
    }),
    mark = makeMat({
      map: tex.pits,
      color: C(white).multiplyScalar(16),
      normalMap: tex.bump,
      normalScale: new T.Vector2(0.54, 0.54),
      roughness: 0.61,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    rails = makeMat({ metalness: 0.46, roughness: 0.39 })
  solid.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
 vec2 projectedUV=abs(normal.y)>.6?position.xz:vec2(abs(normal.z)>.65?position.x:position.z,position.y);
 vMapUv=projectedUV*.23;vNormalMapUv=vMapUv;
 `,
    )
  }
  const banner = makeMat({
      map: atlas(),
      roughnessMap: tex.wall,
      normalMap: tex.wallN,
      normalScale: new T.Vector2(0.48, 0.48),
      roughness: 0.87,
    }),
    chain = makeMat({
      map: tile(
        paint(256, 256, (c, w, h) => {
          c.strokeStyle = 'rgba(24,27,28,.8)'
          c.lineWidth = 2.73
          for (let i = -8; i < 16; i++)
            for (let j of [-1, 1]) {
              c.beginPath()
              c.moveTo(i * 32, 0)
              c.lineTo(i * 32 + j * 256, 256)
              c.stroke()
            }
        }),
      ),
      transparent: true,
      depthWrite: false,
      opacity: 0.77,
    })
  const grass = new Buff(
      makeMat({
        map: tile(tex.grass.clone(), 1.18),
        normalMap: tile(tex.grassN, 1.18),
        normalScale: new T.Vector2(0.42, 0.42),
        color: 0xc8ffcb,
      }),
      false,
    ),
    tarmac = new Buff(m, false),
    lines = new Buff(mark, false),
    walls = new Buff(solid),
    signs = new Buff(banner, false),
    metal = new Buff(rails),
    fence = new Buff(chain, false)
  const steps = Math.round(1910 * scale),
    h = length / steps
  let current = road(0)
  for (let i = 0; i < steps; i++) {
    const s = i * h,
      next = road(s + h),
      k = bend(s)
    let a = (x, y = 0) =>
        current.p
          .clone()
          .addScaledVector(current.r, x)
          .addScaledVector(current.u, y),
      b = (x, y = 0) =>
        next.p.clone().addScaledVector(next.r, x).addScaledVector(next.u, y)
    const strip = (target, x1, x2, y1, y2, c) =>
      target.quad(a(x1, y1), a(x2, y2), b(x2, y2), b(x1, y1), c, [
        x1 / 3.68,
        (i * 810 * scale) / steps,
        x2 / 3.68,
        ((i + 1) * 810 * scale) / steps,
      ])
    strip(tarmac, -edge - 0.4, edge + 0.4, 0, 0, white)
    for (let j = 0; j < 4; j++) {
      const station = s + (j >= 2 ? h : 0)
      tarmac.col[tarmac.col.length - 12 + j * 3] = lineAt(station)
    }
    for (let l of [-1, 1]) {
      let w = (x) => l * (x >= 7.2 && x <= 8.61 ? x + edge - 7.2 : x)
      strip(lines, w(7.2), w(7.39), 0.004, 0.004, white)
      let kerb =
        Math.abs(k) > 0.0024 ||
        Math.abs(bend(s + 24)) > 0.006 ||
        Math.abs(bend(s - 25)) > 0.006
      let c = kerb ? (i % 2 ? 0xffffff : 0xc71419) : 0x777881
      if (l === 1 && (s > length - 231 || s < 213)) {
        kerb = false
        c = 0x666770
      }
      if (kerb) {
        strip(lines, w(7.4), w(7.576), 0.007, 0.008, 0x494b4d)
        for (let band of [7.72, 7.98, 8.26]) {
          let y = 0.007 + 0.073 * (band - 7.58)
          strip(
            lines,
            w(band),
            w(band + 0.023),
            y,
            y + 0.003,
            i % 2 ? 0xb4b5b6 : 0x8c1a20,
          )
        }
      }
      strip(lines, w(7.58), w(8.44), 0.002, kerb ? 0.067 : 0, c)
      strip(lines, w(8.44), w(8.61), kerb ? 0.067 : 0, 0, c)
      const pit = l === 1 && (s < 147 || s > length - 133)
      const gate = l === 1 && !pit && (s < 213 || s > length - 229)
      strip(
        pit || gate || kerb ? lines : grass,
        w(8.61),
        w(pit || gate ? 22 : 12.6),
        0,
        -0.025,
        pit || gate ? 0x62666e : kerb ? 0x22746a : 0xffffff,
      )
      if (kerb && !pit)
        for (let j = 0; j < 2; j++)
          strip(
            lines,
            w(8.94 + j * 0.37),
            w(9.16 + j * 0.37),
            0.006,
            0.006,
            0xf0ede5,
          )
      const wall = pit ? 9.1 : gate ? 21 : 12.35
      let board = s < 185 || s > length - 198 || Math.floor(s / 115) % 3 === 1
      strip(walls, w(wall), w(wall), -0.54, 1.06, 0x929499)
      strip(walls, w(wall), w(wall + 0.36), 1.06, 1.06, cream)
      if (!board) {
        for (let j = 0; j < 3; j++) {
          strip(
            metal,
            w(wall - 0.04),
            w(wall - 0.11),
            0.05 + j * 0.31,
            0.178 + j * 0.31,
            0x727878,
          )
          strip(
            metal,
            w(wall - 0.11),
            w(wall - 0.04),
            0.178 + j * 0.31,
            0.36 + j * 0.31,
            0xacb3bc,
          )
        }
      } else {
        let n = Math.floor(i / 36 + (l > 0 ? 3 : 0)) % 8
        if (i < 72) n = l < 0 ? 0 : 1
        let x = w(wall - 0.03),
          u = (i % 3) / 3
        let uv =
          l < 0
            ? [u, 1 - (n + 0.983) / 8, u + 1 / 3, 1 - (n + 0.017) / 8]
            : [1 - u, 1 - (n + 0.983) / 8, 1 - u - 1 / 3, 1 - (n + 0.017) / 8]
        signs.quad(
          a(x, 0.061),
          b(x, 0.061),
          b(x, 1.046),
          a(x, 1.046),
          white,
          uv,
        )
      }
      if (!pit && !gate) {
        let x = w(12.56)
        fence.quad(
          a(x, 1),
          b(x, 1),
          b(x, 3.57),
          a(x, 3.57),
          white,
          [0, 0, 1.04, 1.87],
        )
        if (i % 3 === 0) {
          pole(metal, a(x, 1), a(x, 3.61), 0.047, 0x53565b, 4)
          pole(metal, a(x, 3.61), a(w(12.04), 4.18), 0.041, 0x565860, 4)
        }
        for (let y of [3.59, 4.16]) {
          let z = y < 4 ? x : w(12.04)
          strip(metal, z, z, y, y + 0.032, 0x555961)
        }
      }
    }
    current = next
  }
  for (let s = -132; s < 147; s += 6) {
    for (let y of [1.51, 1.92])
      pole(metal, at(s, 9.32, y), at(s + 6, 9.32, y), 0.025, 0xa5a8a9)
    pole(metal, at(s, 9.32, 1.06), at(s, 9.32, 1.94), 0.039, 0x767679)
  }
  // Start boxes, paint and finish line
  function rect(s, x, w, d, c, y = 0.012) {
    lines.quad(
      at(s, x - w / 2, y),
      at(s, x + w / 2, y),
      at(s + d, x + w / 2, y),
      at(s + d, x - w / 2, y),
      c,
      [0, 0, w, d],
    )
  }
  for (let s = -131; s < 147; s += 3) {
    rect(s, 12, 0.13, 3, white, 0.015)
    rect(s, 14.96, 0.13, 3, white, 0.015)
    rect(s, 15.21, 0.38, 3, 0x217f91, 0.015)
    rect(s, 15.56, 0.095, 3, white, 0.015)
  }
  for (let side of [1])
    for (let i = 0; i < 60; i++) {
      let s = side === 1 ? 147 + i : -133 - i
      const x = (i) => 15.6 - (8.1 * i) / 60
      lines.quad(
        at(s, x(i), 0.018),
        at(s, x(i) + 0.16, 0.018),
        at(s + side, x(i + 1) + 0.16, 0.018),
        at(s + side, x(i + 1), 0.018),
        white,
        [0, 0, 0.1, 1],
      )
    }
  for (let j = 0; j < 18; j++) {
    let x = j % 2 ? 2.9 : -2.9,
      s = -5.36 - gridSpacing * j
    rect(s, x, 2.96, 0.133, white)
    for (let l of [-1, 1]) rect(s - 1.85, x + l * 1.435, 0.111, 1.85, white)
    rect(s - 1.23, x, 1.3, 0.11, 0xf3bf0d)
  }
  for (let j = 0; j < 36; j++)
    for (let i = 0; i < 3; i++)
      rect(i * 0.4, j * 0.4 - 7, 0.4, 0.4, (i + j) % 2 ? white : 0x161516)
  for (let j = 0; j < 16; j++) rect(-123 + j * 18, 6.29, 0.14, 10, white)
  const rubberStrips = new Buff(
    new T.MeshBasicMaterial({
      color: 0x161719,
      transparent: true,
      opacity: 0.19,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -0.97,
      side: T.DoubleSide,
    }),
    false,
  )
  // Braking streaks
  for (let s0 of [218, 552, 763, 1328, 1731, 1914, 2336, 2490, 2660])
    for (let k = 0; k < 17; k++) {
      let z = station(s0) + rnd() * 43,
        x = (rnd() - 0.5) * 6,
        off = (rnd() - 0.5) * 2,
        w = 0.06 + rnd() * 0.18
      for (let i = 0; i < 9; i++) {
        let a = x + (off * i) / 9,
          b = a + off / 9,
          t = z + i * 4
        rubberStrips.quad(
          at(t, a, 0.008),
          at(t, a + w, 0.008),
          at(t + 4, b + w, 0.008),
          at(t + 4, b, 0.008),
          C(0x343843).multiplyScalar(0.77 + (0.27 * Math.abs(i - 4)) / 4),
          [0, 0, 1, 1],
        )
      }
    }
  rubberStrips.finish(scene)
  const flecks = new Buff(
    new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
    false,
  )
  // Abraded rubber collects outside the racing line.
  for (let j = 0; j < 16300; j++) {
    let s = (133.4683 * j) % length,
      k = bend(s),
      seed = Math.sin(j * 382.4) * 0.5 + 0.5
    if (Math.abs(k) < 0.0043) continue
    let x = (4.88 + seed * 2.24) * Math.sign(k),
      w = 0.012 + 0.016 * Math.sin(j * 11.1)
    flecks.quad(
      at(s, x - w, 0.009),
      at(s, x + 0.017, 0.009),
      at(s + w * 1.75, x + 0.008, 0.009),
      at(s + 0.03, x - 0.018, 0.009),
      0x171619,
    )
  }
  flecks.finish(scene)
  grass.finish(scene).receiveShadow = true
  tarmac.finish(scene).receiveShadow = true
  lines.finish(scene).receiveShadow = true
  signs.finish(scene).receiveShadow = true
  for (let b of [walls, metal, fence]) b.finish(scene)
  return { solid, banner, rails }
}
function stadium(scene, { solid, banner, rails }, tex) {
  const bars = new Buff(rails),
    mass = new Buff(solid),
    ads = new Buff(banner, false)
  const glass = new Buff(
    makeMat({
      color: 0x7290a9,
      roughness: 0.16,
      metalness: 0.68,
      envMapIntensity: 1.45,
    }),
  )
  // Map seated spectators in alternating groups to the actual stepped rows.
  // Split the rows for parallax and avoid aligning identical faces vertically.
  const crowdTex = tile(tex.grandstand)
  crowdTex.colorSpace = T.SRGBColorSpace
  const fans = new Buff(
    makeMat({ map: crowdTex, roughness: 1, alphaTest: 0.46 }),
  )
  function audience(a, row, n) {
    for (let group = 0; group < 3; group++) {
      const k = row * 79 + n * 391 + group * 47 + 41
      const j = Math.abs(Math.floor(623 * Math.sin(k)))
      const z = -4.12 + group * 2.75
      const strip = (j + row) % 3
      const u = (j % 6) * 0.1
      const v = [0.683, 0.349, 0.009][strip]
      const h = [0.305, 0.3, 0.293][strip]
      const flip = j % 2
      const offset = 0.045 * Math.cos(k)
      const height = 1.19 + 0.072 * Math.sin(k * 13.22)
      const left = u + 0.5 * flip,
        right = u + 0.5 * (1 - flip)
      fans.quad(
        a(z, 0, offset),
        a(z + 2.75, 0, offset),
        a(z + 2.75, height, offset + 0.054),
        a(z, height, offset + 0.054),
        [0xfff9ef, 0xe5edff, 0xdce2e5, 0xfff7e3][j % 4],
        [left, v, right, v + h],
        0.45,
      )
    }
  }
  function stand(s, x, n, rows = 12) {
    let d = Math.sign(x),
      width = 8.2
    for (let j = 0; j < n; j++) {
      let t = s + width * j,
        { p, r, f } = road(t, x),
        a = (z, h, w) =>
          p
            .clone()
            .addScaledVector(f, z)
            .addScaledVector(r, d * w)
            .addScaledVector(up, h)
      let top = rows * 0.54 + 1.5
      cube(mass, a(0, -1.23, 5), 10.3, 4.94, 8.4, 0x969698, r, f)
      for (let i = 0; i < rows; i++) {
        let y = 1.35 + i * 0.54,
          w = i * 0.856
        audience((z, h, q) => a(z, y + h, w + q), i, j)
        mass.quad(
          a(-4.15, y + 0.02, w),
          a(4.15, y + 0.02, w),
          a(4.15, y + 0.55, w + 0.856),
          a(-4.15, y + 0.55, w + 0.856),
          0x56565f,
        )
      }
      for (let y of [2.42, 2.06])
        pole(bars, a(-4.14, y, -0.67), a(4.14, y, -0.67), 0.032, cream)
      for (let w of [-0.67, 9.82])
        pole(
          bars,
          a(-4, 0, w),
          a(-4, w < 0 ? top + 2.41 : top + 3.32, w),
          0.123,
          cream,
          5,
        )
      pole(
        bars,
        a(-4, top + 3.32, 9.83),
        a(-4, top + 2.16, -2.78),
        0.17,
        0x545964,
      )
      pole(
        bars,
        a(-4, top + 5.45, 8.27),
        a(-4, top + 2.23, -2.78),
        0.048,
        cream,
      )
      pole(bars, a(-4, top + 5.45, 8.27), a(-4, 0, 10.18), 0.128, grey)
      mass.quad(
        a(-4.22, top + 2.2, -2.8),
        a(4.22, top + 2.2, -2.8),
        a(4.22, top + 3.57, 11.1),
        a(-4.22, top + 3.57, 11.1),
        0xc5c7cd,
      )
      mass.quad(
        a(-4.2, top + 1.83, -2.8),
        a(4.2, top + 1.83, -2.8),
        a(4.2, top + 2.32, -2.8),
        a(-4.2, top + 2.32, -2.8),
        j % 3 ? 0xb2b4bf : red,
      )
    }
  }
  stand(-121, -16, 28, 15)
  stand(station(335), -17, 10, 9)
  stand(station(588), -17, 6, 9)
  stand(station(1487), -18, 10, 9)
  stand(station(2160), -17, 9)
  stand(station(2572), 17, 6, 10)
  for (let i = 0; i < 26; i++) {
    let s = -93 + i * 8,
      { p, r, f } = road(s, 22)
    const z = (x, y, t = 0) =>
      p
        .clone()
        .addScaledVector(r, x)
        .addScaledVector(up, y)
        .addScaledVector(f, t)
    cube(mass, z(5, 2.2), 10, 4.5, 8.15, 0x565b61, r, f)
    cube(mass, z(-0.04, 2.06), 0.15, 3.54, 7.39, ink, r, f)
    for (let j = 1; j < 7; j++)
      cube(bars, z(-0.146, j * 0.48), 0.068, 0.051, 7.32, grey, r, f)
    for (let y of [4.1, 7.94, 11.4])
      cube(mass, z(4, y), 13.6, 0.47, 8.15, cream, r, f)
    for (let y of [5.96, 9.71]) {
      cube(glass, z(4.85, y), 12.43, 3.34, 8.12, white, r, f)
      for (let t of [-4, -2, 0, 2])
        cube(bars, z(-1.43, y, t), 0.13, 3.6, 0.092, grey, r, f)
      cube(
        mass,
        z(-2.66, y - 1.26),
        0.18,
        0.63,
        8.12,
        i % 5 === 0 ? red : 0xdededf,
        r,
        f,
      )
    }
    let n = Math.floor(i / 3) % 8
    ads.quad(
      z(-2.87, 3.71, 4),
      z(-2.87, 3.71, -4),
      z(-2.87, 4.93, -4),
      z(-2.87, 4.93, 4),
      white,
      [0, 1 - (n + 0.98) / 8, 1, 1 - (n + 0.02) / 8],
    )
    if (i % 2 === 0) {
      pole(bars, z(-0.1, 11.4), z(5, 15), 0.075, white)
      pole(bars, z(5, 15), z(9, 11.4), 0.075, white)
      mass.quad(
        z(-3, 11.8, -4),
        z(-3, 11.8, 4),
        z(5, 14.8, 4),
        z(5, 14.8, -4),
        0xedebe3,
      )
    }
  }
  const bayPanel = new Buff(
    makeMat({
      map: paint(512, 2048, (c, w, h) => {
        for (let i = 0; i < 16; i++) {
          let y = i * 128
          c.fillStyle = '#14171d'
          c.fillRect(0, y, w, 128)
          c.fillStyle = signColors[i % 8]
          c.fillRect(0, y, 30, 128)
          label(
            c,
            String(i + 1).padStart(2, '0'),
            116,
            y + 61,
            110,
            'white',
            'cond',
          )
          label(c, 'PIT LANE', 331, y + 63, 54, '#c8d9ed', 'barlow')
          c.fillStyle = '#697381'
          c.fillRect(198, y + 19, 3, 90)
        }
      }),
    }),
  )
  const luminaires = new Buff(
    new T.MeshBasicMaterial({ color: new T.Color(2.4, 2.41, 2.49) }),
    false,
  )
  // Balcony railings, pit garages, pit wall telemetry boxes and the upper gallery.
  for (let i = 0; i < 26; i++) {
    let s = -93 + i * 8,
      { p, r, f } = road(s, 22)
    const a = (x, y, t = 0) =>
      p
        .clone()
        .addScaledVector(r, x)
        .addScaledVector(up, y)
        .addScaledVector(f, t)
    let k = i % 16
    bayPanel.quad(
      a(-2.94, 2.88, 3.87),
      a(-2.94, 2.88, 0.12),
      a(-2.94, 3.68, 0.12),
      a(-2.94, 3.68, 3.87),
      white,
      [0, 1 - (k + 0.981) / 16, 1, 1 - (k + 0.012) / 16],
    )
    for (let j of [-3.84, 3.84]) {
      cube(bars, a(-1.34, 1.82, j), 0.31, 3.79, 0.32, 0xb3bac1, r, f)
      cube(
        mass,
        a(-1.38, 1.24, j),
        0.39,
        2.51,
        0.37,
        i % 2 ? red : 0x353b41,
        r,
        f,
      )
    }
    cube(luminaires, a(-1.3, 3.46), 0.12, 0.07, 6.8, white, r, f)
    if (i % 4 !== 1) {
      cube(mass, a(-0.29, 1.21, 2.35), 0.5, 2.69, 1.9, 0x252933, r, f)
      for (let j = 0; j < 3; j++) {
        cube(
          glass,
          a(-0.675, 1.48, j * 0.87 - 2.48),
          0.142,
          0.54,
          0.78,
          j === 0 ? 0x709afa : 0xb9bccc,
          r,
          f,
        )
        cube(
          mass,
          a(-0.611, 0.474, j * 0.87 - 2.48),
          0.99,
          0.98,
          0.83,
          j === 1 ? grey : 0x525862,
          r,
          f,
        )
      }
      for (let j = 0; j < 4; j++)
        cube(
          bars,
          a(-0.568, 0.62 + 0.37 * j, 2.4),
          0.066,
          0.27,
          1.45,
          0x424750,
          r,
          f,
        )
    }
    for (let y of [4.8, 8.54]) {
      cube(bars, a(-2.625, y + 0.67), 0.044, 0.072, 8.18, grey, r, f)
      for (let j = -4; j < 4; j += 1.34)
        cube(bars, a(-2.62, y + 0.313, j), 0.046, 0.71, 0.058, grey, r, f)
      if ((i + Math.floor(y)) % 5 === 0) continue
      audience((z, h, q) => a(-2.27 + q, y - 0.38 + h, -z), Math.round(y), i)
    }
    for (let j = -4; j < 4; j += 1.28)
      cube(bars, a(-2.13, 11.98, j), 0.112, 0.862, 0.28, 0x677780, r, f)
    if (i % 3 === 0) {
      const col = [0x095789, 0xda2733, 0x111922, 0x22665a][i % 4]
      cube(mass, a(-10.91, 0.749), 1.21, 1.53, 6.1, 0x31333b, r, f)
      // Timing desk end panels and equipment vents, visible along the pit lane.
      for (const sign of [-1, 1]) {
        cube(
          bars,
          a(-10.91, 0.749, 3.07 * sign),
          1.17,
          1.48,
          0.048,
          0x4b535e,
          r,
          f,
        )
        cube(mass, a(-10.91, 1.32, 3.108 * sign), 1.1, 0.149, 0.028, col, r, f)
        for (let k = 0; k < 7; k++)
          cube(
            mass,
            a(-10.91, 0.325 + 0.091 * k, 3.103 * sign),
            0.884,
            0.046,
            0.043,
            0x15171e,
            r,
            f,
          )
        cube(
          luminaires,
          a(-10.91, 2.387, 3.22 * sign),
          1.68,
          0.044,
          0.077,
          white,
          r,
          f,
        )
      }
      cube(mass, a(-10.92, 2.57), 2.23, 0.26, 6.71, col, r, f)
      cube(luminaires, a(-11.995, 2.385), 0.04, 0.076, 6.32, white, r, f)
      for (let j = 0; j <= 4; j++) {
        cube(
          bars,
          a(-11.34, 1.95, 1.5 * j - 3),
          0.077,
          1.21,
          0.083,
          0x272b35,
          r,
          f,
        )
        if (j === 4) continue
        cube(
          glass,
          a(-11.36, 1.873, 1.5 * j - 2.23),
          0.159,
          0.65,
          1.22,
          0x92b6d8,
          r,
          f,
        )
        cube(
          mass,
          a(-11.627, 1.294, 1.5 * j - 2.23),
          0.38,
          0.14,
          1.48,
          col,
          r,
          f,
        )
      }
      pole(bars, a(-10.41, 2.45), a(-10.391, 4.39), 0.024, grey)
    }
  }
  bayPanel.finish(scene)
  luminaires.finish(scene)
  // Race control and timing tower
  for (let i = 0; i < 6; i++) {
    let w = 6.7 + i * 0.57
    cube(glass, V(32, 2.25 + i * 4, 4), w * 2, 4, 15, white)
    cube(mass, V(32, 4.3 + i * 4, 4), w * 2 + 1, 0.45, 16.2, white)
  }
  for (let z of [-2, 3, 7])
    pole(bars, V(32, 24, z), V(32, 30 + rnd() * 5, z), 0.077, 0x454856)
  let lights = []
  const ledMat = new T.MeshBasicMaterial({ color: 0xfce5bd })
  const leds = new Buff(ledMat, false)
  for (let [s, n] of [
    [4, 0],
    [453, 2],
    [960, 3],
    [1540, 5],
    [2096, 4],
    [2696, 1],
  ]) {
    if (s > 4) s = station(s)
    let { p, f, r } = road(s),
      a = (x, y, z = 0) =>
        p
          .clone()
          .addScaledVector(r, x)
          .addScaledVector(up, y)
          .addScaledVector(f, z)
    // The start gantry lands on the pit divider. Other supports belong
    // behind the outside barrier, including on the inside of a bend.
    for (let l of [-1, 1]) {
      const x = s === 4 && l === 1 ? 10.04 : 13.43 * l
      cube(mass, a(x, 3.6), 0.7, 7.3, 1.82, ink, r, f)
      for (let j of [-1, 1])
        pole(
          bars,
          a(x - 0.37 * l, 0, j * 0.96),
          a(x - 0.37 * l, 8.04, j * 0.96),
          0.123,
          grey,
        )
    }
    cube(mass, a(0, 7.25), 27.7, 2.56, 2.22, ink, r, f)
    for (let x = -11.8; x <= 12; x += 1.48) {
      pole(bars, a(x, 8.51, 1), a(x, 9.45, 1), 0.026, grey, 4)
      pole(bars, a(x, 8.51, -1), a(x, 9.45, -1), 0.026, grey, 4)
      cube(bars, a(x, 5.964, -1.116), 0.074, 0.107, 0.095, grey, r, f)
    }
    for (let t of [-1, 1])
      for (let h of [8.97, 9.44])
        pole(bars, a(-11.97, h, t), a(12, h, t), 0.039, grey, 5)
    for (let j = -1; j <= 1; j++) {
      for (let l of [-1, 1])
        ads.quad(
          a(j * 8.25 + 4.13 * l, 6.02, 1.13 * l),
          a(j * 8.25 - 4.13 * l, 6.02, 1.13 * l),
          a(j * 8.25 - 4.13 * l, 8.49, 1.13 * l),
          a(j * 8.25 + 4.13 * l, 8.49, 1.13 * l),
          white,
          [0, 1 - (n + 0.988) / 8, 1, 1 - (n + 0.012) / 8],
        )
    }
    for (let i = -2; i <= 2; i++)
      cube(leds, a(i * 4.4, 5.934), 2.71, 0.09, 0.42, white, r, f)
    if (s === 4) {
      for (let j = -2; j <= 2; j++) {
        cube(mass, a(0.68 * j, 5.14, -0.92), 0.605, 1.72, 0.54, 0x101014, r, f)
        let mat = new T.MeshBasicMaterial({ color: 0x3c1419 })
        lights.push(mat)
        for (let i = 0; i < 4; i++) {
          mesh(
            scene,
            new T.CircleGeometry(0.161, 16),
            mat,
            a(j * 0.68, 5.756 - 0.402 * i, -1.202),
          )
        }
      }
    }
  }
  let flagAtlas = paint(512, 1024, (c, w, h) => {
    for (let [j, colors] of [
      ['#152277', 'white', '#f12a37'],
      ['#0b9154', 'white', '#e63834'],
      ['#ef262c', 'white'],
      ['#1a1b22', '#ee2832', '#efa918'],
    ].entries()) {
      colors.forEach((col, i) => {
        c.fillStyle = col
        if (j < 2) c.fillRect((i * w) / 3, j * 256, w / 3 + 1, 256)
        else
          c.fillRect(
            0,
            j * 256 + (i * 256) / colors.length,
            w,
            256 / colors.length + 1,
          )
      })
    }
  })
  let flags = new Buff(makeMat({ map: flagAtlas }), false)
  const wind = { value: 0 }
  flags.mat.onBeforeCompile = (shader) => {
    shader.uniforms.clockWind = wind
    shader.vertexShader =
      'uniform float clockWind;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
 transformed.x+=uv.x*(.19*sin(uv.x*10.+position.z*.14-clockWind*4.)+.21*cos(position.x+uv.x*5.-clockWind*3.));
 transformed.y+=uv.x*.11*sin(uv.x*8.-clockWind*4.);
 `,
      )
  }
  lights.wind = wind
  for (let [s, x, n] of [
    [-160, -13.47, 34],
    [129, 21, 8],
    [-333, 14, 9],
    [324, -14, 7],
    [2188, 14, 11],
    [2448, -14, 8],
    [840, 14, 9],
  ]) {
    for (let i = 0; i < n; i++) {
      let t = (s > 210 ? station(s) : s) + i * 9.51,
        a = at(t, x, 0),
        h = s === -160 ? 15.7 : 7.5,
        b = at(t, x, h)
      pole(bars, a, b, 0.058, grey)
      const pt = (u, y) =>
        b
          .clone()
          .add(
            V(
              0.5 * u + 0.25 * Math.sin(1.9 * u),
              y - 0.16 * u + 0.14 * Math.sin(2 * u),
              u,
            ),
          )
      let j = i % 4
      for (let k = 0; k < 10; k++)
        flags.quad(
          pt(k * 0.31, -1.74),
          pt(k * 0.31 + 0.31, -1.74),
          pt(k * 0.31 + 0.31, 0),
          pt(k * 0.31, 0),
          white,
          [k / 10, 1 - (j + 0.99) / 4, (k + 1) / 10, 1 - (j + 0.01) / 4],
        )
    }
  }
  for (let s = -190; s < length - 210; s += 63) {
    let x = s < 220 || s > station(2640) ? -16 : 14,
      a = at(s, x, 0),
      b = at(s, x, 18),
      { r, f } = road(s)
    pole(bars, a, b, 0.218, grey, 6, 0.093)
    cube(bars, b, 3.87, 1.8, 0.18, 0x434550, r, f)
    for (let i = -2; i <= 2; i++)
      for (let k of [-1, 1])
        cube(
          leds,
          b
            .clone()
            .addScaledVector(r, i * 0.737)
            .addScaledVector(up, k * 0.41),
          0.618,
          0.689,
          0.24,
          white,
          r,
          f,
        )
  }
  const dist = paint(256, 512, (c, w, h) => {
    c.fillStyle = '#ecebe3'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 4; i++)
      label(
        c,
        String(50 + i * 50),
        128,
        58 + i * 128,
        103,
        '#101013',
        'barlow',
        233,
      )
  })
  let boards = new Buff(makeMat({ map: dist }))
  for (let t of [619, 850, 1432, 1795, 1999, 2326, 2560, 2711]) {
    t = station(t)
    let d = bend(t) < 0 ? -1 : 1
    for (let i = 0; i < 3; i++) {
      let s = t - (i + 1) * 50,
        x = d * 13.93
      boards.quad(
        at(s, x - 0.982, 1.19),
        at(s, x + 0.982, 1.19),
        at(s, x + 0.982, 2.28),
        at(s, x - 0.982, 2.28),
        white,
        [0, 1 - (i + 0.992) / 4, 1, 1 - (i + 0.008) / 4],
      )
      pole(bars, at(s, x), at(s, x, 1.31), 0.05, cream)
    }
  }
  ads.finish(scene).receiveShadow = true
  for (let b of [mass, bars, glass, fans, flags, boards, leds]) b.finish(scene)
  return lights
}
function surroundings(scene, { solid, rails }, tex) {
  const steel = new Buff(rails),
    fill = new Buff(solid),
    leaves = new Buff(makeMat({ roughness: 0.9 }), false)
  const buildings = new Buff(
    makeMat({
      map: tile(
        paint(512, 512, (c, w, h) => {
          c.fillStyle = '#cdc4b7'
          c.fillRect(0, 0, w, h)
          for (let j = 0; j < 8; j++)
            for (let i = 0; i < 6; i++) {
              let x = i * 86,
                y = j * 64
              c.fillStyle =
                rnd() < 0.18
                  ? '#e3b475'
                  : ['#56616c', '#343d47', '#5e666c', '#3d5364'][
                      Math.floor(rnd() * 4)
                    ]
              c.fillRect(x + 7, y + 7, 73, 48)
              c.fillStyle = '#b4afa3'
              c.fillRect(x + 42, y + 7, 3, 48)
              let shade = c.createLinearGradient(x, y, x, y + 56)
              shade.addColorStop(0, '#171924bc')
              shade.addColorStop(0.83, '#191b240a')
              shade.addColorStop(1, '#141d2c3d')
              c.fillStyle = shade
              c.fillRect(x, y, 86, 56)
              c.fillStyle = '#c8c2af'
              c.fillRect(x + 12 + (i % 2) * 48, y + 10, 12, 33)
              c.fillStyle = '#292d33'
              c.fillRect(x, y + 39, 86, 2)
              for (let u = 0; u < 11; u++) c.fillRect(x + u * 8, y + 39, 1, 15)
              c.fillStyle = '#545961'
              c.fillRect(x, y + 49, 86, 4)
              c.fillStyle = '#827b75'
              c.fillRect(x, y + 60, 86, 4)
            }
        }),
      ),
      metalness: 0.19,
      roughness: 0.42,
    }),
  )
  tex.leaves.colorSpace = T.SRGBColorSpace
  const treeMat = new T.MeshBasicMaterial({
    map: tex.leaves,
    vertexColors: true,
    side: T.DoubleSide,
    alphaTest: 0.33,
    alphaToCoverage: true,
  })
  const trees = new Buff(treeMat, true)
  function pine(x, y, z, h) {
    let w = h * (0.4 + rnd() * 0.15)
    let color = C(0xc7d9be).multiplyScalar(0.48 + 0.85 * rnd()),
      u0 = Math.floor(x * 3.4) % 2 === 0 ? 0 : 0.5,
      v0 = Math.floor(z) % 2 === 0 ? 0 : 0.5
    let p = V(x, y, z)
    for (let l = 0; l < 3; l++) {
      let a = (l * PI) / 3 + x
      let u = V(Math.cos(a) * w, 0, Math.sin(a) * w)
      trees.quad(
        p.clone().sub(u),
        p.clone().add(u),
        p.clone().add(u).addScaledVector(up, h),
        p.clone().sub(u).addScaledVector(up, h),
        color,
        [u0 + 0.001, v0 + 0.001, u0 + 0.499, v0 + 0.499],
        0.54,
      )
    }
  }
  const frond = makeMat({
    map: paint(512, 128, (c, w, h) => {
      c.fillStyle = '#c3c3ac'
      c.fillRect(0, 61, 512, 5)
      for (let i = 0; i < 93; i++)
        for (let s of [-1, 1]) {
          c.fillStyle =
            'hsl(' + (69 + 25 * rnd()) + ',46%,' + (30 + rnd() * 36) + '%)'
          c.beginPath()
          let x = i * 5.2,
            y =
              64 + s * (0.72 + rnd() * 0.28) * 63 * Math.sin(i * 0.032) ** 0.64
          c.moveTo(x, 65)
          c.lineTo(x + 13, 65)
          c.lineTo(x + 32 + rnd() * 25, y)
          c.fill()
        }
    }),
    alphaTest: 0.33,
  })
  const palms = new Buff(frond)
  function palm(p, h) {
    let root = p.clone(),
      top = p.clone().add(V(rnd() * 1.36 - 0.68, h, rnd() * 1.5 - 0.75))
    pole(fill, root, top, 0.162, 0x634639, 7, 0.11)
    for (let i = 0; i < 17; i++) {
      let a = i * 2.4,
        axis = V(Math.cos(a), 0, Math.sin(a)),
        R = V(-axis.z, 0, axis.x),
        k = (i + 1) / 17,
        len = 2.37 + rnd() * 1.42
      const pt = (u, s) =>
        top
          .clone()
          .addScaledVector(axis, u * len * (0.46 + 0.68 * k))
          .addScaledVector(up, len * u * (1.24 - k * 1.19) - len * u * u * 0.67)
          .addScaledVector(R, s * 0.54)
      for (let j = 0; j < 5; j++) {
        let u = j * 0.2
        palms.quad(
          pt(u, -1),
          pt(u + 0.2, -1),
          pt(u + 0.2, 1),
          pt(u, 1),
          0x9da876,
          [u, 0, u + 0.2, 1],
        )
      }
    }
  }
  // Keep scenery clearance in metres as the circuit grows. Check the
  // projected footprint, not just the height of a prop's anchor.
  const count = Math.ceil(length / 4)
  const samples = Array.from({ length: count }, (_, i) =>
    point((i * length) / count),
  )
  const clear = (p, w) =>
    samples.every((q) => (q.x - p.x) ** 2 + (q.z - p.z) ** 2 > (w + 2) ** 2)
  const center = V(102 * scale, 31, 322 * scale)
  while (!clear(center, 46)) center.z += 8
  const nearWheel = (p, r) =>
    Math.abs(p.x - center.x) < r + 32 && Math.abs(p.z - center.z) < r + 16
  for (let i = 0; i < 700 * scale; i++) {
    let s = rnd() * length,
      p = at(s, (rnd() < 0.5 ? -1 : 1) * (18 + rnd() * 62), -5)
    if (
      nearWheel(p, 16) ||
      p.z < -363 * scale ||
      !clear(p, 28) ||
      (p.x < 46 && p.x > -37 && p.z < 241 && p.z > -226)
    )
      continue
    pine(p.x, p.y - 0.85, p.z, 11 + rnd() * 17)
  }
  for (let [s, l, n] of [
    [-187, -1, 6],
    [-237, -1, 5],
    [165, -1, 9],
    [1143, -1, 10],
    [747, 1, 8],
    [1850, 1, 8],
    [2162, 1, 9],
    [2400, -1, 7],
    [2632, -1, 5],
  ]) {
    for (let j = 0; j < n; j++)
      palm(at(station(s) + 14.32 * j, 16 * l, -1.5), 9 + rnd() * 7)
  }
  // New seafront and the older hillside apartments. Balconies share one glass atlas.
  const glassFacade = new Buff(
    makeMat({
      map: tile(
        paint(1024, 512, (c, w, h) => {
          for (let j = 0; j < 4; j++)
            for (let i = 0; i < 16; i++) {
              let x = i * 64,
                y = j * 128
              let g = c.createLinearGradient(x, y, x + 18, y + 119)
              let warm = Math.sin(i * 174 + j * 11) > 0.83
              g.addColorStop(0, '#151c24')
              g.addColorStop(0.42, warm ? '#b8b4a9' : '#738792')
              g.addColorStop(1, warm ? '#757272' : '#3b586c')
              c.fillStyle = g
              c.fillRect(x, y, 64, 128)
              if ((j * 17 + i) % 6 === 1) {
                c.fillStyle = '#ddc7a480'
                c.fillRect(x + 6, y + 6, 31, 114)
              }
              c.fillStyle = '#13202b80'
              c.fillRect(x, y, 64, 10)
              c.fillStyle = '#263340'
              c.fillRect(x, y, 4, 128)
              c.fillStyle = '#b7bac2'
              c.fillRect(x + 4, y, 2, 128)
              c.fillStyle = '#0b2037a6'
              c.fillRect(x, y + 92, 64, 36)
              c.fillStyle = '#d4dde5'
              c.fillRect(x, y + 90, 64, 2)
            }
        }),
      ),
      metalness: 0.41,
      roughness: 0.182,
      envMapIntensity: 1.06,
    }),
  )
  const terraceSites = [
    [-47, -290, 15, 17],
    [61, -207, 18, 13],
    [94, -206, 13, 20],
    [133, -278, 15, 12],
    [180, -272, 21, 22],
    [262, -302, 20, 12],
    [408, -228, 16, 20],
    [450, -268, 22, 16],
    [296, -152, 16, 14],
    [172, -140, 20, 16],
    [163, -55, 13, 21],
    [162, -10, 22, 14],
    [360, 13, 20, 22],
    [414, -15, 14, 17],
    [494, 98, 13, 13],
    [447, 133, 20, 20],
    [651, 28, 18, 17],
    [679, 41, 13, 24],
    [726, -233, 17, 13],
    [537, -300, 16, 18],
    [573, -292, 13, 15],
    [512, 260, 17, 14],
    [439, 299, 18, 26],
    [320, 374, 17, 22],
    [269, 312, 13, 16],
    [223, 238, 15, 19],
    [127, 184, 16, 20],
    [169, 215, 12, 22],
    [-61, 183, 14, 17],
    [-67, 37, 23, 17],
    [-98, 9, 13, 26],
  ]
  for (let [idx, [x, z, w, floors]] of terraceSites.entries()) {
    x *= scale
    z *= scale
    let p = V(x, -4, z)
    if (!clear(p, w + 20) || nearWheel(p, w + 3)) continue
    const n = [12, 8, 6, 14, 12][idx % 5],
      h = floors * 3.61
    const colour = [0xdee0d9, 0xebe9e7, 0x9aafbf, 0xffebd4, 0xd5b58f][idx % 5]
    const pt = (i, r, y) => {
      let a = (TAU * i) / n + idx * 4.36
      return V(x + r * Math.cos(a), y - 5, z + r * Math.sin(a) * 0.88)
    }
    for (let j = 0; j < n; j++) {
      let y = 0,
        last = 0
      let glasscol = j % 5 === 3 ? 0xa8b6c8 : 0xe4edef
      glassFacade.quad(
        pt(j, w, 0),
        pt(j + 1, w, 0),
        pt(j + 1, w, h),
        pt(j, w, h),
        glasscol,
        [0, 0, Math.round((2 * w * Math.PI) / n / 1.63) / 16, floors / 4],
        0.4,
      )
      if (j % 3 === 1)
        pole(fill, pt(j, w, 0), pt(j, w, h + 1.5), 0.65, colour, 5)
      for (let k = 1; k <= floors; k++) {
        let y = k * 3.61,
          cap = k === floors
        let r = w + (cap ? 2.22 : idx % 2 ? 1.09 : 1.7)
        fill.quad(
          pt(j, r, y - 0.37),
          pt(j + 1, r, y - 0.37),
          pt(j + 1, r, y + 0.07),
          pt(j, r, y + 0.07),
          colour,
          undefined,
          0.64,
        )
        fill.quad(
          pt(j, r, y - 0.37),
          pt(j, w, y - 0.37),
          pt(j + 1, w, y - 0.37),
          pt(j + 1, r, y - 0.37),
          0x797778,
        )
        fill.quad(
          pt(j, r, y + 0.07),
          pt(j + 1, r, y + 0.07),
          pt(j + 1, w, y + 0.07),
          pt(j, w, y + 0.07),
          cream,
        )
        if (!cap && idx % 3 !== 1) {
          steel.quad(
            pt(j, r, y + 0.14),
            pt(j + 1, r, y + 0.14),
            pt(j + 1, r, y + 0.89),
            pt(j, r, y + 0.89),
            0x445c6b,
          )
          steel.quad(
            pt(j, r, y + 0.89),
            pt(j + 1, r, y + 0.89),
            pt(j + 1, r, y + 1),
            pt(j, r, y + 1),
            cream,
          )
        }
      }
      fill.quad(
        pt(j, w, h),
        pt(j + 1, w, h),
        pt(j + 1, 0, h),
        pt(j, 0, h),
        cream,
      )
    }
    cube(fill, V(x, h - 3.2, z), w, 3.74, w * 0.6, colour)
    for (let j = -1; j < 2; j++)
      pole(
        steel,
        V(x + j * 3, h - 3, z),
        V(x + j * 3, h + (j === 0 ? 9 : 3), z),
        0.123,
        grey,
        5,
      )
  }
  glassFacade.finish(scene)
  for (let i = 0; i < 320 * scale; i++) {
    let x = (-195 + rnd() * 1050) * scale,
      z = (-297 + rnd() * 883) * scale,
      w = 11 + rnd() * 21,
      h = 13 + rnd() ** 2 * 47,
      p = V(x, 0, z)
    if (
      !clear(p, w + 31) ||
      nearWheel(p, w * 0.71 + 1) ||
      terraceSites.some(
        ([a, b, c]) =>
          (x - a * scale) ** 2 + (z - b * scale) ** 2 < (c + w * 0.59 + 2) ** 2,
      ) ||
      (x > 40 && x < 226 && z < 255 && z > -130) ||
      (x < 100 && z > 140 && z < 350)
    )
      continue
    for (let j = 0; j < 4; j++) {
      let a = (j * PI) / 2,
        R = V(Math.sin(a), 0, Math.cos(a)),
        F = V(-R.z, 0, R.x),
        s = (r, y) =>
          p
            .clone()
            .addScaledVector(R, r * w * 0.5)
            .addScaledVector(F, w * 0.5)
            .addScaledVector(up, y)
      buildings.quad(
        s(-1, -3),
        s(1, -3),
        s(1, h),
        s(-1, h),
        [0xd7b698, 0xe4e2d9, 0xabc1c9, 0xfaf2df][i % 4],
        [0, 0, w / 21, h / 29],
        0.51,
      )
    }
    cube(fill, V(x, h, z), w + 1, 0.85, w + 1, 0xdad5cb)
    cube(fill, V(x, h + 1.3, z), w * 0.56, 3, w * 0.53, 0xa8a296)
  }
  // Moor the boats along the scaled shoreline. Size the hulls in metres
  // and reserve room for the widest sail at each berth.
  for (let i = 0; i < 38; i++) {
    const x = (-125 + (i % 19) * 36 + rnd() * 8) * scale,
      z = -(416 + Math.floor(i / 19) * 68 + rnd() * 43) * scale,
      h = 8 + rnd() * 17,
      p = V(x, -1.4, z),
      width = 10 + rnd() * 8
    if (!clear(p, 26)) continue
    cube(fill, p, width, 2.5, 5.6, white)
    cube(fill, V(x, 0.25, z), 7.74, 1.71, 4, cream)
    cube(fill, V(x, 0.8, z), 7.81, 0.65, 4.15, 0x394861)
    pole(steel, p, V(x, h, z), 0.095, cream)
    if (i % 3 === 0)
      fill.quad(
        V(x, 0.6, z),
        V(x + h * 0.45, 1, z - 4),
        V(x + 0.34, h - 0.7, z),
        V(x, h, z),
        i % 2 ? white : red,
      )
  }
  for (let b of [fill, steel, leaves, trees, palms, buildings]) b.finish(scene)
  let wheel = new T.Group()
  scene.add(wheel)
  wheel.position.copy(center)
  wheel.rotation.y = 0.41
  let rim = new Buff(rails),
    base = new Buff(solid),
    gond = new Buff(solid)
  const W = (a, r, d = 0) => V(Math.sin(a) * r, Math.cos(a) * r, d)
  for (let i = 0; i < 96; i++) {
    let a = (i * TAU) / 96,
      b = a + TAU / 96
    for (let z of [-1, 1]) {
      pole(rim, W(a, 28.15, z), W(b, 28.15, z), 0.171, cream)
      pole(rim, W(a, 26.39, z), W(b, 26.39, z), 0.103, cream)
      pole(rim, W(a, 28.15, z), W(b, 26.39, z), 0.061, grey, 4)
      if (i % 3 === 0)
        pole(rim, W(a, 0.5, 3 * z), W(a, 27.14, z), 0.055, cream, 4)
    }
    if (i % 4 === 0) {
      let p = W(a, 29)
      cube(gond, p, 2.54, 2.89, 3.26, red)
      cube(gond, p, 2.59, 1.67, 3.35, 0x293950)
    }
  }
  for (let z of [-1, 1])
    for (let s of [-1, 1])
      pole(
        base,
        center.clone().add(V(11 * s, -34, 5.8 * z)),
        center.clone().add(V(0, 0, 2.15 * z)),
        0.8,
        cream,
        8,
      )
  pole(rim, V(0, 0, -4), V(0, 0, 4), 2.12, white, 16)
  base.finish(scene)
  rim.finish(wheel)
  gond.finish(wheel)
  return wheel
}
import { pitSigns } from './pit-signs.js'
export function environment(scene, tex) {
  pitSigns(scene)
  let sky = skybox(scene, tex.sky, tex.alps),
    time = landscape(scene, tex),
    mats = circuit(scene, tex),
    lights = stadium(scene, mats, tex),
    wheel = surroundings(scene, mats, tex)
  scene.fog = new T.FogExp2(0xc3cccf, 0.00188)
  return {
    lights,
    update(p, t) {
      sky.position.copy(p)
      time.value = t
      lights.wind.value = t
      wheel.rotation.z = -t * 0.026
    },
  }
}
