import { length, mod, clamp, lerp } from './math.js'
import { ease } from './pit.js'
// Race-control states: green, field collecting, lights out, restart pending.
export function steward(r, event, curve, advice) {
  const zones = []
  Object.assign(r, {
    sc: 0,
    scS: 0,
    scV: 0,
    scX: 0,
    green: 0,
    yellowS: 0,
    yellow: 0,
    flagMask: 0,
  })
  let deployed = 0,
    restart = 0,
    safeAfter = 0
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
  function alert(s, secs, major) {
    if (r.solo) return
    const time = r.elapsed + secs
    const same = zones.find((z) => Math.abs(delta(z.s, s)) < 66)
    if (!same) zones.push({ s, time })
    else {
      same.s = s
      same.time = Math.max(same.time, time)
    }
    safeAfter = Math.max(safeAfter, time)
    if (!major || (r.player.retired && !r.player2)) return
    if (r.sc === 1) return
    if (r.sc === 2 && r.scX === 0) {
      r.sc = 1
      deployed = r.elapsed
      return
    }
    if (r.sc) return
    const lead = r.order.find(runner)
    if (!lead) return
    r.sc = 1
    deployed = r.elapsed
    r.scS = lead.s + Math.max(45, lead.v * 1.15)
    r.scV = clamp(lead.v, 22, 56)
    r.scX = 0
    event('safetyCar')
  }
  function incident(hit) {
    const wreck = hit.ids.some((i) => r.cars.find((c) => c.id === i)?.retired)
    if (wreck || hit.force > 4.7)
      alert(
        hit.s,
        wreck ? 13 : 6,
        wreck || hit.force > 8.5 || (!hit.wall && hit.force > 5.5),
      )
  }
  function update(dt) {
    if (r.solo) return
    const prev = r.player.flag,
      prev2 = r.player2?.flag
    r.green = Math.max(0, r.green - dt)
    for (const c of r.cars) {
      if (c.retired && !c.cleared && !c.logged) {
        alert(c.s, 14, true)
        c.logged = true
      }
      if (c.spin && !c.retired) {
        const blocked =
          c.v < 11 &&
          Math.abs(c.x) < 4.9 &&
          Math.abs(c.rotation) > 1.2 &&
          r.cars.some(
            (a) => runner(a) && delta(c.s, a.s) > 0 && delta(c.s, a.s) < 72,
          )
        alert(c.s, 4.2, blocked && !r.sc)
      }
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
    const lead =
      running[0] || r.order.find((c) => c.pit && !c.retired && !c.finish)
    if (r.sc && lead) {
      if (r.sc === 1 && r.scS - lead.s > 200) r.scV = Math.min(r.scV, 15)
      const speed = Math.min(36, advice(r.scS + 15) * 0.72)
      const v =
        r.sc === 1
          ? clamp(speed - 0.25 * Math.max(0, r.scS - lead.s - 35), 12, speed)
          : r.sc === 2
            ? 37
            : 22
      r.scV += clamp(v - r.scV, -13 * dt, 7 * dt)
      r.scS += dt * r.scV
      const toLine = length - mod(r.scS, length)
      const clear =
        r.elapsed > safeAfter &&
        !r.cars.some(
          (c) => c.retired && !c.cleared && (r.player2 || c !== r.player),
        )
      if (
        r.sc === 1 &&
        r.elapsed - deployed > 16 &&
        clear &&
        toLine < 670 &&
        toLine > 285
      ) {
        r.sc = 2
        restart = r.scS + toLine
        event('lightsOut')
      }
      if (r.sc === 2) {
        r.scX = 13.38 * ease(r.scS - restart, -243, -132)
        if (r.scS > restart - 130) r.sc = 3
      }
      if (r.sc === 3 && lead.s >= restart) {
        r.sc = 0
        r.green = 3.5
        event('restart')
      }
    }
    for (let i = 0; i < running.length; i++) {
      const c = running[i]
      let d = Infinity
      for (const z of zones) {
        const dist = delta(z.s, c.s)
        if (dist >= -43 && dist < 240) d = Math.min(dist, d)
      }
      c.flag = r.sc ? 2 : Number.isFinite(d) ? 1 : 0
      c.hazard = c.flag === 1 ? Math.max(0, d) : 0
      c.limit = 120
      if (!c.flag) continue
      c.attack = c.lossRisk = c.brakeMiss = 0
      c.opponent = -1
      let limit = Math.min(41, advice(c.s + 11) * 0.82)
      if (r.sc) limit = Math.min(r.sc === 3 ? 47 : 50, advice(c.s + 14) * 0.83)
      if (d < 240)
        limit = Math.min(limit, Math.sqrt(20 ** 2 + Math.max(0, d - 20) * 22))
      const ahead = running[i - 1]
      const leader = !ahead && r.sc > 0 && r.sc < 3
      if (ahead || leader) {
        const gap = (ahead ? ahead.s : r.scS) - c.s
        const pace = ahead ? ahead.v : r.scV
        const buffer = leader ? 17 : r.sc ? 10.6 : 8
        limit = Math.min(
          limit,
          Math.max(0, pace + 0.93 * (gap - buffer)),
          Math.sqrt(Math.max(0, pace * pace + 22 * (gap - buffer))),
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
    if (
      !r.sc &&
      ((prev === 1 && !r.player.flag) || (prev2 === 1 && !r.player2.flag))
    )
      r.green = 2.2
  }
  // The limiter normally builds a buffer with the brakes. When a flag
  // comes out mid-pass, preserve the running order until it is lifted.
  function holdOrder() {
    if (!r.sc && !r.yellow) return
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
