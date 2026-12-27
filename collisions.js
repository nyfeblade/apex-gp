import { impulse, strike, keepContact } from './damage.js'
import { clamp, mod, length } from './math.js'

export const carLength = 5.38
export function contactWidth(a, b) {
  return (
    1.99 +
    1.55 * (Math.abs(Math.sin(a.rotation)) + Math.abs(Math.sin(b.rotation)))
  )
}

// Damage bits map directly to the three wing groups in the OpenWeld bake.
export const panels = ['WingL', 'WingR', 'TailWing']
export function resetMotion(c) {
  Object.assign(c, {
    knock: 0,
    spin: 0,
    rotation: 0,
    hop: 0,
    hopV: 0,
    lock: 0,
    slipLoad: 0,
    loose: 0,
  })
}
export function limitAt(s, x) {
  let q = mod(s, length)
  return x > 0 && (q < 147 || q > length - 133) ? 9.1 : 12.35
}
// Keep the incoming pose and motion separate from the response. Track x
// points right and s points down the road. The baked car faces local -z.
function incoming(c, nx, ns, x = c.x) {
  const v = c.reverse ? -c.v : c.v
  return {
    id: c.id,
    s: c.s,
    x,
    v,
    vs: v * Math.cos(c.angle),
    dx: c.dx,
    angle: c.angle + c.slip + c.rotation,
    spin: c.spin,
    yawRate: c.yawRate,
    bodyRate: c.bodyRate ?? 0,
    hop: c.hop,
    hopV: c.hopV,
    nx,
    ns,
  }
}
function localHit(b, other, load, side, end, px, ps, t, salt) {
  const { normal, kJ, kN, force } = load
  const sin = Math.sin(b.angle),
    cos = Math.cos(b.angle)
  const nx = b.nx * cos - b.ns * sin,
    nz = -b.nx * sin - b.ns * cos
  // Intersecting cars share a point halfway across the overlap. Longitudinal
  // gaps wrap at the timing line, including when cars are on different laps.
  const ds = mod(ps - b.s + length * 0.5, length) - length * 0.5
  let x = clamp((px - b.x) * cos - ds * sin, -1, 1)
  let z = clamp(-(px - b.x) * sin - ds * cos, -2.78, 2.55)
  if (!other) {
    // A wall supports the outside of the rotated hull. As yaw increases
    // move the pressure centre along the flank to the exposed endplate.
    z = (-nz * (nz > 0 ? 2.74 : 2.54)) / Math.hypot(nz, 0.1 * nx)
    x = -nx / Math.hypot(nx, 0.34 * nz)
    if (z > 2.12) x *= 1 - 0.45 * clamp((z - 2.12) / 0.32, 0, 1)
  }
  // Off-centre rear strikes land on a tyre before they can reach the
  // narrower crash structure between the two rear wheels.
  if (z > 2.1)
    z = Math.min(z, 2.55 - 0.42 * clamp((Math.abs(x) - 0.55) / 0.16, 0, 1))
  // Resolve tangential travel independently of compression. An overtaken
  // car and the passing car get opposing scrape directions, even in reverse.
  const tangent =
    b.nx * ((other?.vs ?? 0) - b.vs) - b.ns * ((other?.dx ?? 0) - b.dx)
  const rub = other ? Math.abs(tangent) : load.rub
  const slide = (Math.sign(tangent) || 1) * rub
  const speed = Math.hypot(normal, slide)
  const dx = speed ? (normal * nx + slide * nz) / speed : nx
  const dz = speed ? (normal * nz - slide * nx) / speed : nz
  // Hash only this contact and the local race seed. Never consume the
  // driving random stream or use wall-clock time for marks on the chassis.
  let seed = salt | 0
  for (const v of [b.id, other?.id ?? -1, t, x, z, b.s, normal, slide])
    seed = Math.imul(seed ^ Math.round(v * 1000), 16777619)
  seed = (seed ^ (seed >>> 16)) >>> 0
  // The solver is planar. Infer a contact band from the height of the wing,
  // sidepod or rear crash structure, relative to the airborne chassis.
  const u = seed / 4294967296
  const y = clamp(
    (z < -2.1
      ? 0.11 + u * 0.17
      : z > 2.13
        ? 0.24 + u * 0.56
        : 0.16 + u * 0.39) - b.hop,
    0.08,
    0.8,
  )
  return {
    x,
    y,
    z,
    nx,
    ny: 0,
    nz,
    dx,
    dy: 0,
    dz,
    kJ,
    kN,
    normal,
    rub,
    force,
    seed,
    t,
    side: Math.sign(x) || side,
    end,
    wall: +!other,
    bits: 0,
    wing: 1,
  }
}
export function collisions(r, options, gap, event) {
  let serial = 0
  r.incidents = []
  function damage(c, hit, side, end) {
    const { force, wall } = hit
    const k = clamp((force - 2.2) / 15, 0, 1)
    const bits = options.damage !== 0 ? strike(c, hit, side, end) : 0
    // Rotate the body relative to the velocity vector. Friction arrests the
    // spin, then the driver can pull away again. Keep the wheels on the car.
    if (force > 3.2) {
      c.knock = clamp(
        c.knock - side * (end === -1 ? -1 : 1) * k * (wall ? 1.55 : 1.14),
        -1.8,
        1.8,
      )
      c.hopV = Math.max(c.hopV, Math.min(1.95, k * (wall ? 1.85 : 1.44)))
    }
    if (force > 12.8 && !c.spin) {
      c.spin =
        -side *
        (end === -1 ? -1 : 1) *
        (7.2 + Math.min(3.5, (force - 13) * 0.31))
      c.rotation = 0
    }
    return bits
  }
  function record(
    a,
    b,
    normal,
    rub,
    side,
    end,
    x,
    s,
    wall,
    longitudinal = false,
    centerX = a.x,
  ) {
    const hitLoad = impulse(normal, rub, wall, end)
    const { force } = hitLoad
    // Suppress repeated taps from one sustained contact, never mask a second
    // harder impact with a different surface or a different competitor.
    const pair = wall ? -(side + 3) : b.id
    if (
      force < 1.54 ||
      (a.partner === pair &&
        r.elapsed - a.lastHit < 0.2 &&
        force < a.lastShock * 1.32)
    )
      return
    const player = a === r.player || b === r.player
    const parts = []
    const nx = longitudinal ? 0 : -side,
      ns = longitudinal ? -1 : 0
    const bodies = [incoming(a, nx, ns, centerX)]
    if (b) bodies.push(incoming(b, -nx, -ns))
    const contacts = bodies.map((body, i) =>
      localHit(
        body,
        bodies[1 - i],
        hitLoad,
        i ? -side : side,
        i ? -end : end,
        x,
        s,
        r.elapsed,
        options.seed ?? 1,
      ),
    )
    if (b) {
      // One elevation on both cars. A low nose contacts the diffuser under
      // a rear wing, while two sidewalls can rub much higher up.
      const height = Math.min(contacts[0].y + a.hop, contacts[1].y + b.hop)
      contacts[0].y = clamp(height - a.hop, 0.08, 0.8)
      contacts[1].y = clamp(height - b.hop, 0.08, 0.8)
    }
    for (let i = 0; i < bodies.length; i++) {
      const c = i ? b : a,
        d = i ? -side : side,
        e = i ? -end : end,
        h = contacts[i]
      c.lastHit = r.elapsed
      c.partner = c === a ? pair : a.id
      c.lastShock = force
      const bits = damage(c, { ...hitLoad, wall }, d, e)
      h.bits = bits
      Object.freeze(h)
      if (options.damage !== 0) keepContact(c, h)
      if (bits)
        parts.push({
          id: c.id,
          bits,
          s: c.s,
          x: c.x,
          angle: c.angle + c.slip + c.rotation,
          v: c.v,
        })
    }
    const hit = {
      id: ++serial,
      t: r.elapsed,
      s,
      x,
      side,
      wall,
      ...hitLoad,
      end,
      playerSide: a === r.player ? side : -side,
      ids: b ? [a.id, b.id] : [a.id],
      player,
      parts,
      bodies,
      contacts,
      speed:
        (a.v * (a.reverse ? -1 : 1) + (b ? b.v * (b.reverse ? -1 : 1) : a.v)) *
        0.5,
      colors: [a.color, b?.color || a.color],
    }
    r.incidents.push(hit)
    if (r.incidents.length > 100) r.incidents.shift()
    event('collision', hit)
  }
  function barrier(c) {
    const side = c.x < 0 ? -1 : 1
    const yaw = c.angle + c.slip + c.rotation
    const w = limitAt(c.s, c.x)
    const reach =
      1.02 * Math.abs(Math.cos(yaw)) + 2.55 * Math.abs(Math.sin(yaw))
    if (Math.abs(c.x) < w - reach - 0.045) return
    const attitude = side * Math.sin(yaw)
    const end = attitude < -0.047 ? -1 : attitude > 0.047 ? 1 : 0
    const normal = Math.max(0, side * c.dx)
    const angular = Math.min(
      4,
      Math.max(0, side * c.spin * end * 1.7 * Math.cos(yaw)),
    )
    const speed = normal + angular
    const tangent = Math.sqrt(Math.max(0, c.v * c.v - normal * normal))
    if (tangent > 4) c.scrape = clamp(0.19 + tangent / 72, 0, 1)
    const stopped = c.retired && c.v < 0.1
    const centerX = c.x
    c.x = side * (w - reach - 0.06)
    if (stopped) return
    if (!c.spin || normal > 2)
      record(
        c,
        null,
        speed,
        tangent,
        side,
        end,
        side * (w - 0.08),
        c.s + end * 2.12 * Math.cos(yaw),
        true,
        false,
        centerX,
      )
    c.v = Math.max(0, tangent - (normal * 0.79 + c.v * 0.036))
    if (speed > 10) c.v *= 1 - 0.61 * clamp((speed - 10) / 15, 0, 1)
    c.dx = -side * Math.min(normal * 0.32 + 1.3, 7)
    c.angle =
      Math.asin(clamp(c.dx / Math.max(9, c.v), -0.45, 0.45)) *
      (c.reverse ? -1 : 1)
    c.bodyRate = c.yawRate = -side * 0.08
    c.slip *= 0.12
    c.a = Math.min(0, c.a)
  }
  function contact(a, b) {
    const ds = gap(a, b),
      x = a.x - b.x
    if (
      Math.abs(ds) > carLength ||
      a.finish ||
      b.finish ||
      a.cleared ||
      b.cleared ||
      (a.retired && b.retired)
    )
      return
    const width = contactWidth(a, b)
    if (Math.abs(x) > width) return
    const rear = ds < 0 ? a : b,
      lead = rear === a ? b : a
    const along = carLength - Math.abs(ds),
      across = width - Math.abs(x)
    const side = rear.x < lead.x ? 1 : -1
    const closing = Math.max(
      0,
      rear.v * (rear.reverse ? -1 : 1) - lead.v * (lead.reverse ? -1 : 1),
    )
    const lateral = Math.max(0, side * (rear.dx - lead.dx))
    // Choose the axis of minimum penetration, including shallow wheel rubs.
    if (along < across && Math.abs(ds) > 3.84) {
      record(
        rear,
        lead,
        closing,
        lateral,
        side,
        1,
        (a.x + b.x) * 0.5,
        rear.s + 2.59,
        false,
        true,
      )
      rear.s -= along + 0.003
      if (lead.reverse || rear.reverse) {
        const rev = lead.reverse ? lead : rear
        rev.v = 0
        rev.reverse = false
        rev.reverseHold = 0
        rev.a = 0
      }
      if (closing > 0) {
        rear.v = Math.max(0, rear.v - closing * 0.65 - 0.16)
        lead.v = Math.min(94, lead.v + closing * 0.42)
        rear.a = Math.min(0, rear.a)
        if (closing > 7) {
          rear.angle -= side * 0.071
          lead.angle += side * 0.059
        }
      }
    } else {
      const force = lateral + 0.035 * closing
      record(
        rear,
        lead,
        lateral,
        closing,
        side,
        Math.abs(ds) > 2.1 ? 1 : 0,
        (a.x + b.x) * 0.5,
        rear.s + Math.abs(ds) * 0.5,
        false,
      )
      const shift = (across + 0.008) * 0.5
      rear.x -= side * shift
      lead.x += side * shift
      for (const c of [rear, lead]) {
        let sign = c === rear ? -side : side
        c.dx += sign * lateral * 0.57
        c.angle = clamp(
          Math.asin(clamp(c.dx / Math.max(c.v, 13), -0.42, 0.42)) *
            (c.reverse ? -1 : 1),
          -0.42,
          0.42,
        )
        c.v = Math.max(0, c.v - force * 0.055)
      }
    }
  }
  return { contact, barrier }
}
