import { length } from './course-data.js'
import { nico } from './campaign.js'
import { tyreCall } from './track-evolution.js'

// Decide which single call still makes sense on this frame. Never queue
// stale advice. Race time stops under pause, unlike the audio clock.
export function engineer(options) {
  const next = new Map()
  let quiet = 0,
    check = 0,
    rank,
    rankSince = 0,
    yellow = false
  return (r) => {
    const p = r.player
    const now = r.elapsed
    const m = r.chapter
    if (r.finished) {
      if (r.qualifying || (r.solo && !p.retired)) return
      return { id: p.retired ? 'dnf' : p.rank === 1 ? 'win' : 'finish' }
    }
    if (p.retired || p.finish || p.pit) return
    if (r.countdown > 0) {
      if (r.solo || next.has('grid')) return
      next.set('grid', Infinity)
      quiet = 4
      return {
        id: m?.index === 0 ? 'radio' : m?.index === 7 ? 'final' : 'grid',
      }
    }
    // Only a local caution may interrupt the channel. A yellow halfway
    // around the circuit should never hold up this driver.
    if (p.flag) {
      if (!yellow) {
        yellow = true
        quiet = now + 3.6
        return { line: 'Yellow flag. Slow down, no passing.', caution: true }
      }
      return
    }
    if (yellow) {
      yellow = false
      quiet = now + 3.5
      return { line: 'Track clear. Green flag.', caution: true }
    }
    if (now < check) return
    check = now + 0.16
    if (rank !== p.rank) {
      rank = p.rank
      rankSince = now
    }
    const open = (id) => (next.get(id) ?? 0) <= now
    const call = (id, line, cooldown = Infinity, delay = 8) => {
      next.set(id, now + cooldown)
      quiet = now + delay
      return { id, line }
    }
    if (now < quiet || p.reverse || p.spin) return
    const lap = p.laps + 1
    const left = lap * length - p.s
    const canBox = lap < r.laps && (lap + 1 < r.laps || left > 250)
    if (p.punctures && open('flat'))
      return call(
        'flat',
        canBox
          ? 'Puncture. Bring it back to the pits.'
          : 'Puncture. Watch the grip.',
        40,
      )
    if ((p.heat > 115 || p.reliability < 0.36) && open('unit'))
      return call(
        'unit',
        p.engineMap === 0
          ? 'Power unit under stress. Back off.'
          : 'Power unit under stress. Switch to conserve.',
        42,
      )
    if (p.fade > 0.08 && open('brakes')) {
      const axle = p.frontFade > p.rearFade ? 'Front' : 'Rear'
      return call('brakes', axle + ' brakes are fading. Lift earlier.', 38)
    }
    if (
      canBox &&
      !p.requested &&
      left < 1250 &&
      left > 330 &&
      open('box') &&
      ((!p.stops &&
        (m?.stopLap === lap || (options.strategy && lap === r.laps - 1))) ||
        p.wear > 0.82 ||
        p.front > 0.5)
    )
      return call('box', undefined, 54)
    if (p.requested && left > 275 && left < 680 && open('entry'))
      return call('entry', 'Box confirmed. Pit entry on the right.', 42)
    if (r.weather === 3 && canBox && !p.requested && open('weather')) {
      const tyre = tyreCall(r, p)
      if (tyre !== p.compound && (tyre >= 3 || p.compound >= 3))
        return call(
          'weather',
          tyre === 4
            ? 'More rain coming. We recommend full wets.'
            : tyre === 3
              ? 'Conditions favour intermediates.'
              : 'The line is drying. Consider slicks.',
          37,
        )
    }
    if (r.wetness > 0.6 && open('rain')) return call('rain')
    if (lap === r.laps && r.laps > 1 && open('last')) return call('last')
    if (Math.max(p.frontHot, p.rearHot) > 0.38 && open('tyres')) {
      const axle = p.frontHot > p.rearHot ? 'Front' : 'Rear'
      return call('tyres', axle + ' tyres are too hot. Ease the pace.', 42)
    }
    if (p.wear > 0.73 && open('wear'))
      return call(
        'wear',
        'Tyres at ' +
          Math.round(100 * (1 - p.wear)) +
          ' percent. Watch traction.',
        80,
      )
    if (r.solo || now < 10 || p.v < 16 || p.braking) return
    const mate = m && r.cars[nico]
    if (
      mate &&
      !mate.retired &&
      !mate.pit &&
      mate.s > p.s &&
      mate.s - p.s < 28 &&
      mate.rank === p.rank - 1 &&
      m.kind !== 'yield' &&
      m.kind !== 'pair' &&
      open('mate')
    )
      return call('mate')
    // Give the pass time to settle. A rank swapping back and forth in a
    // side-by-side fight is not a completed pass.
    const held = now - rankSince
    if (held > 2.1 && held < 4 && rankSince > 10 && open('position'))
      return call('position', 'Position ' + p.rank + '.', 32, 10)
    if (p.dirty > 0.53 && p.heat > 105 && open('dirty'))
      return call('dirty', 'Losing cooling in the tow. Find clean air.', 32)
    if (!open('gap') || held < 8) return
    for (const a of r.cars) {
      if (a.retired || a.pit || a.finish || a.v < 15) continue
      const d = a.s - p.s
      if (a.rank === p.rank + 1 && d < -8 && d > -38 && a.v - p.v > 2)
        return call('gap', 'Car behind is closing. Watch your mirrors.', 32, 12)
      if (a.rank === p.rank - 1 && d > 12 && d < 100 && p.v > a.v + 1.5) {
        const seconds = (d / p.v).toFixed(1)
        return call(
          'gap',
          'Closing in. About ' + seconds + ' seconds ahead.',
          32,
          12,
        )
      }
    }
  }
}
