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
    const rivals = near.filter(
      ([a, d]) =>
        !a.retired &&
        !a.spin &&
        !a.pit &&
        a !== r.player &&
        a !== r.player2 &&
        a.laps === c.laps,
    )
    const battle = rivals.find(([a]) => a.id === c.opponent)
    if (
      c.attack &&
      (!battle || c.until < t || battle[1] < -6 || battle[1] > 27)
    ) {
      if (battle && battle[1] < -4) {
        c.passes++
        event('pass', [c.id, c.opponent])
      }
      c.attack = 0
      c.opponent = -1
      c.until = t + 0.7
    }
    const q = mod(c.s, length)
    const i = turns.findIndex((s) => s >= q)
    const turn = i < 0 ? turns[0] + length : turns[i]
    const key = c.laps * turns.length + (i < 0 ? turns.length : i)
    if (!c.attack && c.s > 25 && t >= c.until && c.v > 18 && c.front < 0.5) {
      const target = rivals
        .filter(([a, d]) => d > 1 && d < 20 && a.v < c.v + 2.7)
        .sort((a, b) => a[1] - b[1])[0]
      if (target) {
        const [a, d] = target
        const side =
          Math.abs(c.x - a.x) > 1.15
            ? Math.sign(c.x - a.x)
            : -Math.sign(corner(turn))
        const lane = Math.abs(a.x + side * 2.72) < 6.96 ? side : -side
        if (
          !rivals.some(
            ([b, g]) =>
              b !== a &&
              g < d &&
              g > -6 &&
              Math.abs(b.x - a.x - lane * 2.7) < 2.25,
          )
        ) {
          c.opponent = a.id
          c.attack = lane
          c.until = t + 2.35 + roll(c, key) * 1.85
          c.battles++
        }
      }
    }
    const contested = rivals.some(([a, d]) => Math.abs(d) < 22 && a.v > 12)
    if (c.attempt !== key && turn - q < Math.max(48, c.v * 1.6) && c.v > 24) {
      c.attempt = key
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
        event('spin', c.id)
      }
    }
  }
}
