import { length, mod } from './math.js'

// Incidents affect only the drivers approaching or clearing the hazard.
export function steward(r, advice) {
  const zones = []
  Object.assign(r, { green: 0, yellowS: 0, yellow: 0, flagMask: 0 })
  const runner = (c) =>
    !c.retired &&
    !c.finish &&
    !c.pit &&
    !c.spin &&
    !c.cleared &&
    !(
      (c === r.player || c === r.player2) &&
      r.elapsed > 5 &&
      (c.reverse || (c.v < 1 && !c.throttle))
    )
  const delta = (a, b) => mod(a - b + length * 0.5, length) - length * 0.5
  function alert(s, secs) {
    if (r.solo) return
    const time = r.elapsed + secs
    const same = zones.find((z) => Math.abs(delta(z.s, s)) < 66)
    if (!same) zones.push({ s, time })
    else {
      same.s = s
      same.time = Math.max(same.time, time)
    }
  }
  function incident(hit) {
    const wreck = hit.ids.some((i) => r.cars.find((c) => c.id === i)?.retired)
    if (wreck || hit.force > 4.7) alert(hit.s, wreck ? 13 : 6)
  }
  function update(dt) {
    if (r.solo) return
    const prev = r.player.flag,
      prev2 = r.player2?.flag
    r.green = Math.max(0, r.green - dt)
    for (const c of r.cars) {
      if (c.retired && !c.cleared && !c.logged) {
        alert(c.s, 14)
        c.logged = true
      }
      if (c.spin && !c.retired) alert(c.s, 4.2)
    }
    for (let i = zones.length - 1; i >= 0; i--)
      if (r.elapsed > zones[i].time) zones.splice(i, 1)
    r.flagMask = 0
    for (const z of zones)
      for (let j = 0; j < 30; j++) {
        const d = delta(z.s, (j * length) / 30)
        if (d > -36 && d < 230) r.flagMask |= 1 << j
      }
    r.yellow = zones.length
    r.yellowS = zones[0]?.s || 0
    const running = r.order.filter(runner)
    for (let i = 0; i < running.length; i++) {
      const c = running[i]
      let d = Infinity
      for (const z of zones) {
        const dist = delta(z.s, c.s)
        if (dist >= -43 && dist < 240) d = Math.min(dist, d)
      }
      c.flag = Number.isFinite(d) ? 1 : 0
      c.hazard = c.flag === 1 ? Math.max(0, d) : 0
      c.limit = 120
      if (!c.flag) continue
      c.attack = c.lossRisk = c.brakeMiss = 0
      c.opponent = -1
      let limit = Math.min(
        41,
        advice(c.s + 11) * 0.82,
        Math.sqrt(20 ** 2 + Math.max(0, d - 20) * 22),
      )
      const ahead = running[i - 1]
      if (ahead) {
        const gap = ahead.s - c.s - 8
        limit = Math.min(
          limit,
          Math.max(0, ahead.v + 0.93 * gap),
          Math.sqrt(Math.max(0, ahead.v ** 2 + 22 * gap)),
        )
      }
      c.limit = limit
    }
    for (const c of r.cars)
      if (!runner(c)) {
        c.limit = 120
        c.flag = 0
        c.hazard = 0
      }
    if ((prev === 1 && !r.player.flag) || (prev2 === 1 && !r.player2.flag))
      r.green = 2.2
  }
  // The limiter normally builds a buffer with the brakes. When a flag
  // comes out mid-pass, preserve the running order until it is lifted.
  function holdOrder() {
    if (!r.yellow) return
    let ahead = null
    for (const c of r.order) {
      if (!runner(c)) continue
      if (c.flag && c.flag === ahead?.flag && c.s > ahead.s) {
        c.s = ahead.s - 0.001
        c.v = Math.min(c.v, ahead.v)
      }
      ahead = c
    }
  }
  return { incident, update, holdOrder }
}
