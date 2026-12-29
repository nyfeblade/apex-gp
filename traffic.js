import { clamp, length, lerp } from './math.js'
import { edge } from './course-data.js'

// Both human seats, including a player crossing the timing line, compete
// on the same terms. Physical traffic a lap away still occupies the road.
export const contender = (c, a) =>
  !a.retired &&
  !a.spin &&
  !a.pit &&
  !a.reverse &&
  !a.finish &&
  !a.cleared &&
  Math.abs(a.s - c.s) < length * 0.5

const limit = edge - 1.14
const projected = (c, t) => c.x + clamp(c.dx * t, -2.4, 2.4)
const speed = (a) => (a.reverse ? -a.v : a.v)
const obstacle = (c, a) => a.retired || a.spin || a.reverse || a.v < c.v * 0.55
const width = (a) =>
  a.spin
    ? 4.05
    : a.retired
      ? 2.83 + 1.55 * Math.abs(Math.sin(a.rotation))
      : 2.73

// Score both escape routes, including the path to get there. A car
// following in the adjacent lane can arrive before the pass is complete.
export function opening(c, mark, d, near, inside, buffer) {
  const t = clamp((d - 5.38) / Math.max(5, c.v - speed(mark)), 0.18, 0.66)
  const x = projected(mark, t * 0.7)
  let best = -Infinity,
    choice = 0
  for (const side of [-1, 1]) {
    const lane = x + buffer * side
    if (Math.abs(lane) > limit) continue
    const offset = side * (c.x - mark.x)
    if (d < 8 && offset < -0.6) continue
    const distance = Math.abs(lane - projected(c, 0.18))
    let score =
      (side === inside ? 0.7 : 0) +
      Math.min(0.66, limit - Math.abs(lane)) * 0.29 -
      distance * 0.56
    for (const [a, g] of near) {
      if (a === mark || g > d + 13 || g < -17) continue
      const later = g + (speed(a) - c.v) * t
      if (
        Math.max(later, g) < -6.48 ||
        Math.min(later, g) > Math.max(d + 6.5, 14)
      )
        continue
      const cross = projected(a, t * 0.7)
      const room = Math.abs(lane - cross)
      if (
        (room < 2.39 && Math.min(g, later) < d + 5.5) ||
        ((a.x - c.x) * (cross - lane) < 0 &&
          Math.min(g, later) < 6.8 &&
          Math.max(g, later) > -6.8)
      ) {
        score = -Infinity
        break
      }
      if (room < 3.4) score -= 2
    }
    if (score > best) {
      best = score
      choice = side
    }
  }
  return choice
}

// Keep the in-lane following distance while moving out of the tow.
// Lift ahead of a slowing car, release as soon as both axles can clear.
// The tyre model applies the resulting brake demand.
export function follow(c, near) {
  let target = Infinity
  for (const [a, d] of near) {
    if (d <= 0) {
      if (
        !c.flag &&
        d > -19 &&
        a.s - c.s > length / 2 &&
        a.v > c.v + 0.25 &&
        !a.retired &&
        !a.spin &&
        !a.pit
      )
        target = Math.min(target, Math.max(c.v - 1, a.v - 5))
      continue
    }
    const closing = c.v - speed(a)
    const danger = obstacle(c, a)
    if (!danger && d > 15 + Math.max(0, closing) * 1.7) continue
    const buffer = danger ? width(a) - 0.14 : 2.48
    const offset = a.x - c.x
    const approach = offset + clamp((a.dx - c.dx) * 0.22, -1.48, 1.48)
    if (
      Math.abs(approach) > buffer &&
      (Math.abs(offset) > buffer - 0.21 || d > 9.2) &&
      offset * approach > 0
    )
      continue
    if (d < 5.38 && Math.abs(offset) > 1.98) continue
    const ahead = Math.max(0, speed(a))
    const gap = d - (danger ? 8.5 : 7.7)
    const safety = Math.sqrt(
      Math.max(0, ahead * ahead + 2 * (danger ? 18 : 20) * gap),
    )
    const safe = Math.min(safety, Math.max(0, ahead + gap * 1.32))
    target = Math.min(target, safe)
  }
  return target
}

// Tactical choices persist between reactions. A driver can defend once
// on the approach. With overlap, maintaining a car width takes precedence.
export function traffic(confidence, level) {
  // Each driver remembers only the approaches they actually witnessed.
  // One observation per braking zone, relative to the inside of the turn.
  // A local rival may face two drivers with opposite passing habits.
  const memory = new Map()
  let defense = 0,
    release = 0,
    reset = 0,
    escape = -1,
    way = 0
  const margin = 2.94 + 0.14 * (2 - level) - confidence * 0.11
  return (c, line, near, corner) => {
    const { s, v } = c
    const approach = corner(s + v * 1.36)
    const turn = -Math.sign(approach)
    let habit = 0
    if (turn && Math.abs(approach) > 0.006 && !c.flag && v > 25) {
      for (const [a, d] of near) {
        if (!a.human || !contender(c, a) || d < -26 || d > -2) continue
        const record = memory.get(a)
        const side = a.x - c.x
        if (
          record &&
          d < -9 &&
          a.v > v - 1 &&
          Math.abs(side) < 3.3 &&
          Math.abs(record.score) > 1.35
        )
          habit = Math.sign(record.score)
        if (
          d < -13 ||
          Math.abs(side) < 1.1 ||
          a.v < v - 0.3 ||
          s < (record?.next ?? 0)
        )
          continue
        memory.set(a, {
          score: (record?.score ?? 0) * 0.65 + turn * Math.sign(side),
          next: s + 115,
        })
      }
    }
    if (c.flag || s > release || c.attack) defense = 0
    if (
      !defense &&
      !c.attack &&
      !c.flag &&
      s > 155 &&
      s > reset &&
      v > 36 &&
      confidence > (habit ? 0.08 : 0.23) &&
      Math.abs(approach) > 0.006 &&
      c.pressure < 0.075 &&
      Math.abs(corner(s)) < 0.0045 &&
      near.some(
        ([a, d]) =>
          contender(c, a) &&
          d < -9 &&
          d > -25 &&
          a.v > v - 0.27 &&
          d + (a.v - v) * 1.2 < -7 &&
          Math.abs(a.x - c.x) < 3.3,
      )
    ) {
      defense = turn * (habit || 1)
      release = s + v * 1.1
      reset = s + v * 2.3
    }
    let target = defense ? lerp(line, 2.54 * defense, 0.7) : line
    if (c.flag) target *= 0.63
    let lo = -limit,
      hi = limit
    let mark,
      threat,
      urgent = Infinity,
      lapping
    const obstruction =
      c.flag && v < 28 && near.some(([a]) => a.flag)
        ? near.find(([a, d]) => a.retired && d > 0 && d < 43)
        : null
    for (const pair of near) {
      const [a, d] = pair
      const closing = v - speed(a)
      const predicted = d - closing * (d < 0 ? 1.01 : 0.61)
      if (
        a.s - c.s > length / 2 &&
        d < -5.38 &&
        d > -26 &&
        a.v > v + 0.25 &&
        !a.pit &&
        !a.retired &&
        !a.spin
      )
        lapping = a
      if (d < -7.9 && predicted < -7.9) continue
      const dist = a.x - c.x
      // Do not squeeze a car already beside us, or one about to overlap.
      // Release progressively after the rear axle is clear.
      if (obstruction && a.flag && Math.abs(d) > 5.95 && v < 25) continue
      if (
        Math.abs(d) < 7.32 ||
        ((d < 0 ? predicted > -7.9 : predicted < 7.9) && Math.abs(dist) > 1.2)
      ) {
        const centre = projected(a, 0.32)
        const separation = a.spin || a.retired ? width(a) : margin + 0.22
        const side =
          Math.abs(dist) > 0.36
            ? -Math.sign(dist)
            : c.opponent === a.id && c.attack
              ? c.attack
              : Math.sign(c.x - centre || line - centre || c.id - a.id)
        if (side === 1) lo = Math.max(lo, centre + separation)
        else hi = Math.min(hi, centre - separation)
      }
      if (c.opponent === a.id && c.attack) mark = pair
      if (d <= 0) continue
      const danger = obstacle(c, a)
      const horizon = danger ? 1.53 : 0.88
      if (d > Math.max(danger ? 26 : 15, Math.max(0, closing) * horizon + 9.7))
        continue
      const dx = projected(a, 0.32)
      const blocked =
        (dx - target) * (dx - c.x) < 0 ||
        Math.min(Math.abs(dx - target), Math.abs(dist)) < width(a) + 0.51
      if (!blocked || (c.flag && !danger)) continue
      const time = (d - 5.38) / Math.max(4, closing)
      if (urgent > time) {
        urgent = time
        threat = pair
      }
    }
    // A queue under yellow can take the same route past a wreck.
    // Follow that route instead of treating the car ahead as a blocker.
    if (obstruction && (!threat || threat === obstruction)) {
      const wreck = obstruction[0]
      const x = projected(wreck, 0.38)
      const side = Math.abs(x) > 1.6 ? -Math.sign(x) : Math.sign(c.x - x || 1)
      const lane = x + side * (width(wreck) + 0.7)
      if (Math.abs(lane) <= limit) {
        target = side > 0 ? Math.max(lane, target) : Math.min(lane, target)
        threat = null
      }
    }
    if (lapping && !c.flag)
      target = clamp(
        c.x + Math.sign(c.x - lapping.x || line || 1) * 0.55,
        -limit,
        limit,
      )
    if (mark) {
      const [a, d] = mark
      const beside = projected(a, 0.3) + c.attack * (margin + 0.16)
      // Use the free half of the road, without chasing a moving tail
      // laterally when the other car deliberately leaves space.
      target = c.attack > 0 ? Math.max(line, beside) : Math.min(line, beside)
      if (d > 14 && !threat)
        target = lerp(line, target, clamp(1 - (d - 14) / 24, 0.28, 1))
    }
    if (threat && (!mark || threat[0] !== mark[0])) {
      const [a, d] = threat
      const buffer = width(a) + 0.29
      const hazard = obstacle(c, a)
      const x = projected(a, a.spin ? 0.18 : 0.34)
      const lane =
        escape === a.id && way && Math.abs(x + way * buffer) <= limit
          ? way
          : opening(c, a, d, near, turn, buffer)
      if (lane) {
        escape = a.id
        way = lane
        const amount = hazard
          ? 1
          : clamp((16 - d) / 7 + (1 - clamp(urgent, 0, 1)), 0, 1)
        const room = x + lane * buffer
        target = lerp(
          target,
          lane > 0 ? Math.max(room, target) : Math.min(room, target),
          amount,
        )
      } else if (hazard || d < 11) target = c.x
    } else escape = -1
    if (lo > hi) return clamp(c.x, -limit, limit)
    if (
      !near.length ||
      (lo === -limit &&
        hi === limit &&
        !threat &&
        !mark &&
        !defense &&
        !lapping)
    )
      return target
    return clamp(target, lo, hi)
  }
}
