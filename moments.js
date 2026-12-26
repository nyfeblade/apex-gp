// Keep selected parts of the live circular replay, never a race-length recording.
// Frames are immutable, so an eight-lap battle costs as little as a single pass.
export function raceMoments() {
  const clips = new Map()
  let prior
  function clear() {
    clips.clear()
    prior = null
  }
  function capture(r, history, frame) {
    const p = r.player,
      t = frame.t
    if (r.solo || !t) return
    function keep(key, title, lead, tail, score = 1) {
      if ((clips.get(key)?.score ?? 0) >= score) return
      const frames = history.filter((f) => f.t >= t - lead)
      const incidents = r.incidents.filter((e) => e.t >= t - lead - 8)
      clips.set(key, {
        title,
        lap: Math.max(1, p.laps + (p.finish ? 0 : 1)),
        start: frames[0].t,
        until: t + tail,
        frames,
        incidents,
        score,
      })
    }
    for (const clip of clips.values()) {
      if (clip.until < t) continue
      const last = clip.frames.at(-1).t
      clip.frames.push(frame)
      for (const e of r.incidents)
        if (e.t > last && e.t <= t) clip.incidents.push(e)
    }
    if (!prior) keep('start', 'Lights out', 0, 6.9)
    else {
      if (p.pit === 2 && prior.pit !== 2)
        keep('stop', 'Pit stop', 2.75, Math.max(4.9, (p.pitTime || 2.47) + 2.5))
      if (r.sc && !prior.sc) keep('safety', 'Safety car', 2.9, 4.4)
      if (!r.sc && prior.sc) keep('restart', 'Restart', 1.5, 5.7)
      if (
        t > 6 &&
        p.rank < prior.rank &&
        !p.pit &&
        !p.finish &&
        !r.sc &&
        p.v > 12
      ) {
        const other = r.cars.find(
          (c) =>
            c !== p &&
            c.rank === p.rank + 1 &&
            !c.pit &&
            !c.retired &&
            Math.abs(c.s - p.s) < 6,
        )
        if (other)
          keep(
            'pass',
            'Overtake  /  P' + p.rank,
            4.35,
            2.75,
            1 + (13 - p.rank) * 12 + p.v * 0.23,
          )
      }
      if (p.v > 55 && !p.pit && t > 12) {
        const top = clips.get('speed')?.score || 0
        if (p.v > top + 0.65)
          keep('speed', Math.round(p.v * 3.6) + ' km/h', 3, 2.6, p.v)
      }
      if (t > 7 && !r.sc && !p.pit && !p.finish && p.v > 25) {
        const peer = r.cars.find(
          (c) => c !== p && !c.pit && !c.retired && Math.abs(c.s - p.s) < 3.9,
        )
        if (peer) {
          const score =
            p.v + Math.min(20, Math.abs(p.lateral)) - Math.abs(p.s - peer.s) * 3
          if (score > (clips.get('duel')?.score ?? 0) + 2)
            keep('duel', 'Wheel to wheel', 3, 3.2, score)
        }
      }
      if (p.strikes !== prior.strikes || (p.retired && !prior.retired)) {
        const hit = r.incidents
          .filter((e) => e.player && e.t > prior.t)
          .sort((a, b) => b.force - a.force)[0]
        if (hit && hit.force > 1)
          keep(
            'contact',
            p.retired ? 'Retirement' : 'Contact',
            3.65,
            3.45,
            hit.force + (p.retired ? 1000 : 0),
          )
      }
    }
    if (p.finish) keep('finish', 'Checkered flag  /  P' + p.rank, 6.25, 0)
    prior = {
      rank: p.rank,
      sc: r.sc,
      pit: p.pit,
      strikes: p.strikes,
      retired: p.retired,
      t,
    }
  }
  function playlist() {
    const choices = []
    for (const key of [
      'finish',
      'contact',
      'stop',
      'start',
      'pass',
      'restart',
      'safety',
      'duel',
      'speed',
    ]) {
      const clip = clips.get(key)
      if (!clip || clip.frames.at(-1).t - clip.start < 1.25) continue
      const overlap = choices.some(
        (other) =>
          Math.min(other.frames.at(-1).t, clip.frames.at(-1).t) -
            Math.max(other.start, clip.start) >
          1.9,
      )
      if (!overlap) choices.push(clip)
    }
    return choices.sort((a, b) => a.start - b.start)
  }
  return { capture, clear, playlist }
}
