import { label, paint } from './base.js'
import { colors, short } from './livery.js'

export const garageColor = (i) => colors[Math.floor(i / 3) - 1] ?? '#667887'

// Shared 2:1 elevation sheets. Leave a gutter to keep neighbouring tiles
// out of the anisotropic samples at the far end of the straight.
export function sheet(x, y, w, h) {
  return [
    (x + 2) / 1024,
    1 - (y + h - 2) / 2048,
    (x + w - 2) / 1024,
    1 - (y + 2) / 2048,
  ]
}
export function pitExterior() {
  return paint(1024, 2048, (c) => {
    const fill = (ink, x, y, w, h) => {
      c.fillStyle = ink
      c.fillRect(x, y, w, h)
    }
    function shade(x, y, w, h, stops, side = false) {
      const g = c.createLinearGradient(
        x,
        y,
        x + (side ? w : 0),
        y + (side ? 0 : h),
      )
      for (const [t, color] of stops) g.addColorStop(t, color)
      fill(g, x, y, w, h)
    }
    const bank = (x, y, work) => {
      c.save()
      c.translate(x, y)
      work()
      c.restore()
    }
    for (let i = 0; i < 26; i++)
      bank((i % 2) * 512, (i >> 1) * 64, () => {
        const group = Math.floor(i / 3) - 1
        const team = short[group]
        const accent = garageColor(i)
        const title = team
          ? ['ENGINEERING', 'BOX 0' + (1 + group), 'TYRES'][i % 3]
          : i < 3
            ? 'SCRUTINEERING'
            : i === 21
              ? 'TIMING'
              : 'SERVICE'
        shade(0, 0, 512, 64, [
          [0, '#475260'],
          [0.22, '#1a202c'],
          [1, '#0b1017'],
        ])
        fill(accent, 6, 2, 7, 60)
        label(
          c,
          String(i + 1).padStart(2, '0'),
          50,
          31,
          53,
          'white',
          'cond',
          68,
        )
        fill('#84909b', 92, 9, 1, 46)
        label(c, team || 'PIT', 147, 31, 33, '#e3e8ef', 'barlow', 84)
        fill(accent, 197, 9, 4, 45)
        label(c, title, 330, 31, 34, '#f3f9ff', 'cond', 231)
        for (let k = 0; k < 3; k++) fill(accent, 464 + k * 12, 12, 7, 40)
      })

    // Blinds at different drops, reflected roofline and interior light
    // strips. The metal mullions and external sunshades are real geometry.
    for (let i = 0; i < 4; i++)
      bank((i % 2) * 512, 832 + (i >> 1) * 256, () => {
        shade(0, 0, 512, 256, [
          [0, '#101a22'],
          [0.26, i % 2 ? '#627c8a' : '#44576a'],
          [0.46, '#394d5a'],
          [1, '#0f161d'],
        ])
        for (let j = 0; j < 4; j++) {
          const x = j * 128
          fill(
            ['#adcad01f', '#19243740', '#abc0c431', '#03061c23'][
              (i * 3 + j) % 4
            ],
            x,
            0,
            128,
            256,
          )
          const drop = [5, 0, 19, 0, 7, 0, 12, 3, 0, 25, 10, 0, 4, 9, 0, 2][
            4 * i + j
          ]
          for (let k = 0; k < drop; k++) {
            fill('#a7b5be86', x, 9 + 6 * k, 126, 4)
            fill('#22333da0', x, 13 + 6 * k, 126, 2)
          }
          if (!drop || drop < 7) {
            fill('#ffe7aa44', x + 8, 57 + i * 6, 110, 12)
            fill(i === 1 ? '#fff6d9' : '#b8d8e6', x + 10, 61 + i * 6, 106, 4)
            fill('#fbedc681', x + 30, 79 + i * 6, 74, 2)
          }
          fill('#0c101a87', x + 1, 0, 7, 256)
        }
        for (let k = 0; k < 8; k++) fill('#10202c6f', k * 64, 145, 4, 111)
        for (let k = 0; k < 12; k++) fill('#87a8ba26', 0, 153 + k * 8, 512, 2)
        fill('#0a121c9a', 0, 136, 512, 10)
        fill('#c8dde080', 0, 134, 512, 2)
        shade(0, 0, 512, 256, [
          [0, '#040d1be6'],
          [0.2, '#040d1b00'],
          [0.56, '#0a122200'],
          [1, '#0a1222da'],
        ])
      })

    bank(0, 1344, () => {
      // Roller door with inset sight panels and a compressed rubber seal.
      shade(0, 0, 512, 256, [
        [0, '#202935'],
        [0.18, '#66747d'],
        [0.72, '#899297'],
        [1, '#33393f'],
      ])
      for (let i = 0; i < 16; i++) {
        fill('#121721b5', 0, 16 * i, 512, 2)
        fill('#e6f3ff70', 0, 16 * i + 2, 512, 1)
      }
      for (let i = 0; i < 6; i++) {
        fill('#171c27', 26 + i * 78, 87, 70, 34)
        fill('#344459', 29 + i * 78, 90, 64, 28)
        fill('#8c9eaa', 29 + i * 78, 90, 64, 6)
      }
      fill('#171c21', 0, 246, 512, 10)
      shade(
        0,
        0,
        512,
        256,
        [
          [0, '#08122299'],
          [0.14, '#08122200'],
          [0.86, '#08122200'],
          [1, '#08122299'],
        ],
        true,
      )
    })
    bank(512, 1344, () => {
      fill('#090f14', 0, 0, 256, 256)
      for (let j = 0; j < 6; j++) {
        let y = 8 + j * 37
        shade(7, y, 242, 34, [
          [0, '#12141b'],
          [0.3, '#515c68'],
          [1, '#2e3640'],
        ])
        fill('#b7c4ce', 14, y + 3, 228, 4)
        fill('#e8e9de', 21, y + 14, 36, 10)
        fill('#929ca4', 24, y + 17, 25, 3)
        fill('#0f1116', 225, y + 14, 9, 10)
      }
      fill('#26303b', 7, 232, 242, 12)
    })
    bank(768, 1344, () => {
      fill('#151a21', 0, 0, 256, 256)
      for (let j = 0; j < 30; j++) {
        fill('#38414d', 8, 7 + j * 8, 240, 4)
        fill('#737f89', 8, 7 + j * 8, 240, 1)
      }
      for (let x = 0; x < 256; x += 62) fill('#1f2229', x, 0, 5, 256)
    })
    bank(0, 1600, () => {
      // Resin floor. Bake the light pools and edge occlusion here, so
      // every work bay reads as illuminated even at low shadow quality.
      shade(0, 0, 512, 256, [
        [0, '#262d39'],
        [0.14, '#727c85'],
        [0.58, '#a5b4bf'],
        [1, '#4f5a66'],
      ])
      for (let y of [69, 168])
        for (let x of [141, 371]) {
          const g = c.createRadialGradient(x, y, 0, x, y, 84)
          g.addColorStop(0, '#edfaff90')
          g.addColorStop(1, '#edfaff00')
          fill(g, x - 84, y - 69, 168, 138)
        }
      for (let x of [108, 399]) fill('#e4e6e8', x, 22, 5, 221)
      for (let y = 24; y < 252; y += 42) fill('#14243258', 0, y, 512, 1)
      for (let x = 0; x < 512; x += 64) fill('#14243258', x, 0, 1, 256)
      shade(
        0,
        0,
        512,
        256,
        [
          [0, '#060a10fc'],
          [0.16, '#060a10a6'],
          [0.27, '#060a1000'],
          [0.73, '#060a1000'],
          [0.84, '#060a10a6'],
          [1, '#060a10fc'],
        ],
        true,
      )
    })
    bank(512, 1600, () => {
      fill('#0e141e', 0, 0, 512, 256)
      for (let j = 0; j < 2; j++) {
        const x = 7 + j * 252
        shade(x, 8, 246, 240, [
          [0, '#4d5862'],
          [0.13, '#333d4a'],
          [1, '#191f26'],
        ])
        for (let k = 0; k < 2; k++)
          for (let h of [34, 186]) {
            fill('#98a5af', x + 7 + k * 215, h, 22, 19)
            fill('#363b46', x + 11 + k * 215, h + 3, 14, 13)
          }
        fill('#0b1019', x + 87, 97, 72, 50)
        fill('#aab0b8', x + 91, 102, 64, 8)
        fill('#e4e4e0', x + 144, 185, 50, 37)
        for (let l = 0; l < 9; l++)
          fill('#1c1c21', x + 148 + 5 * l, 188, 2 + (l % 2), 20)
      }
    })
    shade(0, 1856, 1024, 192, [
      [0, '#202936'],
      [0.11, '#6d7d86'],
      [0.14, '#364550'],
      [0.31, '#46525c'],
      [0.86, '#253340'],
      [1, '#18202b'],
    ])
    for (let i = 0; i < 14; i++) {
      fill('#080c1852', 0, 1857 + i * 14, 1024, 4)
      fill('#c3cfd345', 0, 1861 + i * 14, 1024, 2)
    }
    for (let i = 0; i < 4; i++) {
      fill('#111a23', 256 * i + 1, 1856, 5, 192)
      fill('#626e75', 256 * i + 6, 1856, 2, 192)
    }
  })
}
