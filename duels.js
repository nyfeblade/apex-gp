import { contender, opening } from './traffic.js'
import { clamp, mod, length } from './math.js'
// Slipstream, side selection, commitment under braking and driver errors.
// Faults modify control inputs. Car-to-car contact is resolved by collisions.js.
export function duels(r, options, turns, corner, event) {
  const seed = options.seed ?? 1
  function roll(c, key) {
    let v =
      Math.sin(seed * 51.73 + (c.id + 1) * 723.61 + key * 17.979) * 23542.4
    return v - Math.floor(v)
  }
  const skill = options.difficulty ?? 1
  const decisions = new Map(r.cars.map((c) => [c, { next: 0 }]))
  for (const c of r.cars)
    Object.assign(c, {
      flag: 0,
      limit: 120,
      hazard: 0,
      attack: 0,
      opponent: -1,
      until: 0,
      brakeMiss: 0,
      attempt: -1,
      lossRisk: 0,
      battles: 0,
      locks: 0,
      spins: 0,
      passes: 0,
    })
  return function fight(c, near, dt) {
    const t = r.elapsed
    if (c.flag || c.pit || c.retired || c.spin) {
      c.attack = c.brakeMiss = c.lossRisk = 0
      c.opponent = -1
      return
    }
    const q = mod(c.s, length)
    const i = turns.findIndex((s) => s >= q)
    const turn = i < 0 ? turns[0] + length : turns[i]
    const key = c.laps * turns.length + (i < 0 ? turns.length : i)
    const plan = decisions.get(c)
    if (c.attack) {
      const pair = near.find(([a]) => a.id === c.opponent && contender(c, a))
      // Hold alongside through the corner, even if the first run ran
      // out of time. Only count a pass once the rear wing is clear.
      const d = pair?.[1]
      const clear = d < -5.95
      if (
        !pair ||
        clear ||
        d > 31 ||
        (d > 6.1 && (c.until < t || (d > 10 && pair[0].v > c.v + 2.5)))
      ) {
        if (clear) {
          c.passes++
          event('pass', [c.id, c.opponent])
        }
        c.attack = 0
        c.opponent = -1
        c.until = t + (clear ? 0.4 : 1.7)
      }
    }
    if (
      !c.attack &&
      t >= plan.next &&
      c.s > 25 &&
      t >= c.until &&
      c.v > 18 &&
      c.front < 0.5
    ) {
      plan.next = t + 0.078 + 0.022 * (2 - skill) + 0.044 * roll(c, 501)
      const inside = -Math.sign(corner(turn))
      const braking = turn - q < Math.max(50, c.v * 1.9)
      let best = -Infinity,
        move,
        sign
      for (const [a, d] of near) {
        if (!contender(c, a) || a.v < 6 || a.flag || d < 0.3) continue
        const closing = c.v - a.v
        const diff = Math.abs(c.x - a.x)
        if (a.attack && a.opponent === c.id) continue
        if (
          d > Math.min(31, 14 + Math.max(0, closing) * 1.65) ||
          (diff > 4.6 && d > 6)
        )
          continue
        // Avoid chasing the bumper for an entire straight. Build the
        // tow until there is a run or a real braking opportunity.
        const run =
          closing > 1.32 ||
          (braking && closing > 0.36) ||
          (d < 8.5 && closing > 0)
        if (!run) continue
        const score = Math.min(5, closing) * 1.7 - d - 0.64 * diff
        if (score <= best) continue
        const lane = opening(c, a, d, near, inside, 2.8 + 0.08 * (2 - skill))
        if (lane) {
          best = score
          move = a
          sign = lane
        }
      }
      if (move) {
        c.opponent = move.id
        c.attack = sign
        c.until = t + 2.14 + roll(c, key) * 1.76
        c.battles++
      }
    }
    if (c.attempt !== key && turn - q < Math.max(48, c.v * 1.6) && c.v > 24) {
      c.attempt = key
      const contested = near.some(
        ([a, d]) => Math.abs(d) < 22 && a.v > 12 && contender(c, a),
      )
      const strain =
        1 +
        c.dirty * 0.6 +
        c.wear * 0.8 +
        c.front +
        0.12 * (2 - (options.difficulty ?? 1))
      const risk =
        (contested ? 0.036 : 0.004) *
        strain *
        (c.attack ? 1.58 : 1) *
        (options.intense ? 2.25 : 1)
      if (roll(c, key + 101) < risk) {
        c.brakeMiss = clamp(
          0.12 + ((turn - q) / Math.max(25, c.v)) * 0.24,
          0.19,
          0.48,
        )
        c.diveTo = turn + c.s - q + 14
        c.lossRisk = roll(c, key + 173) < (contested ? 0.225 : 0.11) ? 1 : 0
      }
    }
    if (c.s > c.diveTo) {
      c.brakeMiss = c.lossRisk = 0
    }
    if (c.brakeMiss > 0 && c.pressure > 0.54) {
      c.brakeMiss = -0.24 - 0.25 * roll(c, key + 6)
      c.locks++
      event('lock', c.id)
    }
    if (c.brakeMiss < 0) {
      c.brakeMiss = Math.min(0, c.brakeMiss + dt)
      if (c.lossRisk && c.lock > 0.31 && c.v > 22 && Math.abs(c.turn) > 0.25) {
        c.spin = Math.sign(c.turn) * (6.4 + 2.1 * roll(c, key + 90))
        c.spins++
        c.brakeMiss = c.lossRisk = c.attack = 0
        c.opponent = -1
        event('spin', c.id)
      }
    }
  }
}
