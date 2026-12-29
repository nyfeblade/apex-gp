import { length, mod, road } from './base.js'
import { clamp } from './math.js'

// Collect the same footprints used to build a particular circuit. Buckets
// keep the search local to the listener, including on the long layouts.
const size = 128
const walls = new Map()
const stands = new Map()
const bucket = (x, z) => x * 1024 + z
function index(grid, sites, spectators) {
  grid.clear()
  for (const [p, radius] of sites) {
    const key = bucket(Math.floor(p.x / size), Math.floor(p.z / size))
    if (!grid.has(key)) grid.set(key, [])
    // Pit garages reserve a fixed eight metres. No crowd inside them.
    grid
      .get(key)
      .push({
        x: p.x,
        z: p.z,
        radius,
        kind: !spectators ? 0 : radius === 8 ? 2 : 1,
      })
  }
}
export const mapBuildings = (lots) => index(walls, lots, false)
export const mapStands = (sites) => index(stands, sites, true)

const sat = (x) => clamp(x, 0, 1)
function visit(grid, x, z, callback) {
  for (let i = x - 1; i <= x + 1; i++)
    for (let j = z - 1; j <= z + 1; j++) {
      const nearby = grid.get(bucket(i, j))
      if (!nearby) continue
      for (const site of nearby)
        callback(site.x, site.z, site.radius, site.kind)
    }
}
export function visitSites(x, z, callback) {
  const i = Math.floor(x / size),
    j = Math.floor(z / size)
  visit(stands, i, j, callback)
  visit(walls, i, j, callback)
}
const side = () => ({ close: 0, far: 0, audience: 0 })
export function trackSound(s, x, sides) {
  const { p, r } = road(s, x)
  for (const field of sides) field.close = field.far = field.audience = 0
  visitSites(p.x, p.z, (x, z, radius, kind) => {
    const dx = x - p.x
    const dz = z - p.z
    const distance2 = dx * dx + dz * dz
    if (distance2 > size * size) return
    const d = Math.sqrt(distance2)
    const lateral = dx * r.x + dz * r.z
    const field = sides[lateral < 0 ? 0 : 1]
    const range = Math.max(2, d - radius)
    const broadside = Math.min(1, Math.abs(lateral) / Math.max(d, 1))
    // The strongest face dominates early reflections. A dense row of
    // adjacent bays should never multiply the volume of the same stand.
    const response = sat(1 - d / size) * (0.25 + 0.75 * broadside)
    if (kind === 1)
      field.audience = Math.max(
        field.audience,
        response / (1 + (range / 56) ** 2),
      )
    field.close = Math.max(field.close, response * sat((64 - range) / 43))
    field.far = Math.max(field.far, response * sat((range - 17) / 28))
  })
}

// Equivalent distance to the nearest exposed barrier. Blend through the
// pit openings and into the fast lane to prevent pitch jumps at the gate.
export function barrierRange(s, x, sign) {
  const d = mod(s + 300, length) - 300
  const lane = sat((x - 8) / 3) * sat((d + 192) / 48) * sat((192 - d) / 48)
  const wall =
    sign < 0 ? -12.35 : 12.35 - 3.25 * sat((d + 162) / 29) * sat((176 - d) / 29)
  const pit = sign < 0 ? 9.1 : 21
  return clamp((wall + (pit - wall) * lane - x) * sign, 1.2, 25)
}

// A short return follows the concrete barrier at the speed of sound.
// Two diffuse taps at different depths reproduce terraces and buildings
// without modulating pitch as the strongest reflecting face changes.
export class CircuitSound {
  constructor(ctx, feed, output) {
    this.sides = [side(), side()]
    this.walls = []
    this.next = 0
    for (const sign of [-1, 1]) {
      const pan = ctx.createStereoPanner()
      pan.pan.value = 0.84 * sign
      pan.connect(output)
      const path = (seconds, hz) => {
        const delay = ctx.createDelay(0.44)
        const tone = ctx.createBiquadFilter()
        const gain = ctx.createGain()
        delay.delayTime.value = seconds
        tone.frequency.value = hz
        tone.Q.value = 0.4
        gain.gain.value = 0
        feed.connect(delay).connect(tone).connect(gain).connect(pan)
        return { delay, tone, level: gain.gain }
      }
      this.walls.push({
        sign,
        first: path(0.064, 2600),
        terrace: path(0.149 + sign * 0.018, 1850),
        tower: path(0.329 - sign * 0.027, 1270),
      })
    }
  }
  update(t, p, inside, wet, reset) {
    // The audio clock interpolates the returns between location samples.
    if (!reset && t < this.next) return
    this.next = t + 0.033
    trackSound(p.s, p.x, this.sides)
    const attenuation = (inside ? 0.75 : 1) * (1 - 0.12 * wet)
    for (let i = 0; i < 2; i++) {
      const { sign, first, terrace, tower } = this.walls[i]
      const { close, far } = this.sides[i]
      const range = barrierRange(p.s, p.x, sign)
      const near = 1 / (1 + range * 0.083)
      const lag = reset ? 0.004 : 0.074
      if (reset) first.delay.delayTime.setValueAtTime((range * 2) / 343, t)
      else first.delay.delayTime.setTargetAtTime((range * 2) / 343, t, 0.107)
      first.level.setTargetAtTime(
        attenuation * near * (0.22 + 0.15 * close),
        t,
        lag,
      )
      first.tone.frequency.setTargetAtTime(
        1130 + 3170 * near + 1020 * close,
        t,
        lag,
      )
      terrace.level.setTargetAtTime(attenuation * close * 0.2, t, lag)
      tower.level.setTargetAtTime(
        attenuation * (0.054 * close + 0.235 * far),
        t,
        lag,
      )
    }
  }
}
