// A fixed LCD character generator. Only a few kilobytes of indexed quads
// change when RPM, gear or pedals change. The font is uploaded once, shared
// between drivers. Each display keeps its own independent state and lamps.
import * as T from 'three'
import { displayGlass } from './wheel-finish.js'
import { V, clamp, mesh, paint } from './base.js'
import { revs } from './engine.js'

const symbols = '0123456789NR'
const words = [
  'KM/H',
  'ERS %',
  'DEPLOY',
  'LAP',
  'RPM',
  'AUTO',
  'MAN',
  'SHIFT',
  'PIT',
  'OFF',
  'YELLOW',
  'BOX',
  'LIFE',
  'GAS',
  'BRK',
  '°C',
  'S',
  'M',
  'H',
  'P',
  '%',
  'APEX GP',
  'STANDBY',
  'I',
]
const cells = new Map()
const white = new T.Color(0xe8f6ff).multiplyScalar(1.38),
  amber = new T.Color(0xffc537).multiplyScalar(1.29),
  mint = new T.Color(0x32ffbc).multiplyScalar(1.31),
  blue = new T.Color(0x218fff).multiplyScalar(1.3),
  red = new T.Color(0xff4230).multiplyScalar(1.53),
  cold = new T.Color(0xb0c5d0),
  ink = new T.Color(0x0a0d12),
  navy = new T.Color(0x15232d),
  well = new T.Color(0x0c161f),
  steel = new T.Color(0x394955),
  faded = new T.Color(0x7894a4)
let atlas
function fontPlate() {
  return paint(1024, 464, (c, w, h) => {
    function add(text, x, y, width, height, font) {
      c.font = font
      c.textAlign = 'center'
      c.textBaseline = 'alphabetic'
      c.fillStyle = 'white'
      const measure = c.measureText(text)
      const size = measure?.actualBoundingBoxAscent ?? height * 0.75
      c.fillText(text, x + width / 2, y + (height + size) / 2, width - 6)
      cells.set(text, [x / w, 1 - (y + height) / h, (x + width) / w, 1 - y / h])
    }
    for (let i = 0; i < symbols.length; i++)
      add(symbols[i], i * 84, 0, 84, 124, '830 135px inter')
    words.forEach((text, i) =>
      add(
        text,
        (i % 6) * 170,
        128 + Math.floor(i / 6) * 68,
        170,
        68,
        '72px tall',
      ),
    )
    c.fillRect(0, 412, 72, 52)
    add('W', 170, 396, 170, 68, '72px tall')
    cells.set('', [0.021, 0.044, 0.046, 0.076])
  })
}

export function driverDisplay(pivot, lamps) {
  const max = 64
  const dynamic = (size) =>
    new T.BufferAttribute(new Float32Array(max * 4 * size), size).setUsage(
      T.DynamicDrawUsage,
    )
  const position = dynamic(3),
    uv = dynamic(2),
    color = dynamic(3)
  const g = new T.BufferGeometry()
  g.setAttribute('position', position)
  g.setAttribute('uv', uv)
  g.setAttribute('color', color)
  const indices = []
  for (let i = 0; i < max * 4; i += 4)
    indices.push(i, i + 1, i + 2, i + 2, i + 3, i)
  g.setIndex(indices)
  g.boundingSphere = new T.Sphere(V(), 78)
  const material = new T.MeshBasicMaterial({
    map: (atlas ??= fontPlate()),
    vertexColors: true,
    transparent: true,
    depthWrite: false,
  })
  const panel = mesh(pivot, g, material, V(0, 16, 26.6))
  panel.name = 'Telemetry LCD'
  panel.renderOrder = 1
  // The anti-reflective cover is separated from the emitters. Keep the
  // live environment in the glass and the opaque backlight behind it.
  const glass = mesh(
    pivot,
    new T.PlaneGeometry(132.1, 78.1),
    displayGlass(),
    V(0, 16, 26.9),
  )
  glass.renderOrder = 2
  glass.name = 'Display cover'

  let cursor = 0
  // Quads are emitted back to front in one transparent draw, the same
  // order a multiplexed display composites its background and text.
  const quad = (x, y, w, h, tint, text = '') => {
    const [u, v, r, b] = cells.get(text)
    const left = ((x - 320) * 132) / 640,
      right = left + (w * 132) / 640,
      top = ((184 - y) * 78) / 368,
      bottom = top - (h * 78) / 368
    const i = cursor
    position.setXYZ(i, left, bottom, 0)
    position.setXYZ(i + 1, right, bottom, 0)
    position.setXYZ(i + 2, right, top, 0)
    position.setXYZ(i + 3, left, top, 0)
    uv.setXY(i, u, v)
    uv.setXY(i + 1, r, v)
    uv.setXY(i + 2, r, b)
    uv.setXY(i + 3, u, b)
    for (let j = i; j < i + 4; j++) color.setXYZ(j, tint.r, tint.g, tint.b)
    cursor += 4
  }
  const caption = (txt, x, y, w, h, tint = cold) =>
    quad(x - w / 2, y - h / 2, w, h, tint, txt)
  const number = (value, x, y, advance, height, tint = white) => {
    const chars = String(value)
    const x0 = x - ((chars.length - 1) * advance) / 2
    for (let j = 0; j < chars.length; j++) {
      const c = chars[j]
      caption(c, x0 + advance * j, y, advance * 0.988, height, tint)
    }
  }
  function pedal(text, x, value, tint) {
    caption(text, x + 31, 264, 75, 36)
    quad(x + 62, 251, 141, 26, steel)
    if (value) quad(x + 62, 251, (value * 141) / 64, 26, tint)
    for (let i = 1; i < 6; i++) quad(x + 62 + 23.5 * i, 251, 3, 26, ink)
  }
  function present() {
    g.setDrawRange(0, cursor * 1.5)
    position.needsUpdate = uv.needsUpdate = color.needsUpdate = true
  }

  let prev = ''
  return (p) => {
    if (!p) {
      if (prev === 'park') return
      prev = 'park'
      cursor = 0
      lamps(0, false, false, false)
      quad(0, 0, 640, 368, ink)
      caption('APEX GP', 320, 153, 310, 96, white)
      caption('STANDBY', 320, 244, 148, 45)
      present()
      return
    }
    const speed = clamp(Math.round(Math.abs(p.v) * 3.6) || 0, 0, 999)
    const gear = p.retired
      ? 'N'
      : p.reverse
        ? 'R'
        : clamp(Math.round(p.gear) || 1, 1, 8)
    const n = Math.round(revs(p, p.s < 0 && p.v < 0.3) * 15)
    const rpm = p.retired ? 0 : clamp(Math.round(p.rpm) || 0, 0, 99999)
    const temp = clamp(Math.round(p.temperature) || 0, 0, 999)
    const life = clamp(Math.round(100 * (1 - (p.wear || 0))), 0, 100)
    const energy = clamp(Math.round(p.boost) || 0, 0, 100)
    const throttle = clamp(Math.round(p.throttle * 64) || 0, 0, 64)
    const brake = clamp(Math.round(p.pressure * 64) || 0, 0, 64)
    const lap = clamp((Math.floor(p.laps) || 0) + (p.finish ? 0 : 1), 1, 999)
    const rank = clamp(Math.round(p.rank) || 1, 1, 99)
    const compound = clamp(Math.round(p.compound ?? 1), 0, 4)
    const mode = p.retired
      ? 'OFF'
      : p.pit
        ? 'PIT'
        : p.flag
          ? 'YELLOW'
          : p.limiter
            ? 'SHIFT'
            : p.requested
              ? 'BOX'
              : p.manual
                ? 'MAN'
                : 'AUTO'
    const deploy = !!p.firing && !p.retired
    lamps(
      n,
      deploy,
      p.flag || p.pit || p.lock > 0.18,
      p.retired || p.limiter || life <= 10,
      p.requested || p.pit,
      p.retired,
    )
    const key = [
      speed,
      gear,
      rpm,
      energy,
      mode,
      temp,
      life,
      lap,
      rank,
      compound,
      throttle,
      brake,
      deploy,
    ].join()
    if (key === prev) return
    prev = key
    cursor = 0
    const alert = mode === 'SHIFT' || mode === 'OFF'
    const caution = mode === 'YELLOW' || mode === 'PIT' || mode === 'BOX'
    quad(0, 0, 640, 368, ink)
    quad(0, 0, 640, 55, navy)
    quad(0, 55, 640, 3, steel)
    caption('RPM', 47, 27, 96, 40)
    number(rpm, 147, 27, 24, 43)
    caption('LAP', lap < 10 ? 501 : 481, 27, 115, 40)
    number(lap, lap < 10 ? 576 : 570, 27, 27, 43)
    // A high-contrast centre channel keeps gear and flags readable
    // without moving the main digits as the shift light illuminates.
    quad(222, 0, 196, 55, alert ? red : caution ? amber : cold)
    caption(mode, 320, 27, mode === 'YELLOW' ? 177 : 150, 47, ink)
    quad(222, 58, 196, 236, alert ? red : caution ? amber : well)
    number(gear, 320, 173, 165, 246, caution ? ink : white)
    caption('KM/H', 111, 90, 147, 51)
    number(speed, 111, 177, 68, 127)
    caption(deploy ? 'DEPLOY' : 'ERS %', 529, 90, 156, 51, deploy ? mint : cold)
    number(energy, 529, 177, 68, 127, energy <= 10 ? amber : mint)
    pedal('GAS', 8, throttle, mint)
    pedal('BRK', 429, brake, red)
    quad(0, 294, 640, 74, navy)
    quad(0, 294, 640, 3, faded)
    quad(215, 304, 4, 54, steel)
    quad(421, 304, 4, 54, steel)
    const tyre = [red, amber, white, mint, blue][compound]
    quad(10, 307, 47, 48, tyre)
    caption(['S', 'M', 'H', 'I', 'W'][compound] || 'M', 33, 331, 99, 46, ink)
    number(temp, 116, 332, 29, 54, temp > 114 ? amber : white)
    caption('°C', 183, 332, 90, 42)
    caption('P', rank >= 10 ? 278 : 296, 332, 114, 49)
    number(rank, rank >= 10 ? 349 : 344, 331, 36, 56)
    caption('LIFE', 475, 332, 111, 43)
    number(life, 558, 332, 26, 49, life <= 10 ? red : white)
    caption('%', 574 + String(life).length * 13, 332, 85, 44)
    present()
  }
}
