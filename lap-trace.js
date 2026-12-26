// Interpolate sector and distance crossings between presentation packets.
// Reference laps never feed forces back to the physics thread.
import { length } from './course-data.js'
const ticks = 360,
  step = length / ticks
export function lapTrace() {
  let lap = 0,
    last = 0,
    previous = 0,
    bin = 1,
    times = [0],
    invalid = ''
  const t = {
    laps: [],
    best: null,
    delta: null,
    sector: 1,
    invalid: '',
    recover() {
      invalid = 'Recovery'
    },
    record,
  }
  function record(r) {
    const p = r.player
    if (!p || r.countdown > 0) return
    if (p.pit) invalid = 'Pit'
    if (p.strikes > previous) invalid = 'Contact'
    if (p.reverse) invalid = 'Reverse'
    previous = p.strikes
    if (p.s <= last) return
    const now = p.finish ? p.lapStart : r.elapsed
    const ref = t.best
    while (bin <= ticks && p.s >= lap * length + bin * step - 1e-6) {
      const s = lap * length + bin * step
      const elapsed =
        bin === ticks
          ? p.lapStart
          : t.lastTime + ((now - t.lastTime) * (s - last)) / (p.s - last)
      times[bin] = elapsed - (t.start || 0)
      if (ref && bin !== ticks) t.delta = times[bin] - ref.times[bin]
      bin++
    }
    if (p.laps > lap) {
      const end = p.lapStart
      times[ticks] = end - (t.start || 0)
      const time = times[ticks]
      const parts = [times[120], times[240] - times[120], time - times[240]]
      const row = { lap: lap + 1, time, parts, invalid, times }
      t.laps.push(row)
      if (t.laps.length > 200) t.laps.shift()
      if (!invalid && (!ref || time < ref.time)) t.best = row
      t.start = end
      t.delta = null
      invalid = p.pit ? 'Pit' : ''
      lap = p.laps
      bin = 1
      times = [0]
    }
    t.invalid = invalid
    t.sector = Math.min(3, 1 + Math.floor((bin - 1) / 120))
    t.lastTime = now
    last = p.s
  }
  t.lastTime = 0
  return t
}
