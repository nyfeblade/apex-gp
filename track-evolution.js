// Evolve one circuit on the race clock. No wall-clock events or random
// numbers. Both seats and all other cars encounter the same shower.
import { clamp, length, mod } from './math.js'

const sat = (x) => clamp(x, 0, 1)
function smooth(a, b, x) {
  const t = sat((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export function rainIntensity(elapsed) {
  const t = mod(elapsed, 386)
  return smooth(32, 80, t) * (1 - smooth(124, 164, t))
}
export function circuitState(r, weather) {
  r.weather = weather ?? 0
  r.rain = +(weather === 2)
  r.wetness = r.rain * 0.9
  r.rubber = r.dryLine = 0
}
export function evolveTrack(r, dt) {
  if (r.weather === 3) {
    r.rain = rainIntensity(r.elapsed)
    // Water collects faster than it drains. The swept path recovers
    // separately, so conditions still differ after the rain stops.
    r.wetness = sat(
      r.wetness + dt * (r.rain * (1 - r.wetness) * 0.084 - r.wetness * 0.012),
    )
  }
  if (r.solo && !r.free) return
  let traffic = 0
  for (const c of r.cars)
    if (!c.pit && !c.retired && !c.finish && !c.cleared)
      traffic += c.v * (0.74 + 0.55 * c.load)
  // Accumulate distance spent working the tyres, washing the deposits
  // away in rain. A lone car takes longer to work in the circuit.
  const passes = (traffic * dt) / length
  r.rubber = sat(
    r.rubber +
      passes * 0.024 * (1 - r.wetness) -
      dt * r.rain * r.rubber * 0.007,
  )
  if (r.wetness > 0)
    r.dryLine = sat(
      r.dryLine +
        0.21 * passes * (1 - r.dryLine) -
        dt * (0.002 + r.rain * 0.16) * r.dryLine,
    )
}

// Periodic drainage depressions. Keep the first/last samples continuous
// as a running car crosses the start line on every layout.
export function footprint(c, r, line) {
  const distance = Math.abs(c.x - line)
  const swept = 1 - smooth(1, 3.35, distance)
  const water = r.wetness
  if (water > 0) {
    const phase = c.s * ((2 * Math.PI) / length)
    const pool = smooth(
      0.45,
      1,
      Math.sin(phase * 37 + c.x * 0.41) * Math.cos(phase * 19),
    )
    c.water = sat(water * (0.96 + 0.28 * pool - swept * r.dryLine))
  } else c.water = 0
  c.marbles = smooth(2.1, 4.8, distance) * r.rubber * (1 - 0.78 * water)
  c.deposit = swept * r.rubber * (1 - water)
}

// All tyres share a thin-film term. Slicks lose grip more rapidly in deep
// water, wet treads overheat on dry roads, and paint is slippery when wet.
export function surfaceGrip(c) {
  const water = c.water
  const v2 = c.v * c.v
  const badLine = 0.12 * c.marbles + 0.067 * c.pickup
  const dry = 1 + 0.016 * c.deposit - badLine
  if (!water) return dry
  const full = c.weather === 2 || c.compound === 4
  const inter = c.compound === 3
  const drag = full
    ? 0.137 + 0.00002 * v2
    : inter
      ? 0.121 + 0.000024 * v2 + 0.19 * smooth(0.49, 1, water)
      : 0.243 + 0.000038 * v2 + 0.1 * smooth(0.21, 0.73, water)
  return dry * Math.max(0.48, 1 - water * (drag + 0.08 * c.kerb))
}

// Project the expected line at pit exit. Hysteresis prevents back-to-back
// changes when conditions hover near a crossover.
export function tyreCall(r, c) {
  const predicted = rainIntensity(r.elapsed + 25)
  const water = r.wetness * (1 - 0.7 * r.dryLine)
  const estimate = water * 0.61 + predicted * 0.39
  if (estimate > (c.compound === 4 ? 0.55 : 0.66)) return 4
  if (estimate > (c.compound >= 3 ? 0.15 : 0.25)) return 3
  return 1
}
