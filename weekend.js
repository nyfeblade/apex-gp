import { race } from './race.js'

// Rivals use the same start, tire selection, line planner, transmission,
// thermal response and 120 Hz dynamics as in a race. Each owns a clear
// circuit. A failed lap sorts behind every driver who sets a time.
export function qualify(options, playerTimeSeconds) {
  const configuration = {
    ...options,
    solo: 3,
    practice: 0,
    manual: 0,
    laps: 1,
    seed: options.seed ?? 1,
    difficulty: options.difficulty ?? 1,
    paint: options.paint ?? 0,
    damage: options.damage ?? 1,
    compound: options.compound ?? 1,
  }
  const run = (id) => {
    const solo = race(configuration, undefined, id)
    solo.countdown = 0
    const idle = {}
    for (let t = 0; t < 240 * 120 && !solo.finished; t++) solo.tick(idle)
    return solo.player.finish
  }
  return Array.from({ length: 12 }, (_, id) => {
    const time = id === 7 ? playerTimeSeconds : run(id)
    return { id, time: time > 0 && Number.isFinite(time) ? time : Infinity }
  }).sort((a, b) => a.time - b.time || a.id - b.id)
}
