import { swatch, short, names } from './originals.js'
import { label } from './base.js'
export function artwork() {
  const badges = (c, t) => {
    c.fillStyle = swatch[t]
    c.fillRect(20, 65, 100, 6)
    label(c, short[t], 70, 42, 43, 'white', 'barlow', 101)
  }
  function kit(t, num, surface) {
    let accent = [
      '#ffec8a',
      '#62fafa',
      '#003134',
      '#cddd28',
      '#dfe9ff',
      '#ea4999',
    ][t]
    const stamp = ['VECTOR', 'QUASAR', 'PULSE', 'LYRA', 'DASH', 'AXIOM'][t]
    const text = names[t].toUpperCase(),
      dark = '#0a1018'
    const sponsor = ['Kinetic', 'NOVA', 'Arcus', 'Prism', 'Auro', 'Toroid'][t]
    // Work in the flattened panel space and keep the lettering clear of
    // inlet lips, cooling louvres, the spine and the return of the floor.
    function branding(c, n, w, h, back) {
      const forward = (u) => (back ? 1 - u : u) * w
      const print = (
        str,
        x,
        y,
        size,
        width,
        color = 'white',
        face = 'barlow',
      ) => {
        // The UV origin is at the tip. Face the nose markings towards
        // the front cameras while keeping their longitudinal stations.
        if (n === 'Nose') {
          c.save()
          c.translate(forward(x), h * y)
          c.rotate(Math.PI)
          label(c, str, 0, 0, h * size, color, face, w * width)
          c.restore()
        } else
          label(c, str, forward(x), h * y, h * size, color, face, w * width)
      }
      function mark(x, y, r, ink) {
        c.save()
        c.translate(forward(x), h * y)
        c.transform(1, 0, -0.25, 1, 0, 0)
        const size = h * r
        c.fillStyle = ink
        for (let j = -1; j <= 1; j++) {
          const len = size * (1 - 0.21 * Math.abs(j))
          c.fillRect(j * size * 0.35 - size * 0.125, -len / 2, size * 0.25, len)
        }
        c.restore()
      }
      if (n === 'Pontoon') {
        // The secondary line runs along the carbon cut-out at the sill.
        print(text, 0.42, 0.469, 0.409, 0.42)
        print('APEX GP', 0.425, 0.806, 0.111, 0.177, accent)
        mark(0.145, 0.38, 0.115, accent)
        print(stamp, 0.15, 0.503, 0.078, 0.089)
        print(sponsor, 0.717, 0.62, 0.104, 0.105, accent)
        print('R A C I N G', 0.716, 0.711, 0.04, 0.072)
        return true
      }
      if (n === 'Cowl') {
        print(num, 0.348, 0.419, 0.387, 0.235)
        print(stamp, 0.411, 0.81, 0.1, 0.212, accent)
        print(sponsor, 0.582, 0.595, 0.125, 0.164)
        mark(0.63, 0.781, 0.067, 'white')
        print('APEX', 0.695, 0.795, 0.057, 0.082)
        print('HYBRID', 0.205, 0.579, 0.053, 0.096)
        return true
      }
      if (n === 'Nose') {
        print(num, 0.5, 0.353, 0.089, 0.335)
        mark(0.5, 0.19, 0.037, accent)
        print(stamp, 0.5, 0.25, 0.018, 0.228)
        print(sponsor, 0.5, 0.525, 0.027, 0.33)
        print('R A C I N G', 0.5, 0.553, 0.008, 0.213)
        print(text, 0.5, 0.779, 0.043, 0.61, accent)
        print('APEX  GP', 0.5, 0.84, 0.02, 0.37)
        return true
      }
      if (n === 'Fore') {
        print(short[t], 0.53, 0.417, 0.351, 0.308)
        print(sponsor, 0.535, 0.747, 0.146, 0.275, accent)
        return true
      }
      if (n === 'Keel') {
        mark(0.331, 0.42, 0.16, accent)
        mark(0.669, 0.42, 0.16, accent)
        return true
      }
      if (n === 'Flap') {
        for (const u of [0.225, 0.775]) print(text, u, 0.51, 0.47, 0.184)
        return true
      }
      return false
    }

    for (let [n, w, h, a, b, z] of [
      ['Cowl', 1536, 640, num, stamp, 2],
      ['Pontoon', 2048, 512, text, 'APEX GP', 2],
      ['Nose', 512, 2048, num, text, 1],
      ['Vane', 640, 372, stamp, '', 2],
      ['Blade', 1536, 256, text, '', 1],
      ['Halo', 3072, 152, text, '', 1],
      ['Crown', 512, 512, num, '', 1],
      ['Side', 960, 138, stamp, '', 1],
      ['Pods', 512, 214, short[t], '', 1],
      ['Fin', 512, 256, short[t], '', 1],
      ['Fore', 512, 200, short[t], '', 1],
      ['Keel', 512, 256, stamp, '', 1],
      ['Flap', 768, 128, text, '', 1],
    ]) {
      surface(n, w, h * z, (c) => {
        for (let i = 0; i < z; i++) {
          c.save()
          c.translate(0, h * i)
          c.fillStyle = ['Halo', 'Blade', 'Side'].includes(n) ? dark : swatch[t]
          c.fillRect(0, 0, w, h)
          c.fillStyle = accent
          // A horizontal line doubles back on the curved headrest and
          // the downwash ramp. Carry the paint along the sill instead.
          if (n !== 'Side' && n !== 'Pontoon')
            c.fillRect(0, h * 0.048, w, h * 0.036)
          if (['Pontoon', 'Cowl', 'Nose'].includes(n)) {
            c.fillStyle = dark
            c.beginPath()
            c.moveTo(0, h * 0.75)
            c.lineTo(w, h * 0.62)
            c.lineTo(w, h)
            c.lineTo(0, h)
            c.fill()
            c.strokeStyle = accent
            c.lineWidth = 9
            c.stroke()
          }
          if (t === 4) riviera(c, n, w, h)
          if (i && n !== 'Vane') {
            c.translate(w, 0)
            c.scale(-1, 1)
          }
          if (branding(c, n, w, h, !!i)) {
            c.restore()
            continue
          }
          let y = n === 'Vane' ? (i ? 0.275 : 0.59) : b ? 0.37 : 0.5
          label(
            c,
            a,
            w / 2,
            h * y,
            n === 'Vane' ? (i ? 38 : 57) : n === 'Blade' ? h * 0.53 : h * 0.56,
            'white',
            'barlow',
            n === 'Vane' ? 260 : n === 'Halo' ? 426 : w * 0.635,
          )
          if (n === 'Halo')
            for (let s of [-1, 1])
              label(c, stamp, w / 2 + s * 570, 72, 69, accent)
          c.restore()
        }
      })
    }
  }
  return { badges, kit }
}

// Riviera's sunset ribbons are drawn in local panel coordinates. The nose
// follows the cone's measured width at each longitudinal station.
function riviera(c, n, w, h) {
  const navy = '#0a225a',
    gold = '#ffdc25',
    orange = '#ff7819',
    vermilion = '#fb3135'
  c.save()
  c.scale(w, h)
  const band = (ink, y, end = y, depth = 0.025, curve = 0) => {
    c.beginPath()
    c.moveTo(0, y)
    c.bezierCurveTo(0.37, y - curve, 0.65, end + curve, 1, end)
    c.lineTo(1, end + depth)
    c.bezierCurveTo(
      0.65,
      end + depth + curve,
      0.37,
      y + depth - curve,
      0,
      y + depth,
    )
    c.closePath()
    c.fillStyle = ink
    c.fill()
  }
  if (n === 'Nose') {
    const gradient = c.createLinearGradient(0, 0, 1, 0)
    for (const [u, color] of [
      [0, navy],
      [0.37, '#113ab0'],
      [0.5, '#1652ce'],
      [0.63, '#113ab0'],
      [1, navy],
    ])
      gradient.addColorStop(u, color)
    c.fillStyle = gradient
    c.fillRect(0, 0, 1, 1)
    const outline = [
      [0.0, 0.015],
      [0.067, 0.128],
      [0.157, 0.137],
      [0.28, 0.158],
      [0.41, 0.188],
      [0.52, 0.21],
      [0.675, 0.272],
      [0.82, 0.337],
      [0.9, 0.372],
      [1, 0.4],
    ]
    const edge = (color, inset, delta) => {
      c.beginPath()
      const stroke = (side, flip) => {
        for (const [j, [y, x]] of (flip
          ? [...outline].reverse()
          : outline
        ).entries()) {
          const f = Math.max(0, Math.min(1, y * 14))
          const u = 0.5 + side * (x + inset * f)
          const v = y + delta * (1 - f)
          if (!flip && !j) c.moveTo(u, v)
          else c.lineTo(u, v)
        }
      }
      stroke(-1, false)
      stroke(1, true)
      c.strokeStyle = color
      c.save()
      c.scale(1 / w, 1 / h)
      c.lineJoin = 'round'
      c.lineWidth = color === gold ? 10 : 6
      c.stroke()
      c.restore()
    }
    edge(gold, 0, 0.032)
    edge(orange, 0.012, 0.025)
    edge(vermilion, 0.018, 0.017)
  } else if (n === 'Pontoon') {
    band(navy, 0.12, 0.37, 0.15, 0.16)
    band(gold, 0.125, 0.32, 0.041, 0.09)
    band(orange, 0.19, 0.37, 0.026, 0.12)
    band(vermilion, 0.656, 0.664, 0.023, -0.1)
  } else if (n === 'Cowl') {
    band(navy, 0.96, 0.39, 0.35, -0.14)
    band(gold, 0.934, 0.39, 0.023, -0.14)
    band(orange, 0.967, 0.43, 0.029, -0.14)
    band(vermilion, 0.997, 0.47, 0.034, -0.14)
  } else if (n === 'Fore') {
    band(gold, 0.25, 0.08, 0.045, 0.05)
    band(orange, 0.76, 0.49, 0.034, -0.11)
    band(vermilion, 0.83, 0.53, 0.025, -0.12)
  } else if (n === 'Flap') {
    band(navy, 0.11, 0.11, 0.81)
    band(gold, 0.81, 0.81, 0.068)
    band(orange, 0.16, 0.16, 0.046)
  } else if (n === 'Vane') {
    band(navy, 0.25, 0.043, 0.28, 0.042)
    band(gold, 0.26, 0.05, 0.038, 0.06)
    band(orange, 0.39, 0.071, 0.022, 0.13)
  } else if (n === 'Fin') {
    band(gold, 0.03, 0.03, 0.14)
  }
  c.restore()
}
