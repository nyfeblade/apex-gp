// Small per-corner thermal model. Temperatures are °C, distances metres,
// speeds m/s, work rates watts. Tyre zones track a slower bulk carcass.
// Flat values make replay frames independent even across a tyre change.
import { clamp } from './math.js'
import { retire } from './damage.js'

const sat = (x) => clamp(x, 0, 1)
const wheels = ['FL', 'FR', 'RL', 'RR'].map((id, i) => ({
  front: i < 2,
  side: i % 2 ? 1 : -1,
  inner: 'temp' + id + 'Inner',
  middle: 'temp' + id + 'Centre',
  outer: 'temp' + id + 'Outer',
  brake: 'brake' + id,
}))
export const readings = wheels.flatMap((w) => [
  w.inner,
  w.middle,
  w.outer,
  w.brake,
])
export function blankets(c) {
  for (const w of wheels) c[w.inner] = c[w.middle] = c[w.outer] = c.temperature
  c.pickup = c.frontHot = c.rearHot = 0
}
export function configure(c, bias, map) {
  if (Number.isFinite(bias)) c.brakeBias = clamp(bias, 50, 60)
  if (Number.isInteger(map)) c.engineMap = clamp(map, 0, 2)
}
export function initialise(c, weather, setup) {
  c.weather = weather ?? 0
  c.brakeBias = 56
  c.engineMap = 1
  configure(c, setup?.bias, setup?.engineMap)
  c.reliability = 1
  c.aeroBalance = 45
  c.fade = c.frontFade = c.rearFade = c.water = c.marbles = c.deposit = 0
  for (const w of wheels) c[w.brake] = 285
  blankets(c)
}
export function wheelHeat(c, dt) {
  const v = c.v
  const transfer = clamp(c.lateral / 45, -1, 1)
  const brakePower =
    (800 + c.fuel) * v * Math.max(0, -c.a) * sat(c.pressure * 1.45)
  const front = brakePower * c.brakeBias * 0.01
  const rear = (brakePower - front) * 0.89
  const cooling = 0.015 + v * 0.00082 + c.water * 0.021
  let peakF = 0,
    peakR = 0
  for (const w of wheels) {
    const outside = -transfer * w.side
    const rotor = c[w.brake]
    const load = 1 + outside * 0.27
    const heat = (w.front ? front : rear) * 0.5 * load
    const convection =
      (rotor - 32) * (cooling + Math.max(0, rotor - 680) * 0.00012)
    c[w.brake] = clamp(
      rotor + (heat / (w.front ? 1480 : 1270) - convection) * dt,
      32,
      1380,
    )
    // Negative camber works the inside shoulder on the straight. Load
    // transfer flattens the tyre and works the other shoulder in a turn.
    const slide = w.front ? c.lock : c.slipRatio + c.drift
    const contact = sat(v / 16)
    const camber = contact * ((w.front ? 4.6 : 3.2) - 9.5 * outside)
    const core =
      c.temperature +
      contact * (38 * slide + 8 * outside) +
      Math.max(0, rotor - 400) * 0.008
    const speed = dt * (0.48 + 0.93 * slide)
    c[w.inner] += (clamp(core + camber, 32, 177) - c[w.inner]) * speed
    c[w.middle] += (clamp(core, 32, 177) - c[w.middle]) * speed
    c[w.outer] += (clamp(core - camber, 32, 177) - c[w.outer]) * speed
    const peak = Math.max(c[w.inner], c[w.middle], c[w.outer])
    if (w.front) peakF = Math.max(peakF, peak)
    else peakR = Math.max(peakR, peak)
  }
  c.frontHot = sat((peakF - 121) / 38)
  c.rearHot = sat((peakR - 121) / 38)
  c.frontFade = 0.32 * sat((Math.max(c.brakeFL, c.brakeFR) - 965) / 310)
  c.rearFade = 0.32 * sat((Math.max(c.brakeRL, c.brakeRR) - 965) / 310)
  c.fade = c.rearFade + c.brakeBias * 0.01 * (c.frontFade - c.rearFade)
  c.pickup +=
    (c.marbles - c.pickup) *
    dt *
    Math.min(1, v / 25) *
    (c.pickup > c.marbles ? 0.25 : 0.71)
}

// Heat from sustained attack deployment is reversible. Thermal fatigue
// persists through stops and recovery. A driver can conserve to cool down.
export function powerUnit(c, dt, persistent) {
  if (c.retired) return
  const attack = c.engineMap === 2
  if (attack || c.heat > 92) {
    const load = c.throttle * sat(c.rpm / 12400)
    const cooling = (c.engineMap === 0 ? 0.134 : 0.067) * (1 - c.cooling)
    c.heat = clamp(
      c.heat + dt * ((attack ? 2.48 * load : 0) - cooling * (c.heat - 92)),
      92,
      133,
    )
    if (persistent) {
      const stress = sat((c.heat - 111) / 19)
      c.reliability = sat(c.reliability - dt * stress * (0.002 + 0.015 * load))
      if (c.heat >= 132) retire(c, 4)
      else if (!c.reliability) retire(c, 7)
    }
  }
  if (!c.retired)
    c.power =
      (1 - 0.49 * c.gearbox) *
      (1 - 0.57 * sat((c.heat - 110) / 21)) *
      (0.8 + 0.2 * c.reliability)
}
