import { V, lerp, clamp } from './base.js'
import { ease as E } from './pit.js'
const both = [-1, 1]
// The clock is local to the car, so the same movements can be sampled
// backwards and forwards in a replay without any previous-frame history.
function plant(x, z, forward, width, stagger) {
  const R = V(forward.z, 0, -forward.x)
  return both.map((i) =>
    V(x, 0, z)
      .addScaledVector(R, width * i)
      .addScaledVector(forward, stagger * i),
  )
}
function shuffle(a, b, t, lead = 0, strides = 1) {
  return a.map((foot, i) => {
    const p = foot.clone(),
      delta = b[i].clone().sub(foot)
    const n = Math.min(strides - 1, Math.floor(t * strides))
    const phase = t * strides - n
    const f = E(phase, i === lead ? 0 : 0.465, i === lead ? 0.535 : 1)
    p.addScaledVector(delta, (n + f) / strides)
    p.y +=
      Math.sin(Math.PI * f) * Math.min(0.083, (0.16 * delta.length()) / strides)
    return p
  })
}
function order(hands, f) {
  const side = V(f.z, 0, -f.x)
  return hands.sort((a, b) => a.dot(side) - b.dot(side))
}
export function wheelTeam(rig, w, time, lift) {
  const { front, s, old, fresh, real } = w
  const x = front ? 0.835 : 0.808,
    z = front ? -1.721 : 1.804
  const u = time - (front ? 0 : 0.067) - (s > 0 ? (front ? 0.039 : 0.018) : 0)
  const preload = E(u, -0.397, 0.012)
  const take = E(u, 0.295, 0.62),
    turn = E(u, 0.515, 0.99)
  const bring = E(u, 0.534, 1.045),
    fit = E(u, 0.985, 1.235)
  const settle = E(u, 1.25, 1.6),
    leave = E(u, 1.79, 2.32)
  // Wheel origin is .361 high, with a .004 difference between the two roots.
  const y = 0.365 + lift,
    loaded = E(u, 0.125, 0.328) * (1 - E(u, 0.54, 0.76))
  const outX = x + 0.557 * take + 0.22 * turn + 0.114 * leave
  const outZ = z - (front ? 0.949 : 0.895) * turn
  const inX = x + 0.515 * (1 - fit) + 0.108 * (1 - bring)
  const inZ = z + (front ? 0.943 : 1.02) * (1 - bring)
  const oldY =
    lerp(y, 0.518, turn) + 0.111 * Math.sin(Math.PI * turn) - 0.152 * leave
  const newY = lerp(0.391, y, bring) + 0.085 * Math.sin(Math.PI * bring)
  const swap = u >= 0.292 && time < 1.97
  real.visible = !swap
  old.unit.visible = u >= 0.292
  fresh.unit.visible = time < 1.97
  old.unit.position.set(s * outX, oldY, outZ)
  fresh.unit.position.set(s * inX, newY, inZ)
  if (u < 0.292) w.spin = real.rotation.x
  const phase =
    u < 0.292 ? real.rotation.x : (w.captureSpin ?? w.spin ?? real.rotation.x)
  // Rotate the whole assembly, including the two grip points. Keep the
  // first part of the pull and the last part of the fit axial.
  old.unit.rotation.set(
    0.19 * turn,
    -s * 0.44 * turn,
    s * 0.172 * turn * (1 - leave),
    'YZX',
  )
  // Keep the wheel's angular phase independent of the carry angle.
  old.unit.rotateX(phase)
  fresh.unit.rotation.set(
    -0.19 * (1 - bring),
    s * 0.25 * (1 - bring),
    -s * 0.078 * (1 - bring),
    'YZX',
  )
  // The socket seats over the gold nut. Withdraw before the puller
  // turns the wheel off axis, then advance behind the fresh tyre.
  const touch = E(u, -0.263, 0.023)
  const retract = E(u, 0.239, 0.598) * (1 - E(u, 1.102, 1.395))
  const clear = 1 - touch + E(u, 1.815, 2.12)
  const nut = front ? 0.184 : 0.227
  const gunX =
    x + nut + 0.557 * take * (1 - fit) + 0.224 * retract + 0.53 * clear
  const gunY = y + clear * 0.163 - 0.047 * retract
  const gunZ = z + clear * 0.121 - 0.043 * retract
  const hands = rig.gun(s, gunX, gunY, gunZ, u > 1.772)
  const f = V(-s, 0, 0)
  const reach = clamp((gunX - 1) / 0.81, 0, 1)
  const knee = V(s * 2.106, 0.097, z - s * 0.194)
  const boots = [
    V(s * 2.47, 0.061, z - s * 0.249),
    V(s * 1.958, 0, z + s * 0.292),
  ]
  const gaze = V(s * x, y, z + (1 - touch) * 0.43)
  gaze.z += 2.7 * leave
  rig.mechanic(
    s * (2.056 + 0.304 * reach),
    z + 0.062 * s,
    f,
    0.48 - 0.191 * reach,
    0.427 + 0.081 * reach,
    // Trigger grip sits at −s in Z after the rig applies the palm offsets.
    hands.reverse(),
    true,
    { knee, boots, focus: gaze, twist: 0.148 * s * retract },
  )
  for (const way of both) {
    const off = way < 0
    const unit = off ? old.unit : fresh.unit
    const approach = off ? preload : bring
    const origin = off
      ? V(s * 1.603, 0, z - 0.846)
      : V(s * (front ? 2.154 : 1.89), 0, z + (front ? 1.293 : 1.657))
    const target = off
      ? V(s * (front ? 2.151 : 2.08), 0, z - (front ? 1.567 : 1.465))
      : V(s * 1.368, 0, z + 0.884)
    const stance = V(-s * 0.47, 0, -way * 0.883).normalize()
    const swivel = off ? -0.14 * turn : (front ? 0.443 : -0.18) * (1 - bring)
    const heading = stance.clone().applyAxisAngle(V(0, 1, 0), s * swivel)
    const weight = off ? E(u, 0.21, 0.983) : E(u, 0.554, 1.202)
    const shift = off ? turn : 1 - bring
    const hip = origin.clone().lerp(target, weight)
    hip.x +=
      s *
      (off ? -0.278 * preload * (1 - weight) + 0.12 * leave : 0.458 * settle)
    hip.z += off ? -0.049 * loaded : 0.062 * settle
    const strain = off ? loaded : Math.sin(Math.PI * fit)
    const relax = off ? 1 - preload : settle
    const height =
      0.687 +
      0.066 * shift +
      0.074 * relax -
      0.061 * strain -
      0.056 * (off ? leave : 0)
    const knees = plant(
      origin.x,
      origin.z,
      stance,
      0.185,
      (front && !off ? -0.018 : 0.143) * s,
    )
    const stride = plant(target.x, target.z, heading, 0.203, -0.078 * s)
    const boots = shuffle(knees, stride, weight, s < 0 ? 1 : 0)
    if (!off)
      boots.forEach((p, i) => {
        const swing = E(u, 1.341 + 0.25 * i, 1.631 + 0.25 * i)
        p.x += s * 0.464 * swing
        p.y += 0.061 * Math.sin(swing * Math.PI)
      })
    const hands = both.map((k) => {
      // One glove hooks the tread's upper shoulder, the other bears
      // weight at the near quadrant. Offset by the actual tire width.
      const angle = (k === 1 ? 1.062 : 0.14) * way
      const radial = V(0, Math.cos(angle), Math.sin(angle))
      const across = V(-s * (front ? 0.11 : 0.146) * k, 0, 0)
      const grip = across.addScaledVector(radial, 0.388)
      const normal = radial.clone()
      const fingers = V(-s, 0, 0)
      // Carry orientation follows the tyre. Counter-rotate only the
      // rolling phase so the lettering never drags a glove around the rim.
      for (const v of [grip, normal, fingers]) {
        if (off) v.applyAxisAngle(V(1, 0, 0), -phase)
        v.applyQuaternion(unit.quaternion)
      }
      const p = unit.position.clone().add(grip)
      p.x += s * (off ? 0.555 : 0.417 * relax) * relax
      p.y += relax * (0.153 + 0.135 * leave)
      p.z += way * (off ? 0.19 : 0.476) * relax
      if (off && time < 0) p.z += 8 * time * time * preload * preload
      p.shoulder = k === 1 ? 0.049 : 0.145
      p.normal = normal
      p.fingers = fingers
      p.contact = 1 - relax
      return p
    })
    const focus = unit.position.clone()
    if (off) focus.z += 1.82 * (1 - approach)
    else focus.lerp(V(s * x, y, z), 0.39 + 0.57 * approach)
    rig.mechanic(
      hip.x,
      hip.z,
      heading,
      0.443 - 0.141 * relax - 0.062 * shift + 0.021 * strain,
      height,
      s * way > 0 ? hands : hands.reverse(),
      false,
      { boots, focus, twist: s * way * (0.137 - 0.306 * shift) },
    )
  }
  return swap
}
export function support(rig, s, t, end, lift, team) {
  const front = s < 0
  const away = front && end > 4 ? -1 : 1
  const swivel = front ? E(t, 0.37, 1.745) : 0
  const clear = E(t, end - 0.217, end + 0.239)
  const withdraw = E(t, end - 0.186, end + 0.143)
  const approach = front ? 1 : E(t, -0.577, 0.008)
  const drop = E(t, end - 0.416, end - 0.26)
  const loaded = E(t, front ? -0.094 : -0.048, 0.266) - drop
  // Slide a low shoe below the foreplane, then extend the saddle behind
  // its trailing edge. The two rollers bear on the spine even with the
  // wing removed. Rear rollers match the steeper diffuser ramp.
  const seat =
    E(t, front ? -0.112 : -0.077, 0.039) * (1 - E(t, end - 0.259, end - 0.165))
  const dx = front ? away * 1.46 * clear : 1.56 * (1 - approach) + 0.45 * clear
  const dz =
    s * (0.395 * withdraw + (front ? 0 : 1.44 * (1 - E(t, -0.692, 0.006))))
  const tip = V(dx, 0.03, (front ? -2.01 : 2.3) + dz)
  const pivot = V(dx, 0.087, (front ? -3.17 : 3.045) + dz)
  const height = 0.044 + (front ? 0.1089 : 0.1092) * seat + lift
  const slope = front ? 0.05 : 0.178
  const steel = 0xaeb8c0,
    black = 0x161920
  rig.box(
    V(dx, 0.029, (tip.z + pivot.z) * 0.5),
    0.175,
    0.022,
    Math.abs(tip.z - pivot.z) + 0.092,
    black,
  )
  rig.box(
    V(dx, 0.042, (tip.z + pivot.z) * 0.5),
    0.052,
    0.005,
    Math.abs(tip.z - pivot.z),
    team,
  )
  for (const k of both) {
    const roller = tip.z + k * 0.025
    const h = height - 0.011 + k * 0.025 * slope * seat
    rig.rod(V(dx - 0.061, h, roller), V(dx + 0.061, h, roller), 0.011, 0x434a50)
    const x = dx + k * 0.044
    rig.rod(V(x, 0.019, tip.z), V(x, height - 0.012, tip.z), 0.018, steel)
    rig.rod(
      V(x, height - 0.015, tip.z - 0.035),
      V(x, height - 0.015, tip.z + 0.035),
      0.01,
      black,
    )
    const axle = (d) => V(dx + k * d, pivot.y, pivot.z)
    rig.rod(axle(0), axle(0.202), 0.038, steel)
    rig.rod(axle(0.123), axle(0.196), 0.084, black)
    rig.rod(axle(0.196), axle(0.2), 0.054, 0x677380)
    rig.rod(axle(0.2), axle(0.209), 0.022, team)
    rig.rod(
      axle(0.087),
      V(dx + k * 0.068, 0.03, pivot.z - s * 0.136),
      0.022,
      black,
    )
  }
  // A low dogleg leaves room for the incoming wing. Pivot the T-handle
  // to the side opposite the transfer and keep both palms locked to it.
  const sweep = away < 0 ? 1.064 : 0.87
  const arc = front ? away * (sweep * swivel - (sweep - 0.166) * clear) : 0.046
  const out = V(Math.sin(arc), 0, s * Math.cos(arc))
  const f = out.clone().negate()
  const axis = V(Math.cos(arc), 0, -s * Math.sin(arc))
  const joint = pivot.clone().addScaledVector(out, front ? 0.609 : 0.204)
  const grip = joint
    .clone()
    .addScaledVector(out, Math.sqrt(0.858 ** 2 - (0.688 - 0.329 * loaded) ** 2))
  grip.y += 0.688 - 0.329 * loaded
  rig.rod(pivot, joint, 0.036, team)
  rig.rod(joint, grip, 0.027, team)
  rig.rod(joint, joint.clone().lerp(grip, 0.26), 0.045, black)
  const bar = (d) => grip.clone().addScaledVector(axis, d)
  rig.rod(bar(-0.24), bar(0.24), 0.017, steel)
  const hands = both.map((k) => {
    rig.rod(bar(k * 0.107), bar(k * 0.227), 0.024, black)
    rig.rod(bar(k * 0.227), bar(k * 0.235), 0.026, team)
    const hand = bar(k * 0.167)
    hand.handle = {
      axis,
      radius: 0.024,
      normal: out
        .clone()
        .multiplyScalar(0.25)
        .add(V(0, 0.968, 0))
        .normalize(),
    }
    return hand
  })
  const plantAt = (x, z, a) =>
    plant(x, z, V(-Math.sin(a), 0, -s * Math.cos(a)), 0.201, 0.102)
  const first = front ? plantAt(0, -5.045, 0) : plantAt(1.636, 5.795, 0.046)
  const last = front
    ? plantAt(
        away * 2.02 * Math.sin(sweep),
        -3.17 - 2.02 * Math.cos(sweep),
        away * sweep,
      )
    : plantAt(0.09, 4.685, 0.046)
  const back = front
    ? plantAt(away * 1.78, -5.355, away * 0.166)
    : plantAt(0.536, 5.072, 0.046)
  const step = front ? swivel : clamp((t + 0.673) / 0.619, 0, 1)
  const stance = shuffle(first, last, step, away < 0 ? 0 : 1, front ? 2 : 4)
  const slide = clamp((t - end + 0.246) / 0.535, 0, 1)
  const boots = shuffle(stance, back, slide, away < 0 ? 0 : 1, front ? 2 : 1)
  const hip = grip.clone().addScaledVector(out, 0.693 - 0.053 * loaded)
  const footCentre = boots[0].clone().lerp(boots[1], 0.5)
  const stride = Math.sin(Math.PI * (front ? clear : step))
  hip.lerp(footCentre, (front ? 0.24 : 0.49) * stride)
  rig.mechanic(
    hip.x,
    hip.z,
    f,
    0.329 + 0.13 * loaded,
    0.791 - 0.165 * loaded - 0.066 * stride,
    order(hands, f),
    false,
    { focus: tip, boots, twist: swivel * 0.062 * away },
  )
  // The palm centres sit outboard of the louvre cassette. Heights and
  // normals include the 4 mm service datum and follow the shoulder at
  // both stations. Keep each wrist in the original unloaded position.
  // Hands reach in only after the front wheel has passed their station.
  const orient = V(-s, 0, 0)
  const brace = E(t, -0.333, 0.042) * (1 - E(t, end - 0.614, end - 0.064))
  const rests = plant(1.433 * s, -0.018, orient, 0.174, 0.108)
  const palms = both.map((i) => {
    const k = i * s
    const press =
      E(t, -0.323 + k * 0.014, 0.039 + k * 0.012) *
      (1 - E(t, end - 0.616 + k * 0.027, end - 0.074 + k * 0.015))
    const release = 1 - press
    const p = V(
      s * (0.729 + 0.438 * release),
      (k < 0 ? 0.6169 : 0.6129) + 0.028 + lift + 0.227 * release,
      k < 0 ? -0.18 : 0.16,
    )
    p.normal = V(
      s * (k < 0 ? -0.057 : -0.081),
      1,
      k < 0 ? -0.018 : 0.055,
    ).normalize()
    p.fingers = V(-s, -0.012, 0.08 * k).normalize()
    p.flat = true
    p.contact = press
    return p
  })
  rig.mechanic(
    s * (1.46 - 0.142 * brace),
    -0.018,
    orient,
    0.23 + 0.228 * brace,
    0.854 - 0.139 * brace,
    palms,
    false,
    {
      boots: rests,
      focus: V(0, 0.652 + lift, 2 * (1 - brace)),
      twist: -0.054 * s,
    },
  )
}
