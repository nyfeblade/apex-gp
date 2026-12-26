import { length, clamp, mod } from './math.js'

// Stint targets belong to the simulation only. Distances are projected
// against a medium tyre, then the actual wear and race flags move the call.
export const wearRate = (laps) => clamp(34800 / (laps * length), 0.31, 0.92)

export function stintPlan(laps, seed, team, later) {
  const full = length * laps >= 180000
  const routes = full
    ? [
        [0, [0.2, 1], [0.56, 2]],
        [1, [0.36, 2], [0.8, 0]],
        [1, [0.395, 2]],
        [2, [0.59, 1]],
      ]
    : [
        [0, [0.35, 1]],
        [1, [0.46, 2]],
        [1, [0.55, 0]],
        [2, [0.67, 0]],
      ]
  const index = ((seed + team) % 2) + 2 * later
  const [start, ...route] = routes[index]
  const variation = (((team + seed) % 3) - 1) * (full ? 0.016 : 0.032)
  const windows = route.map(([fraction, next]) => ({
    lap: Math.round(laps * (fraction + variation)),
    next,
  }))
  const perLap = (wearRate(laps) * length) / 5420
  const expected = [0.187, 0.108, 0.058].map((v) => v * perLap)
  // Choose a quicker tyre only when enough life is projected to remain.
  const sustainable = (amount) =>
    expected.findIndex((rate) => rate * amount < 0.74)
  return {
    start,
    windows,
    choose(c, state) {
      const lap = c.laps + 1,
        remaining = laps - lap
      const failure = c.flat > 0.14 || c.front > 0.31
      const life = c.wear + expected[c.compound] * remaining
      const scheduled = windows[0]
      const due = scheduled && lap >= scheduled.lap
      const early =
        scheduled &&
        state.sc &&
        scheduled.lap - lap <= Math.max(1, Math.round(0.08 * laps))
      const worn = c.wear > 0.73 && life > 0.86
      if (!failure && !due && !early && !worn) return
      // Defer an elective stop when the team's other car is also coming in.
      if (
        !failure &&
        c.wear < 0.84 &&
        remaining > 1 &&
        state.cars.some(
          (other) =>
            other !== c &&
            other.team === c.team &&
            (other.pit === 1 || other.pit === 2 || other.requested) &&
            Math.abs(mod(other.s - c.s + length / 2, length) - length / 2) <
              540,
        )
      )
        return
      let compound
      if (
        scheduled &&
        (due ||
          early ||
          scheduled.lap - lap <= Math.max(1, Math.round(0.07 * laps)))
      ) {
        compound = windows.shift().next
      }
      const distance = (windows[0]?.lap ?? laps) - lap
      if (compound === undefined || expected[compound] * distance > 0.85) {
        compound = sustainable(distance)
        if (compound < 0) compound = 2
      }
      c.requested = 1
      c.nextTyre = compound
    },
  }
}
