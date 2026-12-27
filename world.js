import { garageColor, pitExterior, sheet } from './pit-exterior.js'
import { contactSurface } from './road-contact.js'
import {
  barrierMaterial,
  roadPaint,
  grassShoulder,
  scrubTexture,
} from './track-finish.js'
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
    // BufferAttributes now own typed copies. Some builders remain reachable
    // through animation callbacks, so release their temporary JS arrays.
    this.pos.length = this.col.length = this.uv.length = this.ix.length = 0
    g.computeVertexNormals()
    g.computeBoundingSphere()
    let o = mesh(scene, g, this.mat)
    o.castShadow = this.shadows
    o.receiveShadow = this.shadows
    return o
  }
}
// Bounds are in mesh space. Test each camera separately so split screens,
// mirror views, cubemap faces and both shadow maps never cull one another.
// Trim only the ends of the visible span. This preserves one draw per cell
// without copying or re-uploading indices as the camera moves.
const clipMatrix = new T.Matrix4()
const frustum = new T.Frustum()
function trimRuns(object, runs) {
  const geometry = object.geometry
  function select(camera) {
    clipMatrix.multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    )
    frustum.setFromProjectionMatrix(clipMatrix.multiply(object.matrixWorld))
    let a = 0,
      b = runs.length - 1
    while (a <= b && !frustum.intersectsBox(runs[a].bounds)) a++
    if (a > b) {
      geometry.setDrawRange(0, 0)
      return
    }
    while (b > a && !frustum.intersectsBox(runs[b].bounds)) b--
    geometry.setDrawRange(runs[a].first, runs[b].end - runs[a].first)
  }
  object.onBeforeRender = (_, scene, camera) => select(camera)
  object.onBeforeShadow = (_, mesh, camera, shadow) => select(shadow)
  object.onAfterShadow = object.onAfterRender = () =>
    geometry.setDrawRange(0, Infinity)
}
// Interleave the low four bits of X and Z for Morton order. The resulting
// 16×16 grid keeps nearby triangles together in each static index buffer.
const spread = (n) => (n & 1) | ((n & 2) << 1) | ((n & 4) << 2) | ((n & 8) << 3)
function sectors(object, { size = 550, padding = 0 } = {}) {
  const source = object.geometry,
    { position } = source.attributes
  const ids = source.index.array
  if (ids.length < 3 * 8000 || object.material.transparent) return
  const buckets = new Map()
  const p = V()
  for (let k = 0; k < ids.length; k += 3) {
    p.fromBufferAttribute(position, ids[k])
    // Centre the grid on the same origin as the far shadow map.
    const x = Math.floor(((p.x / scale - 338) * 16) / size),
      z = Math.floor(((p.z / scale - 29) * 16) / size)
    const key = (x >> 4) + 64 * (z >> 4)
    let cell = buckets.get(key)
    if (!cell) {
      cell = { count: 0, runs: [] }
      buckets.set(key, cell)
    }
    cell.count += 3
    const n = spread(x) | (spread(z) << 1)
    const run = (cell.runs[n] ??= { bounds: new T.Box3(), index: [] })
    // The first vertex selects the cell. All three define its bounds.
    for (let i = k; i < k + 3; i++) {
      run.index.push(ids[i])
      run.bounds.expandByPoint(p.fromBufferAttribute(position, ids[i]))
    }
  }
  let first = true
  for (const { count, runs } of buckets.values()) {
    const obj = first ? object : object.clone(false)
    const g = new T.BufferGeometry()
    const index = new ids.constructor(count)
    const bounds = new T.Box3()
    const spans = []
    let end = 0
    for (const run of runs) {
      if (!run) continue
      const start = end
      index.set(run.index, start)
      end += run.index.length
      // Include wind and spectator motion in both levels of culling.
      run.bounds.expandByScalar(padding)
      bounds.union(run.bounds)
      spans.push({ first: start, end, bounds: run.bounds })
    }
    Object.assign(g.attributes, source.attributes)
    g.setIndex(new T.BufferAttribute(index, 1))
    g.boundingBox = bounds
    g.boundingSphere = bounds.getBoundingSphere(new T.Sphere())
    obj.customDepthMaterial = object.customDepthMaterial
    obj.geometry = g
    trimRuns(obj, spans)
    if (!first) object.parent.add(obj)
    first = false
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
  sectors(buf.finish(scene), { size: 1440 })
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
      'varying vec3 run;\n' +
      s.vertexShader.replace(
        '#include <color_vertex>',
        'run=color;vColor=vec3(1.);',
      )
    s.fragmentShader = 'varying vec3 run;\n' + s.fragmentShader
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
    roughnessFactor=clamp(roughnessFactor-.108*build-.071*polish+.82*(lines-.05)+side*.055-.19*tar+.073*launch,.41,.95);`,
    )
    s.fragmentShader = s.fragmentShader.replace(
      '#include <map_fragment>',
      `
 vec4 t = texture2D(map,vMapUv);
 float x=(vMapUv.x*3.68);
 float z=vMapUv.y*3.68;
 float racepath=x-run.x;
 float pressure=run.y;
 float trackM=run.z;
 float striation=texture2D(map,vec2(racepath*.23,z*.014)).g;
 float build=1.-smoothstep(1.6,3.7,abs(racepath)+2.*striation);
 // Wheel paths follow the racing line. Coarse and fine layers use
 // different scales so small stone clusters survive at the driver's feet.
 float side=smoothstep(${(edge - 1.82).toFixed(3)},${edge.toFixed(3)},abs(x));
 float lines=texture2D(map,vec2(x*.81,z*.018)).r;
 float patches=texture2D(map,vMapUv*.113).r;
 float aggregate=texture2D(raceAsphalt,vMapUv*.88).r;
 float rubber=texture2D(raceAsphalt,vec2(racepath*.81,z*.013)).r;
 float longGrain=texture2D(map,vec2(x*.257,z*.027)).g;
 float traffic=clamp(1.11+.92*(rubber-.023)-2.99*(longGrain-.061)-4.46*(striation-.06),.43,1.29);
 float band=(abs(racepath)-.85+.029*sin(.24*z));
 float polish=exp(-band*band*3.4);
 float burn=1.-traffic*(.191*build+.164*polish)*(.84+.73*pressure);
 // Paired launch marks behind the paint, aligned to the rear contact
 // patches. Vary slip duration and exit angle independently per grid row.
 float launch=0.;
 if(trackM>-157. && trackM<5.){
    float slot=(trackM+9.91+(x>0.?${gridSpacing.toFixed(2)}:0.))/(2.*${gridSpacing.toFixed(2)});
    float row=floor(slot+.1);
    float travel=(slot-row)*2.*${gridSpacing.toFixed(2)};
    float seed=fract(5.127*row+sign(x)*.34+.14);
    float pull=travel*(seed-.46)*.042;
    float slip=abs(abs(abs(x)-2.9+pull)-.816);
    float tracks=1.-smoothstep(.11,.246,slip+clamp(lines-.06,-.05,.05));
    float tail=1.-smoothstep(1.04,4.7+6.2*seed,travel);
    float film=clamp(.47+3.*(patches-.056)-8.9*(lines-.055),.065,.87);
    launch=tracks*tail*smoothstep(-.48,.18,travel)*film*step(-8.5,row)*step(row,.5);
 }
 // Fine parallel scoring and broad discolouration from paver runs.
 float runTint=clamp(4.9*(longGrain-.061)+3.54*(patches-.061)+.46,.0,1.);
 float textureBand=.84+.16*clamp((.126-lines)*15.,.22,1.36);
 vec3 surface=vec3(.989,.992,1.)*(t.g*.77+aggregate*1.23);
 float macro=texture2D(map,vMapUv*.042+vec2(.527,.21)).g;
 float contrast=clamp(.164+patches*3.45+lines*2.2+rubber*3.4+striation*1.72+longGrain*3.35+macro*2.95,.5,1.59);
 // Worn construction seams in the asphalt, interrupted by resurfacing.
 float offset=.014*sin(z*.92)+.018*sin(z*.27)+.137*(lines-.06);
 float joint=fract((x+offset)*.239+.54);
 float seamWidth=clamp(fwidth(x)*.239,.0008,.1);
 float seam=1.-smoothstep(.0006,.0036+seamWidth,min(joint,1.-joint));
 float tar=seam*clamp(.85+4.5*(patches-.06)-.43*sin(z*.087),.06,1.)*min(.32,.0012/seamWidth);
 float scar=abs(fract(z*.027+.003*sin(x*2.)+.015*(aggregate-.02))-.52);
 float repair=(1.-smoothstep(.0007,.0025,scar))*(1.-smoothstep(.004,.027,fwidth(scar)));
 float course=fract((x+.14*sin(.04*z))*.239+.54);
 float paving=mix(.932,1.051,smoothstep(.0,.017,course)*(1.-smoothstep(.78,1.,course)));
 float fine=clamp(aggregate*12.-.22,-.13,.28);
 vec3 tint=mix(vec3(1.058,1.008,.966),vec3(.925,.964,1.024),clamp(runTint+side*.22,.0,1.));
 diffuseColor.rgb*=surface*contrast*burn*tint*paving*(1.-.68*launch);
 diffuseColor.rgb*=textureBand*(1.+fine)*(1.-.47*side*side)*(1.-tar-.16*repair);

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
  mark.onBeforeCompile = roadPaint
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
    signs = new Buff(barrierMaterial(banner.clone(), true), false),
    beams = new Buff(barrierMaterial(rails.clone(), false)),
    metal = new Buff(rails),
    fence = new Buff(chain, false)
  grass.mat.onBeforeCompile = grassShoulder
  const zones = [],
    panels = [],
    laps = []
  const panelGroup = (out, i, y1, y2) => {
    const x = i / 3,
      z = (i + 1) / 3
    out.push(x, y1, x, y2, z, y2, z, y1)
  }
  const steps = Math.round(1910 * scale),
    h = length / steps
  const grassStart = new Uint32Array(steps + 1),
    paintStart = new Uint32Array(steps + 1)
  let current = road(0)
  const paved = (s) =>
    Math.abs(bend(s)) > 0.0024 ||
    Math.abs(bend(s + 24)) > 0.006 ||
    Math.abs(bend(s - 25)) > 0.006
  const paving = Array.from({ length: steps }, (_, i) => {
    const d = i * h
    return paved(d) ? (d > length - 231 || d < 213 ? 1 : 3) : 0
  })
  // The vertical step between adjacent blocks tapers to a point at
  // each shoulder. Keep its end triangles separate for hard normals.
  const kerbEnd = (a, b, c) => {
    const v = lines.pos.length / 3
    lines.ix.push(v, v + 1, v + 2)
    colm.set(0x89847c)
    for (const p of [a, b, c]) {
      lines.pos.push(p.x, p.y, p.z)
      lines.col.push(colm.r, colm.g, colm.b)
      zones.push(0, 0, 0)
    }
    lines.uv.push(0, 0, 1, 0, 1, 1)
  }
  const surfaceZone = (tag, stress) => {
    for (const along of [0, 0, 1, 1]) zones.push(tag, along, stress)
  }
  const barrierOffset = (s, side) => {
    if (side > 0) {
      if (s < 147 || s > length - 133) return 9.1
      if (s < 213 || s > length - 229) return 21
    }
    return 12.35
  }
  const stress = (m) => clamp(Math.abs(bend(m, 16)) * 89, 0, 1)
  let here = stress(0)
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
    const strip = (
      target,
      x1,
      x2,
      y1,
      y2,
      c,
      zone = 0,
      load = 0,
      y3 = y2,
      y4 = y1,
    ) => {
      if (target === lines) surfaceZone(zone, load)
      if (target === beams) panelGroup(laps, i, y1, y2)
      target.quad(a(x1, y1), a(x2, y2), b(x2, y3), b(x1, y4), c, [
        x1 / 3.68,
        (i * 810 * scale) / steps,
        x2 / 3.68,
        ((i + 1) * 810 * scale) / steps,
      ])
    }
    strip(tarmac, -edge - 0.4, edge + 0.4, 0, 0, white)
    const path = lineAt(s),
      pathEnd = lineAt(s + h)
    // Recover physical metres at the start/finish seam independently
    // of the texture tiling. Carry lateral load across adjacent patches.
    const there = stress(s + h)
    const distance = s > length / 2 ? s - length : s
    for (let j = 0; j < 4; j++) {
      const n = tarmac.col.length - 12 + j * 3
      tarmac.col[n] = j >= 2 ? pathEnd : path
      tarmac.col[n + 1] = j >= 2 ? there : here
      tarmac.col[n + 2] = j >= 2 ? distance + h : distance
    }
    for (let l of [-1, 1]) {
      let w = (x) => l * (x >= 7.2 && x <= 8.61 ? x + edge - 7.2 : x)
      const hasKerb = (index) =>
        paving[(index + steps) % steps] & (l === 1 ? 2 : 1)
      const kerb = hasKerb(i),
        load = clamp(0.27 + Math.abs(k) * 48 + 0.18 * l * path, 0, 1)
      strip(lines, w(7.2), w(7.39), 0.004, 0.004, white, 1, load)
      if (kerb) {
        const c = i % 2 ? 0xf7f5f1 : 0xcc1719
        // Cast ramps slope in both directions, with the ribs returning
        // to road level at the ends of a run. Close the leading face.
        const root = 0.003,
          toe = 0.016,
          crest = 0.049,
          lip = 0.067
        const start = hasKerb(i - 1) ? 1 : 0,
          end = hasKerb(i + 1) ? 1 : 0
        strip(lines, w(7.39), w(7.58), 0.003, 0.003, 0x474849, 1, load)
        strip(
          lines,
          w(7.58),
          w(7.73),
          root,
          toe * start,
          c,
          2,
          load,
          toe * end,
          root,
        )
        strip(
          lines,
          w(7.73),
          w(8.385),
          toe * start,
          crest * start,
          c,
          2,
          load,
          lip * end,
          toe * end,
        )
        strip(
          lines,
          w(8.385),
          w(8.45),
          crest * start,
          (crest - 0.009) * start,
          c,
          2,
          load,
          (lip - 0.009) * end,
          lip * end,
        )
        strip(
          lines,
          w(8.45),
          w(8.61),
          (crest - 0.009) * start,
          0,
          c,
          2,
          load,
          0,
          (lip - 0.009) * end,
        )
        if (start) {
          const from = w(7.73),
            top = w(8.385),
            lipX = w(8.45)
          kerbEnd(a(from, toe), a(top, crest), a(top, lip))
          lines.quad(
            a(top, crest),
            a(lipX, crest - 0.009),
            a(lipX, lip - 0.009),
            a(top, lip),
            0x89847c,
          )
          surfaceZone(0, 0)
          kerbEnd(a(lipX, crest - 0.009), a(w(8.61), 0), a(lipX, lip - 0.009))
        }
      } else strip(lines, w(7.39), w(8.61), 0.002, 0, 0x686b72, 1, load)
      const wall = barrierOffset(s, l)
      const pit = wall === 9.1
      const gate = wall === 21
      strip(
        pit || gate || kerb ? lines : grass,
        w(8.61),
        w(pit || gate ? 22 : 12.6),
        0,
        // Match the flat service slab, jack positions and painted pit line.
        pit || gate ? 0 : -0.025,
        pit || gate ? 0x62666e : kerb ? 0x22746a : 0xffffff,
        3,
        pit || gate ? -1 : load,
      )
      if (kerb && !pit && !gate)
        for (let j = 0; j < 2; j++)
          strip(
            lines,
            l * (edge + 1.84 + j * 0.36),
            l * (edge + 2.04 + j * 0.36),
            0.006,
            0.006,
            0xf0ede5,
            3,
            -1,
          )
      // Switch between Armco and signs only on complete three-panel
      // bays. Restart the atlas at the timing line after the final bay.
      const bay = i - (i % 3)
      const acrossGate =
        barrierOffset(bay * h, l) !== barrierOffset((bay + 2) * h, l)
      const board =
        !acrossGate &&
        bay + 3 <= steps &&
        (bay * h < 185 ||
          bay * h > length - 198 ||
          Math.floor((bay * h) / 115) % 3 === 1)
      strip(walls, w(wall), w(wall), -4.15, 1.06, 0x929499)
      strip(walls, w(wall), w(wall + 0.36), 1.06, 1.06, cream)
      if (!board) {
        for (let j = 0; j < 3; j++) {
          const foot = 0.05 + j * 0.31
          const flange = w(wall - 0.046),
            nose = w(wall - 0.125)
          strip(beams, flange, nose, foot, foot + 0.099, 0x76797c)
          strip(beams, nose, nose, foot + 0.099, foot + 0.189, 0x969b9e)
          strip(beams, nose, flange, foot + 0.189, foot + 0.31, 0xa4a7a8)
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
        panels.push(i / 3, 0, (i + 1) / 3, 0, (i + 1) / 3, 1, i / 3, 1)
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
          [0, 0, 1, 1.87],
        )
        // Join the return of the debris screen to the upper cable.
        fence.quad(
          a(x, 3.57),
          b(x, 3.57),
          b(w(12.04), 4.16),
          a(w(12.04), 4.16),
          white,
          [0, 1.87, 1, 2.43],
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
    grassStart[i + 1] = grass.ix.length
    paintStart[i + 1] = lines.ix.length
    current = next
    here = there
  }
  for (let s = -132; s < 147; s += 6) {
    for (let y of [1.51, 1.92])
      pole(metal, at(s, 9.32, y), at(s + 6, 9.32, y), 0.025, 0xa5a8a9)
    pole(metal, at(s, 9.32, 1.06), at(s, 9.32, 1.94), 0.039, 0x767679)
  }
  // Start boxes, paint and finish line
  function rect(s, x, w, d, c, y = 0.002) {
    lines.quad(
      at(s, x - w / 2, y),
      at(s, x + w / 2, y),
      at(s + d, x + w / 2, y),
      at(s + d, x - w / 2, y),
      c,
      [(x - w / 2) / 3.68, s / 3.68, (x + w / 2) / 3.68, (s + d) / 3.68],
    )
    surfaceZone(0, 1)
  }
  for (let s = -131; s < 147; s += 3) {
    rect(s, 12, 0.13, 3, white, 0.002)
    rect(s, 14.96, 0.13, 3, white, 0.002)
    rect(s, 15.21, 0.38, 3, 0x217f91, 0.002)
    rect(s, 15.56, 0.095, 3, white, 0.002)
  }
  for (let side of [1])
    for (let i = 0; i < 60; i++) {
      let s = side === 1 ? 147 + i : -133 - i
      const x = (i) => 15.6 - (8.1 * i) / 60
      lines.quad(
        at(s, x(i), 0.003),
        at(s, x(i) + 0.16, 0.003),
        at(s + side, x(i + 1) + 0.16, 0.003),
        at(s + side, x(i + 1), 0.003),
        white,
        [x(i) / 3.68, s / 3.68, (x(i) + 0.16) / 3.68, (s + side) / 3.68],
      )
      surfaceZone(0, 1)
    }
  for (let j = 0; j < 18; j++) {
    let x = j % 2 ? 2.9 : -2.9,
      s = -5.36 - gridSpacing * j
    rect(s, x, 2.96, 0.133, white)
    for (let l of [-1, 1]) rect(s - 1.85, x + l * 1.435, 0.111, 1.85, white)
    rect(s - 1.23, x, 1.3, 0.11, 0xf3bf0d)
  }
  const square = edge / 18
  for (let j = 0; j < 36; j++)
    for (let i = 0; i < 3; i++)
      rect(
        i * square,
        (j + 0.5) * square - edge,
        square,
        square,
        (i + j) % 2 ? white : 0x161516,
      )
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
  const patch = scrubTexture()
  rubberStrips.mat.onBeforeCompile = (shader) => {
    shader.uniforms.stroke = { value: patch }
    shader.vertexShader =
      'varying vec2 strokeUV;\n' +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        '#include <uv_vertex>\nstrokeUV=uv;',
      )
    shader.fragmentShader =
      'uniform sampler2D stroke;varying vec2 strokeUV;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\n diffuseColor.a*=texture2D(stroke,strokeUV).r;',
      )
  }
  rubberStrips.mat.opacity = 0.395
  // Braking streaks
  for (let s0 of [218, 552, 763, 1328, 1731, 1914, 2336, 2490, 2660])
    for (let k = 0; k < 17; k++) {
      let z = station(s0) + rnd() * 43,
        x = (rnd() - 0.5) * 6,
        off = (rnd() - 0.5) * 2,
        w = 0.21 + rnd() * 0.183
      for (let i = 0; i < 9; i++) {
        const skid = (j) =>
          x +
          (off * j) / 9 +
          0.152 * Math.sin(0.5 * j + k) +
          0.16 * lineAt(z + j * 4)
        let a = skid(i),
          b = skid(i + 1),
          t = z + i * 4
        rubberStrips.quad(
          at(t, a, 0.008),
          at(t, a + w, 0.008),
          at(t + 4, b + w, 0.008),
          at(t + 4, b, 0.008),
          C(0x343843).multiplyScalar(0.77 + (0.27 * Math.abs(i - 4)) / 4),
          [0, i / 9, 1, (i + 1) / 9],
        )
      }
    }
  rubberStrips.finish(scene)
  const flecks = new Buff(
    new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
    false,
  )
  // Broken tyre fragments. Scatter in clusters just outside the rubbered
  // line, leaving plenty of clean tarmac. Dimensions here are metres.
  const chipSeed = (i) =>
    Math.sin(i * 241.67 + Math.cos(i * 36.198) * 12.67) * 0.5 + 0.5
  for (let j = 0; j < 16200; j++) {
    const s = (133.4683 * j) % length,
      k = bend(s)
    if (Math.abs(k) < 0.0043) continue
    const side = Math.sign(k),
      seed = chipSeed(j)
    const x = (edge - 0.21 - 2.45 * seed ** 1.9) * side
    const frame = road(s, x, 0.0035)
    const size = 0.005 + 0.011 * chipSeed(j + 33),
      heading = chipSeed(j + 12) * TAU,
      cos = Math.cos(heading) * size,
      sin = Math.sin(heading) * size
    const v = (a, b, c) =>
      frame.p
        .clone()
        .addScaledVector(frame.r, a * cos - b * sin)
        .addScaledVector(frame.f, a * sin + b * cos)
        .addScaledVector(frame.u, c * size)
    const a = v(-0.73, -0.68, 0),
      b = v(1, -0.36, 0),
      c = v(0.67, 0.62, 0),
      d = v(-1.17, 0.41, 0)
    const u = v(-0.53, -0.18, 0.44),
      t = v(0.42, 0.05, 0.61)
    const face = chipSeed(j - 3) > 0.3 ? 0x232329 : 0x333234
    const start = flecks.pos.length / 3
    flecks.pos.push(
      ...a.toArray(),
      ...b.toArray(),
      ...c.toArray(),
      ...d.toArray(),
      ...u.toArray(),
      ...t.toArray(),
    )
    colm.set(face)
    for (let v = 0; v < 6; v++) {
      flecks.uv.push(0, 0)
      const amount = v < 4 ? 0.37 : 1
      flecks.col.push(colm.r * amount, colm.g * amount, colm.b * amount)
    }
    for (const id of [0, 1, 5, 0, 5, 4, 1, 2, 5, 2, 3, 4, 2, 4, 5, 3, 0, 4])
      flecks.ix.push(start + id)
  }
  const fragments = flecks.finish(scene)
  if (fragments) {
    fragments.name = 'Tyre marbles'
    sectors(fragments)
  }
  const runoff = grass.finish(scene),
    asphalt = tarmac.finish(scene)
  runoff.receiveShadow = asphalt.receiveShadow = true
  runoff.name = 'Runoff'
  asphalt.name = 'Circuit surface'
  const paintMesh = lines.finish(scene)
  const roadY = contactSurface(
    h,
    asphalt.geometry,
    runoff.geometry,
    paintMesh.geometry,
    grassStart,
    paintStart,
  )
  paintMesh.receiveShadow = true
  paintMesh.name = 'Kerbs and markings'
  paintMesh.geometry.setAttribute(
    'finishZone',
    new T.Float32BufferAttribute(zones, 3),
  )
  sectors(paintMesh)
  const panelMesh = (buffer, data, label) => {
    const obj = buffer.finish(scene)
    obj.receiveShadow = true
    obj.name = label
    obj.geometry.setAttribute('panelUV', new T.Float32BufferAttribute(data, 2))
    sectors(obj)
  }
  panelMesh(signs, panels, 'Barrier panels')
  panelMesh(beams, laps, 'Armco barriers')
  fence.finish(scene)
  // The stadium and scenery use the same opaque materials. Finish the
  // structural buffers once, after all three builders have contributed.
  return { solid, banner, rails, roadY, walls, metal }
}
function stadium(scene, { walls: mass, banner, metal: bars }, tex, footprints) {
  const ads = new Buff(banner, false)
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
          // Close the end rake with a continuous guardrail and struts.
          for (const rail of [0.58, 1.08])
            pole(
              bars,
              a(z, 1.34 + rail, -0.72),
              a(z, top - 0.1 + rail, depth),
              0.044,
              cream,
            )
          for (let k = 1; k < rows; k += 2) {
            const y = lerp(1.34, top - 0.1, k / rows),
              w = lerp(-0.72, depth, k / rows)
            pole(bars, a(z, y - 0.38, w), a(z, y + 1.08, w), 0.037, cream, 4)
          }
          // The underside and outside fascia meet along the two truss
          // chords, including the triangular return at the eaves.
          mass.quad(
            q(0, 0),
            q(8, 0),
            q(8, 1),
            q(0, 1),
            0x647282,
            undefined,
            0.68,
          )
          mass.quad(
            q(0, 0),
            q(8, 0),
            a(z, top + 3.48, depth + 0.9),
            a(z, top + 2.19, -2.8),
            0xc6cbd1,
          )
          pole(
            bars,
            a(z, top + 2.19, -2.8),
            a(z, top + 3.48, depth + 0.9),
            0.06,
            cream,
            5,
          )
        }
      }
      surface(top + 2.19, -2.8, top + 3.48, depth + 0.9, 0xa9b4be)
      surface(top + 1.76, -2.8, top + 2.3, -2.8, j % 4 ? 0xc5ccd4 : red)
      // Drip edge, rear gutter and the longitudinal beam across the
      // back row keep the canopy closed from trackside cameras.
      surface(top + 1.74, -2.806, top + 1.82, -2.806, 0x333d49)
      surface(top + 1.74, -2.806, top + 1.74, -2.52, 0x414855)
      surface(top + 3.48, depth + 0.9, top + 3.26, depth + 0.9, 0x8796a2)
      surface(top + 3.26, depth + 0.9, top + 3.25, depth + 0.03, 0x454b58)
      surface(top + 2.85, depth + 0.06, top + 3.32, depth + 0.06, 0x4b5261)
      pole(
        bars,
        a(-4.1, top + 1.07, depth),
        a(4.1, top + 1.07, depth),
        0.041,
        cream,
        4,
      )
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

  const bayPanel = new Buff(
    makeMat({ map: pitExterior(), roughness: 0.42, metalness: 0.2 }),
    false,
  )
  const drawers = sheet(512, 1344, 256, 256),
    grille = sheet(768, 1344, 256, 256)
  const flightCases = sheet(512, 1600, 512, 256),
    cladding = sheet(0, 1856, 1024, 192)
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

    const accent = garageColor(i)
    const duty = i % 3
    const service = open && duty === 1
    const panel = (x, y, t, w, h, uv, tint = white, bounce = 0.84) =>
      bayPanel.quad(
        z(x, y - h / 2, t + w / 2),
        z(x, y - h / 2, t - w / 2),
        z(x, y + h / 2, t - w / 2),
        z(x, y + h / 2, t + w / 2),
        tint,
        uv,
        bounce,
      )

    // The fascia flashings abut the next bay. Draw the visible folds
    // only, without five hidden faces on every continuous metal band.
    function trim(x, y, height, tint, l = 8) {
      const h = height * 0.5,
        t = l * 0.5
      bars.quad(
        z(x, y - h, t),
        z(x, y - h, -t),
        z(x, y + h, -t),
        z(x, y + h, t),
        tint,
        undefined,
        0.68,
      )
    }
    // Depth, concrete apron and a continuous lintel behind the sign band.
    part(mass, 7, -1.62, 0, 15, 3.19, 8.01, 0x67707a)
    part(mass, 8.2, 1.97, 0, 4.5, 4.1, 8, 0x30343f)

    part(mass, 1.67, 3.66, 0, 8.8, 0.63, 8, 0x434852)
    part(bars, -2.705, 3.41, 0, 0.282, 0.86, 8, 0x1e2530)
    // Recessed LED number band, keyed to the team on the opposite pit wall.
    panel(
      -2.89,
      3.36,
      0,
      6.39,
      0.73,
      sheet((i % 2) * 512, (i >> 1) * 64, 512, 64),
    )
    part(bars, -2.84, 2.99, 0, 0.156, 0.062, 7.96, accent)
    part(bars, -0.085, 3.12, 0, 0.17, 0.52, 7.65, 0x242c38)
    trim(-0.19, 2.93, 0.1, accent, 7.65)
    for (const d of [-1, 1]) {
      part(mass, 2.96, 1.75, 3.89 * d, 6.17, 3.61, 0.22, 0x525962)
      part(bars, -0.23, 1.44, 3.78 * d, 0.52, 2.96, 0.18, 0x303745)
      // Keep all structural feet behind the working area of the crew.
      const t = 3.835 * d
      part(bars, -1.34, 1.79, t, 0.32, 3.72, 0.327, 0x53606b)
      part(bars, -1.36, 0.22, t, 0.445, 0.49, 0.326, 0x1d222a)
      part(bars, -1.35, 0.52, t, 0.394, 0.105, 0.322, open ? accent : 0xecad32)
      part(bars, -1.34, 2.46, t, 0.35, 0.14, 0.346, 0xd2d2cb)
      bars.quad(
        z(-1.513, 0.66, t + 0.079),
        z(-1.513, 0.66, t - 0.079),
        z(-1.513, 2.36, t - 0.079),
        z(-1.513, 2.36, t + 0.079),
        ink,
      )
    }
    // Reveal from the pit apron into the garage. The darkened outer
    // threshold also grounds the front pillars outside shadow coverage.
    mass.quad(
      z(0, 0.018, 4),
      z(0, 0.018, -4),
      z(-2.13, 0.044, -4),
      z(-2.13, 0.044, 4),
      0x525664,
      undefined,
      0.12,
    )
    // Bevel the outside edge down onto the service slab.
    mass.quad(
      z(-2.13, 0.044, 4),
      z(-2.13, 0.044, -4),
      z(-2.29, 0, -4),
      z(-2.29, 0, 4),
      0x525664,
    )
    if (!open) {
      part(bars, 0.02, 1.54, 0, 0.16, 3.11, 7.53, 0x3f454c)
      panel(
        -0.079,
        1.402,
        0,
        7.41,
        2.85,
        sheet(0, 1344, 512, 256),
        [0xc0c6cf, 0xa6acb1, 0xc8c5c1][duty],
      )
      for (const t of [-3.48, 3.48])
        part(bars, -0.108, 1.44, t, 0.078, 2.86, 0.054, grey)
    } else {
      bayPanel.quad(
        z(-0.04, 0.023, 3.78),
        z(-0.04, 0.023, -3.78),
        z(5, 0.023, -3.78),
        z(5, 0.023, 3.78),
        white,
        sheet(0, 1600, 512, 256),
      )
      part(bars, -0.052, 0.012, 0, 0.055, 0.03, 7.6, grey)
      part(mass, 5.48, 1.53, 0, 1.19, 3.14, 7.43, 0x111722)
      trim(4.836, 2.58, 0.12, accent, 7.45)
      for (const d of [-1, 1]) {
        part(bars, 2.13, 1.02, 3.27 * d, 4.41, 2.08, 0.85, 0x3f464d)
        part(bars, 2.13, 1.08, 3.27 * d, 4.58, 0.086, 1.04, 0xa3acb7)
        part(bars, 2.13, 1.89, 2.82 * d, 4.39, 0.094, 0.058, accent)
        panel(-0.087, 0.56, 3.27 * d, 0.81, 0.92, drawers)
        panel(-0.087, 1.6, 3.27 * d, 0.81, 0.89, grille)
        for (let k = 0; k < 4; k++) {
          const a = 0.03 + k * 1.06
          const p = (x, y) => z(x, y, 2.838 * d)
          bayPanel.quad(
            p(a, 0.12),
            p(a + 1.048, 0.12),
            p(a + 1.048, 1),
            p(a, 1),
            white,
            drawers,
          )
        }
        for (const depth of [1.17, 3.78]) {
          part(luminaires, depth, 3.29, d * 1.79, 0.164, 0.087, 3.37, white)
          part(bars, depth, 3.33, d * 1.79, 0.32, 0.042, 3.61, ink)
        }
      }
      // Overhead hose bridge and tubular hangers in each working box.
      if (service) {
        for (const d of [-1, 1]) {
          const t = d * 2.09
          part(bars, 1.01, 2.999, t, 0.062, 0.66, 0.062, grey)
          part(bars, 1.01, 2.68, t, 0.37, 0.21, 0.52, ink)
          pole(bars, z(1, 2.6, t), z(1.57, 0.26, t + 0.36 * d), 0.028, ink)
          pole(
            bars,
            z(1.57, 0.26, t + 0.36 * d),
            z(2.02, 0.06, t + 0.31 * d),
            0.027,
            ink,
          )
          part(luminaires, 0.816, 2.68, t, 0.025, 0.074, 0.43, white)
        }
        part(bars, 1, 2.73, 0, 0.272, 0.18, 4.65, 0x5d6773)
        part(bars, 0.864, 2.74, 0, 0.03, 0.078, 3.59, accent)
        part(luminaires, 1, 2.63, 0, 0.18, 0.04, 3.26, white)
      }
      const monitor = (x, y, t, w, h, j) => {
        const v = ((i + j) % 4) * 0.25
        part(bars, x + 0.059, y, t, 0.1, h + 0.084, w + 0.084, 0x0b1018)
        equipment.quad(
          z(x, y - h / 2, t + w / 2),
          z(x, y - h / 2, t - w / 2),
          z(x, y + h / 2, t - w / 2),
          z(x, y + h / 2, t + w / 2),
          white,
          [0, v + 0.006, 1, v + 0.244],
        )
      }
      for (let j = 0; j < 3; j++) {
        const u = 1.81 * j - 1.81
        if (!duty || (service && j === 1))
          monitor(4.754, 1.73, u, 1.61, 0.81, j)
        else panel(4.789, 1.73, u, 1.67, 1.23, flightCases)
        panel(4.788, 0.537, u, 1.76, 0.91, flightCases)
        part(luminaires, 4.76, 2.38, u, 0.084, 0.045, 1.62, white)
      }
      // Alternate instrumentation benches and mobile cases with the
      // tyre racks. The middle door remains clear for car service.
      const chest = (t, n, height, monitors) => {
        const x = service ? -0.23 : -0.47,
          w = n * 0.89
        part(bars, x, 0.093, t, 1.04, 0.15, w - 0.12, 0x0a111a)
        part(bars, x, height * 0.5 + 0.071, t, 0.91, height - 0.12, w, 0x212837)
        part(bars, x, height + 0.035, t, 0.986, 0.07, w + 0.039, 0x98a2ae)
        part(bars, x - 0.465, height - 0.044, t, 0.065, 0.054, w, accent)
        for (let j = 0; j < n; j++) {
          const u = t + 0.89 * (j - (n - 1) * 0.5)
          panel(
            x - 0.466,
            height * 0.5 + 0.026,
            u,
            0.86,
            height - 0.25,
            drawers,
          )
          if (monitors) {
            part(bars, x + 0.05, height + 0.16, u, 0.09, 0.28, 0.108, ink)
            monitor(x - 0.08, height + 0.446, u, 0.759, 0.436, j)
            part(bars, x - 0.285, height + 0.084, u, 0.18, 0.033, 0.49, ink)
          }
        }
      }
      chest(-2.05, service ? 1 : 2, 0.95, duty !== 2)
      if (!duty) {
        chest(1.53, 3, 1.04, true)
      } else if (service) {
        chest(2.08, 1, 1.31, false)
        part(bars, -0.21, 1.72, 2.08, 0.84, 0.734, 0.86, ink)
        panel(-0.646, 1.713, 2.08, 0.79, 0.676, grille)
      } else {
        for (let j = 0; j < 2; j++) {
          const t = 0.76 + j * 1.51
          part(bars, -0.275, 0.574, t, 0.93, 1.11, 1.458, 0x23303d)
          for (let k = 0; k < 2; k++)
            panel(-0.756, 0.316 + 0.513 * k, t, 1.401, 0.471, flightCases)
          part(bars, -0.275, 1.112, t, 0.94, 0.054, 1.46, accent)
          for (let k = 0; k < 4; k++) {
            const u = t - 0.534 + 0.351 * k
            // The unseen inner faces of the compound stripes are omitted.
            pole(
              bars,
              z(-0.275, 1.477, u - 0.171),
              z(-0.275, 1.477, u + 0.171),
              0.349,
              0x1b1c21,
              16,
            )
            const edge = (a, s) =>
              z(
                -0.275 - 0.352 * Math.cos(a),
                1.477 + 0.352 * Math.sin(a),
                u + 0.019 * s,
              )
            for (let m = -4; m < 6; m++) {
              const a = (m * PI) / 8,
                b = a + PI / 8
              bars.quad(
                edge(a, 1),
                edge(a, -1),
                edge(b, -1),
                edge(b, 1),
                [red, 0xedbb32, white][(i + j) % 3],
                undefined,
                0.8,
              )
            }
          }
          // Side protection plates over the wheel ends.
          for (const d of [-1, 1])
            part(
              bars,
              -0.275,
              1.48,
              t + 0.708 * d,
              0.76,
              0.716,
              0.043,
              0x373f4b,
            )
        }
      }
    }
    for (const y of [4.1, 7.94, 11.4])
      part(mass, 4, y, 0, 13.6, 0.47, 8.01, 0x767e86)
    for (const y of [5.96, 9.71]) {
      part(glass, 4.85, y, 0, 12.43, 3.34, 7.995, white)
      const k = (i + (y > 7 ? 2 : 0)) % 4
      panel(
        -1.387,
        y,
        0,
        8,
        3.38,
        sheet((k % 2) * 512, 832 + (k >> 1) * 256, 512, 256),
      )
      for (const t of [-4, -2, 0, 2])
        part(bars, -1.464, y, t, 0.14, 3.6, 0.079, 0x313842)
      part(bars, -1.463, y + 0.934, 0, 0.166, 0.068, 8, 0x343a43)
      part(bars, -2.66, y - 1.26, 0, 0.18, 0.63, 8, 0x3c4754)
      part(bars, -2.52, y + 1.644, 0, 0.499, 0.235, 8, 0x343d48)
      trim(-2.782, y + 1.538, 0.04, 0xd6d7cf, 6.7)
      // Deep aluminium solar fins at the divisions between hospitality suites.
      if (!duty)
        for (const t of [-3.9, -3.58, -3.26])
          part(bars, -1.74, y, t, 0.681, 3.39, 0.076, 0x90999e)
    }
    const n = Math.floor(i / 3) % 8
    if (duty === 1)
      ads.quad(
        z(-2.875, 3.744, 4),
        z(-2.875, 3.744, -4),
        z(-2.875, 4.913, -4),
        z(-2.875, 4.913, 4),
        white,
        [0, 1 - (n + 0.98) / 8, 1, 1 - (n + 0.02) / 8],
      )
    else panel(-2.875, 4.329, 0, 8, 1.17, cladding)
    panel(-2.82, 8.205, 0, 8, 1.042, cladding, 0xcecbc8)
    for (const y of [3.742, 4.93, 7.717, 8.742, 11.322])
      trim(-2.913, y, 0.079, 0xb4bec1)
    // Continuous folded canopy. Adjacent slopes share their ridge height.
    const ridge = (k) => 14.23 + 0.47 * Math.cos((k * Math.PI) / 3)
    const high = ridge(i === 25 ? i + 1 : i),
      mid = (ridge(i) + ridge(i + 1)) * 0.5
    pole(bars, z(-2.13, 11.54), z(-2.13, 12.23), 0.081, white)
    pole(bars, z(5, 11.48), z(5, mid), 0.089, white)
    pole(bars, z(5, mid), z(9.6, 11.48), 0.076, white)
    for (const [x, y] of [
      [-2.96, 11.96],
      [10.3, 11.59],
    ]) {
      mass.quad(
        z(x, y, -4),
        z(x, y, 4),
        z(5, ridge(i + 1), 4),
        z(5, ridge(i), -4),
        x < 0 ? 0xb6babd : 0x78848d,
      )
      pole(
        bars,
        z(x, y + 0.025, -4),
        z(5, ridge(i) + 0.025, -4),
        0.058,
        0x4e5a64,
      )
    }
    part(bars, -2.96, 11.94, 0, 0.068, 0.22, 8, 0x97a6b1)
    // Wrap the front elevation around both ends. These are also in
    // direct view when the broadcast camera follows a pit entry.
    if (i === 0 || i === 25) {
      const d = i === 0 ? -1 : 1
      const fascia = (buf, x, y, offset, w, h, l, c) =>
        part(buf, x, y, d * (4 + offset), w, h, l, c)
      const v = (x, y, t) => z(x, y, (4 + t) * d)
      fascia(mass, 5.18, -0.46, 0.98, 11.6, 0.9, 2.12, 0x747b80)
      fascia(mass, 5.18, -0.09, 0.96, 11.63, 0.14, 2.23, 0x959a9e)
      fascia(mass, 5.14, 1.92, 0.033, 10.75, 3.91, 0.059, 0x3b434d)
      // Vertical zinc rainscreen panels, with dark reveals and a sill.
      for (let j = 0; j < 12; j++)
        fascia(
          bars,
          0.235 + j * 0.891,
          1.96,
          0.075,
          0.859,
          3.78,
          0.052,
          j % 3 ? 0x878e93 : 0x969ca2,
        )
      fascia(mass, 5.14, 0.143, 0.134, 10.75, 0.285, 0.085, 0x212c34)
      // Double service doors, glazed vision panels and push bars.
      fascia(bars, 1.92, 1.28, 0.153, 2.39, 2.62, 0.178, 0x151924)
      for (const k of [-1, 1]) {
        const x = 1.92 + k * 0.545
        fascia(mass, x, 1.24, 0.246, 1.063, 2.425, 0.069, 0x39434b)
        fascia(bars, x, 1.747, 0.294, 0.788, 0.947, 0.054, 0x13171e)
        fascia(glass, x, 1.747, 0.326, 0.718, 0.875, 0.022, 0xbeddec)
        fascia(bars, x, 0.196, 0.294, 0.996, 0.303, 0.028, 0x838b8f)
        fascia(bars, x, 1.094, 0.329, 0.795, 0.047, 0.109, 0xc0c2c9)
        fascia(bars, x - k * 0.358, 1.155, 0.331, 0.048, 0.342, 0.09, 0xd5d6d9)
      }
      fascia(bars, 1.93, 2.78, 0.66, 3.26, 0.137, 1.53, 0x272b32)
      fascia(luminaires, 1.92, 2.698, 0.88, 1.37, 0.045, 0.089, white)
      fascia(mass, 1.93, 2.78, 1.431, 3.26, 0.106, 0.033, red)
      // Service grille and two fire cabinets sit clear of the doors.
      fascia(mass, 7.84, 1.76, 0.16, 4.07, 2.58, 0.108, ink)
      for (let j = 0; j < 17; j++)
        fascia(
          bars,
          7.84,
          0.579 + j * 0.147,
          0.237,
          3.923,
          0.055,
          0.122,
          0x717980,
        )
      for (let x of [5.866, 7.84, 9.814])
        fascia(bars, x, 1.76, 0.27, 0.071, 2.58, 0.149, 0x434d58)
      for (let x of [4.32, 4.975]) {
        fascia(mass, x, 1.22, 0.24, 0.59, 0.94, 0.28, 0xc62029)
        fascia(bars, x, 1.24, 0.39, 0.392, 0.66, 0.038, 0x361f28)
        fascia(mass, x, 1.528, 0.417, 0.247, 0.048, 0.026, white)
      }
      for (let x of [-0.052, 3.815, 5.52, 10.337]) {
        const at = (y) => v(x, y, 1.76)
        for (const [a, b, col] of [
          [-0.07, 0.54, ink],
          [0.54, 0.74, 0xfab634],
          [0.74, 0.9, ink],
          [0.9, 0.995, 0xfab634],
        ])
          pole(bars, at(a), at(b), 0.097, col, 10)
        fascia(mass, x, 0.995, 1.76, 0.177, 0.032, 0.177, ink)
        fascia(bars, x, 0.033, 1.76, 0.316, 0.088, 0.316, 0x535962)
      }
      fascia(mass, 4, 4.235, 0.061, 13.61, 1.19, 0.109, ink)
      for (const x of [0.61, 7.39]) {
        const p = (a, h) => v(x - a * d, h, 0.127)
        ads.quad(
          p(-3.39, 3.68),
          p(3.39, 3.68),
          p(3.39, 4.79),
          p(-3.39, 4.79),
          white,
          [0, 1 - (n + 0.98) / 8, 1, 1 - (n + 0.02) / 8],
        )
      }
      for (const y of [5.96, 9.71]) {
        for (let j = 0; j < 9; j++)
          fascia(
            bars,
            -1.35 + j * 1.55,
            y,
            0.054,
            0.092,
            3.403,
            0.115,
            0x858e96,
          )
        fascia(bars, 4.846, y + 0.93, 0.084, 12.49, 0.074, 0.083, 0x566170)
        fascia(
          bars,
          4.846,
          y - (y < 7 ? 1.063 : 1.57),
          0.116,
          12.49,
          0.136,
          0.213,
          0x3e4856,
        )
        for (let k = 0; k <= 3; k++)
          fascia(
            bars,
            -2.62 + k * 0.422,
            y - 1.188,
            0.008,
            0.06,
            0.974,
            0.075,
            grey,
          )
        fascia(bars, -1.987, y - 0.708, 0.008, 1.342, 0.064, 0.072, grey)
      }
      // Triangular truss under the sloped canopy, raised perimeter flashing.
      for (const [x, y] of [
        [-2.96, 11.96],
        [10.3, 11.59],
      ]) {
        const top = (t) => v(lerp(x, 5, t), lerp(y, high, t), 0.017)
        pole(bars, top(0), top(1), 0.093, cream, 6)
        for (let j = 1; j < 7; j++) {
          const base = v(lerp(x, 5, j / 7), 11.59, 0.017)
          pole(bars, base, top(j / 7), 0.045, grey, 5)
          pole(bars, base, top((j + 1) / 7), 0.039, grey, 5)
        }
      }
    }
  }

  // Balcony railings and upper gallery.
  for (let i = 0; i < 26; i++) {
    const { p, r, f } = road(-93 + i * 8, 22)
    const a = (x, y, t = 0) =>
      p
        .clone()
        .addScaledVector(r, x)
        .addScaledVector(up, y)
        .addScaledVector(f, t)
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
    for (const j of [-4, 0])
      cube(bars, a(-2.81, 11.757, j), 0.112, 0.394, 0.104, 0x667480, r, f)
  }
  equipment.finish(scene).receiveShadow = true
  bayPanel.finish(scene).receiveShadow = true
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
  const lenses = paint(256, 256, (c) => {
    c.clearRect(0, 0, 256, 256)
    const g = c.createRadialGradient(118, 114, 17, 128, 128, 126)
    g.addColorStop(0, '#ffb8aa')
    g.addColorStop(0.74, '#e77365')
    g.addColorStop(1, '#84312c')
    c.fillStyle = g
    c.beginPath()
    c.arc(128, 128, 124, 0, TAU)
    c.fill()
    for (let j = 0; j < 19; j++)
      for (let i = 0; i < 18; i++) {
        const x = 9 + 14 * i + (j % 2 ? 7 : 0),
          y = 11 + j * 13
        if (Math.hypot(x - 128, y - 128) > 117) continue
        c.fillStyle = '#763b3a'
        c.beginPath()
        c.arc(x, y, 6.7, 0, TAU)
        c.fill()
        c.fillStyle = 'white'
        c.beginPath()
        c.arc(x, y, 4.9, 0, TAU)
        c.fill()
      }
  })
  let lights = []
  const ledMat = new T.MeshBasicMaterial({
    color: new T.Color(1.47, 1.42, 1.31),
    map: paint(128, 128, (c) => {
      c.fillStyle = '#28333e'
      c.fillRect(0, 0, 128, 128)
      c.fillStyle = '#718197'
      c.fillRect(4, 4, 120, 120)
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 6; j++) {
          const x = 20 + 22 * i,
            y = 19 + 18 * j
          const light = c.createRadialGradient(x, y, 2, x, y, 12)
          light.addColorStop(0, '#fffef1')
          light.addColorStop(0.55, '#fff7d7')
          light.addColorStop(1, '#a7acac')
          c.fillStyle = light
          c.fillRect(x - 10, y - 8.5, 20, 17)
        }
    }),
  })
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
    // Cantilever light hoods, longitudinal conduits and inspection walk.
    for (const side of [-1, 1]) {
      const z = side * 0.75
      for (const h of [5.8, 5.92])
        pole(bars, a(-12, h, z), a(12, h, z), 0.036, 0x6a7177, 6)
      for (let x = -12; x <= 12; x += 1.5) {
        pole(bars, a(x, 5.8, z), a(x, 5.99, z), 0.039, 0x555b60, 5)
      }
    }
    if (s === 4) {
      const disk = (center, radius, angle, depth) =>
        center
          .clone()
          .addScaledVector(r, radius * Math.cos(angle))
          .addScaledVector(up, radius * Math.sin(angle))
          .addScaledVector(f, depth)
      for (let j = -2; j <= 2; j++) {
        const x = 0.68 * j
        cube(mass, a(x, 5.14, -0.92), 0.605, 1.72, 0.54, 0x101014, r, f)
        cube(bars, a(x, 5.98, -0.89), 0.16, 0.19, 0.47, 0x444751, r, f)
        const mat = new T.MeshBasicMaterial({
          color: 0x3c1419,
          map: lenses,
          alphaTest: 0.32,
          side: T.DoubleSide,
        })
        const row = new Buff(mat, false)
        lights.push(mat)
        for (let i = 0; i < 4; i++) {
          const y = 5.756 - 0.402 * i
          const core = a(x, y, -1.195)
          const edge = (dx, dy) => a(x + dx, y + dy, -1.204)
          row.quad(
            edge(-0.169, -0.169),
            edge(0.169, -0.169),
            edge(0.169, 0.169),
            edge(-0.169, 0.169),
          )
          for (let k = 0; k < 20; k++) {
            const q = (k * TAU) / 20,
              w = q + TAU / 20
            bars.quad(
              disk(core, 0.186, q, 0),
              disk(core, 0.186, w, 0),
              disk(core, 0.162, w, -0.021),
              disk(core, 0.162, q, -0.021),
              0x303036,
            )
            if (k < 10) {
              const hood = (angle) =>
                -0.034 - 0.127 * Math.max(0, Math.sin(angle))
              bars.quad(
                disk(core, 0.186, q, 0),
                disk(core, 0.186, w, 0),
                disk(core, 0.186, w, hood(w)),
                disk(core, 0.186, q, hood(q)),
                0x18191b,
              )
            }
          }
        }
        row.finish(scene).name = 'Start signal ' + (j + 3)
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
    // Bank of ten lamps on a cross-braced yoke. Angle the reflectors
    // down and in towards the road, with a sealed back and top visor.
    const inward = Math.sign(x)
    const face = f
      .clone()
      .negate()
      .addScaledVector(r, -0.46 * inward)
      .normalize()
    const rail = r
      .clone()
      .addScaledVector(f, -0.46 * inward)
      .normalize()
    const rise = up.clone().addScaledVector(face, 0.32).normalize()
    const normal = face.clone().addScaledVector(up, -0.32).normalize()
    const lamp = (dx, dy, dz) =>
      b
        .clone()
        .addScaledVector(rail, dx)
        .addScaledVector(rise, dy)
        .addScaledVector(normal, dz)
    cube(bars, b, 3.87, 1.8, 0.32, 0x343d47, rail, normal, rise)
    cube(
      bars,
      lamp(0, 0.928, 0.084),
      3.94,
      0.064,
      0.6,
      0x434e59,
      rail,
      normal,
      rise,
    )
    for (const k of [-1, 1]) {
      const foot = b.clone().addScaledVector(up, -1.75)
      pole(bars, foot, lamp(k * 1.33, -0.89, 0), 0.062, 0x77848c, 5)
      cube(
        bars,
        lamp(0, k * 0.527, -0.248),
        3.44,
        0.098,
        0.188,
        0x4a5162,
        rail,
        normal,
        rise,
      )
      for (let i = -2; i <= 2; i++) {
        const h = i * 0.759,
          v = k * 0.434
        leds.quad(
          lamp(h - 0.357, v - 0.403, 0.164),
          lamp(h + 0.357, v - 0.403, 0.164),
          lamp(h + 0.357, v + 0.403, 0.164),
          lamp(h - 0.357, v + 0.403, 0.164),
        )
      }
    }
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
  // Support the boards from outside the safety fence. Keep every face
  // above the return cable and the bottom of the assembly above 4.3 m.
  // Distances are measured from the same braking references on each lap.
  for (let t of [619, 850, 1432, 1795, 1999, 2326, 2560, 2711]) {
    t = station(t)
    const side = bend(t) < 0 ? -1 : 1
    for (let i = 0; i < 3; i++) {
      const s = t - (i + 1) * 50
      const { p, r, f } = road(s)
      const a = (x, y, d = 0) =>
        p
          .clone()
          .addScaledVector(r, side * x)
          .addScaledVector(up, y)
          .addScaledVector(f, d)
      const center = 10.97
      pole(bars, a(12.86, -4), a(12.86, 5.52), 0.078, 0x666a70, 6)
      for (const h of [4.56, 5.13]) {
        cube(bars, a(11.49, h, 0.061), 2.91, 0.089, 0.101, 0x525a65, r, f)
        cube(bars, a(12.86, h, 0), 0.21, 0.155, 0.19, 0x878a8f, r, f)
      }
      pole(
        bars,
        a(12.86, 4.28, 0.075),
        a(11.65, 5.13, 0.075),
        0.053,
        0x686b70,
        5,
      )
      cube(bars, a(center, 4.87), 1.913, 1.067, 0.079, 0x282a30, r, f)
      const face = a(center, 4.87, -0.043)
      const v = (x, y) =>
        face.clone().addScaledVector(r, x).addScaledVector(up, y)
      boards.quad(
        v(-0.92, -0.49),
        v(0.92, -0.49),
        v(0.92, 0.49),
        v(-0.92, 0.49),
        white,
        [0, 1 - (i + 0.992) / 4, 1, 1 - (i + 0.008) / 4],
      )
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
  boards.finish(scene).name = 'Braking boards'
  sectors(spectators, { padding: 0.32 })
  for (let b of [glass, flags, leds]) b.finish(scene)
  return lights
}
function surroundings(
  scene,
  { solid, rails, walls: fill, metal: steel },
  tex,
  footprints,
) {
  const leaves = new Buff(makeMat({ roughness: 0.9 }), false)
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
  // Bark, leaf scars and ragged frond edges use their own noise stream.
  // Keep the circuit's random stream stable for every later scenery site.
  let grainSeed = 18377
  const grain = () =>
    ((grainSeed = Math.imul(grainSeed, 1664525) + 1013904223) >>> 0) /
    4294967296
  // Both bark types share a draw. The left half of the UV range is
  // fissured wood, the other half is the palm's ringed skirt and trunk.
  leaves.shadows = true
  leaves.mat.map = tile(
    paint(256, 512, (c) => {
      c.fillStyle = '#756457'
      c.fillRect(0, 0, 256, 512)
      // Sample the two opaque regions of bark in the existing tree atlas.
      // Mirrored edges prevent a bright line across repeated UVs.
      if (tex.leaves.image) {
        c.save()
        c.globalAlpha = 0.73
        for (let i = 0; i < 4; i++)
          for (let j = 0; j < 4; j++) {
            c.save()
            c.translate((i + (i % 2)) * 32, (j + (j % 2)) * 128)
            c.scale(i % 2 ? -1 : 1, j % 2 ? -1 : 1)
            if (j === 0 || j === 3)
              c.drawImage(tex.leaves.image, 346, 1380, 46, 119, 0, 0, 32, 128)
            else
              c.drawImage(tex.leaves.image, 1141, 1404, 42, 70, 0, 0, 32, 128)
            c.restore()
          }
        c.restore()
      }
      c.fillStyle = '#7d7062'
      c.fillRect(128, 0, 128, 512)
      for (let i = 0; i < 1700; i++) {
        const x = grain() * 256,
          y = grain() * 512,
          k = 2 + grain() ** 2 * (x < 128 ? 96 : 22)
        c.strokeStyle = grain() < 0.55 ? '#231a1145' : '#fff3ca32'
        c.lineWidth = 0.25 + grain() ** 2 * 2.7
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(x + grain() * 3 - 1.5, y + k * 0.38)
        c.lineTo(x + grain() * 5 - 2.5, y + k)
        c.stroke()
      }
      for (let i = 0; i < 24; i++) {
        const y = (i * 512) / 24 + grain() * 5
        for (const j of [-3, 0, 4]) {
          c.strokeStyle =
            j === 0 ? '#38261795' : j === 4 ? '#fff0cc77' : '#38261740'
          c.lineWidth = j === -3 ? 6 : 2
          c.beginPath()
          for (let x = 128; x <= 256; x += 4)
            c.lineTo(
              x,
              y +
                j +
                2.5 * Math.sin(i * 9 + ((x - 128) * TAU) / 128) +
                grain() * 2,
            )
          c.stroke()
        }
      }
    }),
  )
  leaves.mat.bumpMap = leaves.mat.map
  leaves.mat.bumpScale = 0.032
  function trunkRing(p, r, n, a) {
    return Array.from({ length: n }, (_, i) => {
      const t = a + (TAU * i) / n
      return V(p.x + r * Math.cos(t), p.y, p.z + r * Math.sin(t))
    })
  }
  // Overlap adjacent limbs at different heights around each collar
  // so the seam does not run straight across the branch.
  function forkRing(p, r, n, a) {
    const ring = trunkRing(p, r, n, a)
    for (let i = 0; i < n; i++) {
      const t = a + (TAU * i) / n
      ring[i].y += r * (0.31 + 0.72 * Math.sin(t * 2.21))
    }
    return ring
  }
  const bands = []
  // Consecutive bands share the same ring. Carry its normal and bark
  // colour through the bend even where the UVs wrap round the trunk.
  const joints = new WeakMap()
  function bark(a, b, palmBark, tone, v0, v1) {
    const start = leaves.pos.length / 3
    const previous = joints.get(a) ?? -1
    joints.set(b, start)
    bands.push(start, a.length, previous)
    const offset = palmBark ? 0.503 : 0.003
    for (let j = 0; j < a.length; j++) {
      const k = (j + 1) % a.length
      leaves.quad(
        a[j],
        a[k],
        b[k],
        b[j],
        tone,
        [
          offset + (0.494 * j) / a.length,
          v0,
          offset + (0.494 * (j + 1)) / a.length,
          v1,
        ],
        0.68,
      )
      if (previous >= 0) {
        const to = (start + 4 * j) * 3
        const from = (previous + 4 * j + 2) * 3
        for (let i = 0; i < 6; i++) leaves.col[to + i] = leaves.col[from + i]
      }
    }
    return b
  }

  // A low-frequency, single-channel occlusion bake under each crown.
  // UVs on the ground run from west to east and north to south. Using
  // the ground's own AO slot lets shade follow slopes without decals.
  const ground = scene.children.find((o) => o.material?.map === tex.grass)
  const res = 1280
  const ao = new Uint8Array(res * res).fill(255)
  const shade = new T.DataTexture(ao, res, res, T.RedFormat)
  shade.magFilter = shade.minFilter = T.LinearFilter
  shade.needsUpdate = true
  if (ground) {
    ground.material.aoMap = shade
    // Ease the moving shadow's edge into the baked tree shadows. Without
    // this, a rectangular cut in the grass follows a low camera.
    ground.material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <shadowmap_pars_fragment>',
        `
        #include <shadowmap_pars_fragment>
        #ifdef USE_SHADOWMAP
          float grassShadow(sampler2D tex,vec2 size,float strength,float bias,float radius,vec4 coord){
            vec2 edge=abs(coord.xy/coord.w-.5);
            float fade=1.-smoothstep(.36,.5,max(edge.x,edge.y));
            return getShadow(tex,size,strength*fade,bias,radius,coord);
          }
          #define getShadow grassShadow
        #endif
        `,
      )
    }
  }
  function underTree(p, r) {
    if (!ground) return
    const g = ground.geometry.attributes.position
    const unit = res / (g.getX(g.count - 1) - g.getX(0))
    const x = (p.x - g.getX(0)) * unit
    const y =
      ((g.getZ(g.count - 1) - p.z) * res) / (g.getZ(g.count - 1) - g.getZ(0))
    const radius = Math.max(1.9, r * unit),
      r2 = radius * radius
    for (
      let j = Math.max(0, Math.floor(y - radius));
      j < Math.min(res, y + radius);
      j++
    )
      for (
        let i = Math.max(0, Math.floor(x - radius));
        i < Math.min(res, x + radius);
        i++
      ) {
        const d = ((x - i - 0.5) ** 2 + (y - j - 0.5) ** 2) / r2
        if (d < 1) ao[i + j * res] *= 1 - 0.94 * (1 - d) ** 2
      }
  }
  // Keep each collar at the terrain surface, including the shore cut and
  // the changing camber away from the track. Use the same triangle split
  // as the landscape mesh, so the root contact follows the actual slope.
  const landscape = ground?.geometry
  function soil(x, z, fallback) {
    if (!landscape) return fallback
    const { widthSegments: n, heightSegments: m } = landscape.parameters
    const g = landscape.attributes.position
    const u = clamp(
      ((x - g.getX(0)) * n) / (g.getX(n) - g.getX(0)),
      0,
      n - 0.0001,
    )
    const v = clamp(
      ((z - g.getZ(0)) * m) / (g.getZ(g.count - 1) - g.getZ(0)),
      0,
      m - 0.0001,
    )
    const i = Math.floor(u),
      j = Math.floor(v),
      k = j * (n + 1) + i
    const a = u - i,
      b = v - j
    const h10 = g.getY(k + 1),
      h01 = g.getY(k + n + 1)
    return a + b <= 1
      ? (1 - a - b) * g.getY(k) + a * h10 + b * h01
      : (a + b - 1) * g.getY(k + n + 2) + (1 - a) * h01 + (1 - b) * h10
  }
  const contact = new Buff(
    new T.MeshBasicMaterial({
      map: paint(64, 64, (c) => {
        const glow = c.createRadialGradient(32, 32, 3, 32, 32, 31)
        glow.addColorStop(0, 'rgba(20,13,9,.83)')
        glow.addColorStop(0.36, 'rgba(43,28,18,.51)')
        glow.addColorStop(0.72, 'rgba(46,29,16,.13)')
        glow.addColorStop(1, 'rgba(46,29,16,0)')
        c.fillStyle = glow
        c.fillRect(0, 0, 64, 64)
        for (let j = 0; j < 110; j++) {
          const t = j * 2.4
          const r = 5 + 16 * (0.5 + 0.5 * Math.cos(j * 2.25))
          c.fillStyle = j % 3 ? '#251c125a' : '#96783e4d'
          c.fillRect(
            32 + Math.sin(t) * r,
            32 + Math.cos(t) * r,
            0.45 + Math.cos(t) * 0.92,
            1.1,
          )
        }
      }),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    false,
  )
  function collar(p, r) {
    const foot = (x, z) => V(x, soil(x, z, p.y) + 0.007, z)
    contact.quad(
      foot(p.x - r, p.z - r),
      foot(p.x - r, p.z + r),
      foot(p.x + r, p.z + r),
      foot(p.x + r, p.z - r),
    )
  }
  tex.leaves.colorSpace = T.SRGBColorSpace
  const treeMat = new T.MeshBasicMaterial({
    map: tex.leaves,
    vertexColors: true,
    side: T.DoubleSide,
    alphaTest: 0.33,
    alphaToCoverage: true,
  })
  // Evaluate gusts directly from the scene clock. Shared vertices have
  // identical position and flex, even across the midrib or a bent card.
  const foliageTime = { value: 0 }
  function sway(shader, palm = false) {
    shader.uniforms.foliageTime = foliageTime
    shader.vertexShader =
      'uniform float foliageTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float t=foliageTime;
      float flex=${palm ? 'uv.x*uv.x' : 'stem.z'};
      float phase=dot(position.xz,vec2(.125,-.075));
      float gust=sin(phase+t*1.48)+.46*sin(t*2.44-phase*.65+position.y*.12);
      float flutter=sin(t*5.2+dot(position,vec3(1.16,.54,.97)));
      transformed+=flex*(vec3(-.141,.013,.067)*gust+vec3(.042,.057,.033)*flutter);
    `,
      )
  }
  // Fit the width of each photographic stem to its branch at the fork,
  // then transition to the original proportions above the join.
  const stems = []
  // Write the stem pivot, taper and wind weights in Buff.quad order.
  function stemBand(u, neck, bottom, top) {
    stems.push(u, neck, bottom, u, neck, bottom, u, neck, top, u, neck, top)
  }
  function bough(shader) {
    shader.vertexShader =
      'attribute vec3 stem; varying vec3 vStem;\n' +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `
        #include <uv_vertex>
        vStem=stem;
      `,
      )
    shader.fragmentShader =
      'varying vec3 vStem;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
        vec2 foliageUv=vMapUv;
        float stemOffset=foliageUv.x-vStem.x;
        float taper=1.-smoothstep(.027,.296,vStem.z);
        float radius=foliageUv.y>.5?.0077:.025;
        float width=mix(radius,radius*vStem.y,taper);
        foliageUv.x+=clamp(stemOffset/width,-1.,1.)*(radius-width)
                     *(1.-smoothstep(.032,.115,abs(stemOffset)));
        diffuseColor*=texture2D(map,foliageUv);
        // Blend out the flat underside of the atlas where it meets wood.
        diffuseColor.a*=clamp(28.*vStem.z+max(0.,1.-abs(stemOffset)/width),0.,1.);
      `,
      )
    sway(shader)
  }
  // Give the dynamic shadow pass the same wind and fork taper. The
  // course-wide shadow map is baked at the first frame as usual.
  function foliageShadow(mesh, compile, key) {
    const depth = new T.MeshDepthMaterial({
      depthPacking: T.RGBADepthPacking,
      side: T.DoubleSide,
      map: mesh.material.map,
      alphaTest: mesh.material.alphaTest,
    })
    depth.onBeforeCompile = compile
    depth.customProgramCacheKey = () => key
    mesh.customDepthMaterial = depth
    sectors(mesh, { padding: 0.32 })
  }
  // A branch carries its own cluster of foliage. Catch sunlight at the
  // outer edges. Fade leaf clusters that become slivers in side views.
  treeMat.onBeforeCompile = (shader) => {
    bough(shader)
    shader.uniforms.lightDir = { value: sun }
    shader.vertexShader =
      'uniform vec3 lightDir; varying float coverage;\n' +
      shader.vertexShader.replace(
        '#include <color_vertex>',
        `
        #include <color_vertex>
        vec3 eye=normalize(cameraPosition-position);
        float exposure=dot(eye,lightDir);
        float side=gl_VertexID%4==0 || gl_VertexID%4==3 ? 0. : 1.;
        float rim=side*dot(cross(vec3(0.,1.,0.),normal),lightDir);
        // Cooler self-shadow near the centre, warmer backlit tips.
        float sky=clamp(stem.z+side*.31,0.,1.);
        float mottling=sin(dot(position,vec3(.84,1.39,1.43)));
        vColor.rgb*=mix(vec3(.725,.81,.86),vec3(1.23,1.20,1.11),sky);
        vColor.rgb*=.98+rim*.32+.16*exposure+.13*mottling;
        vColor.rgb+=vec3(.25,.22,.063)*max(0.,-exposure)*sky;
        coverage=smoothstep(.044,.29,abs(dot(eye,normal)));
      `,
      )
    shader.fragmentShader =
      'varying float coverage;\n' +
      shader.fragmentShader.replace(
        '#include <alphatest_fragment>',
        `
      diffuseColor.a*=mix(1.,coverage,smoothstep(.016,.18,vStem.z));
      #include <alphatest_fragment>
    `,
      )
  }
  const trees = new Buff(treeMat, true)
  function pine(x, y, z, h) {
    const w = h * (0.4 + rnd() * 0.15)
    const color = C(0xe2f1d6).multiplyScalar(0.72 + 0.62 * rnd())
    const p = V(x, y, z)
    if (clashes(p, w * 0.9)) return
    // The overall height includes the old buried base. Set the fork
    // above the local terrain and extend the root below the hillside.
    underTree(p, w)
    const height = Math.max(5, h - 3.4)
    const floor = soil(x, z, y + 4.5)
    const fork = V(
      x + grain() - 0.5,
      Math.max(floor + 1.18, y + h - height * (0.779 + 0.128 * grain())),
      z + grain() - 0.5,
    )
    const r = height * (0.017 + grain() * 0.012)
    const angle = grain() * TAU
    // Static distance bands avoid LOD popping along a moving camera.
    const near = samples.some((q) => (q.x - x) ** 2 + (q.z - z) ** 2 < 48 ** 2)
    const root = V(x, floor - 0.095, z)
    const joint = forkRing(fork, r * 0.78, near ? 6 : 5, angle + 0.22)
    if (near) {
      const knee = root.clone().lerp(fork, 0.29)
      knee.y = Math.min(knee.y, floor + 0.65)
      const feet = trunkRing(root, r * 1.86, 6, angle)
      for (let j = 0; j < feet.length; j++) {
        const f = feet[j]
        f.lerp(root, (j % 2 ? 0.32 : -0.11) + 0.17 * Math.cos(angle + j * 2.38))
        f.y = soil(f.x, f.z, floor) - 0.068
      }
      const waist = bark(
        feet,
        trunkRing(knee, r * 1.08, 6, angle + 0.11),
        false,
        0x928e7c,
        0,
        0.26,
      )
      bark(waist, joint, false, 0x969480, 0.26, 1.38)
    } else {
      const feet = trunkRing(root, r * 1.31, 5, angle)
      for (let j = 0; j < feet.length; j++) {
        const f = feet[j]
        f.lerp(root, 0.12 * Math.sin(angle + j * 2.6))
        f.y = soil(f.x, f.z, floor) - 0.061
      }
      bark(feet, joint, false, 0x94917f, 0, 1.4)
    }
    collar(root, r * 5.6)
    // The atlas trunks are off-centre. Anchor the bottom UV at the
    // branching point of each source tree, not the middle of its tile.
    const slender = Math.floor(z) % 2 === 0
    for (let i = 0; i < 3; i++) {
      const a = angle + (TAU * i) / 3 + 0.29 * grain()
      const axis = V(Math.cos(a), 0, Math.sin(a))
      const spread = i === 0 ? 0.042 : 0.083
      const end = fork
        .clone()
        .addScaledVector(axis, w * (spread + 0.066 * grain()))
      end.y += height * (0.05 + grain() * 0.09)

      const tip = near ? r * (0.313 + 0.07 * Math.sin(3.7 * a)) : r * 0.54
      const base = near ? end : fork
      const tall = slender && i === 1
      const right = (Math.floor(x * 3.4) + i) % 2 !== 0
      const u = right ? 0.5 : 0
      const bottom = tall ? 0.642 : 0.0755
      const pivot = tall ? (right ? 0.632 : 0.498) : right ? 0.529 : 0.474
      const b = a + PI * 0.5 + (grain() - 0.5) * 0.57
      const span = w * (1.79 + grain() * 0.168)
      const horizontal = V(Math.cos(b), 0, Math.sin(b)).multiplyScalar(span)
      const anchor = base.clone().addScaledVector(up, -tip * 0.28)
      const crown = end
        .clone()
        .addScaledVector(axis, (i === 0 ? -0.09 : 0.175) * w)
      crown.y = y + h - (i === 0 ? 0 : height * (0.04 + grain() * 0.21))
      const center =
        near &&
        anchor
          .clone()
          .lerp(crown, 0.43)
          .addScaledVector(axis, 0.053 * w)
      if (near) {
        // Split the trunk in stages. Blend the taper into the first run
        // of the photographic bough instead of cutting off at the splice.
        const branchRoot = root
          .clone()
          .lerp(fork, i ? 0.81 + 0.13 * Math.cos(a) : 1)
        const n = i ? 3 : 6
        const bias = i ? 0 : 1.38
        const elbow = branchRoot
          .clone()
          .lerp(end, 0.45 + 0.1 * Math.sin(a * 5.2))
          .addScaledVector(axis, (i ? 0.102 : 0.021) + 0.118 * Math.sin(a))
        elbow.y -= 0.064
        const knuckle = bark(
          i ? trunkRing(branchRoot, r * 0.59, n, a) : joint,
          trunkRing(elbow, r * (i ? 0.45 : 0.57), n, a + 0.15),
          false,
          0x817e6c,
          bias,
          bias + 0.54,
        )
        const splice = bark(
          knuckle,
          forkRing(end, tip, n, a + 0.29),
          false,
          0x74705d,
          bias + 0.54,
          bias + 1.12,
        )
        const leader = anchor.clone().lerp(center, tall ? 0.33 : 0.23)
        // The photographed stems continue slightly off axis.
        leader.addScaledVector(
          horizontal,
          tall ? (right ? -0.026 : 0.003) : right ? 0.007 : -0.005,
        )
        bark(
          splice,
          forkRing(leader, tip * 0.16, n, a + 0.72),
          false,
          0x5b594d,
          bias + 1.12,
          bias + 1.67,
        )
        // Smaller lateral sprays project out from the fork between the
        // larger crowns. Their midribs start on the solid wood.
        if (i === 2 || (i === 1 && slender)) {
          const origin = i === 2 ? elbow : end
          const fan = w * (0.31 + 0.055 * Math.sin(a * 2.29))
          const side = V(-axis.z, 0, axis.x)
          const top = origin
            .clone()
            .addScaledVector(axis, w * (0.31 + 0.094 * Math.cos(a * 1.47)))
            .addScaledVector(side, 0.12 * w * Math.cos(a * 2.36))
          top.y += height * (0.33 + 0.07 * Math.sin(a * 3.94))
          const dir = top.clone().sub(origin).normalize()
          const light = color
            .clone()
            .multiply(C(0xf4e4c7))
            .multiplyScalar(0.68 + 0.16 * axis.dot(sun))
          for (const sign of [-1, 1]) {
            const span = side
              .clone()
              .multiplyScalar(sign * fan)
              .applyAxisAngle(
                dir,
                sign * (0.78 + 0.13 * Math.cos(a * 9.36 + sign)),
              )
            const outside = origin.clone().add(span)
            const edge = top
              .clone()
              .addScaledVector(span, 0.92)
              .addScaledVector(dir, -0.086 * w)
            edge.y += height * 0.052 * Math.sin(a * 2.93 + sign)
            trees.quad(
              origin,
              outside,
              edge,
              top,
              light,
              [0.249, 0.643, sign < 0 ? 0.002 : 0.498, 0.998],
              0.44,
            )
            stemBand(0.249, 0.61, 0, 0.69)
          }
        }
      } else if (i === 0) {
        const leader = anchor.clone().lerp(crown, 0.084)
        bark(
          joint,
          forkRing(leader, r * 0.18, 5, angle + 0.39),
          false,
          0x635d51,
          1.4,
          1.83,
        )
      }
      // Fold each cluster on the real fork, with a different sweep on
      // each side. Even in a grazing view one half retains its profile.
      const mid = u + 0.5 * pivot
      const neck = clamp(
        (tip * 1.52) / (span * (tall ? 0.03 : 0.097)),
        0.066,
        0.98,
      )
      for (const sign of [-1, 1]) {
        const extent = sign < 0 ? -pivot : 1 - pivot
        const dir = horizontal
          .clone()
          .multiplyScalar(extent * 0.916)
          .addScaledVector(
            axis,
            -Math.abs(extent) * span * (0.19 + grain() * 0.29),
          )
        const outerBase = anchor.clone().add(dir)
        const outerCrown = crown.clone().add(dir)
        outerCrown.y -= height * (i ? 0.024 : 0.066)
        const tint = color.clone().multiplyScalar(1 + 0.26 * axis.dot(sun))
        if (tall) tint.multiply(C(0xe4ddc7))
        const edge = u + (sign < 0 ? 0.002 : 0.498)
        const top = tall ? 0.998 : 0.498
        if (near) {
          // Bow the outer sprays in depth and move their tips more than
          // the inner twigs. Both sides of the rib meet at the same point.
          const spray = center
            .clone()
            .addScaledVector(dir, 1.045)
            .addScaledVector(
              axis,
              (0.11 + 0.045 * Math.sin(3.1 * a + sign)) * w,
            )
          spray.y += Math.sin(a * 4.8 + sign) * height * 0.079
          const v = lerp(bottom, top, 0.43)
          stemBand(mid, neck, 0, 0.43)
          stemBand(mid, neck, 0.43, 1)
          trees.quad(
            anchor,
            outerBase,
            spray,
            center,
            tint.clone().multiplyScalar(0.65),
            [mid, bottom, edge, v],
            0.615,
          )
          trees.quad(
            center,
            spray,
            outerCrown,
            crown,
            tint,
            [mid, v, edge, top],
            0.65,
          )
        } else {
          stemBand(mid, neck, 0, 1)
          trees.quad(
            anchor,
            outerBase,
            outerCrown,
            crown,
            tint,
            [mid, bottom, edge, top],
            0.4,
          )
        }
      }
    }
  }
  const frond = makeMat({
    map: paint(512, 128, (c, w, h) => {
      c.fillStyle = '#c8bd83'
      c.beginPath()
      c.moveTo(0, 59)
      c.lineTo(512, 64)
      c.lineTo(0, 69)
      c.fill()
      // Keep four circuit random draws per blade as in the original.
      for (let i = 0; i < 93; i++)
        for (const s of [-1, 1]) {
          const hue = 75 + 31 * rnd()
          const value = 33 + rnd() * 19
          const reach = 0.65 + rnd() * 0.35
          const sweep = 31 + rnd() * 28
          const x = i * 4.92 + grain() * 4
          const y = s * reach * 65 * Math.sin(i * 0.033) ** 0.58
          if (grain() < 0.086) continue
          c.fillStyle = 'hsl(' + hue + ',35%,' + value + '%)'
          c.beginPath()
          c.moveTo(x, 64)
          c.lineTo(x + 8, 64)
          c.quadraticCurveTo(
            x + 14 + sweep * 0.1,
            64 + y * 0.6,
            x + sweep,
            64 + y,
          )
          c.quadraticCurveTo(x + sweep * 0.32, 64 + y * 0.86, x, 64)
          c.fill()
        }
    }),
    alphaTest: 0.33,
    alphaToCoverage: true,
  })
  const palmSway = (shader) => sway(shader, true)
  frond.onBeforeCompile = palmSway
  const palms = new Buff(frond)
  function palm(p, h) {
    underTree(p, 4.7)
    const root = p.clone()
    const top = p.clone().add(V(rnd() * 1.36 - 0.68, h, rnd() * 1.5 - 0.75))
    root.y = soil(p.x, p.z, p.y - 1) - 0.18
    collar(root, 1.67)
    const bend = V(grain() * 0.91 - 0.455, 0, grain() * 0.91 - 0.455)
    const girth = 0.86 + 0.3 * grain()
    let ring = trunkRing(root, 0.295 * girth, 7, p.x)
    let prev = 0
    // Lean out of the root and curve back as the crown seeks sunlight.
    for (const [t, r, tint] of [
      [0.051, 0.218, 0x969381],
      [0.27, 0.222, 0xb7ae9d],
      [0.46, 0.177, 0xe5ddcb],
      [0.68, 0.16, 0xe7e1d4],
      [0.88, 0.149, 0xded8c3],
      [0.955, 0.233, 0xb4a479],
      [1, 0.175, 0x9c9859],
    ]) {
      const pt = root
        .clone()
        .lerp(top, t)
        .addScaledVector(bend, Math.sin(t * PI))
      ring = bark(
        ring,
        trunkRing(pt, girth * r, 7, p.x),
        true,
        tint,
        prev * 3.5,
        t * 3.5,
      )
      prev = t
    }
    const crown = top.clone()
    crown.y -= 0.18
    // Short dry petioles hang below the live fronds. Tuck them under
    // the crown to break up the horizontal ring at the top of the trunk.
    for (let i = 0; i < 6; i++) {
      const a = p.x + (i * TAU) / 6
      const dir = V(Math.cos(a), 0, Math.sin(a))
      const half = V(dir.z * 0.22, 0, -dir.x * 0.22)
      const elbow = crown
        .clone()
        .addScaledVector(dir, 0.49)
        .addScaledVector(up, -0.23)
      const tip = elbow
        .clone()
        .addScaledVector(dir, 0.26 + 0.17 * Math.sin(a * 5.41))
        .addScaledVector(up, -0.34 - 0.62 * Math.abs(Math.cos(a * 7)))
      const tone = C(0x8f633e).multiplyScalar(0.77 + 0.23 * Math.sin(a * 3.1))
      const cross = (p, s) => p.clone().addScaledVector(half, s)
      palms.quad(
        cross(crown, -1),
        cross(elbow, -1),
        cross(elbow, 1),
        cross(crown, 1),
        tone,
        [0, 0, 0.31, 1],
      )
      palms.quad(
        cross(elbow, -1),
        cross(tip, -0.68),
        cross(tip, 0.68),
        cross(elbow, 1),
        tone,
        [0.31, 0, 1, 1],
      )
    }
    const wind = V(-0.25, 0, 0.08).multiplyScalar(0.15 + grain())
    const size = 0.91 + 0.2 * grain()
    for (let i = 0; i < 17; i++) {
      const a = i * 2.4 + p.x * 1.1 + p.z * 0.37 + 0.35 * grain()
      const axis = V(Math.cos(a), 0, Math.sin(a))
      const R = V(-axis.z, 0, axis.x)
      const k = (i + grain()) / 17
      const len = (2.48 + rnd() * 1.34) * size
      const width = 0.59 + 0.21 * grain()
      const twist = (grain() - 0.5) * 0.82
      const reach = 0.39 + 0.81 * Math.sin(k * 2.63)
      const lift = 1.41 - k * 1.54 + 0.22 * (grain() - 0.5)
      const arch = 0.57 + 0.34 * grain()
      const tint = C(
        k > 0.84 ? 0xc39057 : k > 0.59 ? 0x96a475 : 0xc9dfa8,
      ).multiplyScalar(0.73 + grain() * 0.3)
      // Fold along the midrib. Drooping edges and a different torsion
      // for each blade retain a profile when seen nearly edge-on.
      const section = (u) => {
        const mid = crown
          .clone()
          .addScaledVector(axis, len * u * reach)
          .addScaledVector(up, len * u * (lift - u * arch))
          .addScaledVector(wind, u * u)
        const edge = (s) =>
          mid
            .clone()
            .addScaledVector(R, s * width * Math.min(1, 0.28 + 3.8 * u))
            .addScaledVector(
              up,
              width * (-0.41 + s * twist * u) * Math.min(1, 0.28 + 3.8 * u),
            )
        return [edge(-1), mid, edge(1)]
      }
      let start = section(0)
      for (let j = 0; j < 4; j++) {
        const u = j * 0.25,
          end = section(u + 0.25)
        for (let side = 0; side < 2; side++)
          palms.quad(
            start[side],
            end[side],
            end[side + 1],
            start[side + 1],
            tint,
            [u, side * 0.5, u + 0.25, (side + 1) * 0.5],
            0.83,
          )
        start = end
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
  sectors(steel.finish(scene))
  sectors(fill.finish(scene))
  // The rooting pass above requires the original PlaneGeometry grid.
  if (ground) sectors(ground, { size: 925 })
  for (let b of [buildings, contact]) b.finish(scene)
  // Blend normals across each strip of bark, including the UV seam.
  const timber = leaves.finish(scene)
  const normals = timber.geometry.attributes.normal
  const n0 = V(),
    n1 = V()
  for (let k = 0; k < bands.length; k += 3) {
    const start = bands[k],
      count = bands[k + 1],
      previous = bands[k + 2]
    for (let j = 0; j < count; j++)
      for (let edge = 0; edge < 2; edge++) {
        const a = start + 4 * j + 1 + edge,
          b = start + 4 * ((j + 1) % count) + edge * 3
        n0.fromBufferAttribute(normals, a)
        n1.fromBufferAttribute(normals, b)
        n0.add(n1).normalize()
        if (!edge && previous >= 0) {
          const v = previous + 4 * j + 2,
            w = previous + 4 * ((j + 1) % count) + 3
          n0.add(n1.fromBufferAttribute(normals, v)).normalize()
          normals.setXYZ(v, n0.x, n0.y, n0.z)
          normals.setXYZ(w, n0.x, n0.y, n0.z)
        }
        normals.setXYZ(a, n0.x, n0.y, n0.z)
        normals.setXYZ(b, n0.x, n0.y, n0.z)
      }
  }
  bands.length = 0
  sectors(timber)
  const canopy = trees.finish(scene)
  canopy.geometry.setAttribute('stem', new T.Float32BufferAttribute(stems, 3))
  stems.length = 0
  foliageShadow(canopy, bough, 'bough')
  foliageShadow(palms.finish(scene), palmSway, 'palm')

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
    foliageTime.value = t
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
import { pitWall } from './pit-wall.js'
import { pitSigns } from './pit-signs.js'
export function environment(scene, tex) {
  pitSigns(scene)
  let sky = skybox(scene, tex.sky, tex.alps),
    time = landscape(scene, tex),
    mats = circuit(scene, tex),
    footprints = [],
    lights = stadium(scene, mats, tex, footprints),
    desks = pitWall(scene, { Buff, cube, pole }),
    wheel = surroundings(scene, mats, tex, footprints)
  scene.fog = new T.FogExp2(0xc3cccf, 0.00188)
  return {
    lights,
    roadY: mats.roadY,
    update(p, t) {
      sky.position.copy(p)
      time.value = t
      lights.wind.value = t
      desks(p, t)
      wheel(t)
    },
  }
}
