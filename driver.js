// Player aids and shared vehicle dynamics in SI units.
import { clamp, mix, lerp, mod, length } from './math.js'
import { edge, curves } from './course-data.js'
const sat = (x) => clamp(x, 0, 1)
const step = length / curves.length
// A backward braking pass uses the grip predicted at the upcoming apex.
// Store squared speeds. A straight imposes no artificial cruising speed.
// Separate grip bands let a hot, worn or damaged car brake earlier.
const profiles = Array.from({ length: 16 }, (_, i) => {
  const grip = 0.4 + i * 0.05
  const limits = Float64Array.from(curves, (k) => {
    const curvature = Math.abs(k)
    return curvature < 0.001
      ? 14400
      : Math.min(
          14400,
          (Math.min(23.45, 19.28 + (0.00194 * 18.45) / curvature) * grip) /
            curvature,
        )
  })
  for (let n = 2 * limits.length - 1; n >= 0; n--) {
    const j = n % limits.length,
      next = limits[(j + 1) % limits.length]
    const braking = grip * Math.min(34, 16.5 + 0.0053 * next)
    limits[j] = Math.min(limits[j], next + 2 * step * braking)
  }
  return limits
})
export function envelope(s, grip) {
  const row = clamp((grip - 0.4) * 20, 0, 14.99999),
    i = Math.floor(row)
  const x = mod(s, length) / step,
    a = Math.floor(x) % curves.length,
    b = (a + 1) % curves.length
  const lower = profiles[i],
    upper = profiles[i + 1]
  return Math.sqrt(
    lerp(
      lerp(lower[a], lower[b], x % 1),
      lerp(upper[a], upper[b], x % 1),
      row - i,
    ),
  )
}
export function driverLimit(c, tyre, curve, reserve = 1) {
  const grip =
    tyre *
    (1 -
      0.28 * c.front -
      0.21 * c.rear -
      0.24 * c.floor -
      0.12 * c.flat -
      0.11 * c.dirty -
      0.1 * Math.abs(c.alignment))
  // An inside lane has a smaller turning radius. Do not scale straight-line speed
  // with lateral position, steering mode or tyre temperature.
  const radius = clamp(1 + curve(c.s + c.v * 0.16) * c.x, 0.87, 1)
  c.roadGrip = clamp(grip * radius * reserve, 0.4, 1.15)
  const preview = 1.8 + c.v * 0.171
  return Math.min(
    envelope(c.s + preview, c.roadGrip),
    envelope(c.s + c.v * 0.035, c.roadGrip),
  )
}
export function deploy(c, throttle, limit, braking, curve) {
  // Spend a full battery earlier on corner exit. Keep the lower reserve
  // for fast straights and allow for a little gamepad trigger travel.
  if (
    c.v < 39 ||
    (c.v < 48 && c.boost < 68) ||
    throttle <= 0.84 ||
    braking > 0.018 ||
    c.boost < 24 ||
    limit < c.v + 4.7 ||
    c.reverse ||
    c.flat > 0.12
  )
    return false
  // Preserve the driver's overtake reserve and avoid using energy in a corner.
  if (Math.abs(c.lateral) > 10 || Math.abs(curve(c.s + c.v * 0.4)) > 0.0029)
    return false
  return envelope(c.s + c.v * 1.05, c.roadGrip) > Math.max(70, c.v + 0.75)
}
export function gearTarget(c, stages) {
  let gear = c.gear
  if (c.reverse || c.retired) return 0
  while (gear > 1 && c.v < stages[gear - 1] * 0.91) gear--
  if (gear === c.gear && gear < 8 && c.v > stages[gear] * 0.969 && !c.braking)
    gear++
  return gear
}
// Direction of travel and body yaw are distinct. Integrate front and rear
// contact forces and the moment about the CG, then transform to road coordinates.
// This function receives no road curvature, lane location or suggested line.
export function lateralForces(
  c,
  dt,
  load,
  front,
  rear,
  maxYaw,
  bias,
  player = true,
) {
  const v = c.v,
    axleF = 1.94,
    axleR = 1.59,
    L = axleF + axleR
  const low = Math.max(v, 10)
  // At aero speeds, build lateral force on smaller slip angles. Scale the
  // useful rack travel with the grip left under braking or acceleration.
  // Rival drivers retain the tyre response their controllers expect.
  const flex = player ? 1 - sat((v - 24) / 27) * 0.34 : 1
  const reserve = player ? lerp(1, Math.min(front, rear), 0.48) : 1
  const lock = Math.min(
    0.422,
    Math.atan((L * load * reserve) / (low * low)) + 0.009 * reserve * flex,
  )
  // Low-speed kinematic slip points away from the turn. Do not mistake
  // this normal cornering geometry for a slide requiring counter-lock.
  const recovery =
    c.turn * c.slip < 0 && (!player || c.bodyRate * c.slip > 0)
      ? Math.max(0, Math.abs(c.slip) - 0.01) * 1.3
      : 0
  const steer = clamp(
    c.turn * (lock + recovery) + (bias * L) / low,
    -0.43,
    0.43,
  )
  const omega = c.bodyRate
  const af = steer + c.slip - Math.atan2(axleF * omega, low)
  const ar = c.slip + Math.atan2(axleR * omega, low)
  const tire = (x, limit) => {
    const z = Math.abs(x) / Math.max(0.01, limit)
    return (
      limit *
      Math.sign(x) *
      (z < 0.83 ? z : 1 - 0.17 * Math.exp(-5.88 * (z - 0.83)))
    )
  }
  const f = ((load * axleR) / L) * tire(af / (0.031 * flex), front)
  const r = ((load * axleF) / L) * tire(ar / (0.023 * flex), rear)
  const side = f + r
  // A driven rear axle can saturate first while both tyres are sliding.
  // Add yaw resistance as the rear slides so the saturated front doesn't
  // keep winding on yaw indefinitely after the wheel has been centred.
  const scrub = player
    ? sat((Math.abs(ar) / flex - 0.013) * 82) *
      Math.max(0, front - rear) *
      low *
      1.35
    : 0
  const moment =
    axleF * f -
    axleR * r -
    omega * (0.83 + sat((Math.abs(ar) / flex - 0.019) * 40) * 4.2 + scrub)
  const high = sat((v - 11) / 9)
  const slow = clamp((v * Math.tan(steer)) / L, -maxYaw, maxYaw)
  const yaw = clamp(omega + (dt * moment) / 2.36, -maxYaw * 1.1, maxYaw * 1.1)
  c.bodyRate = lerp(slow, yaw, high)
  c.yawRate = lerp(slow, side / low, high)
  // Match the rear contact patch velocity across the kinematic/dynamic
  // transition. Zeroing slip here used to double the bite at hairpin speeds.
  const slowSlip =
    player && high < 1
      ? (0.023 * slow * v) / load - Math.atan2(axleR * slow, low)
      : 0
  c.slip = clamp(
    lerp(slowSlip, c.slip + dt * (c.bodyRate - c.yawRate), high),
    -0.15,
    0.15,
  )
  c.frontAngle = mix(c.frontAngle, -steer, dt * 36)
  c.frontSlip = af * high
  c.rearSlip = ar * high
}
// Optional controlled oversteer. Keep the path limited by available tyre
// force while the body rotates past that path. Rear slip builds under
// power and unwinds over several ticks even when the button is released.
// This receives no road coordinates, curvature or racing-line target.
export function slideForces(
  c,
  dt,
  holding,
  front,
  rear,
  maxYaw,
  bias,
  assistYaw,
  assistWeight,
) {
  const turn = c.turn
  const speed = sat((c.v - 5) / 8)
  const aero = sat((c.v - 36) / 43)
  const counter = turn * c.slip < 0 && Math.abs(c.slip) > 0.025
  const pressure = sat(Math.abs(turn) * 2.4)
  const torque = 0.85 + 0.18 * c.throttle + 0.09 * c.pressure
  const balance = clamp(1 + (front - rear) * 0.35, 0.73, 1.2)
  const target =
    holding && !counter
      ? Math.sign(turn) *
        (0.19 + 0.34 * Math.sqrt(Math.abs(turn))) *
        torque *
        balance *
        speed *
        (1 - 0.48 * aero) *
        c.drift *
        pressure
      : 0
  // Preserve a recoverable rear-slip envelope under full power.
  const angle = clamp(target, -0.54, 0.54)
  const limit = counter ? 2.75 : holding ? 2.35 : 1.85
  const delta = clamp(
    (angle - c.slip) * (counter ? 12 : holding ? 9.7 : 6.8),
    -limit,
    limit,
  )
  c.slip += delta * dt
  // Partial lock initiates a purposeful turn. Opposite lock catches the
  // slide immediately without flipping the tail to the other side.
  const travel =
    turn * (1 + (1 - Math.abs(turn)) * (counter ? 0.46 : 1.39) * c.drift)
  const desired = clamp(
    lerp(travel * maxYaw, assistYaw, assistWeight) + bias,
    -maxYaw,
    maxYaw,
  )
  c.yawRate = mix(c.yawRate, desired, dt * (counter ? 21 : 14))
  c.bodyRate = c.yawRate + delta
  const wheel = Math.atan2(3.53 * c.yawRate, Math.max(6, c.v)) - 0.68 * c.slip
  c.frontAngle = mix(c.frontAngle, clamp(-wheel, -0.43, 0.43), dt * 24)
  c.frontSlip =
    c.slip - c.frontAngle - Math.atan2(1.94 * c.bodyRate, Math.max(c.v, 8))
  c.rearSlip = c.slip + Math.atan2(1.59 * c.bodyRate, Math.max(c.v, 8))
}
// Wheel positions relative to the white edge line and raised kerb.
export function edgeClearance(c) {
  const a = c.angle + c.slip + c.rotation,
    sn = Math.sin(a),
    span = Math.abs(Math.cos(a))
  return (
    edge -
    Math.max(
      Math.abs(c.x + 1.721 * sn) + 0.99 * span,
      Math.abs(c.x - 1.804 * sn) + 1.005 * span,
    )
  )
}
export function contactPatch(c, curve) {
  const a = c.angle + c.slip + c.rotation,
    sn = Math.sin(a),
    cs = Math.cos(a)
  const f = c.x + 1.721 * sn,
    r = c.x - 1.804 * sn
  c.clearance = edgeClearance(c)
  const kerb = (s) =>
    Math.abs(curve(s)) > 0.0024 ||
    Math.abs(curve(s + 24)) > 0.006 ||
    Math.abs(curve(s - 25)) > 0.006
  const raised = (x, s) =>
    x > edge + 0.38 && x < edge + 1.41 && kerb(s)
      ? sat((x - edge - 0.38) / 0.86) * sat((edge + 1.41 - x) / 0.17)
      : 0
  const fs = c.s + 1.721 * cs,
    rs = c.s - 1.804 * cs
  c.kerbL = Math.max(raised(-f + 0.835 * cs, fs), raised(-r + 0.808 * cs, rs))
  c.kerbR = Math.max(raised(f + 0.835 * cs, fs), raised(r + 0.808 * cs, rs))
  c.kerb = Math.max(c.kerbL, c.kerbR)
}
