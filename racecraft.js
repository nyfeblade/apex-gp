// Road position, lateral offset in metres. Use a common approach for the
// paired apexes at 3/4, 5/6 and 9/10. A driver can only request steering.
import { traffic } from './traffic.js'
import { clamp, mod, length, lerp } from './math.js'
import { station, curves, apexStations, edge } from './course-data.js'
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
    startX,
    goal = 0,
    timing = 0
  const tactics = traffic(confidence, level)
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
      // Leave room for the outside tyre on narrow layouts. An imperfect
      // turn-in can still put it on the paint or beyond the kerb.
      const span = Math.abs(val) * width
      const base = span - 0.62 * Math.max(0, span - edge + 1.57)
      return {
        x: Math.sign(val) * clamp(base + error, 0, 7.85),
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
    // An inside car covers more track station per metre. Adjust the
    // preview for the current radius and a short acceleration forecast.
    const arc = clamp(1 + corner(c.s) * c.x, 0.85, 1.15)
    const travel = Math.max(0, v + 0.4 * c.a * scan) * scan
    const s = c.s + travel / arc - late
    const line = path(c, s, pressure)
    const launch = clamp((c.s - 26) / 115, 0, 1)
    startX ??= c.x
    const target = tactics(c, lerp(startX, line, launch), near, corner)
    goal =
      c.s < 25 && !near.some(([a, d]) => a.retired || a.v < c.v - 3)
        ? c.x
        : clamp(target, -7.8, 7.8)
    // Hold the steering command until the next reaction. Corrections
    // cost steering time and grip. Never snap to the target or force a yaw.
    // Predict the radius as the rack takes a set. Delay also shifts
    // the path above, so use only part of it for steering onset.
    const lead =
      0.101 +
      reaction * 0.46 +
      0.047 * clamp((v - 28) / 32, 0, 1) -
      timing * 0.55
    const turn = corner(c.s + v * lead)
    const roadYaw = (-v * turn) / Math.max(0.8, 1 + turn * (c.x + c.dx * 0.12))
    let lateral = clamp((goal - c.x) * 1.9, -8.8, 8.8)
    // Budget a steering delay and a lateral stopping distance at the edge.
    // At the outside of a bend some grip is already spent on the turn.
    // Solve room = speed * 0.21 + speed² / (2 * limit).
    const side = Math.sign(c.x)
    const room = Math.max(0, edge - 0.28 - Math.abs(c.x))
    const limit = Math.max(4, c.grip * 0.85 + side * roadYaw * v)
    const safe =
      Math.sqrt(2 * limit * room + (0.21 * limit) ** 2) - 0.21 * limit
    const excessSpeed = Math.max(0, side * c.dx - safe)
    if (side * lateral > safe - 1.35 * excessSpeed)
      lateral = side * Math.max(-8.8, safe - 1.35 * excessSpeed)
    const yaw =
      roadYaw + (Math.atan2(lateral, Math.max(v, 10)) - c.angle) * 3.65
    // Contact patch slip is expected in a turn. Unwind when the rear
    // breaks away, before the wrong heading appears in the velocity.
    const excess =
      Math.sign(c.rearSlip) * Math.max(0, Math.abs(c.rearSlip) - 0.018)
    const correction = excess * 16
    held = clamp(
      ((yaw - correction) * Math.max(7, v)) / Math.max(10, c.grip),
      -1,
      1,
    )
    return held
  }
}
