// Compare laps from the telemetry stream only. No commands, forces or offsets
// are sent back into the physics engine. Each car can be in two windows at once.
import { turns } from './race.js'
import { length } from './math.js'
import { edgeClearance } from './driver.js'
export function cornerLog() {
  const visits = []
  const completed = []
  const next = new Uint16Array(12)
  function record(cars) {
    for (const c of cars) {
      if (c.finish || c.retired || c.reverse) continue
      for (let n = next[c.id]; ; n++) {
        const lap = Math.floor(n / turns.length),
          idx = n % turns.length
        const d = c.s - (lap * length + turns[idx])
        if (d < -80) break
        const visit = (visits[n] ??= { lap: lap + 1, index: idx + 1, cars: [] })
        const point = (visit.cars[c.id] ??= {
          entry: c.v,
          low: Infinity,
          edge: Infinity,
          brake: 0,
          kerb: false,
          done: false,
        })
        if (d > 25) {
          next[c.id] = n + 1
          point.done = Number.isFinite(point.low)
          if (c.id === 7 && point.done) completed.push(visit)
          continue
        }
        point.brake = Math.max(point.brake, c.pressure)
        if (d >= -25) {
          point.kerb ||= c.kerb > 0.025
          point.low = Math.min(point.low, c.v)
          point.edge = Math.min(point.edge, edgeClearance(c))
        }
      }
    }
  }
  return { record, completed }
}
