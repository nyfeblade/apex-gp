import * as T from 'three'
import { V, road, clamp, bend, mod, length } from './base.js'

import { edge } from './course-data.js'

// Match the circuit's painted kerb runoff and the right-side pit slab.
// Only the unpaved shoulder produces a tan dust plume.
function grass(c, front, side) {
  const angle = (c.angle || 0) + (c.slip || 0) + (c.rotation || 0)
  const axle = front ? 1.721 : -1.804
  const x =
    c.x +
    axle * Math.sin(angle) +
    side * (front ? 0.835 : 0.808) * Math.cos(angle)
  if (Math.abs(x) < edge + 1.41) return false
  const d = mod(c.s + axle * Math.cos(angle), length)
  if (x > 0 && (d < 213 || d > length - 229)) return false
  return (
    Math.abs(bend(d)) <= 0.0024 &&
    Math.abs(bend(d + 24)) <= 0.006 &&
    Math.abs(bend(d - 25)) <= 0.006
  )
}

const smooth = T.MathUtils.smoothstep
const key = (front, side) => (front ? 'F' : 'R') + (side < 0 ? 'L' : 'R')

// The simulation's yaw is measured from the road tangent. The steer
// angle is a rotation about the local Y axis, with the opposite sign.
// Use the same centres as the baked OpenWeld uprights.
export function wheelPatch(c, front, side, roadY) {
  const track = road(c.s, c.x)
  const yaw = track.yaw - (c.angle || 0) - (c.slip || 0) - (c.rotation || 0)
  const heading = yaw + (front ? c.frontAngle || 0 : 0)
  const offset = (front ? 0.835 : 0.808) * side
  const axle = front ? 1.721 : -1.804
  const p = track.p
  p.x += offset * Math.cos(yaw) - axle * Math.sin(yaw)
  p.z -= offset * Math.sin(yaw) + axle * Math.cos(yaw)
  p.y = roadY?.(c.s, p.x, p.z) ?? p.y + axle * Math.sin(track.pitch)
  const r = V(Math.cos(heading), 0, -Math.sin(heading))
  const f = V(-Math.sin(heading), 0, -Math.cos(heading))
  const loss = c['loss' + key(front, side)] || 0
  const lock = front
    ? smooth(c.lock || 0, 0.145, 0.94)
    : smooth(c.slipRatio || 0, 0.285, 0.9)
  const scrub = smooth(
    Math.abs(front ? c.frontSlip || 0 : c.rearSlip || 0),
    0.1,
    0.41,
  )
  const slide = Math.max(
    c.spin ? 0.69 + 0.31 * Math.abs(Math.sin(c.rotation || 0)) : 0,
    front ? 0 : (c.drift || 0) * 0.91,
    scrub * 0.89,
  )
  const load = clamp(
    0.84 +
      (front ? -1 : 1) * (c.a || 0) * 0.006 -
      side * (c.lateral || 0) * 0.008,
    0.28,
    1.23,
  )
  // Longitudinal wheel speed is simulated per axle. Under lateral load
  // the light inside tyre reaches the available braking grip first.
  const transfer =
    front && c.lock > 0.15
      ? clamp(side * (c.lateral || 0) * 0.011, -0.28, 0.28) *
        (1 - smooth(c.lock, 0.52, 0.97))
      : 0
  const force =
    clamp(
      Math.max(lock * load + transfer, slide * load, loss * 0.58 * load),
      0,
      1,
    ) *
    smooth(c.v, 2, 9) *
    (1 - smooth(c.hop || 0, 0.003, 0.023))
  const dirt = Math.abs(c.x) > edge - 0.8 && grass(c, front, side)
  return { p, r, f, u: track.u, force, load, loss, dirt }
}

// Each record holds a single strip between two consecutive footprints.
// A saved frame shares append-only blocks with its neighbours. The count
// freezes the precise end of its marks even if more rubber is laid later.
const block = 128,
  capacity = 32,
  stride = 8,
  record = 4 * stride
function ribbons(scene) {
  const g = new T.BufferGeometry()
  const store = new T.InterleavedBuffer(
    new Float32Array(block * capacity * record),
    stride,
  )
  store.setUsage(T.DynamicDrawUsage)
  const attribute = (n, i) => new T.InterleavedBufferAttribute(store, n, i)
  g.setAttribute('position', attribute(3, 0))
  g.setAttribute('uv', attribute(2, 3))
  g.setAttribute('deposit', attribute(3, 5))
  const indices = []
  for (let v = 0; v < 4 * block * capacity; v += 4)
    indices.push(v, v + 1, v + 2, v + 1, v + 3, v + 2)
  g.setIndex(indices)
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    vertexShader: `
  attribute vec3 deposit;
  varying vec2 patchUV;
  varying vec3 pigment;
  varying vec2 roadPoint;
  void main(){
    patchUV=uv;
    pigment=deposit;
    roadPoint=position.xz;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`,
    fragmentShader: `
  varying vec2 patchUV;
  varying vec3 pigment;
  varying vec2 roadPoint;
  float noiseAt(vec2 a){
    vec3 b=fract(a.xyx*vec3(.1031,.103,.0973));
    b+=dot(b,b.yzx+33.33);
    return fract((b.x+b.y)*b.z);
  }
  float grain(vec2 p){
    vec2 a=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(noiseAt(a),noiseAt(a+vec2(1,0)),f.x),
               mix(noiseAt(a+vec2(0,1)),noiseAt(a+1.),f.x),f.y);
  }
  void main(){
    // Longitudinal ridges are in wheel space. Grit stays on the road.
    float u=patchUV.x*1.78,z=patchUV.y;
    float filterSize=fwidth(u);
    vec2 gravel=roadPoint*105.;
    float stone=mix(grain(gravel),.5,smoothstep(.5,1.7,length(fwidth(gravel))));
    float textureWeight=1.-smoothstep(.011,.085,filterSize);
    float ridge=(.62*grain(vec2(u*32.,z*.37))+.38*grain(vec2(u*67.,z*3.4))-.5)*textureWeight;
    float blot=grain(vec2(u*9.,z*1.45));
    float edge=abs(u)+.132*(blot-.42)+.09*ridge+.08*(stone-.5);
    float fade=1.-smoothstep(.71-.3*filterSize,1.03+.28*filterSize,edge);
    float pressure=clamp(1.+pigment.y*u,.28,1.37);
    float band=.59+.20*smoothstep(.33,.83,edge)+.76*ridge+.56*(stone-.5)+.45*(blot-.5);
    float grab=grain(vec2(u*2.,z*4.));
    band*=.63+.48*smoothstep(.17,.65,grab);
    float lay=clamp(pigment.x*band*pressure*fade,0.,.83);
    // Small clumps of rubber collect just outside either loaded shoulder.
    // Give each one a contact shadow and a narrow lit lip. Resolve them
    // only inside the camera's sampling limit.
    float resolved=1.-smoothstep(.025,.121,filterSize);
    float loose=0.,lip=0.,shade=0.;
    vec2 cell=vec2(2.8*u+.29*sin(12.*z),14.*z+.26*u);
    float aa=clamp(max(fwidth(cell.x),fwidth(cell.y)),.03,.3);
    if(resolved>.0 && pigment.x>.10 && edge>.61 && edge<1.74){
       vec2 code=floor(cell);
       float load=smoothstep(.14,.74,pigment.x);
       float seed=noiseAt(code);
       vec2 centre=vec2(noiseAt(code+21.),noiseAt(code+39.));
       vec2 uv=fract(cell)-.5-.5*(centre-.5);
       uv.y+=uv.x*(centre.y-.5)*1.6;
       uv.x*=1.01+.84*centre.x;
       float chance=smoothstep(.64,.81,edge)*(1.-smoothstep(1.31,1.75,edge));
       float radius=.057+.154*centre.y*centre.y;
       float bunch=grain(code*vec2(.45,.156));
       radius+=.037*(stone-.5);
       radius*=.87+.23*bunch;
       float m=resolved*step(1.06-(.012+.51*bunch*bunch)*load*chance,seed)*chance*(1.-pigment.z);
       float d=length(uv);
       loose=m*(1.-smoothstep(radius-aa*.5,radius+aa*.5,d));
       shade=m*.67*(1.-smoothstep(.03,radius+.077+aa,length(uv+vec2(.019,.033))));
       lip=.075*smoothstep(.01,.16,uv.y-.45*uv.x)*loose;
    }
    vec3 tint=mix(vec3(.006,.006,.008),vec3(.034,.043,.052),pigment.z);
    gl_FragColor=vec4(tint+vec3(lip),max(max(lay,shade),loose));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`,
  })
  const mesh = new T.Mesh(g, mat)
  mesh.name = 'Contact rubber'
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.renderOrder = -3
  scene.add(mesh)
  let shown
  function display(state) {
    mesh.visible = !!state?.count
    if (!mesh.visible) {
      shown = null
      g.setDrawRange(0, 0)
      return
    }
    if (shown === state) return
    const { pages, count } = state
    const start =
      shown?.pages[0] === pages[0] ? Math.min(shown.count, count) : 0
    if (start < count) {
      for (let k = start; k < count;) {
        const i = Math.floor(k / block)
        const end = Math.min((i + 1) * block, count)
        store.array.set(
          pages[i].subarray(
            (k - i * block) * record,
            (end - i * block) * record,
          ),
          k * record,
        )
        k = end
      }
      store.addUpdateRange(start * record, (count - start) * record)
      store.needsUpdate = true
    }
    g.setDrawRange(0, 6 * count)
    shown = state
  }
  return display
}

// Follow the actual mounted wheel when the suspension folds. A tipped
// tyre runs on one shoulder and leaves a correspondingly thinner trace.
function locate(wheel, patch, front) {
  const axis = wheel.parent
  axis.updateWorldMatrix(true, false)
  const { p, r } = patch
  const y = p.y
  p.setFromMatrixPosition(axis.matrixWorld)
  p.y = y
  r.setFromMatrixColumn(axis.matrixWorld, 0).normalize()
  const lean = r.y
  r.y = 0
  r.normalize()
  const shoulder = smooth(Math.abs(lean), 0.014, 0.175)
  p.addScaledVector(r, -Math.sign(lean) * (front ? 0.113 : 0.156) * shoulder)
  return shoulder
}

export function contactMarks(scene, roadY) {
  const display = ribbons(scene)
  let pages = [],
    count = 0,
    snapshot = null,
    clock = -1
  const tails = []
  const sideAxis = V()
  function reset() {
    pages = []
    count = 0
    clock = -1
    snapshot = null
    tails.length = 0
    display(null)
  }
  function strip(a, b) {
    if (count % block === 0) {
      if (pages.length === capacity) count -= block
      pages = [...pages.slice(1 - capacity), new Float32Array(block * record)]
    }
    const page = pages.at(-1)
    let i = (count % block) * record
    count++
    for (const x of [a, b]) {
      for (const sign of [-1, 1]) {
        const px = x.p.x + sign * x.w.x,
          pz = x.p.z + sign * x.w.z
        const y = roadY?.(x.s, px, pz) ?? x.p.y
        page[i++] = px
        page[i++] = y + 0.0028
        page[i++] = pz
        page[i++] = sign
        page[i++] = x.phase
        page[i++] = x.ink
        page[i++] = x.bias
        page[i++] = x.wet
      }
    }
  }
  function draw(c, front, side, slot, wet, actor) {
    const prev = tails[slot]
    const patch = wheelPatch(c, front, side, roadY)
    if (patch.dirt || patch.force < 0.022) {
      tails[slot] = null
      return
    }
    const wheel =
      actor?.wheels[(front ? 'Front' : 'Rear') + (side < 0 ? 'L' : 'R')]
    const shoulder = wheel ? locate(wheel, patch, front) : 0
    const { p, r, load, force, loss } = patch
    const d = prev ? p.distanceTo(prev.p) : 0
    if (prev && d < 0.08) return
    const advance = prev
      ? (clock - prev.time) * (c.v + 2 * Math.abs(c.spin || 0))
      : 0
    const link =
      prev &&
      d < Math.min(7.5, 0.38 + advance * 1.65) &&
      Math.abs(prev.s - c.s) < 8
    // Project the ellipse onto the normal to its path. At ninety degrees
    // of yaw a sliding tyre prints the *length* of the patch, never a
    // folded ribbon with inside-out triangles.
    if (link) {
      sideAxis.set(prev.p.z - p.z, 0, p.x - prev.p.x).normalize()
      if (sideAxis.dot(prev.w) < 0) sideAxis.negate()
    } else sideAxis.copy(r)
    const q = sideAxis.dot(r)
    const across =
      (front ? 0.143 : 0.184) * (1 - 0.51 * shoulder) * (1 + 0.08 * loss)
    const along = 0.079 + 0.018 * load
    const width = Math.sqrt(
      q * q * across * across + Math.max(0, 1 - q * q) * along * along,
    )
    const heat = smooth(c.temperature || 85, 60, 118)
    const b = {
      p,
      s: c.s,
      time: clock,
      w: sideAxis.clone().multiplyScalar(width * 1.78),
      ink: (wet ? 0.25 : 0.69) * force * (0.8 + 0.29 * heat),
      bias:
        q *
        clamp(
          -0.009 * (c.lateral || 0) + side * (0.16 * loss + 0.32 * shoulder),
          -0.58,
          0.58,
        ),
      phase: link ? prev.phase + d : slot * 13.49,
      wet: wet ? 1 : 0,
    }
    if (link) {
      const steps = Math.ceil(d / (Math.abs(c.x) > 5.55 ? 0.16 : 0.86))
      let a = prev
      for (let j = 1; j <= steps; j++) {
        const t = j / steps
        const end =
          j === steps
            ? b
            : {
                ...b,
                p: prev.p.clone().lerp(b.p, t),
                w: prev.w.clone().lerp(b.w, t),
                s: T.MathUtils.lerp(prev.s, b.s, t),
                phase: prev.phase + d * t,
                ink: T.MathUtils.lerp(prev.ink, b.ink, t),
              }
        strip(a, end)
        a = end
      }
    }
    tails[slot] = b
  }
  function recordFrame(r, actors, wet, enabled = true) {
    if (!enabled) {
      if (snapshot) reset()
      return null
    }
    if (clock === r.elapsed) {
      display(snapshot)
      return snapshot
    }
    if (clock > r.elapsed || r.elapsed - clock > 0.185) tails.length = 0
    clock = r.elapsed
    const before = count
    for (const c of r.cars) {
      const id = 4 * c.id
      if (
        c.cleared ||
        c.finish ||
        c.pit ||
        c.v < 2 ||
        c.hop >= 0.023 ||
        !(
          c.spin ||
          c.lock > 0.145 ||
          c.drift > 0.022 ||
          c.slipRatio > 0.285 ||
          c.flat ||
          Math.abs(c.frontSlip) > 0.1 ||
          Math.abs(c.rearSlip) > 0.1
        )
      ) {
        if (tails.length > id) tails.fill(null, id, id + 4)
        continue
      }
      const actor = actors?.[c.id]
      const visible = actor?.root.visible ? actor : null
      draw(c, true, -1, id, wet, visible)
      draw(c, true, 1, id + 1, wet, visible)
      draw(c, false, -1, id + 2, wet, visible)
      draw(c, false, 1, id + 3, wet, visible)
    }
    if (count !== before || pages !== snapshot?.pages)
      snapshot = { pages, count }
    display(snapshot)
    return snapshot
  }
  return {
    record: recordFrame,
    reset,
    show: (state = snapshot) => display(state),
  }
}
