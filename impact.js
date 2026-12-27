import { swatch } from './livery.js'
import * as T from 'three'
import { V, clamp, road, TAU, sun } from './base.js'
import { panels, limitAt } from './collisions.js'
import { impactLayers } from './impact-layers.js'
import { gap } from './race.js'

// All debris comes from the incident log. Simulate rigid pieces at a fixed
// rate from each impact so a replay seek reconstructs the same bounce.
export function destruction(scene, cars, notify) {
  const active = new Map(),
    foam = new T.Object3D()
  const max = 512
  const { shards, shadows, clouds, span } = impactLayers(scene, max)
  const up = V(0, 1, 0)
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
        const p = g.attributes.position,
          c = g.attributes.color
        for (let j = 0; j < p.count; j++) {
          const v = axis.fromBufferAttribute(p, j)
          const dist = v.distanceToSquared(at)
          const crush = strength * Math.exp(-dist / (0.036 + 0.115 * strength))
          const ridge = Math.sin(63 * v.z + 43 * v.x + 21 * v.y)
          v.addScaledVector(inward, crush * (0.116 + 0.021 * ridge))
          v.y += crush * (0.032 * ridge + 0.024)
          p.setXYZ(j, v.x, v.y, v.z)
          // A crushed skin catches carbon transfer and loses its polished
          // finish in the folds. Only tint the detached geometry copy.
          if (c && crush > 0.012) {
            const factor = 1 - Math.min(0.87, crush * (0.88 + 0.39 * ridge))
            c.setXYZ(
              j,
              c.getX(j) * factor,
              c.getY(j) * factor,
              c.getZ(j) * factor,
            )
          }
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
        up: basis.u.clone(),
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
        up: basis.u.clone(),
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
    // The contact is moving down the road during the brief compression.
    // Release hot swarf behind that point. A hard stop sheds its energy
    // sooner than a long, shallow scrape along the rail.
    const sparks = [],
      smoke = []
    const rub = clamp((e.rub || 0) / 72, 0, 1)
    const sweep = e.wall
      ? source.f
          .clone()
          .multiplyScalar(owners[0].travel.dot(source.f) * (1 - 0.62 * level))
      : owners[0].travel
          .clone()
          .lerp(owners[1]?.travel || owners[0].travel, 0.5)
    const duration = e.wall ? 0.052 + 0.084 * rub * (1 - level) : 0.058
    const pressure = clamp((e.kJ || 0) / 155, 0, 1)
    const flux = level * 0.74 + rub * 0.46
    const count = Math.round((2 + 136 * flux ** 1.4) * cast)
    function streak(start, vel, delay, energy) {
      const slip = vel.dot(source.u)
      vel.addScaledVector(source.u, -slip)
      const height = z.copy(start).sub(source.p).dot(source.u) + 0.24
      sparks.push({
        start,
        vel,
        up: slip,
        height: Math.max(0.015, height),
        life: 0.068 + (0.116 + 0.39 * energy) * rnd(),
        width: 0.0023 + 0.0044 * rnd() ** 2,
        drag: 0.75 + rnd() * 2.84,
        delay,
        intensity: (0.54 + rnd() * 0.78) * (0.65 + 0.48 * energy),
      })
    }
    for (let i = 0; i < count; i++) {
      const owner = owners[i % owners.length]
      const { point, normal } = owner
      const delay = rnd() ** 1.6 * duration
      const start = point
        .clone()
        .addScaledVector(sweep, delay)
        .addScaledVector(source.u, 0.042 * rnd2())
        .addScaledVector(normal, e.wall ? 0.13 : 0.044)
        .addScaledVector(source.f, rnd2() * 0.17)
      const skater = rnd() < 0.56
      const vel = sweep
        .clone()
        .multiplyScalar((e.wall ? 1 + 1.68 * level : 1) * (0.08 + 0.94 * rnd()))
        .addScaledVector(normal, (0.7 + level * 11) * rnd())
        .addScaledVector(source.r, (e.wall ? 0 : rnd2()) * (1 + level * 13))
        .addScaledVector(source.f, rnd2() * (1 + level * 12))
        .addScaledVector(
          source.u,
          (rnd() - 0.22) * (skater ? 3.8 : 5.2 + 5.6 * level),
        )
      streak(start, vel, delay, flux)
    }
    // A second, smaller spray can only originate at a real supporting
    // corner when a detached panel strikes the asphalt. Use the fixed tick
    // and the same incident seed for both live and replay reconstruction.
    function graze(a, age, closing, across) {
      if (
        age > 1.35 ||
        age < (a.nextBurst || 0) ||
        sparks.length >= count + 56 * cast
      )
        return
      const speed = a.vel.length()
      if (speed < 8) return
      a.nextBurst = age + 0.095
      const strength = clamp((speed * closing) / 144, 0.1, 1)
      // Outside the hard shoulder a wing can dig into turf or gravel.
      // Keep glowing skid fragments on the hard surface.
      const onRoad = Math.abs(across) <= 8.61
      // Lift a puff of dust where the edge drags.
      if ((!onRoad || strength > 0.24) && smoke.length < 68) {
        smoke.push({
          seed: age * 71,
          spin: 0.26,
          origin: a.pos.clone().add(arm).addScaledVector(a.up, 0.065),
          velocity: a.vel.clone().multiplyScalar(0.21),
          delay: age,
          height: 0.065,
          rise: 0.28,
          life: 0.34 + strength * 0.5,
          angle: age * 17,
          opacity: onRoad ? 0.27 : 0.46,
          size: (onRoad ? 0.5 : 0.9) + 0.31 * strength,
          tint: grit,
        })
      }
      if (!onRoad) return
      const n = Math.ceil((2 + 13 * strength) * cast)
      for (let i = 0; i < n; i++) {
        const start = a.pos
          .clone()
          .add(arm)
          .addScaledVector(a.up, 0.016)
          .addScaledVector(source.r, 0.045 * rnd2())
        const vel = a.vel
          .clone()
          .multiplyScalar(0.2 + 0.62 * rnd())
          .addScaledVector(source.r, rnd2() * 3.5)
          .addScaledVector(source.f, rnd2() * 4)
          .addScaledVector(source.u, 0.13 + 1.95 * rnd())
        streak(start, vel, age + 0.021 * rnd(), strength * 0.77)
      }
    }
    const grit = new T.Color(0.42, 0.342, 0.244),
      grey = new T.Color(0.58, 0.6, 0.631),
      resin = new T.Color(0.132, 0.124, 0.118)
    const runoff = Math.abs(e.x) > 9.3
    for (
      let i = 0;
      i < Math.round((2 + 44 * level ** 1.27 + 6 * rub) * cast);
      i++
    ) {
      const owner = owners[i % owners.length]
      const delay = rnd() ** 1.55 * (0.076 + 0.26 * level)
      const coarse = rnd() < 0.36
      const origin = owner.point
        .clone()
        .addScaledVector(sweep, delay * 0.92)
        .addScaledVector(owner.normal, e.wall ? 0.13 : 0.055)
      const velocity = sweep
        .clone()
        .multiplyScalar(0.025 + 0.43 * rnd())
        .addScaledVector(owner.normal, rnd() * (1.4 + 5.4 * level))
        .addScaledVector(source.r, (e.wall ? 0 : rnd2()) * (1.3 + level * 4))
      smoke.push({
        origin,
        velocity,
        delay,
        height: Math.max(
          0.06,
          z.copy(origin).sub(source.p).dot(source.u) + 0.24,
        ),
        life: 0.5 + rnd() * (1.15 + 1.82 * level),
        rise: 0.16 + (coarse ? 0.45 : 1.6) * rnd(),
        angle: rnd() * TAU,
        seed: rnd() * 45,
        size: (0.63 + rnd() * 0.87) * (0.42 + level * 0.71 + 0.28 * pressure),
        opacity: (0.18 + 0.22 * rnd()) * (0.39 + 0.58 * level),
        spin: rnd2() * 0.9,
        tint: runoff && coarse ? grit : coarse ? resin : grey,
      })
    }
    return { source, owners, e, smoke, items, sparks, graze, age: 0 }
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
  function integrate(a, o) {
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
    a.up.copy(ground.u)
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
      const closing = -a.vel.dot(ground.u)
      if (rebound(a, ground.u, height)) {
        if (closing > 1.2)
          o.graze(a, o.age + tick, closing, x + arm.dot(ground.r))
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
      if (!a.rest && Math.abs(vn) < 1.3) {
        z.copy(axis).applyQuaternion(a.q)
        // Bounds of the thin and lifted faces of the folded laminate.
        const inverted = z.dot(ground.u) < 0
        a.support = (inverted ? 0.243 : 0.063) * (0.13 + 0.25 * (1 - a.phase))
        if (inverted) z.negate()
        a.rest = new T.Quaternion()
          .setFromUnitVectors(z, ground.u)
          .multiply(a.q)
        a.level = 0
      }
      if (a.rest) a.level = Math.min(1, a.level + tick * 17)
      if (a.vel.lengthSq() < 0.11 && Math.abs(vn) < 0.3) {
        a.asleep = true
        a.spin = 0
        a.level = 1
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
  // Avoid uploading a multi-car pile-up's entire capacity for a scrape.
  function upload(buffer, n) {
    buffer.clearUpdateRanges()
    buffer.addUpdateRange(0, n * buffer.itemSize)
    buffer.needsUpdate = true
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
        for (const a of o.items) integrate(a, o)
        o.age += tick
      }
      const fade = clamp((8 - age) / 1.6, 0, 1)
      for (const a of o.items) {
        let foot, width, depth
        foam.position.copy(a.pos)
        foam.quaternion.copy(a.q)
        if (a.mesh) {
          a.mesh.position.copy(a.pos)
          a.mesh.quaternion.copy(a.q)
          a.mesh.scale.setScalar(fade)
          // Project the oriented panel onto a road-aligned ellipse. Only
          // the lower edge of an upright piece is close enough for AO.
          localNormal.copy(a.up).applyQuaternion(deltaQ.copy(a.q).invert())
          const h = a.half
          foot =
            Math.abs(localNormal.x) * h.x +
            Math.abs(localNormal.y) * h.y +
            Math.abs(localNormal.z) * h.z
          width = h.length() * 2.18
          depth = width * (0.4 + 0.5 * Math.abs(localNormal.y))
        } else if (shards.count < max) {
          const length = a.scale * (0.63 + 0.36 * a.phase)
          const aspect = 0.157 + 0.515 * a.phase * a.phase
          // Once the broad face touches down a thin chip should finish
          // flat, instead of sticking up like a blade through the ground.
          if (a.rest) {
            foam.quaternion.slerp(a.rest, a.level)
            foam.position.y +=
              (a.support * length * fade + 0.0017 - a.radius) * a.level
          }
          foam.scale
            .set(1, aspect, 0.13 + 0.25 * (1 - a.phase))
            .multiplyScalar(length * fade)
          foam.updateMatrix()
          const m = foam.matrix.elements
          const shear = (a.phase - 0.55) * 0.83
          for (let j = 0; j < 3; j++) m[4 + j] += m[j] * shear
          shards.setColorAt(shards.count, a.tint)
          shards.setMatrixAt(shards.count++, foam.matrix)
          foot = a.radius
          width = length * 1.56
          depth = width * (0.38 + aspect * 0.53)
        } else continue
        const gap = Math.max(0, a.pos.y - a.floor - foot)
        const proximity = 1 - clamp(gap / (0.042 + width * 0.21), 0, 1)
        if (proximity > 0 && shadows.count < max + 48) {
          const size = fade * (1.42 - 0.42 * proximity)
          foam.position.set(a.pos.x, a.floor + 0.006, a.pos.z)
          z.set(1, 0, 0).applyQuaternion(foam.quaternion)
          foam.quaternion.setFromUnitVectors(up, a.up)
          foam.rotateY(Math.atan2(-z.z, z.x))
          foam.scale.set(
            width * size,
            (a.mesh ? 0.46 : 0.49) * proximity * proximity * fade,
            depth * size,
          )
          foam.updateMatrix()
          shadows.setMatrixAt(shadows.count++, foam.matrix)
        }
      }
      if (age < 2.1)
        for (const a of o.sparks) {
          const d = age - a.delay,
            f = 1 - d / a.life
          if (d < 0 || f <= 0 || span.count >= 1100) continue
          const drag = Math.exp(-d * a.drag)
          const drop = a.up * d - 5.89 * d * d
          let h = a.height + drop
          let speed = a.up - 11.78 * d
          if (h < 0) {
            // Lose energy on the first ricochet and skim to extinction.
            const loss = Math.sqrt(a.up * a.up + 23.56 * a.height)
            const dt = d - (a.up + loss) / 11.78
            h = Math.max(0.009, 0.31 * loss * dt - 5.89 * dt * dt)
            speed = h > 0.009 ? 0.31 * loss - 11.78 * dt : 0
          }
          foam.position
            .copy(a.start)
            .addScaledVector(a.vel, (1 - drag) / a.drag)
            .addScaledVector(b.u, h - a.height)
          z.copy(a.vel).multiplyScalar(drag).addScaledVector(b.u, speed)
          const exposure = Math.min(
            0.015,
            0.54 / (z.length() + 0.001),
            0.003 + d,
          )
          z.multiplyScalar(exposure)
          const heat = a.intensity * f
          foam.matrix.makeTranslation(foam.position)
          foam.matrix.elements[0] = a.width
          z.toArray(foam.matrix.elements, 8)
          span.setColorAt(
            span.count,
            tmpColor.setRGB(11.5 * heat, 5.0 * heat * f, 1.35 * heat * f ** 3),
          )
          span.setMatrixAt(span.count++, foam.matrix)
        }
      for (const a of o.smoke) {
        const d = age - a.delay,
          ratio = d / a.life
        if (ratio < 0 || ratio >= 1 || clouds.count >= 192) continue
        const scale = (0.43 + Math.sqrt(d) * 2.23 + d * 0.68) * a.size
        const rise = d * a.rise
        foam.position
          .copy(a.origin)
          .addScaledVector(a.velocity, (1 - Math.exp(-d * 2.05)) * 0.49)
          .addScaledVector(b.u, rise)
        foam.rotation.set(0, 0, a.angle + a.spin * Math.log1p(d))
        const opacity = a.opacity * (1 - ratio) ** 1.52 * clamp(d / 0.085, 0, 1)
        foam.scale.set(scale, scale, opacity)
        foam.updateMatrix()
        foam.matrix.elements[8] = a.height + rise
        foam.matrix.elements[9] = a.seed
        foam.matrix.elements[6] = d
        clouds.setColorAt(clouds.count, a.tint)
        clouds.setMatrixAt(clouds.count++, foam.matrix)
        // Broad, faint attenuation where the low dust screens the sun.
        // Use the same batch as the detached parts' contact shadows.
        const h = a.height + rise
        const cover = opacity * 0.15 * clamp(1 - h / scale, 0, 1)
        if (cover > 0.006 && shadows.count < max + 48) {
          foam.position
            .addScaledVector(sun, -h / Math.max(0.26, sun.dot(b.u)))
            .addScaledVector(b.u, 0.004)
          foam.quaternion.setFromUnitVectors(up, b.u)
          foam.scale.set(scale, cover, scale)
          foam.updateMatrix()
          shadows.setMatrixAt(shadows.count++, foam.matrix)
        }
      }
    }
    for (const obj of [shards, span, shadows, clouds])
      if (obj.count) {
        upload(obj.instanceMatrix, obj.count)
        if (obj.instanceColor) upload(obj.instanceColor, obj.count)
      }
  }
  return { draw, reset }
}
