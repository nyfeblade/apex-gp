import { wheelTeam, support } from './stop-motion.js'
import { V } from './base.js'
import { ease } from './pit.js'
import * as T from 'three'
const unit = () => ({ unit: new T.Group() })
let time,
  actor,
  prev = {},
  results = {},
  feet = {}
const rig = {
  gun(s, x, y, z) {
    return [
      V(s * (x + 0.177), y + 0.027, z + s * 0.05),
      V(s * (x + 0.257), y - 0.11, z - s * 0.023),
    ]
  },
  rod() {},
  box() {},
  mechanic(x, z, f, l, h, hands, kneel, p) {
    const points = [V(x, h, z), ...hands, ...p.boots]
    if (prev[actor]) {
      for (let j in points) {
        const speed = points[j].distanceTo(prev[actor][j]) * 120
        const key = actor + ' ' + ['hip', 'a', 'b', 'f1', 'f2'][j]
        if (!results[key] || results[key].speed < speed)
          results[key] = {
            key,
            speed: +speed.toFixed(3),
            time: time.toFixed(2),
          }
      }
    }
    prev[actor++] = points
  },
}
for (let i = -130; i <= 400; i++) {
  time = i / 120
  actor = 0
  const lift = ease(time, 0.04, 0.265) * (1 - ease(time, 2.04, 2.2)) * 0.105
  for (const front of [true, false])
    for (const s of [-1, 1])
      wheelTeam(
        rig,
        {
          front,
          s,
          old: unit(),
          fresh: unit(),
          real: { rotation: { x: 1.37 } },
        },
        time,
        lift,
      )
  for (const s of [-1, 1]) support(rig, s, time, 2.46, lift, 0)
}
import assert from 'node:assert/strict'
const fastest = Math.max(...Object.values(results).map((v) => v.speed))
assert(fastest > 0 && fastest < 10)
console.log(
  'Pit crew trajectories verified at 120 Hz, fastest sample',
  fastest,
  'm/s',
)
