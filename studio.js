// A static HDR light rig for inspecting the same chassis used on track.
// The soft boxes are visible to the paint, glass and carbon through the
// prefiltered radiance map. No images of the car are used.
import * as T from 'three'
import { V, mesh } from './base.js'

function panels(renderer, compact) {
  const booth = new T.Scene()
  booth.background = new T.Color(0.006, 0.009, 0.016)
  function panel(w, h, x, y, z, c, power, angle = 0) {
    const light = mesh(
      booth,
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({
        color: new T.Color(c).multiplyScalar(power),
        side: T.DoubleSide,
        toneMapped: false,
      }),
      V(x, y, z),
    )
    light.lookAt(0, 0.31, 0)
    light.rotateZ(angle)
  }
  // Separate the broad curved shoulder reflection from the thin edge light.
  panel(8, 1.15, -2.5, 4.9, 0.05, 0xd3e4ff, 5.4, -1.57)
  panel(7, 0.11, -1.5, 5.2, 0.05, 0xf4f8ff, 23, -1.57)
  panel(7.5, 1.25, 2.7, 3.15, 1.1, 0xbdd9ff, 7.75, 1.45)
  panel(5.1, 0.36, 3.4, 2.24, 0.3, 0xd9eeff, 7.5, 1.53)
  panel(5.2, 0.28, -0.5, 1.75, 4.5, 0x739eff, 8, 0.03)
  panel(3.7, 0.6, 1.3, 2.2, -4.4, 0xe7f7ff, 5.2)
  panel(3.4, 0.17, -3.8, 1.1, -2.4, 0x99caff, 4.3)
  for (const s of [-1, 1]) {
    panel(7, 0.065, s * 4, 0.18, 0, 0x1676ff, 6.4)
    panel(6, 0.25, s * 4, 0.52, 0, 0x2956af, 1.46)
    panel(6, 0.36, 0, 0.3, s * 5, 0x29447b, 0.51)
  }
  panel(0.45, 2.85, -1.75, 0.99, -5, 0xe6f4ff, 4.4)
  panel(0.075, 2.85, -1.42, 0.99, -5, 0x89bcff, 4.8)
  panel(10, 10, 0, -3, 0, 0x536078, 0.42)
  const pmrem = new T.PMREMGenerator(renderer)
  const target = pmrem.fromScene(booth, 0, 0.15, 30, {
    size: compact ? 128 : 256,
  })
  pmrem.dispose()
  for (const o of booth.children) {
    o.geometry.dispose()
    o.material.dispose()
  }
  return target.texture
}

const vert = `
varying vec3 local;
void main(){
 local=position;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
const common = `
varying vec3 local;
uniform sampler2D stone;
float gaussian(float t){return exp(-t*t);}
float grain(vec2 p){
  return texture2D(stone,p).r;
}
float joint(float t){
  float d=abs(fract(t)-.5);
  return smoothstep(.001,.004+fwidth(t),d);
}
vec3 strip(float u,float y,float width){
  float fit=joint(u*3.8197186);
  float glow=gaussian(y/.24)*.32+gaussian(y/.065)*.52+gaussian(y/.68)*.074;
  float hot=1.-smoothstep(width,width+max(.0015,fwidth(y)),abs(y));
  float level=.5+.5*sin(7.*u+.84);
  vec3 color=mix(vec3(.003,.08,.97),vec3(.012,.49,1.),level);
  return color*(glow+hot*(1.25+level*1.4)*fit);
}
`
function backdrop(room, tex) {
  const stone = tex.track.clone()
  stone.repeat.set(1, 1)
  stone.wrapS = stone.wrapT = T.RepeatWrapping
  stone.anisotropy = 8
  stone.needsUpdate = true
  const uniforms = { stone: { value: stone } }
  const shell = new T.ShaderMaterial({
    uniforms,
    side: T.BackSide,
    vertexShader: vert,
    fragmentShader:
      common +
      `
  void main(){
    float a=atan(local.x,local.z),h=local.y+3.5;
    vec2 coord=vec2(4.5*sin(a),h+.85*cos(a));
    float patina=grain(coord*.035)*2.+grain(coord*.12);
    float light=.5+.5*cos(a*4.+.6);
    vec3 b=vec3(.002,.003,.005)+vec3(.009,.012,.018)*(1.+patina*2.)*light;
    b*=.80+.20*joint(a*3.8197186);
    float down=h-(1.335+.41*sin(a*2.+.4));
    float mask=smoothstep(.06,.45,cos(3.*a-.64));
    b+=mask*strip(a,down,.019)*1.08;
    b+=vec3(.002,.009,.038)*gaussian(h/.32)*(.43+light);
    b*=1.-smoothstep(2.6,6.8,h);
    gl_FragColor=vec4(b,1.);
  }`,
  })
  mesh(
    room,
    new T.CylinderGeometry(5.6, 5.6, 7, 144, 1, true),
    shell,
    V(0, 3.5, 0),
  )
  const floor = new T.ShaderMaterial({
    uniforms,
    vertexShader: vert,
    fragmentShader:
      common +
      `
   void main(){
    vec2 p=local.xy;
    float radial=length(p);
    float a=atan(p.x,-p.y);
    float fine=grain(p*.221),speck=grain(p*1.11);
    float grit=grain(p*.07);
    float patina=grain(p*.098)*1.5;
    float mottling=clamp(.15+fine*2.1+speck*1.29+grit*1.32+patina*.81,.16,1.98);
    float d=length(p*vec2(.30,.244));
    float pool=gaussian(d*.89)*.79+.045;
    float rake=gaussian((p.x-1.2)*.61)*gaussian(p.y*.33);
    vec3 col=(vec3(.197,.213,.29)*pool+vec3(.251,.281,.333)*rake)*mottling;
    col*=.85+.15*joint(.5+p.y*.22+.91);
    float seam=abs(radial-3.99);
    float led=.57+.43*cos(8.*a);
    col+=vec3(.040,.081,.145)*gaussian((radial-3.06)*1.18)*mottling*led;
    float spill=smoothstep(.85,1.,sin(a*4.+.62));
    col+=vec3(.096,.145,.20)*spill*gaussian((radial-3.1)*1.18)*mottling;
    col*=1.-.71*gaussian(seam/.014);
    float shell=radial-4.37;
    float blue=(.43+.32*cos(a*5.)+.24*cos(9.*a+.1));
    col+=vec3(.007,.21,.75)*gaussian(shell/.28)*blue*mottling;
    col+=vec3(.011,.084,.24)*gaussian(shell/.75)*blue;
    col+=strip(a,shell,.035);
    float near=length((p-vec2(0.,1.83))*vec2(.78,1.18));
    float rear=length((p+vec2(0.,1.81))*vec2(.79,1.18));
    float shadow=max(gaussian(near),gaussian(rear))*.82;
    col*=1.-max(shadow,.9*gaussian(p.x/.9)*gaussian(p.y/2.1));
    gl_FragColor=vec4(col,1.);
   }`,
  })
  mesh(room, new T.PlaneGeometry(20, 20), floor).rotation.x = -Math.PI / 2
  // Diffuser set on the outer lip of the turntable.
  const line = new T.ShaderMaterial({
    vertexShader: vert,
    uniforms,
    side: T.DoubleSide,
    fragmentShader:
      common +
      `
    void main(){gl_FragColor=vec4(strip(atan(local.x,local.z),local.y,.024),1.);}
  `,
  })
  mesh(
    room,
    new T.CylinderGeometry(4.39, 4.39, 0.07, 192, 1, true),
    line,
    V(0, 0.035, 0),
  )
  const contact = mesh(
    room,
    new T.PlaneGeometry(11, 11),
    new T.ShadowMaterial({ opacity: 0.53, depthWrite: false }),
    V(0, 0.0008, 0),
  )
  contact.rotation.x = -Math.PI / 2
  contact.receiveShadow = true
}

// Project the silhouette of the wings, tyres and roll hoop. Keep the full
// car in frame at 1x, even looking down on it from an ultrawide display.
const silhouette = [V(0, 1.17, 0.35), V(0, 0.08, -2.79)]
for (const side of [-1, 1]) {
  for (const [x, y, z] of [
    [1, 0.04, -2.74],
    [1, 0.31, -2.18],
    [0.58, 1.04, 2.56],
    [0.58, 0.04, 2.5],
    [1, 0.36, -2.07],
    [1, 0.36, 2.17],
    [1, 0.73, -1.72],
    [1, 0.73, 1.8],
    [1, 0, 1.8],
    [1, 0, -1.72],
  ])
    silhouette.push(V(side * x, y, z))
}
export function frameCar(
  camera,
  orbit,
  r,
  origin,
  angle = 0,
  w = innerWidth,
  h = innerHeight,
) {
  const { theta, phi, zoom } = orbit
  const aspect = w / Math.max(1, h)
  const axis = V(0, 1, 0)
  const focus = V(0, 0.46, -0.13).applyAxisAngle(axis, angle).add(origin)
  const radius = r * Math.cos(phi)
  camera.position
    .copy(focus)
    .add(
      V(
        -Math.sin(theta + angle) * radius,
        r * Math.sin(phi),
        -Math.cos(theta + angle) * radius,
      ),
    )
  camera.lookAt(focus)
  camera.updateMatrixWorld()
  let left = Infinity,
    right = -Infinity,
    top = -Infinity,
    bottom = Infinity
  const p = V()
  for (const point of silhouette) {
    p.copy(point)
      .applyAxisAngle(axis, angle)
      .add(origin)
      .applyMatrix4(camera.matrixWorldInverse)
    const x = -p.x / p.z,
      y = -p.y / p.z
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.max(top, y)
    bottom = Math.min(bottom, y)
  }
  const tangent =
    Math.max((right - left) / aspect / 0.875, (top - bottom) / 0.665, 0.297) / 2
  const offset = 1 - T.MathUtils.smoothstep(zoom, 1, 2.35)
  const dx = ((right + left) * offset) / (4 * tangent * aspect)
  const dy = (-(top + bottom) * offset) / (4 * tangent)
  camera.fov = T.MathUtils.radToDeg(2 * Math.atan(tangent / zoom))
  camera.setViewOffset(w, h, dx * w, dy * h, w, h)
}
export function lightStage(renderer, tex, hero, compact) {
  const scene = new T.Scene()
  scene.background = new T.Color(0.004, 0.005, 0.009)
  scene.environment = panels(renderer, compact)
  scene.environmentIntensity = 0.89
  const key = new T.DirectionalLight(0xe7efff, 2.41)
  key.position.set(-2.65, 7.1, 1.84)
  key.castShadow = true
  Object.assign(key.shadow.camera, {
    left: -3.5,
    right: 3.5,
    top: 3.5,
    bottom: -3.5,
    near: 0.35,
    far: 17,
  })
  const n = compact ? 1024 : 2048
  key.shadow.mapSize.set(n, n)
  key.shadow.normalBias = 0.0018
  key.shadow.bias = -0.00009
  key.shadow.autoUpdate = false
  key.shadow.needsUpdate = true
  const kicker = new T.DirectionalLight(0xa2cfff, 2.15)
  kicker.position.set(2, 3, 3)
  const front = new T.DirectionalLight(0xfff2e3, 1.04)
  front.position.set(-1, 1.4, -4)
  scene.add(
    key,
    key.target,
    kicker,
    front,
    new T.HemisphereLight(0xceecff, 0x67789b, 0.32),
  )
  backdrop(scene, tex)
  const camera = new T.PerspectiveCamera(32, 1, 0.32, 2500)
  let saved = null,
    last = ''
  const shot = { scene, camera, studio: true }
  return {
    draw(orbit, paint, quality, post) {
      const { theta, phi, zoom } = orbit
      const stamp = [
        theta,
        phi,
        zoom,
        innerWidth,
        innerHeight,
        renderer.domElement.width,
        renderer.domElement.height,
        paint,
        quality,
      ].join('-')
      if (!saved) {
        const o = hero.root
        saved = {
          position: o.position.clone(),
          rotation: o.rotation.clone(),
          parent: o.parent,
        }
        scene.add(o)
        o.position.set(0, 0, 0)
        o.rotation.set(0, 0, 0)
        hero.inSeat(false)
        hero.move(0, 0, 0)
        key.shadow.needsUpdate = true
      } else if (last === stamp && !orbit.save) return
      last = stamp
      frameCar(camera, orbit, 7.48, hero.root.position)
      post(0, 0, quality, false, false, 0, false, 1, shot)
    },
    restore() {
      if (!saved) return
      saved.parent.add(hero.root)
      hero.root.position.copy(saved.position)
      hero.root.rotation.copy(saved.rotation)
      saved = null
      last = ''
    },
  }
}
