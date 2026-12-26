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
          if (i && n !== 'Vane') {
            c.translate(w, 0)
            c.scale(-1, 1)
          }
          let y = n === 'Vane' ? (i ? 0.275 : 0.59) : b ? 0.37 : 0.5
          label(
            c,
            a,
            w / 2,
            h * y,
            n === 'Vane' ? (i ? 38 : 57) : n === 'Nose' ? 184 : h * 0.65,
            'white',
            'barlow',
            n === 'Vane'
              ? 260
              : n === 'Halo'
                ? 426
                : n === 'Nose'
                  ? 165
                  : w * 0.69,
          )
          if (b)
            label(
              c,
              b,
              w / 2,
              h * 0.787,
              n === 'Nose' ? 85 : h * 0.128,
              accent,
              'barlow',
              w * 0.6,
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
