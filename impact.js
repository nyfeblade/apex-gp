import { swatch } from './livery.js'
import * as T from 'three'
import { V, clamp, road, TAU, paint } from './base.js'
import { panels, limitAt } from './collisions.js'
import { gap } from './race.js'

// All debris comes from the incident log. Simulate rigid pieces at a fixed
// rate from each impact so a replay seek reconstructs the same bounce.
export function destruction(scene, cars, notify) {
  const active = new Map(),
    foam = new T.Object3D()
  const max = 512
  const shape = new T.Shape()
  shape.moveTo(-0.53, -0.16)
  shape.lineTo(-0.41, 0.39)
  shape.lineTo(0.06, 0.51)
  shape.lineTo(0.47, 0.21)
  shape.lineTo(0.24, -0.25)
  shape.lineTo(-0.18, -0.43)
  shape.closePath()
  const chip = new T.ExtrudeGeometry(shape, {
    depth: 0.064,
    bevelEnabled: false,
  })
  const shards = new T.InstancedMesh(
    chip,
    new T.MeshStandardMaterial({
      metalness: 0.24,
      roughness: 0.39,
      side: T.DoubleSide,
    }),
    max,
  )
  shards.castShadow = shards.receiveShadow = true
  const fade = paint(64, 64, (c, w, h) => {
    const grd = c.createRadialGradient(32, 32, 4, 32, 32, 32)
    grd.addColorStop(0, '#151018db')
    grd.addColorStop(0.52, '#16101972')
    grd.addColorStop(1, '#14101800')
    c.fillStyle = grd
    c.fillRect(0, 0, 64, 64)
  })
  const shadows = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      map: fade,
      depthWrite: false,
      transparent: true,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
    max + 48,
  )
  ;[shards, shadows].forEach((m) => {
    m.count = 0
    m.frustumCulled = false
    scene.add(m)
    m.instanceMatrix.setUsage(T.DynamicDrawUsage)
  })
  // Billboards use several octaves of noise to give each cloud soft,
  // irregular edges. World-sized quads stay legible in long lens shots.
  const clouds = new T.InstancedMesh(
    new T.PlaneGeometry(),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 v;varying float opacity;varying vec3 tint;
   void main(){
     v=uv*2.-1.;vec4 p=modelViewMatrix*instanceMatrix[3];
     vec2 a=instanceMatrix[0].xy;mat2 rot=mat2(a.x,a.y,-a.y,a.x);
     p.xy+=rot*position.xy*vec2(1.28,1.);
     opacity=instanceMatrix[2].z*smoothstep(.28,2.2,-p.z);tint=instanceColor;
     gl_Position=projectionMatrix*p;
   }`,
      fragmentShader: `varying vec2 v;varying float opacity;varying vec3 tint;
   float hash(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
   float n(vec2 p){vec2 f=fract(p),i=floor(p);f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
   void main(){
    vec2 p=v*2.8;float r=dot(v,v);if(r>1.)discard;
    float cloud=.49*n(p)+.26*n(p*2.34)+.15*n(p*5.23)+.10*n(p*11.47);
    float a=clamp(1.28-r*1.53+.75*(cloud-.55),0.,1.)*opacity*(.28+cloud*.9);
    gl_FragColor=vec4(tint*(.69+cloud*.48+v.y*.13),a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`,
    }),
    192,
  )
  clouds.setColorAt(0, new T.Color(0xffffff))
  clouds.frustumCulled = false
  clouds.count = 0
  clouds.renderOrder = 7
  scene.add(clouds)
  const span = new T.InstancedMesh(
    new T.BoxGeometry(1, 1, 1),
    new T.MeshBasicMaterial({
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
    1100,
  )
  span.count = 0
  span.frustumCulled = false
  span.renderOrder = 9
  scene.add(span)
  const tmpColor = new T.Color(),
    axis = V(0, 0, 1),
    z = V()
  function spawn(e, quality) {
    let seed =
      ((e.id * 723109 + Math.round(e.t * 1680)) ^
        (e.contacts?.[0]?.seed ?? 0)) >>>
      0
    const rnd = () =>
      (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
    const rnd2 = () => rnd() * 2 - 1
    const source = road(e.s, e.x, 0.24)
    const level = clamp((e.force - 1.75) / 15, 0, 1)
    const cast = [0.25, 0.62, 1][quality]
    const items = []
    const garage = cars()
    const carbon = new T.Color(0.013, 0.014, 0.021),
      metal = new T.Color(0.33, 0.3, 0.27)

    // Freeze the contact frame, not the car's live pose. A seek may start
    // several seconds after the cars have spun, stopped or been recovered.
    const owners = e.ids.map((id, i) => {
      const actor = garage?.[id]
      const body = e.bodies?.[i] || e.parts.find((p) => p.id === id)
      const hit = e.contacts?.[i]
      const basis = body
        ? road(body.s, body.x, 0.012 + (body.hop || 0))
        : source
      const q = new T.Quaternion().setFromEuler(
        new T.Euler(basis.pitch, basis.yaw - (body?.angle || 0), 0, 'YXZ'),
      )
      const point = hit
        ? V(hit.x, hit.y, hit.z).applyQuaternion(q).add(basis.p)
        : source.p.clone()
      const side = (i ? 1 : -1) * e.side
      const normal = hit
        ? V(hit.nx, hit.ny, hit.nz).applyQuaternion(q)
        : !e.wall && e.end
          ? basis.f.clone().multiplyScalar(i ? 1 : -1)
          : basis.r.clone().multiplyScalar(side)
      normal.normalize()
      const drift = hit
        ? V(hit.dx, hit.dy, hit.dz).applyQuaternion(q)
        : basis.f.clone().negate()
      // Only tangential slip can drag a broken edge along the other skin.
      drift.addScaledVector(normal, -drift.dot(normal)).normalize()
      const speed = body?.vs ?? body?.v ?? e.speed
      const travel = basis.f
        .clone()
        .multiplyScalar(speed)
        .addScaledVector(basis.r, body?.dx || 0)
        .addScaledVector(basis.u, body?.hopV || 0)
      const angular = basis.u
        .clone()
        .multiplyScalar(
          -(body?.spin || 0) - (body?.bodyRate ?? body?.yawRate ?? 0),
        )
      return {
        id,
        actor,
        team: actor?.team,
        basis,
        q,
        travel,
        angular,
        point,
        normal,
        drift,
        scuff: clamp(hit?.rub ?? e.rub ?? 0, 0, 94),
        tint: new T.Color(swatch[actor?.team] ?? e.colors[i] ?? e.colors[0]),
      }
    })
    const load = clamp(e.dv ?? e.force, 0, 55)
    function detach(owner, name) {
      const { actor, basis, travel, angular, point, normal, drift, scuff } =
        owner
      // Request the owner's clean, high-resolution group. Never sample a
      // hidden, previously bent LOD or replace its maps with a default paint.
      const section = actor?.panelSource(name)
      if (!section) return
      const q = owner.q.clone()
      const inverse = q.clone().invert()
      const local = point.clone().sub(basis.p).applyQuaternion(inverse)
      const inward = normal.clone().applyQuaternion(inverse)
      const bounds = new T.Box3().setFromObject(section)
      if (bounds.isEmpty()) return
      const at = bounds.clampPoint(local, V())
      const proximity = 1 / (1 + 2.8 * at.distanceToSquared(local))
      const strength = (0.23 + 0.77 * proximity) * level
      // Crumple the impacted edge of all adjacent skins coherently. The
      // panel owns these small geometry copies, never the paint or textures.
      const axis = V()
      section.traverse((o) => {
        if (!o.isMesh) return
        const g = (o.geometry = o.geometry.clone())
        const p = g.attributes.position
        for (let j = 0; j < p.count; j++) {
          const v = axis.fromBufferAttribute(p, j)
          const dist = v.distanceToSquared(at)
          const crush = strength * Math.exp(-dist / (0.036 + 0.115 * strength))
          const ridge = Math.sin(63 * v.z + 43 * v.x + 21 * v.y)
          v.addScaledVector(inward, crush * (0.116 + 0.021 * ridge))
          v.y += crush * (0.032 * ridge + 0.024)
          p.setXYZ(j, v.x, v.y, v.z)
        }
        // The packed normals are normalized bytes. Rebuild in floats so
        // the tiny triangles at a torn edge retain their specular lighting.
        g.deleteAttribute('normal')
        g.computeVertexNormals()
        g.computeBoundingBox()
        g.computeBoundingSphere()
      })
      bounds.setFromObject(section)
      const center = bounds.getCenter(V()),
        half = bounds.getSize(V()).multiplyScalar(0.5)
      const mesh = new T.Group()
      section.position.sub(center)
      mesh.add(section)
      scene.add(mesh)

      const offset = center.applyQuaternion(q)
      const pos = basis.p.clone().add(offset)
      const arm = at.applyQuaternion(q).sub(offset)
      const impulse = normal
        .clone()
        .multiplyScalar(load * (0.78 + 0.29 * proximity))
        .addScaledVector(
          drift,
          Math.min(scuff * 0.46, load * 0.37) * (0.55 + 0.45 * proximity),
        )
        .addScaledVector(
          basis.u,
          Math.min(
            7.8,
            Math.sqrt(load) * (0.35 + rnd() * 0.68 + strength * 0.67),
          ),
        )
      const vel = travel
        .clone()
        .add(V().crossVectors(angular, offset))
        .add(impulse)
      const inertia = Math.max(0.04, half.lengthSq() / 3)
      const omega = arm
        .cross(impulse)
        .multiplyScalar((0.43 + 0.37 * proximity) / inertia)
        .add(angular)
        .clampLength(0, 29)
      items.push({
        pos,
        vel,
        mesh,
        q,
        half,
        omega,
        inertia,
        s: e.s + z.copy(pos).sub(source.p).dot(source.f),
        floor: basis.p.y - 0.012,
      })
    }
    for (const lost of e.parts) {
      const owner = owners.find((o) => o.id === lost.id)
      if (!owner) continue
      for (let i = 0; i < panels.length; i++)
        if (lost.bits & (1 << i)) detach(owner, panels[i])
    }
    // Chips inherit the local surface velocity (including yaw) and scatter
    // from each participant's side of the contact, not a common midpoint.
    for (let i = 0; i < Math.round((1 + 113 * level ** 1.28) * cast); i++) {
      const owner = owners[Math.floor(rnd() * owners.length)]
      const { point, basis, normal, travel, angular, drift, scuff } = owner
      const scale = 0.035 + rnd() ** 2 * (0.061 + level * 0.24)
      const radius = scale * 0.076
      const spread = rnd2() * (0.055 + 0.22 * level)
      const tangent = V().crossVectors(basis.u, normal).normalize()
      const pos = point
        .clone()
        .addScaledVector(tangent, spread)
        .addScaledVector(basis.u, rnd2() * 0.062)
        .addScaledVector(normal, radius + 0.025 * rnd())
      const vel = V()
        .crossVectors(angular, z.copy(pos).sub(basis.p))
        .add(travel)
        .addScaledVector(normal, load * (0.71 + 0.78 * rnd()))
        .addScaledVector(drift, Math.min(scuff, load) * rnd() * 0.75)
        .addScaledVector(tangent, rnd2() * (1 + level * 6))
        .addScaledVector(basis.u, (1.2 + level * 8) * rnd())
      const rot = V(rnd2(), rnd2(), rnd2()).normalize()
      items.push({
        pos,
        vel,
        scale,
        radius,
        rot,
        s: e.s + z.copy(pos).sub(source.p).dot(source.f),
        q: owner.q
          .clone()
          .premultiply(deltaQ.setFromAxisAngle(rot, rnd() * TAU)),
        tint: rnd() < 0.49 ? carbon : rnd() < 0.13 ? metal : owner.tint,
        mass: scale / 0.4,
        phase: rnd(),
        spin: (7 + 33 * rnd()) * (0.6 + level),
        floor: source.p.y - 0.24,
      })
    }
    let sparks = [],
      smoke = []
    for (let i = 0; i < Math.round((2 + 109 * level ** 1.45) * cast); i++) {
      const plume = rnd() > 0.7
      sparks.push({
        life: 0.09 + rnd() * 0.29 + 0.44 * level * rnd(),
        ahead: e.speed * (0.22 + 0.83 * rnd()) + rnd2() * 13,
        side: (e.wall ? -e.side : Math.sign(rnd2())) * rnd() * (4 + level * 9),
        up: (plume ? 1.15 : 6.7) * rnd() * (0.52 + level),
        width: 0.005 + rnd() * 0.009,
        delay: rnd() * 0.136,
      })
    }
    const grey = new T.Color(0.64, 0.66, 0.69),
      dark = new T.Color(0.276, 0.262, 0.253),
      dust = new T.Color(0.53, 0.444, 0.361)
    for (let i = 0; i < Math.round((1 + 37 * level ** 1.48) * cast); i++) {
      const delay = rnd() * 0.46
      smoke.push({
        delay,
        life: 0.59 + rnd() * (1.1 + 1.8 * level),
        side:
          (e.wall ? -e.side : Math.sign(rnd2())) * rnd() * (1.4 + level * 3),
        ahead: e.speed * (0.04 + rnd() * 0.32),
        height: 0.2 + rnd() * 1.8,
        angle: rnd() * TAU,
        size: (0.57 + rnd()) * (0.48 + level * 0.95),
        opacity: 0.18 + 0.29 * rnd(),
        spin: rnd2() * 0.87,
        tint: e.wall && rnd() < 0.27 ? dust : rnd() < 0.26 ? dark : grey,
      })
    }
    return { source, owners, e, smoke, items, sparks, age: 0 }
  }
  const deltaQ = new T.Quaternion()
  const tick = 1 / 90
  // Resolve a wing against the road and rails at the supporting corner
  // of its oriented bounds. An off-centre rebound changes its tumble.
  const localNormal = V(),
    arm = V(),
    torque = V(),
    tangent = V(),
    inward = V()
  function rebound(a, n, distance) {
    const { q, half, vel, omega, inertia } = a
    localNormal.copy(n).applyQuaternion(deltaQ.copy(q).invert())
    const reach =
      Math.abs(localNormal.x) * half.x +
      Math.abs(localNormal.y) * half.y +
      Math.abs(localNormal.z) * half.z
    if (distance >= reach) return false
    a.pos.addScaledVector(n, reach - distance)
    // A broad face settles on multiple points. Move the lever toward
    // the centre of a nearly level face instead of flipping corners.
    arm
      .set(
        -half.x * clamp(localNormal.x * 19, -1, 1),
        -half.y * clamp(localNormal.y * 19, -1, 1),
        -half.z * clamp(localNormal.z * 19, -1, 1),
      )
      .applyQuaternion(q)
    torque.crossVectors(arm, n)
    const closing = -(vel.dot(n) + omega.dot(torque))
    if (closing > 0) {
      const bounce = closing > 1 ? 1.24 : 1
      const push = (closing * bounce) / (1 + torque.lengthSq() / inertia)
      vel.addScaledVector(n, push)
      omega.addScaledVector(torque, push / inertia)
      tangent.crossVectors(omega, arm).add(vel)
      tangent.addScaledVector(n, -tangent.dot(n))
      const slip = tangent.length()
      if (slip > 0.001) {
        tangent.multiplyScalar(-1 / slip)
        torque.crossVectors(arm, tangent)
        const drag = Math.min(
          0.58 * push,
          slip / (1 + torque.lengthSq() / inertia),
        )
        vel.addScaledVector(tangent, drag)
        omega.addScaledVector(torque, drag / inertia)
      }
    }
    omega.multiplyScalar(0.91)
    return true
  }
  function integrate(a) {
    if (a.asleep) return
    a.vel.y -= tick * 9.81
    if (a.mesh) {
      const spin = a.omega.length()
      if (spin > 0.00001) {
        z.copy(a.omega).multiplyScalar(1 / spin)
        a.q.premultiply(deltaQ.setFromAxisAngle(z, spin * tick)).normalize()
      }
      a.omega.multiplyScalar(1 - 0.28 * tick)
      const broadside = Math.abs(z.set(0, 1, 0).applyQuaternion(a.q).dot(a.vel))
      a.vel.multiplyScalar(Math.exp(-tick * (0.11 + 0.018 * broadside)))
    } else {
      a.vel.multiplyScalar(1 - tick * (0.73 - 0.49 * a.mass))
      a.q.premultiply(deltaQ.setFromAxisAngle(a.rot, a.spin * tick))
    }
    a.pos.addScaledVector(a.vel, tick)
    const ground = road(a.s),
      offset = z.copy(a.pos).sub(ground.p)
    const ds = offset.dot(ground.f)
    a.s += ds
    a.floor = ground.p.y + ground.f.y * ds
    const x = offset.dot(ground.r),
      wall = limitAt(a.s, x) - 0.026
    if (a.mesh) {
      const height = offset.dot(ground.u)
      rebound(
        a,
        inward.copy(ground.r).multiplyScalar(x > 0 ? -1 : 1),
        wall - Math.abs(x),
      )
      if (rebound(a, ground.u, height)) {
        a.vel.multiplyScalar(0.986)
        if (a.vel.lengthSq() < 0.045 && a.omega.lengthSq() < 0.1)
          a.asleep = true
      }
      return
    }
    if (Math.abs(x) > wall - a.radius) {
      a.pos.addScaledVector(ground.r, Math.sign(x) * (wall - a.radius) - x)
      const side = a.vel.dot(ground.r)
      if (x * side > 0) a.vel.addScaledVector(ground.r, -1.48 * side)
      a.vel.multiplyScalar(0.85)
    }
    const radius = a.radius
    if (a.pos.y < a.floor + radius) {
      a.pos.y = a.floor + radius
      const vn = a.vel.dot(ground.u)
      if (vn < 0) a.vel.addScaledVector(ground.u, -1.34 * vn)
      a.vel.multiplyScalar(Math.abs(vn) > 1 ? 0.75 : 0.934)
      a.spin *= 0.88
      if (a.vel.lengthSq() < 0.11 && Math.abs(vn) < 0.3) {
        a.asleep = true
        a.spin = 0
      }
    }
  }
  function remove(o) {
    for (const part of o.items)
      if (part.mesh) {
        scene.remove(part.mesh)
        part.mesh.traverse((node) => {
          if (node.isMesh) node.geometry.dispose()
        })
      }
  }
  let prior = -1
  function reset() {
    for (const o of active.values()) remove(o)
    prior = -1
    active.clear()
    shards.count = span.count = shadows.count = clouds.count = 0
  }
  function draw(r, quality) {
    const t = r.elapsed
    if (r.seek || t < prior - 0.001) reset()
    // The garage can swap the hero's paint in place, or replace the
    // actor altogether between runs. Reconstruct from the new owner.
    const garage = cars()
    for (const [id, entry] of active) {
      if (
        entry.owners.some(
          (o) => o.actor !== garage?.[o.id] || o.team !== o.actor?.team,
        )
      ) {
        remove(entry)
        active.delete(id)
      }
    }
    for (const e of r.incidents || []) {
      const previous = active.get(e.id)
      if (
        previous &&
        previous.e !== e &&
        (previous.e.t !== e.t ||
          previous.e.contacts?.[0]?.seed !== e.contacts?.[0]?.seed)
      ) {
        remove(previous)
        active.delete(e.id)
      }
      if (
        e.t > t ||
        t - e.t > 8 ||
        active.has(e.id) ||
        (Math.abs(gap(e, r.player)) > 139 &&
          (!r.player2 || Math.abs(gap(e, r.player2)) > 139))
      )
        continue
      active.set(e.id, spawn(e, quality))
      if (!r.seek && e.t > prior && t - e.t < 0.125) notify(e, r)
    }
    prior = t
    shards.count = span.count = shadows.count = clouds.count = 0
    for (const [id, o] of active) {
      const { source: b, e } = o,
        age = t - e.t
      if (age > 8 || age < -0.00001) {
        remove(o)
        active.delete(id)
        continue
      }
      while (o.age + tick <= age + 0.00000001) {
        for (const a of o.items) integrate(a)
        o.age += tick
      }
      const fade = clamp((8 - age) / 1.6, 0, 1)
      for (const a of o.items) {
        if (a.mesh) {
          a.mesh.position.copy(a.pos)
          a.mesh.quaternion.copy(a.q)
          a.mesh.scale.setScalar(fade)
        } else if (shards.count < max) {
          foam.position.copy(a.pos)
          foam.quaternion.copy(a.q)
          foam.scale
            .set(1, 0.29 + 0.7 * a.phase, 0.37)
            .multiplyScalar(a.scale * fade)
          foam.updateMatrix()
          shards.setColorAt(shards.count, a.tint)
          shards.setMatrixAt(shards.count++, foam.matrix)
        }
        if (shadows.count < max + 48) {
          const scale = (a.mesh ? 1.29 : a.scale * 1.4) * fade
          foam.position.set(a.pos.x, a.floor + 0.013, a.pos.z)
          foam.rotation.set(0, 0, 0)
          foam.scale.set(scale, 1, scale * 0.74)
          foam.updateMatrix()
          shadows.setMatrixAt(shadows.count++, foam.matrix)
        }
      }
      if (age < 1.25)
        for (const a of o.sparks) {
          const d = age - a.delay,
            f = 1 - d / a.life
          if (d < 0 || f <= 0 || span.count >= 1100) continue
          let y = 0.04 + a.up * d - 6.38 * d * d
          foam.position
            .copy(b.p)
            .addScaledVector(b.f, d * a.ahead)
            .addScaledVector(b.r, d * a.side)
          foam.position.y +=
            y < -0.205 ? -0.2 + Math.abs(Math.sin(27 * d)) * 0.095 * f : y
          z.copy(b.f).multiplyScalar(a.ahead).addScaledVector(b.r, a.side)
          z.y += a.up - d * 11
          const l = Math.min(0.57, z.length() * 0.012)
          foam.quaternion.setFromUnitVectors(axis, z.normalize())
          foam.scale.set(a.width, a.width, l * (0.42 + f))
          foam.updateMatrix()
          span.setColorAt(
            span.count,
            tmpColor.setRGB(7.9 * f, 2.45 * f * f, 0.36 * f ** 3),
          )
          span.setMatrixAt(span.count++, foam.matrix)
        }
      for (const a of o.smoke) {
        let d = age - a.delay,
          ratio = d / a.life
        if (ratio < 0 || ratio >= 1 || clouds.count >= 192) continue
        let scale = (0.48 + Math.sqrt(d) * 2.56) * a.size
        foam.position
          .copy(b.p)
          .addScaledVector(b.f, a.ahead * (1 - Math.exp(-d * 2.16)) * 0.68)
          .addScaledVector(b.r, a.side * (0.22 + d * 0.91))
        foam.position.y += d * a.height
        foam.rotation.set(0, 0, a.angle + a.spin * d)
        foam.scale.set(
          scale,
          scale,
          a.opacity * (1 - ratio) ** 1.7 * clamp(d / 0.12, 0, 1),
        )
        foam.updateMatrix()
        clouds.setColorAt(clouds.count, a.tint)
        clouds.setMatrixAt(clouds.count++, foam.matrix)
      }
    }
    for (const obj of [shards, span, shadows, clouds])
      if (obj.count) {
        obj.instanceMatrix.needsUpdate = true
        if (obj.instanceColor) obj.instanceColor.needsUpdate = true
      }
  }
  return { draw, reset }
}
