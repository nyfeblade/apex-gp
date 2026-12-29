import { cast, nico } from './campaign.js'
import { startingOrder } from './grid.js'
import { follow } from './traffic.js'
import { duels } from './duels.js'
import { pitLane } from './pit.js'
import { steward } from './steward.js'
import { pilot, idealLine } from './racecraft.js'
import { contactPatch } from './driver.js'
import { handling, topGearSpeed } from './dynamics.js'
import { fresh, degrade, retire } from './damage.js'
import { resetMotion, collisions } from './collisions.js'
import { configure, wheelHeat, powerUnit } from './thermals.js'
import {
  circuitState,
  evolveTrack,
  footprint,
  surfaceGrip,
} from './track-evolution.js'
import { length, mod, clamp, lerp } from './math.js'
import { colors, numbers, short } from './livery.js'
// Switch the selected team into the player's existing slot. Every number
// remains unique, each constructor keeps two cars.
export function entryList(chosen = 0, other) {
  const local = other !== undefined
  const story = globalThis.APEX_STORY && !local
  const ids = [4, 2, 6, 5, 1, 8, 10, 0, 3, 7, 9, 11]
  // Story driver IDs stay fixed through qualifying, the replay and classification.
  if (story) [ids[4], ids[nico]] = [ids[nico], ids[4]]
  const slot = ids.indexOf(chosen * 2)
  ;[ids[7], ids[slot]] = [ids[slot], ids[7]]
  if (local) {
    const second = ids.indexOf(other * 2)
    ;[ids[6], ids[second]] = [ids[second], ids[6]]
  }
  return ids.map((id, i) => {
    let t = id >> 1,
      n = numbers[t][id % 2]
    return [
      story
        ? cast[i]
        : local && (i === 7 || i === 6)
          ? 'Player ' + (8 - i)
          : i === 7
            ? 'You'
            : short[t] + ' ' + n,
      colors[t],
      n,
      t,
    ]
  })
}
import { gridSpacing, medals, station, curves } from './course-data.js'
const N = curves.length,
  h = length / N

const pace = curves.map((k) =>
  Math.min(89, Math.sqrt(23 / (Math.abs(k) + 0.00012))),
)
for (let j = N * 2 - 1; j >= 0; j--) {
  let i = j % N
  pace[i] = Math.min(pace[i], Math.sqrt(pace[(i + 1) % N] ** 2 + 2 * 26 * h))
}
function lookup(tbl, s) {
  let a = mod(s, length) / h,
    i = Math.floor(a) % N
  return lerp(tbl[i], tbl[(i + 1) % N], a % 1)
}
export const corner = (s) => lookup(curves, s),
  advice = (s) => lookup(pace, s)
// Rubber and visual guidance share the same apexes.
const ribbon = curves.map((k, i) => idealLine(i * h))
export const lineAt = (s) => lookup(ribbon, s)
export const gap = (a, b) =>
  mod(a.s - b.s + length * 0.5, length) - length * 0.5
export const turns = [
  258, 422, 597, 674, 829, 911, 1144, 1300, 1402, 1468, 1793, 1970, 2250, 2375,
  2528, 2681, 2770,
].map(station)
export function navigation(s) {
  let i = turns.findIndex((t) => t >= mod(s, length))
  if (i < 0) i = 0
  let t = turns[i]
  return {
    index: i + 1,
    right: corner(t) < 0,
    metres: mod(t - s, length),
    target: Math.round((advice(t) * 3.6) / 5) * 5,
  }
}
export function medal(t) {
  return t <= medals[0]
    ? 'Gold'
    : t <= medals[1]
      ? 'Silver'
      : t <= medals[2]
        ? 'Bronze'
        : 'Finish'
}
export const stages = [0, 29, 38, 47, 55, 63, 71, 80, topGearSpeed]
function accelerate(v) {
  return Math.max(1, 12.95 - 0.048 * v - 0.00101 * v * v)
}
export function race(options, emit = () => {}, trialDriver = 7, second = null) {
  let classifying = false,
    table
  const event = (type, data, seat) => {
    if (classifying) return
    if (second) emit(type, data, seat)
    else emit(type, data)
  }
  let cars = entryList(options.paint, second?.paint).map(
    ([name, color, num, team], id) => ({
      team,
      id,
      name,
      color,
      num,
      s: -8.15 - id * gridSpacing,
      x: id % 2 ? 2.9 : -2.9,
      v: 0,
      a: 0,
      dx: 0,
      laps: 0,
      finish: 0,
      rank: id + 1,
      gear: 1,
      shift: 0,
      angle: 0,
      turn: 0,
      boost: 100,
      firing: false,
      throttle: 0,
      lastHit: -1,
      lapStart: 0,
      best: 0,
      laptimes: [],
      braking: false,
      reverse: false,
      reverseHold: 0,
      slip: 0,
      drift: 0,
      yawRate: 0,
      lateral: 0,
      pressure: 0,
      rack: 0,
      frontAngle: 0,
      slipLoad: 0,
      travel: 0,
    }),
  )
  const duel = second && options.duel
  const solo = !!options.solo || !!options.practice
  const free = !options.practice && options.solo === 2
  const qualifying = !options.practice && options.solo === 3
  const soloId = qualifying ? trialDriver : 7
  const automated = qualifying && soloId !== 7
  if (solo)
    cars = [
      Object.assign(cars[soloId], { s: -4.2, x: 0, rank: 1, gridSlot: 0 }),
    ]
  // In a heads-up start both drivers have exactly the same distance to
  // the line. Preserve their permanent IDs even without the AI field.
  const player2 = second ? cars[6] : null
  if (duel) {
    cars = [cars[7], player2]
    for (const [gridSlot, c] of cars.entries())
      Object.assign(c, { s: -8.15, rank: gridSlot + 1, gridSlot })
  }
  const order =
    solo || duel
      ? cars.slice()
      : startingOrder(options).map((id, gridSlot) =>
          Object.assign(cars[id], {
            s: -8.15 - gridSlot * gridSpacing,
            x: gridSlot % 2 ? 2.9 : -2.9,
            rank: gridSlot + 1,
            gridSlot,
          }),
        )
  const player = cars[solo || duel ? 0 : 7],
    state = {
      player,
      cars,
      order,
      solo,
      free,
      qualifying,
      automated,
      longRace: !solo && options.laps >= 12,
      laps: free ? Infinity : solo ? 1 : options.laps,
      elapsed: 0,
      countdown: free ? 0 : 4.25,
      finished: false,
    }
  if (second) {
    state.player2 = player2
    state.players = [player, player2]
    state.local = true
    state.duel = !!duel
    for (const [seat, c] of state.players.entries()) c.seat = seat
  }
  const isDriver = (c) => c === player || c === player2
  for (const c of cars) {
    fresh(c)
    resetMotion(c)
    c.human = isDriver(c) && !automated
  }
  const rc = steward(state, advice)
  const fight = duels(state, options, turns, corner, event)
  const { contact, barrier } = collisions(state, options, gap, (type, data) => {
    event(type, data)
    if (type === 'collision') rc.incident(data)
  })
  const drive = handling(
    state,
    options,
    corner,
    gap,
    accelerate,
    stages,
    second,
  )
  circuitState(state, options.weather)
  for (const c of cars) footprint(c, state, lineAt(c.s))
  const pit = pitLane(state, options, event)
  state.recover = (seat = 0) => {
    const driver = seat === 0 ? player : seat === 1 ? player2 : null
    if (!driver || driver.finish || driver.pit) return false
    if (state.countdown > 0 || state.finished || driver.retired) return false
    const x = [0, 3, -3, 5.5, -5.5].find(
      (lane) =>
        !cars.some(
          (b) =>
            b !== driver &&
            !b.cleared &&
            !b.finish &&
            Math.abs(gap(driver, b)) < 6 &&
            Math.abs(b.x - lane) < 2.2,
        ),
    )
    if (x === undefined) return false
    resetMotion(driver)
    Object.assign(driver, {
      x,
      lane: x,
      lastHit: -1,
      reverse: false,
      gear: 1,
      v: Math.min(driver.v, 17),
    })
    for (const key of [
      'turn',
      'angle',
      'dx',
      'yawRate',
      'bodyRate',
      'frontSlip',
      'rearSlip',
      'reverseHold',
      'slip',
      'drift',
      'rack',
      'pressure',
      'frontAngle',
      'lateral',
      'a',
    ])
      driver[key] = 0
    contactPatch(driver, corner)
    return true
  }
  let hold = 0
  let chequered = Infinity
  function crossedAt(c) {
    return state.elapsed - (c.s - (c.laps + 1) * length) / Math.max(1, c.v)
  }
  function classify(a, b) {
    if (!!a.retired !== !!b.retired) return a.retired ? 1 : -1
    if (!a.finish && !b.finish) return b.s - a.s
    // The road distance of a classified car keeps increasing during
    // cooldown. Its result must stay frozen at the timing line.
    if (a.laps !== b.laps) return b.laps - a.laps
    if (a.finish && b.finish) return a.finish - b.finish
    return a.finish ? 1 : -1
  }

  const drivers = []
  // Vary light reaction within the same launch window on each race seed.
  const starts = []
  for (const c of cars) {
    drivers[c.id] = pilot(c.id, options.difficulty ?? 1, options.seed ?? 1)
    starts[c.id] = mod(c.id * 4 + (options.seed ?? 1) * (c.id + 3) * 0.7183, 7)
  }
  function robot(c, dt) {
    // Each rival retains its pace strategy and independently plans its line.
    const level = options.difficulty ?? 1
    const margin = 0.013 * Math.sin(c.id * 1.33) - c.id * 0.0036
    const skill = [0.728, 0.871, 0.97][level] + margin
    const v = c.v
    // Keep the same apex and straight targets. On clean tyres, take
    // some of the coasting margin out of the braking approach. Retain
    // it in rain or when front grip is lost.
    const confidence =
      level > 0 && c.water < 0.15 && !c.flag
        ? clamp(1 - 1.4 * c.wear - c.dirty - c.front - c.flat - c.lock, 0, 1)
        : 0
    const look =
      c.s + v * (0.29 + (0.92 - skill) * 0.36 - 0.113 * confidence) + 2.5
    // The tow helps on a straight. Reserve more grip for the
    // aerodynamic loss as lateral load builds on turn-in.
    const load = clamp((Math.abs(corner(look + v * 0.2)) * v * v) / 20, 0, 1)
    const gripFactor = clamp(
      1 -
        0.2 * c.front -
        0.15 * c.rear -
        0.16 * c.dirty * (0.28 + 0.72 * load) -
        0.14 * c.floor -
        0.12 * c.wear -
        0.42 * c.flat -
        0.11 * c.gearbox,
      0.36,
      1,
    )
    let target =
      Math.min(advice(look), advice(c.s + v * (0.065 + 0.071 * confidence))) *
      skill *
      gripFactor
    const reserve =
      c.compound === 4
        ? 0.92 - 0.12 * (1 - c.water)
        : c.compound === 3
          ? 0.96
          : 1
    target *= Math.sqrt(Math.min(1, surfaceGrip(c) * reserve * (1 - c.fade)))
    const near = []
    for (let a of cars) {
      if (a === c || a.finish || a.cleared || (a.pit && a.x > 10)) continue
      let d = gap(a, c)
      if (a.retired && d > -4 && d < 100)
        target = Math.min(target, Math.sqrt(24 * 24 + Math.max(0, d - 20) * 39))
      if (
        d > -27 &&
        d < Math.max(44, 18 + 1.67 * (c.v - (a.reverse ? -a.v : a.v)))
      ) {
        near.push([a, d])
      }
    }
    fight(c, near, dt)
    const steer = drivers[c.id](c, dt, near, corner)
    if (c.brakeMiss > 0 && target < v + 2 && c.brakeMiss > 0.15) {
      c.brakeMiss = Math.max(0.15, c.brakeMiss - dt)
      target += Math.min(12, (c.lossRisk ? 33 : 15) * c.brakeMiss)
    }
    target = Math.min(target, follow(c, near))
    const launch =
      state.elapsed > 0.13 + starts[c.id] * 0.029 + 0.15 * (1 - skill)
    const throttle = launch
      ? clamp(
          (target - v + 0.54) * 0.54,
          0,
          [0.79, 0.931, 1][level] + Math.min(0, margin),
        )
      : 0
    const brake = c.brakeMiss < 0 ? 1 : clamp((v - target) * 0.192, 0, 0.92)
    // Spend harvested energy to attack or cover a run, with a reserve
    // for later laps. The drivetrain accounts for charge, heat and grip.
    const deploy =
      level > 0 &&
      throttle > 0.84 &&
      !brake &&
      v > 30 &&
      load < 0.69 &&
      target > v + 3.4 &&
      c.boost > (c.laps === state.laps - 1 ? 3 : 19) &&
      (c.attack ||
        (c.boost > 68 && advice(c.s + v * 1.12) > 77) ||
        near.some(
          ([a, d]) =>
            !a.retired &&
            !a.pit &&
            !a.spin &&
            Math.abs(a.s - c.s) < length / 2 &&
            (d > 0 ? d < 34 && a.v > v - 6 : d > -18 && a.v > v - 0.3),
        ))
    drive(c, dt, {
      steer,
      analog: true,
      brake,
      throttle,
      boost:
        deploy ||
        (level === 2 &&
          throttle > 0.94 &&
          v > 48 &&
          target > v + 7 &&
          c.boost > 14),
    })
  }
  function step(dt, input, input2) {
    if (state.finished && !classifying) return
    configure(player, input.brakeBias, input.engineMap)
    if (player2) configure(player2, input2.brakeBias, input2.engineMap)
    if (state.countdown > 0) {
      let light = Math.floor((4.25 - state.countdown) / 0.635)
      state.countdown -= dt
      let next = Math.floor((4.25 - state.countdown) / 0.635)
      player.throttle = input.throttle || options.auto ? 1 : 0
      player.rpm = player.throttle ? 11700 : 3800
      if (second) {
        player2.throttle = input2.throttle || second.auto ? 1 : 0
        player2.rpm = player2.throttle ? 11700 : 3800
      }
      if (next !== light && next <= 5) event('light', next)
      if (state.countdown <= 0) event('go')
      return
    }
    state.elapsed += dt
    evolveTrack(state, dt)
    for (let c of cars) {
      if (c.finish) {
        if (!isDriver(c)) c.s += c.v * dt
        continue
      }
      if (c.cleared) continue
      footprint(c, state, lineAt(c.s))
      wheelHeat(c, dt)
      degrade(c, dt)
      powerUnit(c, dt, options.damage !== 0)
      if (c.retired || c.spin) {
        c.attack = c.lossRisk = c.brakeMiss = 0
        c.opponent = -1
      }
      if (pit(c, dt)) continue
      if (c.retired) {
        c.disabled += dt
        if (c.v < 0.12) {
          c.v =
            c.a =
            c.dx =
            c.spin =
            c.slipLoad =
            c.knock =
            c.hop =
            c.hopV =
            c.lateral =
              0
          c.stopped += dt
          if ((second || c !== player) && c.stopped > 10) c.cleared = 1
          continue
        }
      }
      c.knock *= Math.exp(-dt * 3.75)
      c.hopV -= dt * 14
      c.hop += c.hopV * dt
      if (c.hop < 0) {
        c.hop = 0
        c.hopV = c.hopV < -0.7 ? -c.hopV * 0.29 : 0
      }
      if (c.retired) {
        // With the driveline cut, keep the remaining momentum. Friction
        // arrests yaw wherever it settles instead of righting the wreck.
        const skid = Math.abs(Math.sin(c.rotation + c.slip))
        c.rotation += dt * c.spin
        c.spin *= Math.exp(-dt * (1.45 + 6 / Math.max(1, c.v)))
        c.a = -(
          4.1 +
          5.6 * skid +
          5.8 * c.flat +
          4.9 * c.floor +
          0.0028 * c.v * c.v
        )
        c.angle *= Math.exp(-dt * 0.94)
        c.dx = (c.reverse ? -1 : 1) * c.v * Math.sin(c.angle)
        c.x += c.dx * dt
        c.slipLoad = skid
      } else if (c.spin) {
        // Sustained yaw with frictional energy loss, independent of the camera.
        c.rotation += dt * c.spin
        c.spin *= Math.exp(-dt * 0.66)
        c.a = -Math.min(27, 9.45 + c.v * 0.139)
        c.throttle = 0
        c.pressure = 0.65
        c.firing = false
        c.braking = true
        c.slipLoad = 1
        // Momentum carries a spinning car along the tangent as the road turns
        // underneath it. Side force builds briefly, then falls with speed.
        c.angle = clamp(
          c.angle * Math.exp(-dt * 0.53) +
            corner(c.s) * c.v * dt +
            0.24 * dt * Math.sin(c.rotation),
          -0.93,
          0.93,
        )
        c.slip *= Math.exp(-dt * 4)
        c.dx = c.v * Math.sin(c.angle)
        c.x += c.dx * dt
        if (
          Math.abs(c.rotation) >= Math.PI * 2 - 0.024 ||
          Math.abs(c.spin) < 0.55
        ) {
          c.rotation = c.spin = c.yawRate = 0
          c.angle *= 0.29
          c.bodyRate = 0
          c.lane = c.x
        }
      } else if (isDriver(c) && !automated)
        drive(c, dt, c === player ? input : input2)
      else robot(c, dt)
      c.v = clamp(c.v + c.a * dt, 0, c.reverse ? 11.1 : 97.2)
      if (!c.retired && !c.reverse && !c.spin)
        c.peakSpeed = Math.max(c.peakSpeed, c.v)
      let ds =
        (c.v * Math.cos(c.angle)) / clamp(1 + corner(c.s) * c.x, 0.84, 1.16)
      c.s += (c.reverse ? -1 : 1) * ds * dt
      if (c.retired) continue
      if (c.reverse) {
        c.gear = 1
        continue
      }
      if (c.shift > 0) c.shift -= dt
      if (isDriver(c) && c.manual) continue
      if (c.v > stages[c.gear] + 0.36 && c.gear < 8 && c.shift <= 0) {
        c.gear++
        c.shift = 0.077
      } else if (
        c.gear > 1 &&
        c.v < stages[c.gear - 1] - 2.25 &&
        c.shift <= 0
      ) {
        c.gear--
        c.shift = 0.091
      }
    }
    rc.holdOrder()
    for (let j = 0; j < cars.length; j++)
      for (let k = j + 1; k < cars.length; k++) {
        const a = cars[j],
          b = cars[k]
        if (!a.pit && !b.pit) contact(a, b)
      }
    for (const c of cars) if (!c.finish && !c.cleared && !c.pit) barrier(c)
    for (const c of cars)
      if (!c.cleared && !c.finish && !c.pit) contactPatch(c, corner)
    // A lapped runner takes the flag on the next line crossing after the
    // leader. Compare interpolated timestamps if both cross in one tick.
    if (
      state.longRace &&
      chequered === Infinity &&
      order[0].s >= state.laps * length - 200
    ) {
      for (const c of cars)
        if (!c.retired && c.s >= state.laps * length)
          chequered = Math.min(chequered, crossedAt(c))
    }
    for (let c of cars)
      if (!c.finish && !c.retired && c.s >= (c.laps + 1) * length) {
        const finishTime = crossedAt(c)
        let lap = finishTime - c.lapStart
        c.lapStart = finishTime
        c.laps++
        c.stint++
        c.laptimes.push(lap)
        c.best = c.best ? Math.min(lap, c.best) : lap
        if (c.laps === state.laps || finishTime >= chequered) {
          if (options.strategy && !state.solo && state.laps > 1 && !c.stops)
            c.penalty = 25
          c.finish = finishTime + c.penalty
          if (second && isDriver(c)) event('driverFinish', c.finish, c.seat)
        } else if (isDriver(c)) event('lap', lap, c.seat)
      }
    order.sort(classify)
    order.forEach((c, i) => (c.rank = i + 1))
    rc.update(dt)
    if (classifying) return
    if (second) {
      for (const c of state.players) {
        if (c.retired && c.retiredAt === undefined) {
          c.retiredAt = state.elapsed
          event('driverDNF', c.retired, c.seat)
        }
      }
      // One car may retire or cross the line far ahead of the other.
      // The other seat keeps racing in real time, even with a penalty.
      if (
        !state.players.every((c) => c.finish || (c.retired && c.stopped > 3.4))
      )
        return
      state.finished = true
      event('finish')
      return
    }
    if (
      (player.finish &&
        (state.elapsed >= player.finish ||
          cars.every((c) => c.finish || c.retired))) ||
      (player.retired && player.stopped > 3.4)
    ) {
      state.finished = true
      event('finish')
    }
  }
  if (second)
    state.endRace = () => {
      if (state.finished) return
      for (const c of state.players) {
        if (c.finish || c.retired) continue
        retire(c, 6)
        c.retiredAt = state.elapsed
        event('driverDNF', c.retired, c.seat)
      }
      order.sort(classify)
      order.forEach((c, i) => (c.rank = i + 1))
      state.finished = true
      event('finish')
    }
  // Complete the field on demand. Keep each pilot's reaction timers, its
  // remaining tyre windows and active local yellows. This is only legal
  // after the live run is terminal, so its private controllers never resume.
  // Swap the mutable logs and restore the original public objects even on
  // error, keeping replay frames, audio and the finish screen untouched.
  state.finishTable = () => {
    if (table) return table
    if (!state.finished || solo) return order
    if (!player.finish && !player2?.finish) {
      if (!second) return order
      // No classified human. Preserve the field at the point of withdrawal.
      table = order.map((c) => ({ ...c, timedOut: false }))
      return table
    }
    const frame = { ...state }
    const snapshot = cars.map((c) => ({ ...c }))
    const positions = order.slice()
    const crossing = chequered
    const running = (c) => !c.finish && !c.retired
    try {
      classifying = true
      state.incidents = []
      for (const c of cars) c.laptimes = c.laptimes.slice()
      const idle = {}
      for (let tick = 0; tick < 240 * 120 && cars.some(running); tick++)
        step(1 / 120, idle, idle)
      // An immobilised car must never receive a fabricated finishing time.
      table = order
        .map((c) => ({ ...c, timedOut: running(c) }))
        .sort((a, b) =>
          !!a.finish === !!b.finish ? classify(a, b) : a.finish ? -1 : 1,
        )
      table.forEach((c, i) => (c.rank = i + 1))
    } finally {
      for (const [i, c] of cars.entries()) {
        const before = snapshot[i]
        for (const key of Object.keys(c)) if (!(key in before)) delete c[key]
        Object.assign(c, before)
      }
      order.splice(0, order.length, ...positions)
      Object.assign(state, frame)
      chequered = crossing
      classifying = false
    }
    return table
  }
  state.tick = (input, input2) => {
    step(1 / 120, input, input2)
    // Resolve any finishers within the time penalty at full simulation detail.
    while (!second && player.finish && player.penalty && !state.finished)
      step(1 / 120, input)
  }
  state.update = (dt, input, input2) => {
    hold += Math.min(0.1, dt)
    while (hold >= 1 / 120) {
      state.tick(input, input2)
      hold -= 1 / 120
    }
  }
  return state
}
