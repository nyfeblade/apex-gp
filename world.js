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
      strip(walls, w(wall), w(wall), -4.15, 1.06, 0x929499)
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
        // Join the return of the debris screen to the upper cable.
        fence.quad(
          a(x, 3.57),
          b(x, 3.57),
          b(w(12.04), 4.16),
          a(w(12.04), 4.16),
          white,
          [0, 0, 1.04, 0.56],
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
function stadium(scene, { solid, banner, rails }, tex, footprints) {
  const bars = new Buff(rails),
    mass = new Buff(solid),
    ads = new Buff(banner, false)
  const glass = new Buff(
    makeMat({
      map: tile(
        paint(512, 256, (c, w, h) => {
          for (let i = 0; i < 4; i++) {
            const x = i * 128
            const g = c.createLinearGradient(x, 0, x + 15, h)
            g.addColorStop(0, '#2b3b4c')
            g.addColorStop(0.17, '#91a4b7')
            g.addColorStop(0.57, i === 1 ? '#9fa5a4' : '#607b8e')
            g.addColorStop(1, '#121d2f')
            c.fillStyle = g
            c.fillRect(x, 0, 128, h)
            c.fillStyle = '#f1e8c250'
            c.fillRect(x + 19, 32, 91, 3)
            c.fillStyle = '#151c2d70'
            c.fillRect(x + 3, 138, 104, 118)
            c.fillStyle = '#0f202c'
            c.fillRect(x, 0, 5, h)
            c.fillStyle = '#9eacb0'
            c.fillRect(x + 5, 0, 2, h)
            if (i === 2)
              for (let j = 0; j < 11; j++) {
                c.fillStyle = '#b1c2cb75'
                c.fillRect(x + 8, j * 9 + 5, 120, 6)
              }
          }
        }),
      ),
      color: 0x96acc1,
      roughness: 0.16,
      metalness: 0.47,
      envMapIntensity: 1.45,
    }),
  )
  // The photo atlas contains three rows of people, with unequal widths.
  // Keep a camera, raised hand or hat together with its owner. The lower
  // edge of each crop is the knee line, not the concrete under the seat.
  const rows = [
    [20, 326, [2, 177, 305, 472, 600, 741, 926, 1081, 1219, 1394, 1534]],
    [355, 669, [2, 159, 277, 464, 598, 774, 912, 1074, 1215, 1400, 1534]],
    [699, 1022, [2, 178, 302, 478, 606, 785, 918, 1086, 1234, 1403, 1534]],
  ]
  const crowdTex = tile(tex.grandstand)
  crowdTex.colorSpace = T.SRGBColorSpace
  const fans = new Buff(
    new T.MeshLambertMaterial({
      map: crowdTex,
      side: T.DoubleSide,
      vertexColors: true,
      alphaTest: 0.49,
    }),
    false,
  )
  const pose = [],
    shirts = []
  const wind = { value: 0 }
  fans.mat.onBeforeCompile = (shader) => {
    shader.uniforms.clockWind = wind
    shader.vertexShader =
      `
      attribute vec4 spectator;
      attribute vec3 fabric;
      varying vec3 vFabric;
      varying vec2 vBody;
      uniform float clockWind;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vFabric=fabric;
      float upper=spectator.y, phase=spectator.z;
      vBody=vec2(sign(spectator.x),upper);
      vec3 along=normalize(cross(vec3(0.,1.,0.),normal));
      vec3 face=vec3(-along.z,0.,along.x);
      vec3 delta=cameraPosition-position+along*spectator.x;
      vec3 eye=normalize(vec3(delta.x,1.,delta.z));
      // Allow a limited change in profile at oblique passing angles so
      // shoulders retain volume without turning squarely to the camera.
      float turn=dot(eye,along)*.36*clamp(6.*dot(eye,face),-1.,1.);
      float c=sqrt(1.-turn*turn);
      transformed+=spectator.x*((c-1.)*along-turn*face);
      // Independent breathing and brief reactions. Preserve the knee line.
      float t=phase+clockWind*spectator.w;
      float reaction=pow(max(0.,sin(.49*t+phase)),10.);
      transformed+=upper*(along*(.018*sin(.86*t)+.026*reaction*cos(2.4*t))
                        +face*(.014*sin(.63*t)+.036*reaction));
      transformed.y+=upper*(.009*sin(1.2*t)+reaction*(.036+.022*sin(4.*t)));
    `,
      )
    shader.fragmentShader =
      'varying vec3 vFabric; varying vec2 vBody;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
        #include <map_fragment>
        // Restrict colour changes to saturated team shirts, light jerseys
        // and caps. Keep the original facial tones, lenses and skin detail.
        vec3 cloth=diffuseColor.rgb;
        float warm=smoothstep(3.2,5.4,cloth.r/(cloth.g+.008));
        float neutral=(1.-smoothstep(.08,.29,abs(cloth.r-cloth.b)/(cloth.g+.026)))*smoothstep(.045,.18,cloth.g);
        float navy=smoothstep(.006,.027,cloth.b-cloth.r)*(1.-smoothstep(.07,.18,cloth.g));
        float area=1.-smoothstep(.46,.61,vBody.y);

        float mask=max((neutral+navy)*area, warm)*step(.01, vFabric.r+vFabric.g);
        float energy=dot(cloth,vec3(.32,.57,.11))*(1.+warm*.81+navy*1.7);
        vec3 dye=energy*vFabric;
        diffuseColor.rgb=mix(cloth,dye,clamp(mask,0.,1.));
        float edge=1.-smoothstep(.68,1.,abs(vBody.x));
        diffuseColor.rgb*=mix(.69,1.,edge);
      `,
      )
  }
  // Shuffle the entire set before reusing a pose. An isolated generator
  // keeps the rest of the venue unchanged when the attendance varies.
  let crowdSeed = 93591,
    cursor = 30
  const sample = () =>
    ((crowdSeed = Math.imul(crowdSeed, 1664525) + 1013904223) >>> 0) /
    4294967296
  const deck = Array.from({ length: 30 }, (_, i) => i)
  const dyes = [
    0xd82937, 0xf2a128, 0x3386cb, 0x19a299, 0x6e82b1, 0xd7e2ec, 0x49536d,
    0x206782,
  ].map((c) => C(c).multiplyScalar(1.45))
  function audience(a, row, n, width = 8.14, shade = 1, gallery = false) {
    const span = a(-width / 2, 0, 0).distanceTo(a(width / 2, 0, 0))
    const count = Math.max(1, Math.floor(span / (gallery ? 0.67 : 0.548)))
    const stride = width / count

    // Benches on each tier, a concrete upstand on the pit straight and
    // exposed legs and shoes beside the stairs, where the view opens up.
    const left = -width / 2,
      right = width / 2
    mass.quad(
      a(left, 0, 0.208),
      a(right, 0, 0.208),
      a(right, 0.39, 0.208),
      a(left, 0.39, 0.208),
      0x252d3a,
      undefined,
      0.45,
    )
    mass.quad(
      a(left, 0.39, 0.065),
      a(right, 0.39, 0.065),
      a(right, 0.39, 0.405),
      a(left, 0.39, 0.405),
      0x364456,
    )
    if (row === 0 && !gallery) {
      mass.quad(
        a(left, 0, -0.84),
        a(right, 0, -0.84),
        a(right, 0.456, -0.84),
        a(left, 0.456, -0.84),
        0x65747d,
        undefined,
        0.63,
      )
      mass.quad(
        a(left, 0.456, -0.84),
        a(right, 0.456, -0.84),
        a(right, 0.456, -0.74),
        a(left, 0.456, -0.74),
        0x9daab3,
      )
    }
    for (let i = 0; i < count; i++) {
      const mid = (i + 0.5 - count * 0.5) * stride
      if (sample() < (gallery ? 0.12 : 0.034)) {
        mass.quad(
          a(mid - stride * 0.4, 0.39, 0.32),
          a(mid + stride * 0.4, 0.39, 0.32),
          a(mid + stride * 0.36, 0.87, 0.38),
          a(mid - stride * 0.36, 0.87, 0.38),
          0x385376,
          undefined,
          0.46,
        )
        continue
      }
      if (cursor === 30) {
        for (let k = 29; k > 0; k--) {
          const q = Math.floor((k + 1) * sample())
          ;[deck[k], deck[q]] = [deck[q], deck[k]]
        }
        cursor = 0
      }
      const id = deck[cursor++],
        col = id % 10
      const [top, bottom, cuts] = rows[Math.floor(id / 10)]
      const x0 = (cuts[col] + 1) / 1536,
        x1 = (cuts[col + 1] - 1) / 1536
      const flip = sample() < 0.5
      const half = stride * (gallery ? 0.427 : 0.5) + stride * 0.025 * sample()
      const ht = 1.018 + sample() * 0.144
      const knee = 0.306 + 0.068 * sample()
      const lean = (sample() - 0.51) * 0.14
      const twist = (sample() - 0.5) * 0.093
      const x = mid + stride * (sample() - 0.5) * 0.067
      const q = sample() * 0.097 - 0.121
      const tone = C(0xfff9f1).multiplyScalar(shade * (0.76 + 0.31 * sample()))
      const dye =
        sample() < 0.49
          ? null
          : dyes[
              sample() < 0.31
                ? n % dyes.length
                : Math.floor(sample() * dyes.length)
            ]
      const phase = sample() * Math.PI * 2,
        rate = 1.58 + 1.06 * sample()
      const a0 = a(x - half, knee, q - twist),
        a1 = a(x + half, knee, q + twist)
      const upper =
        half *
        (0.75 + 0.2 * Math.min(1, (cuts[col + 1] - cuts[col] - 110) / 66))
      const b0 = a(x - upper, knee + ht, q + 0.096 + lean - twist),
        b1 = a(x + upper, knee + ht, q + 0.096 + lean + twist)
      const w = a0.distanceTo(a1) * 0.5
      fans.quad(
        a0,
        a1,
        b1,
        b0,
        tone,
        [flip ? x1 : x0, 1 - bottom / 1024, flip ? x0 : x1, 1 - top / 1024],
        0.46,
      )
      for (let j = 0; j < 4; j++) {
        pose.push(j === 0 || j === 3 ? -w : w, j > 1 ? 1 : 0, phase, rate)
        shirts.push(dye?.r ?? 0, dye?.g ?? 0, dye?.b ?? 0)
      }
      if (
        !gallery &&
        ((n % 3 === 1 && i === 0) || (n % 3 === 0 && i === count - 1))
      ) {
        const cloth = sample() < 0.5 ? 0x293343 : 0x4b4a4d
        for (const side of [-1, 1]) {
          const foot = x + side * stride * (0.163 + 0.068 * sample())
          const u = stride * (0.105 + 0.034 * sample())
          mass.quad(
            a(foot - u, 0.026, q - 0.066),
            a(foot + u, 0.026, q - 0.066),
            a(foot + u * 1.32, knee + 0.018, q),
            a(foot - u * 1.32, knee + 0.018, q),
            cloth,
            undefined,
            0.51,
          )
          const toe = foot + (sample() - 0.48) * stride * 0.127
          const depth = q - 0.162 - sample() * 0.087
          mass.quad(
            a(toe - u * 0.73, -0.009, depth),
            a(toe + u * 0.73, -0.009, depth),
            a(foot + u, 0.087, q - 0.058),
            a(foot - u, 0.087, q - 0.058),
            0x1c2330,
            undefined,
            0.39,
          )
        }
      }
    }
  }
  function stand(s, x, n, rows = 12) {
    const d = Math.sign(x),
      depth = rows * 0.856,
      top = rows * 0.54 + 1.5
    const stations = Array.from({ length: n + 1 }, (_, i) =>
      road(s + (i - 0.5) * 8.2, x),
    )
    for (let j = 0; j < n; j++) {
      // Share a cross-section between adjacent bays on curving sections.
      const a = (z, h, w) => {
        const u = z / 8.2 + 0.5
        const l = stations[j],
          r = stations[j + 1]
        return l.p
          .clone()
          .lerp(r.p, u)
          .addScaledVector(l.r, d * w * (1 - u))
          .addScaledVector(r.r, d * w * u)
          .addScaledVector(up, h)
      }
      footprints.push([a(0, 0, depth * 0.5), depth * 0.5 + 3])
      const aisle = j % 3 === 1
      const lane = aisle ? 1.18 : 0
      const left = -4.1 + lane
      const surface = (y0, w0, y1, w1, col, dim = 1, l = -4.1, r = 4.1) =>
        mass.quad(
          a(l, y0, w0),
          a(r, y0, w0),
          a(r, y1, w1),
          a(l, y1, w1),
          col,
          undefined,
          dim,
        )
      surface(-4, -0.89, 1.34, -0.89, 0x767d82, 0.4)
      surface(1.34, -0.89, 1.34, -0.26, 0x91a2aa)
      surface(-4, depth, top - 0.12, depth, 0x636869, 0.38)
      for (let i = 0; i < rows; i++) {
        const y = 1.35 + i * 0.54,
          w = i * 0.856
        // Horizontal treads and vertical risers, with two steps per row
        // in the access aisle. Mark each tread edge under the handrail.
        surface(y - 0.01, w - 0.27, y - 0.01, w + 0.586, 0x595e66, 0.76, left)
        surface(y - 0.01, w + 0.586, y + 0.53, w + 0.586, 0x414952, 0.6, left)
        if (aisle) {
          for (const k of [0, 1]) {
            const h = y - 0.01 + k * 0.27,
              p = w - 0.27 + k * 0.428
            surface(h, p, h, p + 0.428, 0xa3a6aa, 1, -4.1, left)
            surface(
              h,
              p + 0.428,
              h + 0.27,
              p + 0.428,
              k ? 0xcfb267 : 0x96999b,
              0.7,
              -4.1,
              left,
            )
          }
        }
        audience(
          (z, h, q) => a(z + lane * 0.5, y + h, w + q + 0.11),
          i,
          j,
          8.16 - lane,
          1 - (0.37 * i) / rows,
        )
      }
      if (aisle) {
        for (let i = 0; i <= rows; i += 3)
          pole(
            bars,
            a(-3.5, 1.31 + i * 0.54, i * 0.856 - 0.17),
            a(-3.5, 2.27 + i * 0.54, i * 0.856 - 0.17),
            0.032,
            cream,
            4,
          )
        pole(
          bars,
          a(-3.5, 2.27, -0.17),
          a(-3.5, top + 0.77, depth - 0.17),
          0.033,
          cream,
          5,
        )
      }
      for (const y of [2.42, 2.06])
        pole(bars, a(-4.1, y, -0.72), a(4.1, y, -0.72), 0.032, cream)
      for (const z of [-2, 0, 2])
        pole(bars, a(z, 1.34, -0.72), a(z, 2.42, -0.72), 0.026, cream, 4)
      // Roof support and trussed cantilever. The front foot bears on
      // concrete. The rear column runs all the way into the foundation.
      for (const z of j === n - 1 ? [-4.1, 4.1] : [-4.1]) {
        const rear = depth + 0.08
        pole(bars, a(z, 1.26, -0.67), a(z, top + 2.38, -0.67), 0.114, cream, 6)
        pole(bars, a(z, -4, rear), a(z, top + 5.32, rear), 0.132, cream, 6)
        pole(bars, a(z, top + 5.32, rear), a(z, top + 2.26, -2.8), 0.048, cream)
        const q = (i, low) =>
          a(
            z,
            top + 2.16 + i * 0.148 - (low ? 0.53 : 0),
            lerp(-2.8, rear, i / 8),
          )
        for (const k of [0, 1]) pole(bars, q(0, k), q(8, k), 0.075, 0x566273)
        for (let k = 0; k < 8; k++)
          pole(bars, q(k, k % 2), q(k + 1, 1 - (k % 2)), 0.042, grey, 4)
        if (z > 0 || j === 0) {
          mass.quad(
            a(z, -4, -0.89),
            a(z, -4, depth),
            a(z, top - 0.1, depth),
            a(z, 1.34, -0.89),
            0x656d77,
            undefined,
            0.32,
          )
          pole(bars, a(z, 2.42, -0.72), a(z, top + 1.1, depth), 0.044, cream)
        }
      }
      surface(top + 2.19, -2.8, top + 3.48, depth + 0.9, 0xa9b4be)
      surface(top + 1.76, -2.8, top + 2.3, -2.8, j % 4 ? 0xc5ccd4 : red)
      surface(top + 1.74, -2.8, top + 1.82, -2.8, 0x333d49)
      for (const u of [0.1, 0.37, 0.65, 0.91]) {
        const w = lerp(-2.8, depth + 0.9, u),
          h = top + 2.16 + u * 1.29
        pole(bars, a(-4.1, h, w), a(4.1, h, w), 0.063, grey, 4)
      }
    }
  }
  stand(-121, -16, 28, 15)
  stand(station(335), -17, 10, 9)
  stand(station(588), -17, 6, 9)
  stand(station(1487), -18, 10, 9)
  stand(station(2160), -17, 9)
  stand(station(2572), 17, 6, 10)
  const luminaires = new Buff(
    new T.MeshBasicMaterial({ color: new T.Color(2.4, 2.41, 2.49) }),
    false,
  )
  // Recessed work bays share one atlas for cabinets, LED task lamps
  // and live timing. No additional media or per-bay texture uploads.
  const equipment = new Buff(
    makeMat({
      map: paint(1024, 1024, (c) => {
        for (let row = 0; row < 4; row++) {
          const y = row * 256
          const accent = ['#ec2436', '#32c9d3', '#e0a330', '#64a5ff'][row]
          c.fillStyle = '#0a111a'
          c.fillRect(0, y, 1024, 256)
          c.fillStyle = accent
          c.fillRect(0, y, 1024, 8)
          for (let i = 0; i < 12; i++) {
            c.fillStyle = i % 2 ? '#1b2939' : '#2b3948'
            c.fillRect(2, y + 10 + i * 20, 406, 18)
            c.fillStyle = i === row ? '#eb3953' : '#d8e1ec'
            c.fillRect(9, y + 14 + i * 20, 16, 9)
            for (let k = 0; k < 9; k++) {
              c.fillStyle = ['#fcf9f2', accent, '#a7d2c5'][k % 3]
              c.fillRect(
                41 + 39 * k,
                y + i * 20 + 15,
                14 + 13 * Math.abs(Math.sin(k + i)),
                6,
              )
            }
          }
          for (let i = 0; i < 10; i++) {
            c.fillStyle = '#303d4d'
            c.fillRect(440 + 55 * i, y + 18, 1, 224)
            c.fillRect(435, y + 18 + 24 * i, 553, 1)
          }
          for (let k = 0; k < 3; k++) {
            c.strokeStyle = ['#f1efdc', accent, '#4ec484'][k]
            c.lineWidth = 3
            c.beginPath()
            for (let x = 0; x <= 560; x += 3)
              c.lineTo(
                433 + x,
                y +
                  55 +
                  k * 72 +
                  Math.sin(x * 0.058 + row) * 13 +
                  Math.sin(x * 0.015 + k) * 11 +
                  (x % 40 < 7 ? 11 : 0),
              )
            c.stroke()
          }
        }
      }),
      roughness: 0.35,
      emissive: 0x172633,
      emissiveIntensity: 0.46,
    }),
    false,
  )
  for (let i = 0; i < 26; i++) {
    const { p, r, f } = road(-93 + i * 8, 22)
    const z = (x, y, t = 0) =>
      p
        .clone()
        .addScaledVector(r, x)
        .addScaledVector(up, y)
        .addScaledVector(f, t)
    const part = (buf, x, y, t, w, h, l, c) =>
      cube(buf, z(x, y, t), w, h, l, c, r, f)
    footprints.push([z(4, 0), 8])
    const open = i >= 3 && i <= 20
    const group = Math.floor((i - 3) / 3)
    const accent = open
      ? [0xdc2137, 0x396abd, 0xeda21f, 0x068275, 0x3e9fd7, 0x963854][group]
      : 0x697581
    // Depth, concrete apron and a continuous lintel behind the sign band.
    part(mass, 7, -1.62, 0, 15, 3.19, 8.01, 0x67707a)
    part(mass, 8.2, 1.97, 0, 4.5, 4.1, 8, 0x30343f)
    part(mass, 1.67, 3.66, 0, 8.8, 0.63, 8, 0x434852)
    part(bars, -2.71, 3.39, 0, 0.26, 0.63, 8, 0x242b38)
    part(bars, -0.085, 3.12, 0, 0.17, 0.52, 7.65, accent)
    for (const d of [-1, 1]) {
      part(mass, 2.96, 1.75, 3.89 * d, 6.17, 3.61, 0.22, 0x939aa3)
      part(bars, -0.23, 1.44, 3.78 * d, 0.52, 2.96, 0.18, 0x404756)
    }
    if (!open) {
      part(mass, 0.02, 1.54, 0, 0.16, 3.11, 7.53, 0x3f454c)
      for (let j = 1; j < 11; j++)
        part(bars, -0.078, j * 0.28, 0, 0.068, 0.045, 7.5, grey)
    } else {
      part(bars, 3, 0.008, 0, 6.01, 0.028, 7.57, 0x46525e)
      part(mass, 5.48, 1.53, 0, 1.19, 3.14, 7.43, 0x151b25)
      part(bars, 4.85, 2.58, 0, 0.084, 0.22, 7.45, accent)
      for (const d of [-1, 1]) {
        part(mass, 2.13, 1.02, 3.27 * d, 4.41, 2.08, 0.85, 0x292e33)
        part(bars, 2.13, 1.08, 3.27 * d, 4.58, 0.086, 1.04, 0xa3acb7)
        part(bars, 2.13, 1.89, 2.82 * d, 4.39, 0.094, 0.058, accent)
        for (const depth of [1.17, 3.78]) {
          part(luminaires, depth, 3.29, d * 1.79, 0.164, 0.087, 3.37, white)
          part(bars, depth, 3.33, d * 1.79, 0.32, 0.042, 3.61, ink)
        }
      }
      for (let j = 0; j < 3; j++) {
        const u = 2.41 * j - 2.41
        const off = (i + j) % 4
        equipment.quad(
          z(4.79, 1.04, u + 1.115),
          z(4.79, 1.04, u - 1.115),
          z(4.79, 2.18, u - 1.115),
          z(4.79, 2.18, u + 1.115),
          white,
          [0, 0.25 * off + 0.006, 1, 0.25 * off + 0.244],
        )
        part(luminaires, 4.76, 2.38, u, 0.084, 0.044, 1.91, white)
      }
    }
    for (let y of [4.1, 7.94, 11.4])
      part(mass, 4, y, 0, 13.6, 0.47, 8.01, cream)
    for (let y of [5.96, 9.71]) {
      part(glass, 4.85, y, 0, 12.43, 3.34, 7.995, white)
      for (let t of [-4, -2, 0, 2])
        part(bars, -1.43, y, t, 0.13, 3.6, 0.092, grey)
      part(bars, -1.43, y + 0.93, 0, 0.122, 0.078, 8, 0x5e6870)
      part(
        mass,
        -2.66,
        y - 1.26,
        0,
        0.18,
        0.63,
        8,
        i % 5 === 0 ? red : 0xdededf,
      )
    }
    const n = Math.floor(i / 3) % 8
    ads.quad(
      z(-2.87, 3.71, 4),
      z(-2.87, 3.71, -4),
      z(-2.87, 4.93, -4),
      z(-2.87, 4.93, 4),
      white,
      [0, 1 - (n + 0.98) / 8, 1, 1 - (n + 0.02) / 8],
    )
    // Folded sheet-metal canopy, posts under the edge and a cable stay.
    const high = i % 2 ? 14.06 : 14.77
    pole(bars, z(-2.13, 11.54), z(-2.13, 12.23), 0.081, white)
    pole(bars, z(5, 11.48), z(5, high), 0.089, white)
    pole(bars, z(5, high), z(9.6, 11.48), 0.076, white)
    mass.quad(
      z(-2.96, 11.96, -4),
      z(-2.96, 11.96, 4),
      z(5, high, 4),
      z(5, high, -4),
      0xd8dad9,
    )
    mass.quad(
      z(5, high, -4),
      z(5, high, 4),
      z(10.3, 11.59, 4),
      z(10.3, 11.59, -4),
      0x7a858f,
    )
    part(bars, -2.96, 11.94, 0, 0.068, 0.22, 8, 0xaebdcc)
  }
  const bayPanel = new Buff(
    makeMat({
      map: paint(512, 3328, (c, w, h) => {
        for (let i = 0; i < 26; i++) {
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
          label(
            c,
            i >= 3 && i <= 20
              ? 'BOX ' + String(1 + Math.floor((i - 3) / 3)).padStart(2, '0')
              : 'PIT LANE',
            331,
            y + 63,
            54,
            '#c8d9ed',
            'barlow',
          )
          c.fillStyle = '#697381'
          c.fillRect(198, y + 19, 3, 90)
        }
      }),
    }),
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
    let k = i
    bayPanel.quad(
      a(-2.94, 2.88, 3.87),
      a(-2.94, 2.88, 0.12),
      a(-2.94, 3.68, 0.12),
      a(-2.94, 3.68, 3.87),
      white,
      [0, 1 - (k + 0.981) / 26, 1, 1 - (k + 0.012) / 26],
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
    if (i >= 3 && i <= 20) {
      cube(mass, a(-0.29, 1.21, 2.35), 0.5, 2.69, 1.9, 0x252933, r, f)
      for (let j = 0; j < 3; j++) {
        cube(
          glass,
          a(-0.675, 1.33, j * 0.87 - 2.48),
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
      for (let j = 0; j < 3; j++) {
        const u = j * 0.87 - 2.48,
          v = 0.25 * ((i + j) % 4)
        cube(bars, a(-0.675, 1.024, u), 0.097, 0.16, 0.098, ink, r, f)
        equipment.quad(
          a(-0.754, 1.088, u + 0.36),
          a(-0.754, 1.088, u - 0.36),
          a(-0.754, 1.579, u - 0.36),
          a(-0.754, 1.579, u + 0.36),
          white,
          [0, v + 0.006, 1, v + 0.244],
        )
      }
    }
    for (let y of [4.8, 8.54]) {
      cube(bars, a(-2.625, y + 0.67), 0.044, 0.072, 8.18, grey, r, f)
      for (let j = -4; j < 4; j += 1.34)
        cube(bars, a(-2.62, y + 0.313, j), 0.046, 0.71, 0.058, grey, r, f)
      if ((i + Math.floor(y)) % 5 === 0) continue
      audience(
        (z, h, q) => a(-2.27 + q, y - 0.38 + h, -z),
        Math.round(y),
        i,
        7.91,
        0.88,
        true,
      )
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
  equipment.finish(scene).receiveShadow = true
  bayPanel.finish(scene)
  luminaires.finish(scene)
  // Race control and timing tower
  for (let i = 0; i < 6; i++) {
    let w = 6.7 + i * 0.57
    cube(glass, V(32, 2.25 + i * 4, 4), w * 2, 4, 15, white)
    cube(mass, V(32, 4.3 + i * 4, 4), w * 2 + 1, 0.45, 16.2, white)
  }
  for (let i = 3; i < 6; i++) {
    const w = 6.7 + i * 0.57
    for (const sign of [-1, 1]) {
      for (let j = -3; j <= 3; j++)
        cube(
          bars,
          V(32 + sign * (w + 0.044), 2.25 + 4 * i, j * 2.15),
          0.102,
          3.89,
          0.128,
          0x526373,
        )
      for (let k = -4; k <= 4; k++)
        cube(
          bars,
          V(32 + (k * w) / 4, 2.25 + 4 * i, 4 + 7.54 * sign),
          0.121,
          3.88,
          0.09,
          0x526373,
        )
    }
  }
  cube(mass, V(32, 25.14, 4), 11.6, 1.4, 7.3, 0x6e7078)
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
      cube(mass, a(x, 1.6), 0.7, 11.3, 1.82, ink, r, f)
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
      pole(bars, a.clone().addScaledVector(up, -4), b, 0.058, grey)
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
      a = at(s, x, -4),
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
      pole(bars, at(s, x, -4), at(s, x, 1.31), 0.05, cream)
    }
  }
  ads.finish(scene).receiveShadow = true
  const spectators = fans.finish(scene)
  spectators.name = 'Grandstand spectators'
  spectators.receiveShadow = true
  spectators.geometry.setAttribute(
    'spectator',
    new T.Float32BufferAttribute(pose, 4),
  )
  spectators.geometry.setAttribute(
    'fabric',
    new T.Float32BufferAttribute(shirts, 3),
  )
  for (let b of [mass, bars, glass, flags, boards, leds]) b.finish(scene)
  return lights
}
function surroundings(scene, { solid, rails }, tex, footprints) {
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
    if (clashes(p, w * 0.9)) return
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
    // Vary the crown and break up the trunk silhouette with old leaf scars.
    root.y -= 3.5
    pole(fill, root, top, 0.196, 0x714e40, 7, 0.113)
    pole(fill, root.clone().lerp(top, 0.919), top, 0.162, 0x7e6438, 6, 0.247)
    for (let j = 0; j < 7; j++) {
      const v = 0.47 + j * 0.074
      pole(
        fill,
        root.clone().lerp(top, v - 0.016),
        root.clone().lerp(top, v),
        0.13,
        0x917254,
        5,
        0.171 - 0.026 * v,
      )
    }
    for (let i = 0; i < 17; i++) {
      let a = i * 2.4 + p.x * 1.1 + p.z * 0.37,
        axis = V(Math.cos(a), 0, Math.sin(a)),
        R = V(-axis.z, 0, axis.x),
        k = (i + 1) / 17,
        len = 2.37 + rnd() * 1.42
      const pt = (u, s) =>
        top
          .clone()
          .addScaledVector(axis, u * len * (0.43 + 0.74 * k))
          .addScaledVector(up, len * u * (1.34 - k * 1.29) - len * u * u * 0.67)
          .addScaledVector(R, s * 0.54)
      for (let j = 0; j < 5; j++) {
        let u = j * 0.2
        palms.quad(
          pt(u, -1),
          pt(u + 0.2, -1),
          pt(u + 0.2, 1),
          pt(u, 1),
          k > 0.86 ? 0x988854 : k > 0.63 ? 0x839449 : 0xbfc878,
          [u, 0, u + 0.2, 1],
        )
      }
    }
  }
  // Keep the tree canopies outside roof, seating and garage footprints.
  const clashes = (p, r) =>
    footprints.some(
      ([q, w]) => (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < (r + w) ** 2,
    )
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
    for (let j = 0; j < n; j++) {
      const z = station(s) + 14.32 * j
      let p = at(z, 17.7 * l, -1.5)
      if (clashes(p, 4.7)) p = at(z, 38 * l, -1.5)
      if (!clashes(p, 4.7) && clear(p, 13)) palm(p, 9 + rnd() * 7)
    }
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
    if (!clear(p, w + 20) || nearWheel(p, w + 3) || clashes(p, w + 3)) continue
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
            pt(j, r, y + 0.07),
            pt(j + 1, r, y + 0.07),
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
      clashes(p, w * 0.71 + 1) ||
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
    // Flared gunwales, raked bow and recessed cabin windows. Keep the
    // waterline below the sea plane so the wake never exposes a gap.
    const frame = (k, deck) => {
      const a = (TAU * k) / 12
      const f = Math.cos(a)
      return V(
        x + width * f * (deck ? 0.5 : 0.405),
        deck ? -0.28 + Math.max(0, f) * 0.43 : -2.84,
        z + Math.sin(a) * (deck ? 2.81 : 2.16) * (1 - 0.37 * f),
      )
    }
    for (let k = 0; k < 12; k++) {
      const a = frame(k, true),
        b = frame(k + 1, true)
      fill.quad(
        frame(k, false),
        frame(k + 1, false),
        b,
        a,
        white,
        undefined,
        0.36,
      )
      fill.quad(a, b, V(x, -0.18, z), V(x, -0.18, z), cream)
    }
    cube(fill, V(x - 0.75, 0.08, z), 7.53, 0.86, 3.75, cream)
    cube(fill, V(x - 0.91, 0.795, z), 6.75, 0.67, 3.45, 0x2e4052)
    cube(fill, V(x - 0.9, 1.17, z), 7.09, 0.14, 3.7, cream)
    for (const d of [-1, 1]) {
      pole(
        steel,
        V(x - 4.36, 0.12, z + 1.65 * d),
        V(x, h - 1, z),
        0.037,
        grey,
        3,
      )
      pole(
        steel,
        V(x + 2.73, 0.47, z + 1.65 * d),
        V(x + 2.18, 1.16, z + 1.65 * d),
        0.092,
        white,
        4,
      )
    }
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
  const tower = new T.Group(),
    wheel = new T.Group()
  scene.add(tower)
  tower.add(wheel)
  tower.position.copy(center)
  tower.rotation.y = 0.41
  let rim = new Buff(rails),
    base = new Buff(solid),
    gond = new Buff(solid)
  const W = (a, r, d = 0) => V(Math.sin(a) * r, Math.cos(a) * r, d)
  for (let i = 0; i < 96; i++) {
    let a = (i * TAU) / 96,
      b = a + TAU / 96
    // The rim rails straddle the full width of the suspended cabin.
    for (const z of [-2.07, 2.07]) {
      pole(rim, W(a, 28.15, z), W(b, 28.15, z), 0.171, cream)
      pole(rim, W(a, 26.39, z), W(b, 26.39, z), 0.103, cream)
      pole(rim, W(a, 28.15, z), W(b, 26.39, z), 0.061, grey, 4)
      if (i % 3 === 0)
        pole(rim, W(a, 0.5, 1.39 * z), W(a, 27.14, z), 0.055, cream, 4)
    }
    if (i % 4 === 0) {
      // The bearing belongs to the rotating rim. The cabin stays level.
      pole(rim, W(a, 28.15, -2.14), W(a, 28.15, 2.14), 0.125, 0x525760, 6)
    }
  }
  for (let z of [-1, 1])
    for (let s of [-1, 1])
      pole(base, V(11 * s, -35, 6.3 * z), V(0, 0, 3.65 * z), 0.8, cream, 8)
  pole(rim, V(0, 0, -4), V(0, 0, 4), 2.12, white, 16)
  cube(base, V(0, -32.85, 0), 28, 3.5, 15, 0x707883)
  base.finish(tower)
  rim.finish(wheel)
  const cabinPoint = (j, h, r) => {
    const a = ((j + 0.5) * TAU) / 10
    return V(Math.sin(a) * 1.36 * r, h, Math.cos(a) * 1.74 * r)
  }
  for (let j = 0; j < 10; j++) {
    const band = (low, high, a, b, col, shade) =>
      gond.quad(
        cabinPoint(j, low, a),
        cabinPoint(j + 1, low, a),
        cabinPoint(j + 1, high, b),
        cabinPoint(j, high, b),
        col,
        undefined,
        shade,
      )
    band(-2.52, -1.71, 0.79, 1, 0xbc1a2c, 0.48)
    band(-1.71, -0.46, 1, 0.97, 0x264258, 0.55)
    band(-0.46, -0.18, 0.98, 0.87, red, 0.82)
    band(-0.18, -0.08, 0.87, 0, cream, 0.95)
    band(-2.52, -2.52, 0, 0.79, ink, 0.82)
    pole(
      gond,
      cabinPoint(j, -1.71, 1),
      cabinPoint(j, -0.46, 0.97),
      0.043,
      cream,
      4,
    )
  }
  const source = gond.finish(tower)
  tower.remove(source)
  const cabins = new T.InstancedMesh(source.geometry, solid, 24)
  cabins.name = 'Observation wheel cabins'
  cabins.castShadow = cabins.receiveShadow = true
  tower.add(cabins)
  const transform = new T.Matrix4()
  const animate = (t) => {
    wheel.rotation.z = -t * 0.026
    for (let i = 0; i < 24; i++) {
      const a = (i * TAU) / 24 - wheel.rotation.z
      cabins.setMatrixAt(
        i,
        transform.makeTranslation(28.15 * Math.sin(a), 28.15 * Math.cos(a), 0),
      )
    }
    cabins.instanceMatrix.needsUpdate = true
  }
  animate(0)
  return animate
}
import { pitSigns } from './pit-signs.js'
export function environment(scene, tex) {
  pitSigns(scene)
  let sky = skybox(scene, tex.sky, tex.alps),
    time = landscape(scene, tex),
    mats = circuit(scene, tex),
    footprints = [],
    lights = stadium(scene, mats, tex, footprints),
    wheel = surroundings(scene, mats, tex, footprints)
  scene.fog = new T.FogExp2(0xc3cccf, 0.00188)
  return {
    lights,
    update(p, t) {
      sky.position.copy(p)
      time.value = t
      lights.wind.value = t
      wheel(t)
    },
  }
}
