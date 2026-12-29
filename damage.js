// Contact impulses are SI estimates for this fictional chassis. Positive x is right.
// Compression uses the normal relative velocity. A fast scrape with little closing
// speed scuffs the floor without applying the full kinetic energy of the car.
import { clamp } from './math.js'
export const corners = ['FL', 'FR', 'RL', 'RR']
export const failures = [
  '',
  'Suspension failure',
  'Gearbox failure',
  'Chassis damage',
  'Engine overheated',
  'Out of fuel',
  'Retired by driver',
  'Power unit failure',
]
const sat = (x) => clamp(x, 0, 1)
// Snapshots and replays share the same immutable list between impacts. Keep
// the strongest strike on each patch of the car ahead of redundant scrapes.
export const noContacts = Object.freeze([])
const maxContacts = 24
export function keepContact(c, hit) {
  const list = [...(c.contacts ?? noContacts), Object.freeze(hit)]
  if (list.length > maxContacts) {
    let least = Infinity,
      drop = 0
    for (let i = 0; i < maxContacts; i++) {
      const a = list[i]
      const crowded = list.some(
        (b) =>
          a !== b &&
          Math.abs(a.x - b.x) < 0.47 &&
          Math.abs(a.z - b.z) < 0.78 &&
          Math.abs(a.y - b.y) < 0.39,
      )
      const keep =
        (crowded ? 0 : 12) +
        (a.bits ? 40 : 0) +
        a.force +
        Math.sqrt(a.kJ) +
        a.rub * 0.023
      if (keep < least) {
        least = keep
        drop = i
      }
    }
    list.splice(drop, 1)
  }
  c.contacts = Object.freeze(list)
}
export function replaceWing(c) {
  if (!c.contacts?.at(-1)?.wing) return
  // The same hit can crumple the nose or suspension as well as the wing.
  // Only its contribution to the old front plane is no longer relevant.
  c.contacts = Object.freeze(
    c.contacts.map((h) => (h.wing ? Object.freeze({ ...h, wing: 0 }) : h)),
  )
}
export function fresh(c) {
  Object.assign(c, {
    contacts: noContacts,
    broken: 0,
    front: 0,
    rear: 0,
    alignment: 0,
    floor: 0,
    cooling: 0,
    heat: 92,
    gearbox: 0,
    hull: 0,
    scuffL: 0,
    scuffR: 0,
    punctures: 0,
    flat: 0,
    pull: 0,
    drag: 0,
    power: 1,
    retired: 0,
    stopped: 0,
    disabled: 0,
    cleared: 0,
    impactKN: 0,
    energyKJ: 0,
    hitSide: 0,
    hitEnd: 0,
    strikes: 0,
    scrape: 0,
    lastShock: 0,
  })
  for (const n of corners) c['link' + n] = c['loss' + n] = 0
}
export function impulse(normal, rub, wall, end) {
  const mass = 800,
    mu = wall ? mass : mass / 2
  const restitution = wall ? 0.16 : 0.09
  const impulse = mu * (1 + restitution) * normal
  const duration = (end ? 0.069 : 0.052) + Math.min(0.037, 0.0013 * normal)
  const kN = impulse / (duration * 1000)
  const kJ = 0.0005 * mu * normal ** 2 * (1 - restitution ** 2)
  const dv = impulse / mass
  // Compression load and energy influence different damage paths.
  const force = dv * 0.44 + kN * 0.048 + Math.min(1.55, rub * 0.026)
  return { normal, rub, kN, kJ, force, dv }
}
export function retire(c, reason) {
  if (c.retired) return
  c.retired = reason
  c.firing = false
  c.throttle =
    c.power =
    c.a =
    c.shift =
    c.pressure =
    c.slipRatio =
    c.rpm =
    c.limiter =
      0
  c.braking = false
}
export function strike(c, hit, d, end) {
  const { force: f, kN, kJ, normal, rub, wall } = hit
  const side = d < 0 ? 'L' : 'R'
  const face = end > 0,
    tail = end < 0
  const n = (tail ? 'R' : 'F') + side
  const mark = 'scuff' + side
  const prev = c.broken
  if (kN > c.impactKN) {
    c.impactKN = kN
    c.energyKJ = kJ
    c.hitSide = d
    c.hitEnd = end
  }
  c.strikes++
  c[mark] = sat(
    c[mark] +
      (sat((f - 1.55) * 0.047) + Math.min(0.16, rub * 0.0021)) *
        (end && !wall ? 0.42 : 1),
  )
  const impact = Math.max(0, f - 2.05)
  const bend = Math.pow(impact / 14.8, 1.32)
  const link = 'link' + n
  const crush = sat((f - 1.6) / 13.2)
  if (face || (!end && f > 6.5)) {
    c.front = sat(c.front + crush * (face ? 1 : 0.42))
    if (c.front > 0.391 || f > 7.1) c.broken |= d < 0 ? 1 : 2
    if ((c.broken & 3) === 3 || c.front > 0.84 || f > 13.5) {
      c.broken |= 3
      c.front = 1
    }
  }
  if (tail || (!end && f > 11)) {
    c.rear = sat(c.rear + crush * (tail ? 0.96 : 0.43))
    if (c.rear > 0.64 || f > 11.6) {
      c.broken |= 4
      c.rear = 1
    }
  }
  c[link] = sat(c[link] + bend * (end ? (wall ? 1.03 : 0.91) : 1.3))
  if (!end) c['linkR' + side] = sat(c['linkR' + side] + bend * 0.56)
  c.floor = sat(
    c.floor + bend * (end ? 0.49 : 0.84) + Math.min(0.027, rub * 0.00048),
  )
  c.gearbox = sat(
    c.gearbox + Math.max(0, bend - 0.07) * (tail ? 1.26 : end ? 0.035 : 0.27),
  )
  c.cooling = sat(
    c.cooling + Math.max(0, bend - 0.054) * (end ? (tail ? 0.73 : 0.21) : 1.32),
  )
  c.hull = sat(c.hull + Math.max(0, kJ - 13) / (wall ? 223 : 338))
  c.alignment = clamp(c.linkFR - c.linkFL + 0.48 * (c.linkRR - c.linkRL), -1, 1)
  // The damaged corner now leaks. Air loss continues even at a standstill.
  for (let i = 0; i < 4; i++) {
    const k = corners[i],
      bit = 1 << i
    if (c['link' + k] > 0.458) {
      c.punctures |= bit
      c['loss' + k] = Math.max(
        c['loss' + k],
        sat((c['link' + k] - 0.46) * 1.87),
      )
    }
  }
  if (c.hull >= 1) retire(c, 3)
  else if (c.gearbox >= 1) retire(c, 2)
  else if (corners.some((k) => c['link' + k] >= 1)) retire(c, 1)
  return c.broken & ~prev
}
export function degrade(c, dt) {
  c.scrape = Math.max(0, c.scrape - dt * 3.8)
  if (!c.strikes) return
  if (c.punctures) {
    let max = 0
    for (let i = 0; i < 4; i++)
      if (c.punctures & (1 << i)) {
        const k = corners[i],
          loss = 'loss' + k
        c[loss] = sat(
          c[loss] + dt * (0.07 + 0.004 * c.v + 0.57 * (c['link' + k] - 0.46)),
        )
        max = Math.max(max, c[loss])
        // Continued running on the rim fatigues the already damaged corner.
        if (c[loss] > 0.94 && c.v > 16 && !c.retired) {
          c['link' + k] = sat(c['link' + k] + dt * (c.v - 16) * 0.00068)
          if (c['link' + k] >= 1) retire(c, 1)
        }
      }
    c.flat = max
    c.pull = clamp(c.lossFR - c.lossFL + 0.55 * (c.lossRR - c.lossRL), -1, 1)
  }
  if (c.cooling && !c.retired) {
    const airflow = 0.07 + 0.0012 * c.v
    c.heat = clamp(
      c.heat +
        dt *
          ((0.31 + 5.9 * c.throttle) * c.cooling -
            (c.heat - 92) * airflow * (1 - 0.97 * c.cooling)),
      92,
      133,
    )
    if (c.heat >= 132) retire(c, 4)
  }
  c.power = c.retired
    ? 0
    : (1 - 0.49 * c.gearbox) * (1 - 0.57 * sat((c.heat - 110) / 21))
  c.drag = c.floor * 0.032 + 0.114 * c.flat + 0.047 * Math.abs(c.alignment)
}
