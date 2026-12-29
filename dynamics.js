import { carLength, contactWidth } from './collisions.js'
import { wearRate } from './strategy.js'
import { initialise } from './thermals.js'
import { surfaceGrip } from './track-evolution.js'
import { retire } from './damage.js'
import { edge } from './course-data.js'
import { length } from './math.js'
import {
  driverLimit,
  deploy,
  gearTarget,
  lateralForces,
  slideForces,
} from './driver.js'
// Positions are road-relative metres. Velocity, yaw and brake forces use SI units.
import { clamp, mix, lerp } from './math.js'

const baseSpeed = 91
const boostSpeed = 5
export const topGearSpeed = baseSpeed + boostSpeed
export const rubber = [
  { name: 'Soft', target: 94, grip: 1.044, wear: 0.00343, heat: 1.102 },
  { name: 'Medium', target: 99, grip: 1, wear: 0.00195, heat: 1 },
  { name: 'Hard', target: 104, grip: 0.978, wear: 0.00105, heat: 0.88 },
  { name: 'Intermediate', target: 86, grip: 0.967, wear: 0.0024, heat: 0.99 },
  { name: 'Wet', target: 76, grip: 0.923, wear: 0.0023, heat: 0.91 },
]
export function handling(
  state,
  primary,
  curve,
  gap,
  accelerate,
  stages,
  second,
) {
  // The short formats keep their original wear and dry handling. The
  // longer formats use a loaded chassis and race-distance tyre lifetimes.
  const endurance = state.longRace
  const fuelStart = endurance ? 1.8 + state.laps * length * 0.00035 : 0
  const wearScale = endurance ? wearRate(state.laps) : 1
  for (const c of state.cars) {
    const setup =
      c === state.player ? primary : c === state.player2 ? second : null
    c.stint = 0
    c.fuel = c.fuelStart = fuelStart
    const grade = setup?.compound ?? 1
    c.compound = grade >= 3 && primary.weather !== 3 ? 1 : grade
    c.temperature = 80
    initialise(c, primary.weather, setup)
    c.wear = 0
    c.guide = c.x
    c.load = 0
    c.automaticBrake = 0
    c.grip = 1
    c.dirty = 0
    c.slipRatio = 0
    c.assistBrake = 0
    c.overRev = 0
    c.lane = c.x
    c.manual = +!!setup?.manual
    c.bodyRate =
      c.frontSlip =
      c.rearSlip =
      c.kerb =
      c.kerbL =
      c.kerbR =
      c.managed =
      c.peakSpeed =
        0
    c.suggested = 1
    c.roadGrip = 1
    c.clearance = edge - 1.005 - Math.abs(c.x)
    c.rpm = 3800
    c.limiter = 0
  }
  // A paddle command and the last active steering device both belong to
  // one cockpit. Neither may change the other seat's braking margin.
  const station = (driver, options) => ({
    driver,
    options,
    shiftQueue: 0,
    analogInput: false,
  })
  const first = station(state.player, primary)
  const other = second && station(state.player2, second)
  state.shift = (direction, seat = 0) => {
    const pad = seat === 0 ? first : seat === 1 ? other : null
    if (!pad) return
    const c = pad.driver
    if (second && (c.pit || c.finish)) return
    if (!c.reverse && !c.retired && !state.finished && state.countdown <= 0)
      pad.shiftQueue = direction
  }
  return function drive(c, dt, input) {
    const { drift, boost } = input
    const pad = c === state.player2 ? other : first
    const options = pad.options
    const human = c === pad.driver && !state.automated
    const compound = rubber[c.compound]
    const assist = human ? (options.assist ?? 2) : 0
    const steer = clamp(input.steer || 0, -1, 1)
    // A centred stick reports zero input. Preserve the device's braking
    // margin until a deliberate steering input identifies a new device.
    if (human && (input.analog || steer)) pad.analogInput = !!input.analog
    const brake = Math.max(
      clamp(+input.brake || 0, 0, 1),
      c.flag ? clamp((c.v - c.limit) * 0.139, 0, 0.8) : 0,
    )
    const throttle =
      (c.flag ? clamp((c.limit - c.v + 0.2) * 0.52, 0, 1) : 1) *
      clamp(
        Number(
          input.throttle ||
            (human && options.auto && !brake && !c.reverse) ||
            0,
        ),
        0,
        1,
      )
    let v = c.v,
      edge = Math.abs(c.x)
    c.reverseHold =
      human && brake && v < 0.2 && !throttle ? c.reverseHold + dt : 0
    if (c.reverseHold > 0.23) c.reverse = true
    if (c.reverse && throttle && v < 0.2) {
      c.reverse = false
      c.reverseHold = 0
    }
    const sign = c.reverse ? -1 : 1
    const k = curve(c.s)
    const speedHelp = human && (options.brakeHelp ?? assist > 0)
    const trackGrip =
      1 -
      0.045 * c.kerb -
      0.108 * clamp((-c.clearance - 0.74) / 1.23, 0, 1) -
      0.264 * clamp((-c.clearance - 1.64) / 1.15, 0, 1)
    const thermal = clamp(
      1 - 0.000114 * (c.temperature - compound.target) ** 2,
      0.77,
      1,
    )
    // Spray cools tyres. Standing water reduces grip progressively with
    // speed and punishes contact with the painted kerbs on both axles.
    const film = surfaceGrip(c)
    const dryTread =
      c.compound === 4
        ? 1 - c.water
        : c.compound === 3
          ? Math.max(0, 0.48 - c.water)
          : 0
    const tyre =
      film *
      (1 - 0.14 * dryTread) *
      trackGrip *
      compound.grip *
      thermal *
      (1 - 0.11 * c.wear - 0.23 * c.wear ** 4) *
      (1 - 0.32 * c.flat)
    const aeroLoss = 0.28 * c.front + 0.22 * c.rear + 0.33 * c.floor
    const vmax =
      baseSpeed -
      6 * c.front -
      7 * c.rear -
      9 * Math.abs(c.alignment) -
      29 * c.flat -
      13 * c.gearbox
    // Use the car ahead for both its tow and the loss of clean air on the front wing.
    let wake = 0,
      following = 0
    for (const a of state.cars) {
      if (a === c || a.finish || a.cleared || (a.pit && a.x > 10)) continue
      const d = gap(a, c)
      if (d <= 0 || d > 105) continue
      if (speedHelp && a.retired && Math.abs(a.x - c.x) < 2.6 && d > 3.8) {
        following = Math.max(
          following,
          clamp((v - Math.sqrt(Math.max(0, d - 10) * 35)) * 0.18, 0, 1),
        )
      }
      if (d > 49 || a.retired) continue
      const dx = a.x - c.x
      wake = Math.max(
        wake,
        clamp((42 - d) / 32, 0, 1) * clamp(1 - Math.abs(dx) / 2.14, 0, 1),
      )
      // At overlap use the collision envelope, including a spinning car.
      // A parallel pass doesn't need the wider following buffer. Keep
      // braking if the projected paths intersect in the next 140 ms.
      const projected = dx + (a.dx - c.dx) * 0.14
      if (
        speedHelp &&
        (d < carLength
          ? Math.min(Math.abs(dx), Math.sign(dx) * projected) <=
            contactWidth(a, c)
          : Math.abs(projected) < 2.07) &&
        d < 25 &&
        d > 3.65 &&
        !c.reverse
      ) {
        const approach = v - a.v,
          buffer = d - 7.2
        following = Math.max(
          following,
          clamp((approach - buffer * 1.36) * 0.16, 0, 1),
        )
      }
    }
    c.dirty = mix(c.dirty, wake, dt * 5)
    // Increasing mass reduces the contribution of downforce to tyre
    // acceleration. The same inertial ratio acts on longitudinal torque.
    const massRatio = 800 / (800 + c.fuel)
    const aero = Math.max(0.08, 1 - aeroLoss - c.dirty * 0.105) * massRatio
    // Separate the centre of pressure from the loss of total load.
    // With a missing front flap or in turbulent air the balance moves aft.
    c.aeroBalance =
      45 - 7.4 * c.front + 8.6 * c.rear - 1.25 * c.floor - 2.1 * c.dirty
    const balanceShift =
      (c.aeroBalance - 45) * 0.012 * clamp((v * v) / 4100, 0, 1)
    const lateralLimit = (18.45 + Math.min(36, 0.00502 * v * v) * aero) * tyre
    const brakingLimit = (16.9 + Math.min(35, 0.00572 * v * v) * aero) * tyre
    const safe = human
      ? driverLimit(
          c,
          tyre * (0.6 + 0.4 * massRatio) * (1 - c.fade),
          curve,
          !assist && speedHelp ? (pad.analogInput ? 0.918 : 0.858) : 1,
        )
      : 0
    const auto = speedHelp && !c.reverse
    const autoBrake = auto
      ? Math.max(following, clamp((v - safe + 0.38) * 0.189, 0, 1))
      : 0
    const pedal = c.reverse ? throttle : Math.max(brake, autoBrake)
    const power = c.reverse
      ? brake
      : throttle * (auto ? clamp((safe - v + 0.45) / 1.7, 0, 1) : 1)
    c.assistBrake = mix(c.assistBrake, autoBrake, dt * 18)
    c.pressure = mix(c.pressure, pedal, dt * (pedal > c.pressure ? 19 : 12))
    c.throttle = mix(
      c.throttle,
      pedal > 0.06 ? 0 : power,
      dt * (power > c.throttle ? 11 : 24),
    )
    c.braking = c.pressure > 0.075
    const strategy =
      human &&
      options.energy === 1 &&
      !boost &&
      deploy(c, throttle, safe, pedal, curve)
    c.firing = !!(
      !c.flag &&
      (boost || strategy) &&
      c.gearbox < 0.62 &&
      c.heat < 116 &&
      c.boost > 0.32 &&
      v > 7 &&
      !c.braking &&
      !c.reverse &&
      c.throttle > 0.21
    )
    c.managed = +(strategy && c.firing)
    c.boost = clamp(
      c.boost +
        dt * (c.firing ? -18 : c.braking && v > 1 ? 4 + 4 * c.pressure : 0.54),
      0,
      100,
    )
    if (human && pad.shiftQueue && (pad.shiftQueue === 2 || c.shift <= 0.015)) {
      // A paddle press takes control for the rest of this stint. Command 2
      // returns the gearbox to automatic without altering the saved setup.
      if (pad.shiftQueue === 2) c.manual = 0
      else {
        c.manual = 1
        const g = c.gear + pad.shiftQueue
        if (g >= 1 && g <= 8 && v <= stages[g] * 1.017) {
          c.gear = g
          c.shift = (pad.shiftQueue > 0 ? 0.083 : 0.102) * (1 + c.gearbox * 1.8)
          c.overRev = 0
        } else if (g >= 1 && g < c.gear) c.overRev = 0.55
      }
      pad.shiftQueue = 0
    }
    if (human) {
      c.suggested = gearTarget(c, stages)
      if (
        options.manual === 2 &&
        c.manual &&
        c.shift <= 0 &&
        !c.reverse &&
        c.suggested < c.gear &&
        c.v < stages[c.gear - 1] * 0.87
      ) {
        c.gear--
        c.shift = 0.102 * (1 + c.gearbox * 1.8)
      }
    }
    c.overRev = Math.max(0, c.overRev - dt)
    // Ratios determine crank speed, available wheel torque and engine braking.
    const ratio = v / stages[c.gear]
    const clutch = c.gear === 1 ? 0.27 + 0.27 * c.throttle : 0.245
    const rev = Math.max(clutch, ratio)
    c.rpm = Math.round(12400 * Math.min(1.025, rev))
    c.limiter = +(
      (c.manual || c.gear === 8) &&
      ratio >= 0.996 &&
      c.throttle > 0.56
    )
    const engineBrake =
      1.2 +
      0.00118 * v * v +
      2.2 * ratio ** 2 * (stages[1] / stages[c.gear]) ** 0.64
    const cut = 1 - 0.69 * clamp(c.shift / 0.069, 0, 1)
    const powerBand =
      c.gear === 1 ? 1 : clamp(0.14 + 1.03 * (ratio / 0.836) ** 1.8, 0.14, 1)
    const map = c.engineMap === 0 ? 0.897 : c.engineMap === 2 ? 1.052 : 1
    const torque =
      accelerate(v) * cut * powerBand * c.power * map +
      0.000397 * v * v * c.dirty +
      (c.firing ? 5.5 : 0)
    const engine = lerp(-engineBrake, torque, c.throttle) * massRatio
    const bias = c.brakeBias * 0.01
    const weightTransfer = clamp(-c.a / brakingLimit, -1, 1)
    const balance =
      0.473 +
      0.115 * Math.max(0, weightTransfer) -
      0.017 * c.front +
      0.014 * c.rear
    const frontDemand = (c.pressure * bias * (1 - c.frontFade)) / balance
    const rearDemand =
      (c.pressure * (1 - bias) * (1 - c.rearFade)) / (1 - balance)
    // For a trail-braking driver, check lock-up against the pressure
    // applied at the contact patch, including the release below.
    const turnBrake = 1 - 0.26 * Math.abs(c.turn) ** 1.35
    const scrub = clamp(
      (Math.max(frontDemand, rearDemand) * (human && !assist ? turnBrake : 1) +
        (Math.abs(c.lateral) / lateralLimit) * 0.38 -
        1.02) *
        2.4,
      0,
      1,
    )
    c.lock = mix(
      c.lock,
      !human && c.brakeMiss < 0 && c.pressure > 0.81
        ? 0.86
        : !speedHelp && c.pressure > 0.61 && v > 5
          ? scrub
          : 0,
      dt * 18,
    )
    // Progressive brake release at turn-in leaves lateral force for the front tyres.
    const brakeEff = c.pressure * turnBrake * (1 - 0.17 * c.lock) * (1 - c.fade)
    const driveLimit =
      (12.55 + 0.0052 * v * v) *
      tyre *
      (1 - 0.74 * Math.min(1, Math.abs(c.lateral) / lateralLimit) ** 3)
    c.slipRatio = mix(
      c.slipRatio,
      clamp((engine - driveLimit) / 10 + c.drift * c.throttle * 0.38, 0, 1),
      dt * 9,
    )
    let requested = c.reverse
      ? lerp(-3.8, 6.8, c.throttle) - 19 * c.pressure
      : lerp(Math.min(engine, driveLimit), -brakingLimit, brakeEff)
    // Only a missed upshift needs a separate limiter. Eighth gear uses
    // the same power, damage and ERS ceiling in every gearbox mode.
    if (c.manual && c.gear < 8 && v > stages[c.gear] * 1.002)
      requested = Math.min(requested, -2.6)
    if (v > vmax + (c.firing ? boostSpeed : 0))
      requested = Math.min(requested, -0.82 - (v - vmax) * 0.81)
    requested -=
      clamp((edge - 7.52) / 1.14, 0, 1) * (2.9 + v * 0.3) +
      v *
        (c.drag +
          0.039 * Math.abs(c.alignment) +
          0.062 * c.front +
          0.034 * c.rear)
    // Rear tyre scrub costs speed, but preserve momentum through the exit.
    if (c.drift > 0)
      requested -=
        c.drift * (2.55 + Math.min(v, 75) * 0.075 + Math.abs(c.slip) * 2.1)
    c.a = mix(c.a, requested, dt * (requested < c.a ? 31 : 21))
    // Avoid stacking long input filters. Releasing or crossing centre must
    // unload the rack quickly, especially with short digital corrections.
    const returning = steer * c.rack <= 0 || Math.abs(steer) < Math.abs(c.rack)
    const response = returning
      ? 33
      : input.analog
        ? 26
        : 11.7 - 3.6 * clamp(v / 85, 0, 1)
    const slide =
      human &&
      !!drift &&
      !c.reverse &&
      v > 6.5 &&
      (Math.abs(steer) > 0.046 || Math.abs(c.turn) > 0.055)
    const sliding = slide || (human && !c.reverse && c.drift > 0.002)
    const direct = !assist && !c.reverse && !sliding
    if (direct && human) {
      const style = options.response ?? 1
      const scale = [0.72, 1, 1.32][style]
      const sign = Math.sign(steer)
      if (input.analog) {
        // More resolution near centre at speed. Both ends of the stick
        // still command the full usable range, even in Fine.
        const exponent = [
          1.48,
          lerp(1.08, 1.31, clamp((v - 30) / 40, 0, 1)),
          0.951,
        ][style]
        c.rack = sign * Math.abs(steer) ** exponent
      } else {
        // A reversal starts a fresh press. Never carry the travel from a
        // right key into the left or an equal correction will overshoot.
        const speed = clamp((v - 33) / 33, 0, 1)
        const held = Math.max(0, c.rack * sign)
        // Give short taps less bite on entry. A deliberate hold keeps
        // winding on lock through the apex, especially in slow corners.
        const initial = lerp(3.9, 2.52, speed)
        const travel = lerp(0.7, 0.5, speed)
        const sustained =
          lerp(0.54, 0.31, speed) + 0.9 * clamp((30 - v) / 10, 0, 1)
        const rate = clamp((travel - held) * 22, sustained, initial) * scale
        c.rack = sign * Math.min(Math.abs(steer), held + rate * dt)
      }
      // One symmetric response for winding on, unwinding and crossing
      // centre. A matched pair of taps should leave a parallel heading.
      c.turn = mix(c.turn, c.rack, dt * 78)
      if (!steer && Math.abs(c.turn) < 0.0002) c.turn = 0
    } else {
      if (direct) {
        const target = Math.sign(steer) * Math.abs(steer) ** 1.04
        c.rack = mix(c.rack, target, dt * (returning ? 46 : 35))
      } else c.rack = mix(c.rack, steer, dt * response)
      c.turn = c.rack
    }
    const load = slide
      ? clamp(Math.abs(c.turn) * 2.8, 0, 1) * clamp((v - 5) / 6, 0, 1)
      : 0
    c.drift = mix(c.drift, load, dt * (slide ? 16 : 10))
    if (c.drift < 0.002 && !slide) c.drift = 0
    const traction = clamp(Math.max(0, c.a) / Math.max(driveLimit, 5), 0, 1)
    // Separate friction budgets for each axle, including load transfer and bias.
    const axle = (b, t) => Math.sqrt(Math.max(0.045, 1 - b * b - t * t))
    const frontCap =
      (1 + Math.min(0, balanceShift) - 0.095 * c.frontHot) *
      axle(Math.min(0.973, frontDemand * turnBrake * 0.92), 0) *
      (1 - 0.22 * c.front - 0.19 * c.lock - 0.26 * Math.max(c.lossFL, c.lossFR))
    const rearCap =
      (1 - Math.max(0, balanceShift) - 0.095 * c.rearHot) *
      axle(Math.min(0.968, rearDemand * turnBrake * 0.87), traction * 0.72) *
      (1 - 0.29 * c.rear - 0.32 * c.drift - 0.26 * Math.max(c.lossRL, c.lossRR))
    const grip = lateralLimit * (0.57 * frontCap + 0.43 * rearCap)
    c.grip = grip
    const rate =
      (sign * v * Math.cos(c.angle) * k) / Math.max(0.78, 1 + k * c.x)
    const maxYaw = Math.min(grip / Math.max(8, v), v * 0.153)
    const steeringLimit = Math.min(
      0.422,
      Math.atan2(3.53 * maxYaw, Math.max(0.1, v)),
    )
    let demand
    if (assist && !c.reverse && !slide) {
      // Follow road curvature at the current offset. No preset lane magnet.
      // Driver input commands lateral speed, with room to unwind near an edge.
      const distance = (c.laps + 1) * length - c.s
      const entry =
        human &&
        (!state.solo || state.free) &&
        c.laps < state.laps - 1 &&
        distance < 249 &&
        distance > 157 &&
        c.turn > 0.23
      const room =
        (entry ? 11.5 : assist === 1 ? 5.87 : 5.36) - Math.sign(c.turn) * c.x
      const sideways =
        c.turn *
        Math.min(assist === 1 ? 7.75 : 6.8, v * 0.41) *
        clamp(room / 2.25, 0, 1)
      const edgeReturn =
        clamp(Math.abs(c.x) - (entry ? 10 : 5.63), 0, 3) * Math.sign(c.x) * 1.55
      const aim = Math.atan2(sideways - edgeReturn, Math.max(9, v))
      const ahead = curve(c.s + v * 0.048)
      demand =
        (-v * ahead) / Math.max(0.78, 1 + ahead * c.x) + (aim - c.angle) * 7.4
      c.lane = c.x
    } else {
      // Only the physical rack sets yaw. Curvature occurs solely in the
      // coordinate transform below. No lookahead, lane forces or auto turn-in.
      const wheel = steeringLimit * c.turn
      demand = (sign * v * Math.tan(wheel)) / 3.53
      c.lane = c.x
    }
    const damageYaw =
      (c.alignment * 0.063 + c.pull * 0.077 + c.pressure * c.pull * 0.056) *
        clamp(v / 12, 0, 1) +
      c.knock * 0.51
    if (sliding) {
      const assisted = assist && !slide ? clamp(1 - c.drift * 1.8, 0, 1) : 0
      slideForces(
        c,
        dt,
        slide,
        frontCap,
        rearCap,
        maxYaw,
        damageYaw,
        demand,
        assisted,
      )
    } else if (direct) {
      lateralForces(
        c,
        dt,
        lateralLimit,
        frontCap,
        rearCap,
        maxYaw,
        damageYaw,
        human,
      )
    } else {
      demand += damageYaw
      c.yawRate = mix(
        c.yawRate,
        clamp(demand, -maxYaw, maxYaw),
        dt * (returning ? 27 : 21),
      )
      if (v < 0.6) c.yawRate *= 0.8
      c.bodyRate = c.yawRate
      c.frontSlip = c.rearSlip = 0
    }
    c.angle = clamp(c.angle + (c.yawRate + rate) * dt, -1.23, 1.23)
    c.lateral = mix(c.lateral, c.yawRate * v, dt * 9)
    const utilisation = Math.abs(c.lateral) / Math.max(1, grip)
    c.slipLoad = mix(
      c.slipLoad,
      clamp(
        Math.max(
          (utilisation - 0.8) * 4 + c.lock,
          sliding ? Math.abs(c.rearSlip) * 3.4 : 0,
        ),
        0,
        1,
      ),
      dt * 9,
    )
    if (!direct && !sliding) {
      const oversteer =
        (0.042 + c.rear * 0.054) *
        clamp((frontCap - rearCap) * 2.6, 0, 1) *
        clamp(utilisation, 0, 1) *
        Math.sign(c.yawRate)
      const slip = oversteer + 0.18 * c.knock
      c.slip = mix(c.slip, clamp(slip, -0.55, 0.55), dt * 8.8)
      const steerWheel = Math.atan2(
        3.53 * (assist ? demand : c.yawRate) * sign,
        Math.max(9, v),
      )
      c.frontAngle = mix(
        c.frontAngle,
        clamp(
          -steerWheel -
            c.turn * (0.022 + 0.18 * Math.exp(-v / 11)) +
            c.slip * 0.56,
          -0.37,
          0.37,
        ),
        dt * 19,
      )
    }
    c.dx = sign * v * Math.sin(c.angle)
    c.x += c.dx * dt
    // A bounded thermal model reacts to corner load, lock-ups and wheelspin.
    c.load = Math.hypot(c.lateral / lateralLimit, c.a / brakingLimit)
    const work =
      c.load ** 2 +
      0.63 * c.slipRatio +
      c.lock * 1.8 +
      c.drift * 2 +
      Math.abs(c.rotation) * 0.23
    c.temperature = clamp(
      c.temperature +
        dt *
          (compound.heat * (3.92 * work + v * (0.013 + dryTread * 0.031)) -
            (c.temperature - 32) *
              (1 + c.water * 0.144) *
              (0.016 +
                0.00025 * v +
                0.00059 * Math.max(0, c.temperature - 102))),
      32,
      152,
    )
    if (endurance) {
      // Fuel flow in kg/s, with fuel cut on overrun, a smaller idle
      // stream and a high-rpm, full-throttle ceiling. No mid-race refuel.
      const load = clamp(c.rpm / 12400, 0, 1)
      const flow =
        c.braking && v > 8
          ? 0
          : 0.001 + 0.0228 * c.throttle * (0.47 + 0.53 * load)
      const usage = c.engineMap === 0 ? 0.78 : c.engineMap === 2 ? 1.29 : 1
      c.fuel = Math.max(0, c.fuel - flow * usage * dt)
      if (c.fuel === 0) retire(c, 5)
    }
    c.wear = clamp(
      c.wear +
        dt *
          compound.wear *
          wearScale *
          (1 + 3.2 * dryTread + 0.33 * (c.frontHot + c.rearHot)) *
          (v / 60) *
          (0.33 + 1.2 * work + Math.max(0, c.temperature - 111) * 0.03),
      0,
      1,
    )
  }
}
