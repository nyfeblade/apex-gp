import * as T from 'three'
import { V, road, sun, clamp, lerp } from './base.js'
import { edge } from './course-data.js'
import { wheelPatch } from './contact-marks.js'

const smooth = T.MathUtils.smoothstep
// A small seamless turbulence field. The RGB channels drive independent
// domain warp and density, sampled at different scales as the wake rolls.
function turbulence() {
  const n = 128,
    pixels = new Uint8Array(n * n * 4)
  let seed = 5021
  const field = new Float32Array(n * n)
  for (let i = 0; i < field.length; i++)
    field[i] = (seed = (Math.imul(seed, 1664525) + 1013904223) | 0) / 2147483648
  const sample = (x, y, mask, offset) =>
    field[((x & mask) + (y & mask) * n + offset) & (n * n - 1)]
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let i = (y * n + x) * 4
      for (let k = 0; k < 3; k++) {
        let noise = 0
        for (let freq = 4, w = 0.59; freq <= n; freq *= 2, w *= 0.595) {
          const fx = (x * freq) / n,
            fy = (y * freq) / n,
            x0 = Math.floor(fx),
            y0 = Math.floor(fy)
          const dx = smooth(fx - x0, 0, 1),
            dy = smooth(fy - y0, 0, 1)
          const m = freq - 1,
            o = k * 4139 + freq * 31
          noise +=
            w *
            lerp(
              lerp(sample(x0, y0, m, o), sample(x0 + 1, y0, m, o), dx),
              lerp(sample(x0, y0 + 1, m, o), sample(x0 + 1, y0 + 1, m, o), dx),
              dy,
            )
        }
        pixels[i + k] = clamp(128 + noise * 141, 0, 255)
      }
      pixels[i + 3] = 255
    }
  const map = new T.DataTexture(pixels, n, n)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}
const vertexShader = `
attribute vec4 centre;
attribute vec4 motion;
attribute vec4 params;
varying vec4 data;
varying vec2 coord;
varying float height;
void main(){
  vec4 p=modelViewMatrix*vec4(centre.xyz,1.);
  // Reject quads inside the camera before they cover the viewport.
  if (p.z>-.42) {
    gl_Position=vec4(0.,0.,2.,1.);
    return;
  }
  vec3 m=mat3(modelViewMatrix)*motion.xyz;
  vec2 axis=m.xy*inversesqrt(max(.0000001,dot(m.xy,m.xy)));
  if(dot(axis,axis)<.5)axis=vec2(1.,0.);
  vec2 perp=vec2(-axis.y,axis.x);
  vec2 d=position.xy*centre.w;
  data=params;
  coord=uv;
  #ifdef HOT
    if(params.w<.5){
      // Project both ends of the shutter interval. A spark travelling
      // directly towards the lens becomes a glowing point.
      d.x*=1.+length(m.xy)/centre.w;
      d.y*=max(1.,-.0016*p.z/centre.w);
      p.xyz-=.5*m;
      data.y=centre.w/(centre.w+length(m.xy));
    }
  #else
    d.x*=1.+motion.w*length(m.xy);
  #endif
  vec2 billboard=axis*d.x+perp*d.y;
  p.xy+=billboard;
  height=dot(viewMatrix[1].xy,billboard)+params.y;
  data.x*=smoothstep(.42,1.35,-p.z);
  gl_Position=projectionMatrix*p;
}
`
const fragmentShader = `
varying vec4 data;
varying vec2 coord;
varying float height;
uniform sampler2D field;
uniform vec3 lightColour;
void main(){
  vec2 q=coord*2.-1.;
  #ifdef HOT
    if(data.w<.5){
      // White hot bead, golden tail and a diffuse orange bloom.
      float tip=1.-data.y;
      float dx=(q.x-clamp(q.x,-tip,tip))/max(.001,data.y);
      float r2=q.y*q.y+dx*dx;
      float f=data.x*(.07+1.19*coord.x);
      vec3 hot=vec3(3.92,.061,.008)+vec3(2.8,1.73,.59)*f*f;
      vec3 c=(hot*exp(-36.*r2)+vec3(.85,.182,.019)*exp(-4.5*r2))*f;
      gl_FragColor=vec4(c,1.);
    }else{
      vec2 uv=vec2(q.y,coord.x);
      vec3 n=texture2D(field,uv*.52+vec2(data.z*1.7,data.y)).rgb;
      vec2 flame=vec2(q.y*(1.+coord.x)+(.5-n.x)*1.7*coord.x,q.x+.12);
      float core=max(0.,1.-dot(flame,flame)-.75*n.z);
      float heat=data.x*core;
      gl_FragColor=vec4(heat*vec3(4.,1.03*core,.11*core)+
        data.x*vec3(.6,.09,.003)*exp(-3.4*dot(q,q)),1.);
    }
  #else
    vec2 uv=q*.36+vec2(data.z,data.z*2.28);
    vec3 curl=texture2D(field,uv+vec2(data.y*.15,0.)).rgb-.5;
    vec3 n=texture2D(field,uv*1.63+.33*curl.xy-vec2(.21,.18)*data.y).rgb-.5;
    vec2 p=q+.59*curl.xy+.34*n.xy;
    float density=1.-dot(p,p)+.62*curl.z+.33*n.x;
    float billow=smoothstep(.06,1.12,density)*(1.-smoothstep(.62,1.,max(abs(q.x),abs(q.y))));
    float alpha=data.x*billow*clamp(.74+.83*n.z+.99*curl.z,.08,1.17)*smoothstep(-.04,.14,height);
    vec3 albedo=vec3(.86,.887,.947);
    if(data.w>.5)albedo=vec3(.65,.44,.238);
    if(data.w>1.5)albedo=vec3(.039,.033,.029)+.053*n.z;
    float light=.75+.54*n.z+.62*curl.y+.32*smoothstep(.12,1.2,height);
    gl_FragColor=vec4(albedo*light*lightColour,alpha);
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`
function batch(scene, map, hot, capacity) {
  const material = new T.ShaderMaterial({
    uniforms: { field: { value: map }, lightColour: { value: new T.Color() } },
    defines: hot ? { HOT: 1 } : {},
    vertexShader,
    fragmentShader,
    depthWrite: false,
    transparent: true,
    blending: hot ? T.AdditiveBlending : T.NormalBlending,
  })
  const g = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1))
  const attribute = (name) => {
    const a = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
    a.setUsage(T.DynamicDrawUsage)
    g.setAttribute(name, a)
    return a
  }
  const centre = attribute('centre'),
    motion = attribute('motion'),
    params = attribute('params')
  const mesh = new T.Mesh(g, material)
  mesh.name = hot ? 'Hot skid particles' : 'Tyre and engine plumes'
  mesh.frustumCulled = false
  mesh.renderOrder = hot ? 6 : 5
  scene.add(mesh)
  const pool = Array.from({ length: capacity }, () => ({
    p: V(),
    v: V(),
    axis: V(),
    age: 0,
    life: 0,
  }))
  let cursor = 0
  function commit(n) {
    mesh.visible = n > 0
    g.instanceCount = n
    if (n) centre.needsUpdate = motion.needsUpdate = params.needsUpdate = true
  }
  const next = () => pool[cursor++ % capacity]
  function reset() {
    for (const o of pool) o.life = 0
    cursor = 0
    commit(0)
  }
  reset()
  return {
    pool,
    centre,
    motion,
    params,
    commit,
    next,
    reset,
    light: material.uniforms.lightColour.value,
  }
}

// Rearward air drag separates the smoke from the moving car. The horizontal
// particle velocity is relative to the ground, the vertical to the local road.
export function wheelPlumes(scene, roadY) {
  const map = turbulence(),
    haze = batch(scene, map, false, 360),
    sparks = batch(scene, map, true, 272)
  const streams = new Map(),
    f = V(),
    r = V(),
    origin = V(),
    bodyForward = V(),
    bodyRight = V()
  let dt = 0,
    wet = false,
    s,
    speed,
    slope
  function random() {
    s.seed = (Math.imul(1664525, s.seed) + 1013904223) >>> 0
    return s.seed / 4294967296
  }
  // Isolate each source from game randomness and from emitters entering
  // or leaving the visibility window of either split-screen camera.
  function car(c) {
    s = streams.get(c.id)
    if (!s) {
      s = {
        seed: 7211 + c.id * 193,
        carry: new Float32Array(11),
        pulse: 0,
        rest: 0,
      }
      streams.set(c.id, s)
    }
    const track = road(c.s, c.x)
    origin.copy(track.p)
    const heading = track.yaw - (c.angle || 0)
    f.set(-Math.sin(heading), 0, -Math.cos(heading))
    r.set(-f.z, 0, f.x)
    const yaw = heading - (c.slip || 0) - (c.rotation || 0)
    bodyForward.set(-Math.sin(yaw), 0, -Math.cos(yaw))
    bodyRight.set(-bodyForward.z, 0, bodyForward.x)
    bodyForward.y = bodyForward.dot(track.f) * track.f.y
    bodyRight.y = bodyRight.dot(track.f) * track.f.y
    slope = track.f.y
    speed = c.reverse ? -c.v : c.v
  }
  function count(index, rate) {
    const n = s.carry[index] + dt * rate
    s.carry[index] = n - Math.floor(n)
    return Math.floor(n)
  }
  // Sample along the sub-frame path even on low frame rates, otherwise the
  // wake resolves into a chain of clumps above 200 km/h.
  function spawn(group, p, delay, kind) {
    const o = group.next()
    o.p.copy(p).addScaledVector(f, -speed * delay)
    o.ground = p.y - speed * delay * slope
    o.slopeX = f.x * slope
    o.slopeZ = f.z * slope
    o.age = 0
    o.step = delay
    o.kind = kind
    o.phase = random() * 6.28
    return o
  }
  function cloud(p, n, rate, side, kind = 0, exhaust = false) {
    for (let i = 0; i < n; i++) {
      const delay = (dt * (i + 0.74 * random())) / n
      const o = spawn(haze, p, delay, kind)
      const eddy = random(),
        drift = (side + 0.54 * Math.cos(o.phase)) * (0.35 + random() * 1.81)
      o.p.addScaledVector(r, 0.21 * (random() - 0.5))
      o.p.y = o.ground + (exhaust ? 0.052 : 0.074) + 0.09 * random()
      o.v
        .copy(f)
        .multiplyScalar(speed * (exhaust ? 0.28 : 0.16 + random() * 0.23))
        .addScaledVector(r, drift + random() - 0.5)
      o.v.y = exhaust ? 1.39 + 1.84 * eddy : 0.34 + 2.25 * eddy
      o.axis.copy(f).addScaledVector(r, 0.32 * (random() - 0.5))
      o.axis.y = exhaust ? 1.72 : 0.31 * (random() - 0.5)
      o.life = (exhaust ? 1.99 : 1.08) * (0.47 + 0.79 * random())
      o.size = exhaust ? 0.38 : 0.33 + 0.21 * random()
      o.grow = (exhaust ? 0.77 : 1.04) + 2.21 * random()
      o.stretch =
        (exhaust ? 0.37 : 0.72 + random() * 1.46) *
          smooth(Math.abs(speed), 0, 25) +
        0.3
      o.rate = rate * (0.41 + random() * 0.92)
    }
  }
  function shower(p, n, power, side = 0) {
    for (let i = 0; i < n; i++) {
      const o = spawn(sparks, p, random() * dt, 0)
      o.p.addScaledVector(r, (random() - 0.5) * (side ? 0.074 : 0.23))
      o.p.y = o.ground + 0.042 + 0.033 * random()
      o.v
        .copy(f)
        .multiplyScalar(speed * (0.18 + 0.61 * random()))
        .addScaledVector(
          r,
          (random() - 0.5) * (3 + 7 * power) + side * (1 + 2 * random()),
        )
      const skip = random()
      o.v.y = 0.58 + skip * skip * (2.17 + 4.35 * power)
      o.life = (0.18 + random() * 0.34) * (0.48 + 0.61 * power)
      o.size = 0.013 + random() ** 2 * 0.039
      o.rate = 0.38 + random() * 1.13
      o.shutter = 0.001 + random() ** 2 * 0.009
    }
  }
  function engine(c) {
    origin.addScaledVector(bodyForward, -1.36)
    origin.y += 0.49
    const burn =
      c.retired === 4
        ? 1 - smooth(Math.max(c.stopped || 0, c.disabled || 0), 1.6, 3.3)
        : 0
    cloud(origin, count(4, 32), burn ? 0.48 : 0.16, 0, burn ? 2 : 0, true)
    const n = count(5, 132 * burn)
    for (let i = 0; i < n; i++) {
      const o = spawn(sparks, origin, dt * random(), 1)
      o.p.addScaledVector(bodyRight, (random() - 0.5) * 0.34)
      o.p.y = o.ground + 0.08
      o.v
        .copy(f)
        .multiplyScalar(speed * 0.25 - 1.05)
        .addScaledVector(r, random() - 0.5)
      o.v.y = 0.81 + 2.55 * random()
      o.life = 0.105 + 0.18 * random()
      o.size = 0.14 + 0.32 * random()
      o.rate = burn * (0.49 + 0.85 * random())
    }
  }
  function tyres(c, launch) {
    for (let i = 0; i < 4; i++) {
      const front = i < 2,
        side = i & 1 ? 1 : -1
      const patch = wheelPatch(c, front, side, roadY)
      const dirt = patch.dirt
      const friction = smooth(patch.force, 0.048, 0.82)
      const force = Math.max(
        friction,
        dirt ? smooth(c.v, 6, 24) * 0.68 : 0,
        launch && !front ? 0.32 : 0,
      )
      if (force > 0.03 && !wet) {
        const rate = (26 + c.v * 2.55) * (0.28 + 0.72 * force)
        const power =
          force * (0.14 + 0.32 * smooth(c.v, 6, 50)) * (dirt ? 0.68 : 1)
        cloud(patch.p, count(i, rate), power, side, dirt ? 1 : 0)
      }
      if (!dirt && patch.loss > 0.68 && c.v > 9) {
        const metal = smooth(patch.loss, 0.68, 1) * smooth(c.v, 9, 54)
        shower(patch.p, count(6 + i, metal * 264), metal, side)
      }
    }
  }
  function emit(c, elapsed) {
    if (!dt) return
    const leaking = c.heat > 112 || (c.retired && c.cooling > 0.36)
    const grounded = c.v > 3 && !(c.hop > 0.022)
    const launch = elapsed < 1.3 && c.v < 14 && c.throttle > 0.85 && c.a > 7
    const scrub =
      grounded &&
      (!wet || c.flat > 0.68) &&
      (c.lock > 0.15 ||
        c.drift > 0.085 ||
        c.slipRatio > 0.3 ||
        c.spin ||
        c.flat > 0.18 ||
        Math.abs(c.frontSlip) > 0.127 ||
        Math.abs(c.rearSlip) > 0.127 ||
        Math.abs(c.x) > edge - 0.8 ||
        launch)
    const contact =
      grounded &&
      c.v > 17 &&
      (c.kerb > 0.15 || c.v > 68 || c.floor > 0.27 || c.scrape > 0.1)
    if (!leaking && !scrub && !contact) return
    car(c)
    if (scrub) tyres(c, launch)
    if (contact) {
      // Skid blocks bottom intermittently at speed and on kerb strikes.
      // Spawn several shards in the same strike, then leave a dark gap.
      const load = smooth(c.v, 66, 91)
      const drag = Math.max(
        (c.kerb || 0) * smooth(c.v, 17, 44),
        c.floor || 0,
        c.scrape || 0,
      )
      const power = clamp(Math.max(load * 0.84, drag), 0, 1) * (wet ? 0.64 : 1)
      s.rest -= dt
      if (s.rest <= 0 && power > 0.025) {
        s.rest = (0.046 + 0.15 * random()) / Math.max(power, 0.34)
        s.pulse = (0.029 + 0.074 * random()) * power
      }
      if (s.pulse > 0) {
        const rate = (650 + 1100 * power) * Math.min(1, s.pulse / dt)
        s.pulse -= dt
        const offset = ((c.kerbR || 0) - (c.kerbL || 0)) * 0.36
        const point = origin
          .clone()
          .addScaledVector(bodyForward, -1.17)
          .addScaledVector(bodyRight, offset)
        point.y = roadY?.(c.s, point.x, point.z) ?? point.y
        shower(point, count(10, rate), power)
      }
    }
    if (leaking) engine(c)
  }
  function begin(r, delta) {
    dt = clamp(delta, 0, 0.09)
    wet =
      r.weather === 2 ||
      !!(scene.parent?.userData.rainLens || scene.userData.rainLens)
    if (wet) haze.light.setRGB(0.7, 0.74, 0.8)
    else if (r.weather === 1 || sun.y < 0.2) haze.light.setRGB(1, 0.79, 0.57)
    else haze.light.setRGB(1, 1, 1)
  }
  const groups = [haze, sparks]
  function draw() {
    for (const group of groups) {
      let i = 0
      for (const o of group.pool) {
        if (o.age >= o.life) continue
        const d = o.step ?? dt
        o.step = null
        o.age += d
        const t = o.age / o.life
        if (t >= 1) continue
        const heat = group === sparks
        const { p, v } = o
        const decay = heat ? 1.83 : 5.75
        const damp = Math.exp(-decay * d),
          step = (1 - damp) / decay
        const lift = (v.x * o.slopeX + v.z * o.slopeZ) * step
        p.x += v.x * step
        p.z += v.z * step
        o.ground += lift
        p.y += lift + v.y * d
        v.x *= damp
        v.z *= damp
        if (heat) {
          if (!o.kind) {
            v.y -= d * (9.81 + v.y * 1.9)
            if (p.y < o.ground + 0.012) {
              p.y = o.ground + 0.012
              v.y = Math.abs(v.y) * 0.58
              v.x *= 0.73
              v.z *= 0.73
            }
          }
          const shutter = o.kind ? 0.81 : o.shutter
          group.motion.setXYZW(
            i,
            v.x * shutter,
            v.y * shutter,
            v.z * shutter,
            0,
          )
          group.centre.setXYZW(i, p.x, p.y, p.z, o.size * (1 - 0.52 * t))
          group.params.setXYZW(i, o.rate * (1 - t * t), t, o.phase, o.kind)
        } else {
          const height = p.y - o.ground
          p.x += d * (0.6 + 0.4 * Math.sin(o.phase + t * 6))
          p.z += d * 0.34
          group.centre.setXYZW(i, p.x, p.y, p.z, o.size + o.grow * o.age)
          const a = o.axis
          group.motion.setXYZW(
            i,
            a.x,
            a.y + 0.34 * t * Math.sin(o.phase + t * 5),
            a.z,
            o.stretch * (1 - t),
          )
          group.params.setXYZW(
            i,
            o.rate * (1 - smooth(t, 0.05, 1)),
            height,
            o.phase,
            o.kind,
          )
        }
        i++
      }
      group.commit(i)
    }
  }
  function fire(c, isSmoke = false, n = 9, axle = -1.83) {
    car(c)
    origin.addScaledVector(bodyForward, axle)
    if (isSmoke) {
      for (let i = 0; i < n; i++)
        cloud(
          wheelPatch(c, axle > 0, i & 1 ? 1 : -1, roadY).p,
          1,
          0.35,
          i & 1 ? 1 : -1,
        )
    } else shower(origin, n, 0.8)
  }
  function reset() {
    haze.reset()
    sparks.reset()
    streams.clear()
    dt = 0
  }
  return { begin, emit, draw, fire, reset }
}
