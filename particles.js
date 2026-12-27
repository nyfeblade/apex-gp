import * as T from 'three'
import { V, at, road, paint, clamp } from './base.js'
import { gap } from './race.js'
export function effects(scene) {
  const sparks = 216,
    fog = 140
  let geo = new T.BufferGeometry(),
    positions = new T.BufferAttribute(new Float32Array(sparks * 6), 3)
  let colors = new T.BufferAttribute(new Float32Array(sparks * 6), 3)
  geo.setAttribute('position', positions)
  geo.setAttribute('color', colors)
  let trail = new T.LineSegments(
    geo,
    new T.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  )
  trail.frustumCulled = false
  scene.add(trail)
  const haze = new T.BufferGeometry(),
    centers = new T.BufferAttribute(new Float32Array(fog * 3), 3)
  let size = new T.BufferAttribute(new Float32Array(fog), 1),
    opacity = new T.BufferAttribute(new Float32Array(fog), 1)
  haze.setAttribute('position', centers)
  haze.setAttribute('diameter', size)
  haze.setAttribute('strength', opacity)
  const smoke = new T.Points(
    haze,
    new T.ShaderMaterial({
      uniforms: { scale: { value: 900 } },
      transparent: true,
      depthWrite: false,
      vertexShader: `uniform float scale;attribute float diameter;attribute float strength;varying float a;
 void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;
 gl_PointSize=max(1.,scale*diameter/max(1.,-p.z));a=strength*smoothstep(.5,3.,-p.z);}`,
      fragmentShader: `varying float a;void main(){vec2 p=gl_PointCoord*2.-1.; float r=length(p);
 float cloud=.95+.164*sin(p.x*15.+cos(p.y*5.))*cos(p.y*14.+sin(p.x*7.))+.17*sin(p.y*7.-p.x*3.);
 gl_FragColor=vec4(.81,.83,.86,a*cloud*(1.-smoothstep(.0,1.,r)));}`,
    }),
  )
  smoke.frustumCulled = false
  scene.add(smoke)
  const emitters = Array.from({ length: sparks + fog }, () => ({
    p: V(),
    v: V(),
    t: 0,
    life: 0,
  }))
  let spark = 0,
    dust = 0
  function fire(c, isSmoke = false, n = 9, axle = -1.83) {
    let { p, f, r } = road(
      c.s + axle * Math.cos(c.angle + c.slip + c.rotation),
      c.x + axle * Math.sin(c.angle + c.slip + c.rotation),
      0.107,
    )
    for (let i = 0; i < n; i++) {
      let o = emitters[isSmoke ? sparks + (dust++ % fog) : spark++ % sparks]
      o.strength = c.spin ? 0.31 : axle > 0 ? 0.17 : 0.133
      o.p
        .copy(p)
        .addScaledVector(
          r,
          (Math.random() > 0.5 ? 1 : -1) *
            (isSmoke ? 0.844 : Math.random() * 0.54),
        )
      o.v
        .copy(f)
        .multiplyScalar(c.v * (isSmoke ? 0.18 : 0.42 + Math.random() * 0.45))
        .addScaledVector(r, (Math.random() - 0.5) * 6)
      o.v.y = 0.4 + Math.random() * (isSmoke ? 1.2 : 3.1)
      o.t = o.life = (isSmoke ? 0.56 : 0.13) * (1 + Math.random())
    }
  }
  // Each car leaves its own tire marks. Never bridge two cars or a replay seek.
  const scuffs = new T.BufferGeometry()
  const segments = 768,
    positionsTyre = new T.BufferAttribute(new Float32Array(segments * 18), 3)
  scuffs.setAttribute('position', positionsTyre)
  let tyreUV = []
  for (let j = 0; j < segments; j++)
    tyreUV.push(0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1)
  scuffs.setAttribute('uv', new T.Float32BufferAttribute(tyreUV, 2))
  const tyreMark = new T.Mesh(
    scuffs,
    new T.MeshBasicMaterial({
      map: paint(128, 32, (c, w, h) => {
        for (let i = 0; i < w; i++) {
          let a = Math.min(Math.abs(i), Math.abs(w - i), 14) / 14
          c.fillStyle =
            'rgba(14,15,18,' + a * (0.22 + Math.random() * 0.31) + ')'
          c.fillRect(i, 0, 1, h)
        }
      }),
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  )
  tyreMark.frustumCulled = false
  scene.add(tyreMark)
  const tails = []
  let cursor = 0
  function mark(p) {
    const tail = tails[p.id]
    if (
      (p.drift < 0.36 && !p.spin && p.lock < 0.27) ||
      p.v < 7 ||
      Math.abs(p.x) > 7.35
    ) {
      tails[p.id] = null
      return
    }
    const angle = p.angle + p.slip + p.rotation
    let t = road(
      p.s - (p.lock > 0.27 ? -1.72 : 1.804) * Math.cos(angle),
      p.x - (p.lock > 0.27 ? -1.72 : 1.804) * Math.sin(angle),
      0.014,
    )
    const across = t.r.clone().applyAxisAngle(t.u, -angle)
    const now = [-1, -0.62, 0.62, 1].map((x) =>
      t.p.clone().addScaledVector(across, x),
    )
    let d = tail ? tail[0].distanceTo(now[0]) : Infinity
    if (d < 0.09) return
    if (d < 8) {
      for (let i of [0, 2]) {
        let n = (cursor++ % segments) * 6
        for (let v of [
          tail[i],
          tail[i + 1],
          now[i],
          tail[i + 1],
          now[i + 1],
          now[i],
        ])
          positionsTyre.setXYZ(n++, v.x, v.y, v.z)
      }
      positionsTyre.needsUpdate = true
    }
    tails[p.id] = now
  }
  function update(r, dt, enabled) {
    let p = r.player
    trail.visible = smoke.visible = tyreMark.visible = enabled
    if (!enabled) return
    smoke.material.uniforms.scale.value =
      innerHeight * devicePixelRatio * (r.player2 ? 0.34 : 0.68)
    for (let c of r.cars) {
      if (
        c.finish ||
        c.cleared ||
        c.pit ||
        (Math.abs(gap(c, p)) > 96 &&
          (!r.player2 || Math.abs(gap(c, r.player2)) > 96))
      ) {
        tails[c.id] = null
        continue
      }
      mark(c)
      if (
        (c.heat > 112 || (c.retired && c.cooling > 0.36)) &&
        Math.random() < dt * 14
      )
        fire(c, true, 1)
      if (c.v < 3) continue
      if ((c.flat > 0.68 || c.scrape > 0.1) && Math.random() < dt * 15)
        fire(c, false, 4)
      const launch = r.elapsed < 1.3 && c.v < 14
      if (
        (launch ||
          c.drift > 0.28 ||
          c.spin ||
          c.lock > 0.24 ||
          c.slipRatio > 0.54 ||
          Math.abs(c.x) > 8.1) &&
        Math.random() <
          dt *
            (launch ? 6 : c.drift > 0.28 || c.spin || c.lock > 0.28 ? 52 : 10)
      )
        fire(c, true, 2, c.lock > 0.24 ? 1.72 : -1.83)
      if (
        ((c.kerb > 0.35 && c.v > 23) || c.v > 67 || (c.broken && c.v > 18)) &&
        Math.random() < dt * (c.broken ? 5.9 : 1.8)
      )
        fire(c)
    }
    for (let i = 0; i < emitters.length; i++) {
      let { p: pos, v, life, t } = emitters[i],
        k = i - sparks
      if (t <= 0) {
        if (k >= 0) {
          opacity.setX(k, 0)
          size.setX(k, 0)
        } else {
          colors.setXYZ(2 * i, 0, 0, 0)
          colors.setXYZ(2 * i + 1, 0, 0, 0)
        }
        continue
      }
      let u = t / life
      pos.addScaledVector(v, dt)
      emitters[i].t -= dt
      if (k < 0) {
        v.y -= dt * 12
        positions.setXYZ(2 * i, pos.x, pos.y, pos.z)
        positions.setXYZ(
          2 * i + 1,
          pos.x - v.x * 0.007,
          pos.y - v.y * 0.007,
          pos.z - v.z * 0.007,
        )
        colors.setXYZ(2 * i, u * 4, u * 1.82, 0.37 * u)
        colors.setXYZ(2 * i + 1, 0.34 * u, 0.082 * u, 0.014 * u)
      } else {
        centers.setXYZ(k, pos.x, pos.y, pos.z)
        opacity.setX(k, emitters[i].strength * u)
        size.setX(k, 0.59 + 2.12 * (1 - u))
      }
    }
    for (let a of [positions, colors, centers, opacity, size])
      a.needsUpdate = true
  }
  return {
    fire,
    update,
    reset() {
      trail.visible = smoke.visible = tyreMark.visible = false
      positionsTyre.array.fill(0)
      positionsTyre.needsUpdate = true
      tails.length = 0
      cursor = 0
      for (let e of emitters) e.t = 0
    },
  }
}
