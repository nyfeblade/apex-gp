// A palm's age runs down the trunk. New spears are upright and short,
// older fronds sweep outward, dry and curl back underneath the crown.
import { Color } from 'three'
import { V, TAU, paint, rnd } from './base.js'
function seed(x, z) {
  let n =
    (Math.imul(Math.round(x * 1024), 123047) +
      Math.imul(Math.round(z * 1024), 17713)) |
    0
  return () => ((n = Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296
}

// Rough overlapping stubs of cut leaf bases, on the palm half of the
// existing bark atlas. Vertices further down the stem use a smaller repeat.
export function scars(c) {
  const roll = seed(315, 772)
  c.save()
  c.beginPath()
  c.rect(128, 0, 128, 512)
  c.clip()
  for (let i = -1; i <= 26; i++)
    for (let j = -1; j <= 6; j++) {
      const x = 128 + (j + (i % 2) * 0.5) * 24,
        y = 20 * i + 3 * roll()
      const w = 9 + 5 * roll(),
        h = 11 + 9 * roll()
      const tone = c.createLinearGradient(x - 4, y - h, x, y + 0.5 * h)
      tone.addColorStop(0, '#201b11ce')
      tone.addColorStop(0.44, roll() < 0.5 ? '#62533ca0' : '#4e412fa0')
      tone.addColorStop(0.88, '#b5a582bb')
      tone.addColorStop(1, '#372416a0')
      c.fillStyle = tone
      c.beginPath()
      c.moveTo(x - w, y)
      c.lineTo(x - 0.5 * w, y - h)
      c.lineTo(x + 0.51 * w, y - 0.91 * h)
      c.lineTo(x + w, y - 1)
      c.lineTo(x, y + 8)
      c.closePath()
      c.fill()
      for (let k = 0; k < 9; k++) {
        const dx = (roll() - 0.5) * w * 1.3
        c.strokeStyle = k % 3 ? '#251c1646' : '#ffedbb70'
        c.lineWidth = 0.25 + roll()
        c.beginPath()
        c.moveTo(x + dx, y + 3 - Math.abs(dx) * 0.55)
        c.lineTo(x + 0.5 * dx, y - h * roll())
        c.stroke()
      }
    }
  c.restore()
}

function feather(c, rand, data, row) {
  const cy = 104 + row * 208
  c.save()
  c.translate(0, cy)
  // Draw overlapping pairs at the rib, leaving gaps between pairs further
  // out. The two faces of each leaflet catch different amounts of sky.
  for (let i = 0; i < 93; i++)
    for (let j = 0; j < 2; j++) {
      const [lean, size, shine, split] = data[(i * 2 + j + 157 * row) % 186]
      if (lean < (row === 2 ? 0.135 : 0.025) || rand() < 0.017) continue
      const t = (i + rand()) / 93
      const x = 69 + t * 867 + rand() * 4
      const sign = j ? 1 : -1
      const envelope = Math.sin(Math.PI * (0.032 + t * 0.956)) ** 0.54
      const reach = (0.51 + rand() * 0.34 + 0.13 * size) * 101 * envelope * sign
      const sweep = 31 + lean * 46 + t * 27
      const bend = 16 * Math.sin(t * 8.5 + row) + rand() * 32
      const width = 6.5 + 7.1 * rand()
      const a = x + sweep * 0.22 - bend * 0.32,
        b = x + sweep * 0.53 - bend
      const tip = x + sweep
      const shade = 22 + 21 * shine + 3 * Math.sin(t * 71)
      const hue = row === 2 ? 73 + 18 * size : 82 + 18 * size
      const tint = (offset) =>
        'hsl(' +
        hue +
        ', ' +
        (24 + 11 * split) +
        '%, ' +
        (shade + offset) +
        '%)'
      const g = c.createLinearGradient(x, 0, x, reach)
      g.addColorStop(0, tint(-13))
      g.addColorStop(0.24, tint(-1))
      g.addColorStop(0.54, tint(5))
      g.addColorStop(0.95, split < 0.16 ? '#b6a05c' : tint(-3))
      c.fillStyle = g
      c.beginPath()
      c.moveTo(x, 0)
      c.bezierCurveTo(a, reach * 0.33, b, reach * 0.77, tip, reach)
      c.bezierCurveTo(
        b + 1.15 * width,
        reach * 0.79,
        a + 1.41 * width,
        reach * 0.31,
        x + width,
        0,
      )
      c.fill()
      c.strokeStyle = shine > 0.34 ? '#dce5b169' : '#161f1073'
      c.lineWidth = 0.7 + rand() * 0.9
      c.beginPath()
      c.moveTo(x + width * 0.42, 0)
      c.bezierCurveTo(
        a + width * 0.38,
        reach * 0.33,
        b + 0.54 * width,
        reach * 0.784,
        tip,
        reach,
      )
      c.stroke()
      if (split < 0.27) {
        c.strokeStyle = '#b9a77780'
        c.lineWidth = 0.7
        c.beginPath()
        c.moveTo(tip, reach)
        c.lineTo(tip - 4 + rand() * 17, reach * 1.08)
        c.stroke()
      }
    }
  const spine = c.createLinearGradient(0, 0, 1024, 0)
  spine.addColorStop(0, '#615339')
  spine.addColorStop(0.32, '#b1a664')
  spine.addColorStop(0.8, '#809452')
  spine.addColorStop(1, '#82924700')
  c.fillStyle = spine
  c.beginPath()
  c.moveTo(0, -6)
  c.quadraticCurveTo(324, -2, 1024, -1)
  c.lineTo(1024, 1)
  c.quadraticCurveTo(324, 3, 0, 6)
  c.fill()
  c.restore()
}

function fan(c, rand) {
  c.save()
  c.translate(0, 744)
  c.scale(1, 0.58)
  // A fan leaf opens from one petiole, then separates into pleated tips.
  c.fillStyle = '#a59e69'
  c.beginPath()
  c.moveTo(0, -6)
  c.lineTo(510, -4)
  c.lineTo(510, 5)
  c.lineTo(0, 6)
  c.fill()
  for (let i = 0; i < 58; i++) {
    const t = (i - 28.5) / 29
    const a = t * 1.38
    const r = 0.76 + rand() * 0.22
    const x = 441 + Math.cos(a) * 553 * r,
      y = Math.sin(a) * 192 * r
    const b = a + 0.018 + rand() * 0.022
    const u = 441 + Math.cos(b) * 489 * r,
      v = Math.sin(b) * 184 * r
    const hue = 82 + rand() * 18
    const brightness = 32 + rand() * 16
    const tone = c.createLinearGradient(453, 0, x, y)
    tone.addColorStop(0, '#384326')
    tone.addColorStop(0.38, 'hsl(' + hue + ',23%,' + brightness + '%)')
    tone.addColorStop(0.89, 'hsl(' + hue + ',24%,' + (brightness + 5) + '%)')
    tone.addColorStop(1, rand() < 0.26 ? '#c2ac78' : '#687b47')
    c.fillStyle = tone
    c.beginPath()
    c.moveTo(438, -5)
    c.lineTo(x, y)
    c.lineTo(u, v)
    c.lineTo(478, 9)
    c.closePath()
    c.fill()
    c.strokeStyle = i % 2 ? '#2a3e2891' : '#c6d68fa1'
    c.lineWidth = 1.7
    c.beginPath()
    c.moveTo(458, 0)
    c.lineTo(x, y)
    c.stroke()
  }
  c.restore()
}

export function palmMap() {
  // Preserve the circuit seed budget: 93 pairs, four draws per leaflet,
  // reused at different phases for three generations of fronds.
  const data = Array.from({ length: 186 }, () => [rnd(), rnd(), rnd(), rnd()])
  return paint(1024, 1024, (c) => {
    const random = seed(4, 224)
    for (let k = 0; k < 3; k++) feather(c, random, data, k)
    fan(c, random)
    // Broken leaf bases and seed sprays have their own strip below the
    // fans so they do not show through the bare stalks above them.
    c.save()
    c.translate(0, 226)
    for (let i = 0; i < 86; i++) {
      const y = 639 + 155 * random()
      const tip = 125 + 132 * random() + 55 * Math.sin(i * 0.4)
      c.lineWidth = 0.9 + 5 * random()
      c.strokeStyle = i % 3 ? '#795132' : '#ac8853'
      c.beginPath()
      c.moveTo(8, 711 + random() * 27)
      c.quadraticCurveTo(125, y, tip, y)
      c.stroke()
      c.lineWidth = 0.8
      c.strokeStyle = '#cfb175'
      c.beginPath()
      c.moveTo(95, 720)
      c.quadraticCurveTo(137, y + 4, tip + 43 * random(), y + 5)
      c.stroke()
    }
    c.restore()
    c.save()
    c.translate(392, 14)
    for (let i = 0; i < 17; i++) {
      const length = 195 + 123 * random()
      const end = 863 + 134 * random()
      c.strokeStyle = '#846028'
      c.lineWidth = 1 + 2 * random()
      c.beginPath()
      c.moveTo(5, 926)
      c.lineTo(67, 915)
      c.lineTo(length, end)
      c.stroke()
      for (let j = 3; j < 28; j++) {
        const k = j / 28
        const x = 67 + (length - 67) * k,
          y = 915 + (end - 915) * k
        c.fillStyle = j % 3 ? '#ae5425' : '#ea9c31'
        c.beginPath()
        c.arc(x, y, 3 + 4 * random(), 0, TAU)
        c.fill()
      }
    }
    c.restore()
  })
}
export function palmType(p) {
  const rand = seed(p.x, p.z)
  const fan = rand() < 0.22
  return { fan, rand, girth: fan ? 0.79 + rand() * 0.24 : 1.18 + rand() * 0.47 }
}
const green = [0xaecdba, 0xb6cea9, 0xadcec3, 0xd8dfc7]
function sockets(mesh, top, profile, direction) {
  const { rand, fan, girth } = profile
  for (let i = 0; i < 25; i++) {
    const angle = direction + i * 2.39996 + rand() * 0.23
    const axis = V(Math.cos(angle), 0, Math.sin(angle))
    const side = V(-axis.z, 0, axis.x)
    const u = (i + 0.5) / 25
    const start = top.clone().addScaledVector(axis, girth * 0.091)
    start.y -= girth * u * 0.94
    const end = start.clone().addScaledVector(axis, 0.32 + rand() * 0.47)
    end.y += 0.51 - u * 1.25
    const half = 0.11 + rand() * 0.174
    const colour = new Color(u < 0.3 ? 0x9eb781 : 0xc7a372)
    const edge = (p, s) => p.clone().addScaledVector(side, half * s)
    mesh.quad(
      edge(start, -0.63),
      edge(end, -1),
      edge(end, 1),
      edge(start, 0.63),
      colour,
      [0.003, 0.002, 0.35, 0.151],
      0.56,
    )
    if (!fan && i % 8 === 3) {
      const tip = end.clone().addScaledVector(axis, 0.33)
      tip.y -= 0.83 + rand() * 0.38
      mesh.quad(
        edge(end, -0.33),
        edge(tip, -1),
        edge(tip, 1),
        edge(end, 0.33),
        0xc6a26f,
        [0.386, 0.002, 0.73, 0.151],
        0.71,
      )
    }
  }
}

export function palmCrown(mesh, top, profile) {
  const { fan, rand, girth } = profile
  const lengths = Array.from({ length: 17 }, rnd)
  const amount = (fan ? 33 : 34) + Math.floor(rand() * 6)
  const skirt = fan ? 11 : 7
  const size = (fan ? 2.73 : 4.03) * (0.89 + 0.16 * rand())
  const shade = green[Math.floor(rand() * green.length)]
  const direction = TAU * rand()
  sockets(mesh, top, profile, direction)
  const breeze = V(-0.18, 0, 0.07).multiplyScalar(0.45 + rand())
  for (let i = 0; i < amount + skirt; i++) {
    const dry = i >= amount
    const age = dry ? 1.04 + 0.09 * rand() : (i + rand()) / amount
    const a = direction + i * 2.39996 + (rand() - 0.5) * 0.56
    const axis = V(Math.cos(a), 0, Math.sin(a))
    const side = V(-axis.z, 0, axis.x)
    const start = top
      .clone()
      .addScaledVector(axis, girth * (dry ? 0.106 : 0.064))
    start.y -= (dry ? 0.87 : 0.022 + age * 0.52) * girth
    const long = size * (0.91 + 0.21 * lengths[i % 17])
    const len = dry
      ? 0.8 + rand() * (fan ? 1.61 : 1.01)
      : long * (0.68 + 0.365 * Math.sin(age * 2.75))
    const lift = dry
      ? -0.22 - rand() * 0.51
      : 1.52 - 1.61 * age + (rand() - 0.5) * 0.46
    const arc = dry
      ? 1.59
      : (fan ? 0.39 : 0.41) + age * (fan ? 1.16 : 1.44) + 0.27 * rand()
    const width = dry
      ? 0.28 + rand() * 0.26
      : fan
        ? 0.83 + rand() * 0.43
        : 0.49 + rand() * 0.27
    const twist = (rand() - 0.5) * 1.39
    const curl = (rand() - 0.5) * 0.63
    const row = fan ? 3 : dry ? 2 : Math.floor(rand() * 2.35)
    const mid = 1 - (row === 3 ? 744 : 104 + 208 * row) / 1024
    const dv = (row === 3 ? 116 : 101) / 1024
    const tint = new Color(
      dry ? 0xa77546 : age > 0.82 ? 0xa79361 : shade,
    ).multiplyScalar((1.01 - 0.38 * age) * (0.79 + 0.64 * rand()))
    const section = (u) => {
      // Integrate a curved midrib of constant arc length. Torsion and
      // droop increase toward the tip, leaving the socket rigid.
      const angle = lift - u * arc
      const p = start.clone()
      p.addScaledVector(axis, (len * (Math.sin(lift) - Math.sin(angle))) / arc)
      p.y += (len * (Math.cos(angle) - Math.cos(lift))) / arc
      p.addScaledVector(side, curl * u * u).addScaledVector(breeze, u * u)
      const reach = width * Math.min(1, 0.34 + 2.86 * u)
      function edge(sign) {
        const q = p.clone().addScaledVector(side, reach * sign)
        const bend = reach * ((fan ? -0.14 : -0.53) + twist * sign * u)
        q.y += Math.cos(angle) * bend
        q.addScaledVector(axis, -Math.sin(angle) * bend)
        return q
      }
      return [edge(-1), p, edge(1)]
    }
    const steps = dry ? 2 : fan ? 4 : age < 0.46 ? 4 : 5
    let first = section(0)
    for (let j = 0; j < steps; j++) {
      const u = j / steps,
        v = (j + 1) / steps
      const second = section(v)
      for (let wing = 0; wing < 2; wing++) {
        if (dry && wing) continue
        const end = dry ? 2 : wing + 1
        mesh.quad(
          first[wing],
          second[wing],
          second[end],
          first[end],
          tint,
          [u, mid + dv * (wing - 1), v, mid + dv * (end - 1)],
          0.86,
        )
      }
      first = second
    }
  }
}

// Choose a growth habit per root without advancing the shared site stream.
// Exposed umbrella forms put their leaf mass higher than the olives.
// Tall narrow leaders break up the skyline between broader crowns.
export function growth(x, z) {
  const rand = seed(x, z)
  const habit = rand()
  const umbrella = habit < 0.29
  const spire = habit > 0.81
  const slender = umbrella || spire || rand() < 0.42
  const spread = (umbrella ? 1.04 : spire ? 0.53 : 0.81) + rand() * 0.19
  const fork =
    (umbrella ? 0.36 : spire ? 0.19 : 0.14) + rand() * (umbrella ? 0.19 : 0.14)
  const tint = new Color(
    umbrella ? 0xb5c6b8 : spire ? 0xa9c6ad : rand() < 0.5 ? 0xd0d9b9 : 0xeddcb7,
  )
  return { umbrella, spire, slender, spread, fork, tint, rand }
}
