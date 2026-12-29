// Distances are measured parallel to the main straight. The pit lane has a
// timing line, shared fast lane and six staggered boxes. No race time is skipped.
import { replaceWing } from './damage.js'
import { tyreCall } from './track-evolution.js'
import { blankets } from './thermals.js'
import { stintPlan } from './strategy.js'
import { length, clamp, lerp, mod } from './math.js'
export const pitCall = 242,
  lastCall = 197,
  laneCommit = 8.72
export const pitX = 16.93
export const bay = (team) => -61 + 24 * team
export const serviceTime = 2.46
export function ease(x, a, b) {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
export const namesOfTyres = ['Soft', 'Medium', 'Hard', 'Intermediate', 'Wet']
// Compare two arrival times, measured along the racing surface. Include
// acceleration from a queue and the speed change at the end of the limiter.
const acceleration = 10.8
function travelTime(d, v, cap) {
  const exit = Math.min(cap, Math.sqrt(v * v + 2 * acceleration * d))
  const rise = (exit - v) / acceleration
  return rise + (d - 0.5 * (exit + v) * rise) / cap
}
function yieldAtExit(c, loc, cars) {
  const limited = Math.max(0, 148 - loc)
  const limiter = 80 / 3.6
  const limitedTime = travelTime(limited, c.v, limited ? limiter : 36)
  const v = limited
    ? Math.min(limiter, Math.sqrt(c.v * c.v + 2 * acceleration * limited))
    : c.v
  const start = loc + limited
  const endTime = limitedTime + travelTime(211 - start, v, 36)
  const exitV = Math.min(36, v + acceleration * (endTime - limitedTime))
  for (const a of cars) {
    if (a === c || a.pit || a.retired || a.finish || a.reverse || a.v < 1)
      continue
    // The release path ends at x=3.43. Cover a full car width plus
    // clearance, including a runner moving across towards the blend line.
    const x = a.x + clamp(a.dx * 0.55, 0, 2)
    if (x < 1.1) continue
    const d = mod(a.s - c.s + length * 0.5, length) - length * 0.5
    if (d < -340 || d > 100) continue
    // Estimate first lateral overlap along the eased exit from 13.39 to
    // 3.43. Leave a braking margin for a fast car approaching from behind.
    const entry = clamp(208 - 4.75 * x, 169, 203)
    const first = limitedTime + travelTime(entry - start, v, 36)
    const speed = a.v + clamp(a.a * 0.55, -2, 3)
    const ahead = d + speed * first - (entry - loc)
    const clear = d + speed * endTime - (211 - loc)
    if (
      Math.min(ahead, clear) < 9 &&
      Math.max(ahead, clear) > -8 - 0.62 * Math.max(0, speed - exitV)
    )
      return true
  }
  return false
}
export function pitLane(state, options, event) {
  const { player, player2, cars } = state
  const human = (c) => c === player || c === player2
  const m = options.chapter
  if (m?.index === 1 && cars[5]) cars[5].compound = m.pick === 0 ? 0 : 1
  for (const c of cars)
    Object.assign(c, {
      pit: 0,
      penalty: 0,
      requested: 0,
      nextTyre: c.compound === 1 ? 0 : 1,
      explicitTyre: false,
      stops: 0,
      pitTime: 0,
      pitPos: -500,
      pitWing: 0,
      pitWait: 0,
      service: 0,
      oldTyre: c.compound,
    })
  // Split each pair of team-mates across different windows, including
  // optional-stop races. Wear and damage can bring a stop forward.
  const seed = options.seed ?? 1
  const plan = new Map()
  const seen = new Set()
  const extend = new Set()
  for (const c of cars) {
    const later = Number(seen.has(c.team)) ^ ((seed + c.team) & 1)
    seen.add(c.team)
    if (state.longRace && !human(c)) {
      const tactics = stintPlan(state.laps, seed, c.team, later)
      c.compound = c.oldTyre = tactics.start
      c.nextTyre = tactics.windows[0].next
      plan.set(c, tactics)
      continue
    }
    if (m?.stop && c.id === 5) {
      plan.set(c, m.pick === 0 ? 0 : state.laps - 2)
      continue
    }
    // Give one teammate the option to extend a healthy set to the finish.
    // Vary which car gets the long stint independently of its box window.
    if (later ^ (Math.floor(seed / 4 + c.team * 0.37) & 1)) extend.add(c)
    const long = state.laps >= 5
    plan.set(
      c,
      long
        ? 1 + later + ((seed + c.team) % 5 === 0 ? (later ? 1 : -1) : 0)
        : later,
    )
  }
  function windowOpen(c) {
    if (c.stops || c.laps < plan.get(c)) return false
    if (options.strategy || m) return true
    const projectedWear = (c.wear * state.laps) / Math.max(0.5, c.s / length)
    if (projectedWear > 0.78) return true
    if (extend.has(c)) return false
    // A fresh set is worth less when it costs the lead or a podium.
    return !(
      c.rank <= 3 &&
      projectedWear < 0.55 &&
      cars.some(
        (a) =>
          a !== c &&
          !a.retired &&
          !a.pit &&
          !a.requested &&
          c.s > a.s &&
          c.s - a.s < 510,
      )
    )
  }
  function enter(c, line) {
    Object.assign(c, {
      pit: 1,
      attack: 0,
      opponent: -1,
      brakeMiss: 0,
      lossRisk: 0,
      line,
      startX: c.x,
      oldTyre: c.compound,
      pitTime: 0,
      pitWing: +(c.front > 0.12 || !!(c.broken & 3)),
      requested: 0,
      pitWait: 0,
      service: 0,
      pitStart: c.s - line,
      spin: 0,
      rotation: 0,
      boosting: 0,
      reverse: false,
      shift: 0,
      bodyRate: 0,
      yawRate: 0,
      slip: 0,
      drift: 0,
      rack: 0,
      kerb: 0,
      kerbL: 0,
      kerbR: 0,
      lock: 0,
      firing: false,
      managed: 0,
      assistBrake: 0,
      slipLoad: 0,
      slipRatio: 0,
      lateral: 0,
      limiter: 0,
    })
    c.pitPos = c.s - line - bay(c.team)
    if (player2) {
      c.oldWear = c.wear
      c.oldTemperature = c.temperature
    }
    if (human(c)) {
      if (c === player) state.firstBoxLap ??= c.laps + 1
      if (player2) c.firstBoxLap ??= c.laps + 1
      event('pitEntry', undefined, c.seat)
    }
  }
  if (options.practice) {
    state.countdown = 0
    player.s = -pitCall
    player.x = 2.85
    player.v = 52
    player.wear = 0.65
    enter(player, 0)
  }
  state.box = (command, seat = 0) => {
    const c = seat === 0 ? player : seat === 1 ? player2 : null
    if (!command || !c || c.finish || c.retired || state.finished || c.pit)
      return
    if (state.laps === 1) {
      event('noStop', 'Use Free Drive or a multi-lap race', c.seat)
      return
    }
    if (command === 2) {
      c.nextTyre = (c.nextTyre + 1) % (state.weather === 3 ? 5 : 3)
      c.explicitTyre = true
    } else if (command === 1) {
      if (
        !c.requested &&
        (c.laps >= state.laps - 1 ||
          (c.laps === state.laps - 2 && c.s > (c.laps + 1) * length - lastCall))
      ) {
        event('noStop', undefined, c.seat)
        return
      }
      c.requested = 1 - c.requested
    }
  }
  return function pit(c, dt) {
    if (c.retired) return false
    if (!c.pit) {
      if (c.spin || c.reverse || c.laps >= state.laps - 1) return false
      const line = (c.laps + 1) * length
      const left = line - c.s
      if (state.weather === 3 && human(c) && !c.explicitTyre) {
        const next = tyreCall(state, c)
        c.nextTyre =
          next >= 3 || c.compound >= 3 ? next : c.compound === 1 ? 0 : 1
      }
      if (!human(c) && left < 440 && !c.requested) {
        if (state.longRace) plan.get(c).choose(c, state)
        else if (
          c.flat > 0.14 ||
          c.front > 0.31 ||
          c.wear > 0.6 ||
          windowOpen(c)
        ) {
          const remaining = state.laps - c.laps - 1
          c.nextTyre = remaining >= 3 ? 2 : c.compound === 0 ? 1 : 0
          c.requested = 1
        }
        if (state.weather === 3) {
          const next = tyreCall(state, c)
          if (next >= 3 || c.compound >= 3) {
            // Crossovers can advance a stop independently of the normal
            // wear window. A scheduled stop still gets the right tread.
            if (next !== c.compound) c.requested = 1
            if (c.requested) c.nextTyre = next
          }
        }
      }
      // A driver can enter unannounced by crossing the painted splitter
      // on the right. The lane controller then owns braking and service.
      const driveIn =
        human(c) &&
        left <= 228 &&
        left >= 157 &&
        c.x >= laneCommit &&
        c.dx >= -0.5
      if (!driveIn && (!c.requested || left > pitCall || left < lastCall))
        return false
      enter(c, line)
    }
    if (state.longRace) c.fuel = Math.max(0, c.fuel - 0.002 * dt)
    const loc = c.s - c.line
    const box = bay(c.team),
      d = loc - box
    const others = cars.filter(
      (a) => a !== c && a.pit && !a.retired && !a.finish,
    )
    const stopped = c.pit === 2
    const old = c.v
    if (stopped) {
      c.pitTime += dt
      c.v = 0
      if (c.pitTime >= 1.97 && !c.service) {
        c.service = 1
        c.compound = c.nextTyre
        c.wear =
          c.punctures =
          c.flat =
          c.pull =
          c.lossFL =
          c.lossFR =
          c.lossRL =
          c.lossRR =
            0
        c.temperature = 78
        blankets(c)
        c.explicitTyre = false
        c.drag = c.floor * 0.032 + 0.047 * Math.abs(c.alignment)
      }
      if (c.pitWing && c.pitTime >= 4.72) {
        c.broken &= ~3
        replaceWing(c)
        c.front = 0
      }
      if (c.pitTime >= (c.pitWing ? 5.38 : serviceTime)) {
        // A car already on the limiter gains up to v²/(2a) before
        // the departing car matches it. Cars launching from different
        // garages at the same time can safely accelerate in parallel.
        const traffic = others.some(
          (a) =>
            a.pit !== 2 &&
            (a.pit === 3 || a.x < 15.56) &&
            a.s - a.line >
              box - (a.pit === 3 ? 8.6 + (a.v * a.v) / 21.6 : 32) &&
            a.s - a.line < box + 8 &&
            (a.pit === 3 || a.v > 1),
        )
        c.pitWait = +traffic
        if (!traffic) {
          c.pit = 3
          c.stops++
          c.nextTyre = c.compound === 1 ? 0 : 1
          if (human(c)) event('release', c.pitTime, c.seat)
        }
      }
    } else {
      let remaining = c.pit === 1 ? -d : Infinity
      let mergeSpeed = Infinity,
        progress = Infinity
      for (const a of others) {
        const gap = a.s - a.line - loc
        if (gap <= 0) continue
        // Two human calls can arrive exactly abreast. Give the trailing
        // car extra braking authority while there is room to queue up.
        if (player2 && loc < -105 && gap < 10) {
          mergeSpeed = Math.min(mergeSpeed, Math.max(0, a.v + 1.8 * (gap - 9)))
          if (
            Math.abs(c.startX - a.startX) < 1.85 ||
            (gap > 5.4 && Math.abs(c.x - a.x) < 2.1)
          )
            // A car earlier in the update order has already advanced.
            progress = Math.min(
              progress,
              Math.max(0, gap - 5.45) / dt +
                (cars.indexOf(a) < cars.indexOf(c) ? 0 : a.v),
            )
        }
        // Reserve a slot before converging on the single-file speed trap.
        if (loc < -145 && gap < 13) {
          remaining = Math.min(
            remaining,
            Math.max(0, gap - 8.6) + (a.v * a.v) / 61,
          )
        }
        if (c.team === a.team)
          remaining = Math.min(
            remaining,
            Math.max(0, gap - 6.28) + (a.pit === 3 ? (a.v * a.v) / 31 : 0),
          )
        else if (
          (a.x < 15.56 || a.pit === 3) &&
          a.pit !== 2 &&
          (c.x < 15.56 || c.pit === 3)
        )
          remaining = Math.min(
            remaining,
            Math.max(0, gap - 7.5) + (a.v * a.v) / 31,
          )
      }
      // Stop before the blend line. A late hazard must leave enough
      // distance to brake normally instead of snapping velocity to zero.
      const stopping = (c.v * c.v) / (2 * 29.5) // below the 31 m/s² brake limit
      if (loc > 125 && loc + stopping < 169 && yieldAtExit(c, loc, cars))
        remaining = Math.min(remaining, Math.max(stopping, 159 - loc))
      const speed =
        loc < -143
          ? Math.sqrt((80 / 3.6) ** 2 + Math.max(0, -143 - loc) * 40)
          : loc < 148
            ? 80 / 3.6
            : 36
      const aim = Math.min(
        mergeSpeed,
        speed,
        Math.sqrt(Math.max(0, remaining * 29)),
      )
      c.v = clamp(
        old +
          clamp(
            aim - old,
            -dt * (mergeSpeed < Infinity ? 51 : 31),
            dt * acceleration,
          ),
        0,
        Math.min(remaining / dt, 100, progress),
      )
      c.s += c.v * dt
      if (c.pit === 1 && box - (c.s - c.line) < 0.002) {
        c.s = c.line + box
        c.pit = 2
        c.v = 0
        if (human(c)) event('onJacks', undefined, c.seat)
      }
    }
    const q = c.s - c.line
    c.pitPos = q - box
    const xAt = (t) =>
      lerp(c.startX, 13.39, ease(t, c.pitStart, -132)) +
      (pitX - 13.39) *
        (ease(t, box - 16.5, box - 2.5) - ease(t, box + 2.5, box + 16.5)) -
      9.96 * ease(t, 148, 211)
    c.x = xAt(q)
    c.dx = (c.v * (xAt(q + 0.2) - xAt(q - 0.2))) / 0.4
    // Stay on parallel paths until the other wing clears the rear tyres.
    // Bleed the offset out progressively instead of snapping into the lane.
    if (player2 && (q < -120 || c.mergeOffset)) {
      const previous = c.mergeOffset || 0
      let offset = Math.max(0, previous - dt * 4)
      for (const a of cars) {
        if (a === c || a.retired || a.finish || (!a.pit && !a.requested))
          continue
        const startX = a.pit ? a.startX : a.x
        if (startX - c.startX < 1.85) continue
        const gap = (a.pit ? a.s - a.line : a.s - (a.laps + 1) * length) - q
        const overlap = 1 - ease(Math.abs(gap), 6.1, 12)
        offset = Math.max(offset, overlap * (c.x - a.x + 2.12))
      }
      c.mergeOffset = offset
      c.x -= offset
      c.dx -= (offset - previous) / dt
    }
    c.angle = Math.atan2(c.dx, Math.max(1, c.v))
    c.frontAngle = -clamp(
      3.53 * (xAt(q + 1) + xAt(q - 1) - 2 * xAt(q)),
      -0.24,
      0.24,
    )
    c.a = clamp((c.v - old) / dt, player2 ? -51 : -31, 11)
    c.braking = c.a < -0.5 || c.pit === 2
    c.pressure = c.braking ? 0.65 : 0
    c.throttle = c.braking ? 0 : c.a > 0.5 ? 0.83 : 0.27
    c.gear = c.v > 29 ? 2 : 1
    c.rpm =
      c.pit === 2
        ? 4100 + Math.sin(c.pitTime * 11) * 240
        : Math.max(4500, c.v * (c.gear === 1 ? 420 : 315))
    c.suggested = c.gear
    if (q >= 211) {
      c.pit = 0
      c.stint = 0
      c.a = c.angle = c.frontAngle = c.dx = 0
      c.lane = c.x
      if (human(c)) event('pitExit', undefined, c.seat)
    }
    if (options.practice && c.pitPos > 26) state.finished = true
    return true
  }
}
