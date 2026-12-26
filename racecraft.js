// Road position, lateral offset in metres. Use a common approach for the
// paired apexes at 3/4, 5/6 and 9/10. A driver can only request steering.
import { clamp, mod, length, lerp } from './math.js'
import { station, curves, apexStations } from './course-data.js'
// Use the local direction and radius on every new layout. Between linked
// turns stay on the same side or change sides once. Only open up on a
// straight with enough distance for an outside approach.
function racingLine(marks) {
  const route = [[0, -1.2]]
  for (const s of marks) {
    const k = curves[Math.round((s * curves.length) / length)]
    const x = -Math.sign(k) * clamp(3.3 + Math.abs(k) * 110, 3.65, 5.8)
    const [prev, side] = route[route.length - 1]
    const d = s - prev
    if (d > 220 && (!prev || Math.sign(x) === Math.sign(side)))
      route.push([s - Math.min(160, d * 0.49), -Math.sign(x) * 4.8])
    else if (d > 360) route.push([s - 164, -Math.sign(x) * 4.2])
    route.push([s, x])
  }
  route.push([length - 125, -3.1], [length, -1.2])
  return route
}
const anchors = apexStations
  ? racingLine(apexStations)
  : [
      [0, -1.2],
      [142, -4.6],
      [259, 6.7],
      [355, -2.8],
      [430, 4.1],
      [514, -4.1],
      [604, 3.2],
      [681, 6.45],
      [770, 4.5],
      [836, -5.8],
      [899, -6.4],
      [1050, 2.7],
      [1140, -5.3],
      [1230, -3.4],
      [1300, 2.2],
      [1350, 0.6],
      [1405, 4.6],
      [1461, 6.2],
      [1583, -2.5],
      [1693, 4.6],
      [1797, -6.95],
      [1885, -3.4],
      [1992, 6.4],
      [2110, -2.5],
      [2210, -3.3],
      [2260, 1.35],
      [2313, 0.6],
      [2382, 6.55],
      [2460, 4.8],
      [2530, -6.9],
      [2610, -4.4],
      [2688, 6.6],
      [2768, 4.6],
      [2865, -3.15],
      [length, -1.2],
    ].map(([s, x]) => [s === length ? s : station(s), x])
export function idealLine(station) {
  const s = mod(station, length)
  const i = anchors.findIndex(([at]) => at > s)
  const [a, x] = anchors[i - 1],
    [b, y] = anchors[i]
  // Leave a usable margin to the white line for the visual guide.
  const u = (s - a) / (b - a)
  return 0.755 * lerp(x, y, u * u * (3 - 2 * u))
}
function sample(key) {
  const n = Math.sin(key * 12.738 + 7.91) * 43658.574
  return n - Math.floor(n)
}
export function pilot(id, level, seed = 1) {
  const trait = (i) => sample(2001 * id + 26 * i + 514)
  const width = 0.92 + 0.14 * trait(1),
    late = 10 * trait(2) - 4.4
  const confidence = trait(3)
  const reaction = 0.076 + (2 - level) * 0.021 + 0.034 * trait(4)
  let next = 0,
    held = 0,
    prior = 0,
    goal = 0,
    timing = 0,
    defense = 0,
    holdTo = 0
  const errors = new Map()
  function path(c, station, pressure) {
    const s = mod(station, length)
    const lap = Math.floor(station / length)
    const i = anchors.findIndex(([at]) => at > s)
    const [a, x] = anchors[i - 1],
      [b, y] = anchors[i]
    function offset(index, val) {
      const key = lap * (anchors.length - 1) + index
      if (!errors.has(key)) {
        const rand = (k) => sample(key * 791 + id * 314 + seed * 19 + k * 41)
        const strain =
          pressure * 0.44 +
          c.dirty * 0.58 +
          c.wear * 0.75 +
          c.front +
          c.rear +
          0.17 * Math.abs(c.alignment)
        const scatter = 0.33 + (2 - level) * 0.16 + 0.36 * strain
        const miss = rand(1) < 0.029 + 0.056 * strain + 0.018 * (2 - level)
        const early = rand(2) < 0.3
        // A late turn-in leaves a wide apex. Turning too early clips the inside.
        const error =
          (rand(3) + rand(4) - 1) * scatter +
          (miss ? (early ? 1.38 : -2.65) * (0.77 + rand(5) * 0.55) : 0)
        // Scale misjudgments in time. Big misses shorten the
        // preview, so the correction can arrive too late for available grip.
        const delay = miss
          ? early
            ? -0.13
            : 0.14 + 0.26 * rand(6)
          : (rand(7) - 0.5) * 0.08
        errors.set(key, { error, delay })
      }
      const { error, delay } = errors.get(key)
      return {
        x: Math.sign(val) * clamp(Math.abs(val) * width + error, 0, 7.85),
        delay,
      }
    }
    const left = offset(i - 1, x),
      right = offset(i, y)
    const t = clamp((s - a) / (b - a), 0, 1)
    timing = lerp(left.delay, right.delay, t * t * (3 - 2 * t))
    const u = clamp(t - (4 * t * (1 - t) * timing * c.v) / (b - a), 0, 1)
    return lerp(left.x, right.x, u * u * (3 - 2 * u))
  }
  return function choose(c, dt, near, corner) {
    next -= dt
    if (next > 0) return held
    next += reaction
    const v = c.v
    let pressure = 0
    for (const [a, d] of near)
      if (!a.retired) pressure = Math.max(pressure, 1 - Math.abs(d) / 19)
    const scan = 0.58 + (0.5 - confidence) * 0.11
    const s = c.s + v * scan - late
    const line = path(c, s, pressure)
    const launch = clamp((c.s - 26) / 115, 0, 1)
    let target = lerp((c.gridSlot ?? c.id) % 2 ? 2.9 : -2.9, line, launch)
    let lo = -7.8,
      hi = 7.8
    let avoid = 0
    // One defensive choice on approach. Commit before braking, and always
    // yield space to a car with overlap, including the player.
    if (c.s >= holdTo) defense = 0
    const approaching = corner(c.s + v * 1.34)
    if (
      !defense &&
      c.s > 155 &&
      c.s >= holdTo &&
      v > 41 &&
      confidence > 0.31 &&
      Math.abs(approaching) > 0.009 &&
      c.pressure < 0.06 &&
      Math.abs(corner(c.s)) < 0.005 &&
      near.some(([a, d]) => !a.retired && d < -8 && d > -21 && a.v > v - 0.35)
    ) {
      defense = -Math.sign(approaching)
      holdTo = c.s + v * 1.04
    }
    if (defense) target = lerp(target, defense * 2.4, 0.65)
    if (c.attack) {
      const mark = near.find(([a]) => a.id === c.opponent)
      if (mark)
        target = lerp(
          target,
          clamp(mark[0].x + 2.64 * c.attack, -6.85, 6.85),
          0.82,
        )
    }
    if (c.flag) target = c.flag === 2 ? 0 : target * 0.56
    for (const [a, d] of near) {
      const overlap = d + (a.v - v) * 0.48
      if (d < -7 && overlap < -7) continue
      if (c.flag === 2 && !a.spin && !a.retired && Math.abs(d) > 8.3) continue
      const predicted = a.x + clamp(a.dx * 0.39, -2.1, 2.1)
      const lane =
        c.opponent === a.id && c.attack
          ? (c.brakeMiss < 0 ? 1.74 : 2.21) + 0.19 * (1 - confidence)
          : 2.69 + 0.36 * (1 - confidence)
      const split = predicted - c.x
      if (Math.abs(d) < 8.1 || Math.abs(overlap) < 8.2) {
        if (Math.abs(a.x - c.x) < 0.6 && d > 5.38) {
          const side =
            Math.abs(predicted) > 2
              ? -Math.sign(predicted)
              : Math.sign(prior || target - predicted || (id % 2) - 0.5)
          if (side > 0) lo = Math.max(lo, predicted + lane)
          else hi = Math.min(hi, predicted - lane)
        } else if (a.x > c.x) hi = Math.min(hi, predicted - lane)
        else lo = Math.max(lo, predicted + lane)
      } else if (
        d > 0 &&
        (overlap < 18 || (a.retired && d < 74)) &&
        Math.abs(target - predicted) < lane
      ) {
        let side =
          Math.abs(split) > 0.85
            ? -Math.sign(split)
            : Math.abs(predicted) > 3
              ? -Math.sign(predicted)
              : Math.sign(prior || target - predicted || (id % 2) - 0.5)
        if (Math.abs(predicted + side * lane) > 6.9) side = -side
        if (c.opponent === a.id && c.attack) side = c.attack
        const urgency =
          a.retired || a.spin
            ? 1
            : clamp((18 - overlap) / 9 + 0.24 * (v > a.v + 1), 0, 1)
        if (urgency > avoid) {
          avoid = urgency
          target = lerp(target, predicted + side * (lane + 0.33), urgency)
        }
      }
    }
    if (lo <= hi) target = clamp(target, lo, hi)
    else target = c.x
    prior = target - c.x
    goal =
      c.s < 25 && !near.some(([a, d]) => a.retired || a.v < c.v - 3)
        ? c.x
        : clamp(target, -7.8, 7.8)
    // Hold the steering command until the next reaction. Corrections
    // cost steering time and grip. Never snap to the target or force a yaw.
    const lateral = clamp((goal - c.x) * 1.9, -8.8, 8.8)
    const turn = corner(c.s + v * (0.112 + reaction * 0.46 - timing))
    const yaw =
      (-v * turn) / Math.max(0.8, 1 + turn * c.x) +
      (Math.atan2(lateral, Math.max(v, 10)) - c.angle) * 3.65
    held = clamp((yaw * Math.max(7, v)) / Math.max(10, c.grip), -1, 1)
    return held
  }
}
