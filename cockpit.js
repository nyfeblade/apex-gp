import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { V, mesh, paint, label, clamp, mix, TAU } from './base.js'
import { revs } from './engine.js'
import { driversArms, lining } from './drivers-arms.js'

// All dimensions up to the mounting plate are in millimetres.
export function instruments(car, woven, badges, getTeam) {
  const mount = new T.Group(),
    pivot = new T.Group()
  mount.position.set(0, 0.619, -0.397)
  mount.rotation.x = -0.275
  mount.scale.setScalar(0.001)
  car.add(mount)
  mount.add(pivot)
  const hard = [],
    carbon = []
  function part(geo, x, y, z, col = null) {
    const g = geo.index ? geo.toNonIndexed() : geo
    g.translate(x, y, z)
    if (col === null) {
      carbon.push(g)
      return
    }
    const color = new T.Color(col),
      data = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < data.length; i += 3) color.toArray(data, i)
    g.setAttribute('color', new T.BufferAttribute(data, 3))
    hard.push(g)
  }
  const box = (x, y, z, w, h, d, r, col) =>
    part(new RoundedBoxGeometry(w, h, d, 3, r), x, y, z, col)
  const cap = (x, y, z, r1, r2, d, col, n = 22) =>
    part(
      new T.CylinderGeometry(r1, r2, d, n).rotateX(Math.PI / 2),
      x,
      y,
      z,
      col,
    )
  const ink = 0x10111a,
    trim = 0x373b44
  box(0, 0, 0, 223, 151, 38, 12)
  box(0, 17, 19, 146, 92, 10, 5, ink)
  box(0, 17, 24, 139, 85, 3, 1.5, trim)
  box(0, 17, 25, 137, 83, 3, 1, 0x09090f)
  const legends = []
  for (let s of [-1, 1]) {
    for (let y of [-55, 55]) box(s * 119, y, 0, 70, 35, 35, 10)
    box(s * 142, 0, 3, 33, 154, 42, 15, 0x1b1b23)
    box(s * 142, 0, 5, 35, 122, 42, 16, 0x1b1b23)
    for (let j = 0; j < 4; j++) {
      const x = s * [90, 91, 92, 91][j],
        y = 53 - 33 * j
      const color = (
        s < 0
          ? [0xcd1a2f, 0x0581c8, 0xffa900, 0x28c779]
          : [0x18bf76, 0xe72636, 0x0f8edd, 0xf7b223]
      )[j]
      cap(x, y, 20, 12, 13, 5, 0x05070a)
      cap(x, y, 23, 10, 11, 4, color)
      cap(x, y, 25, 7.5, 8, 4, ink)
      legends.push([
        x,
        y,
        27.1,
        (s < 0 ? ['N', 'P', '−', 'R'] : ['+', 'OT', 'D', 'B'])[j],
        12,
      ])
    }
    for (let x of [63, 103])
      for (let y of [-65, 65]) {
        cap(s * x, y, 19, 2.1, 3, 2, 0x9196a3)
        cap(s * x, y, 20, 1.4, 1.4, 1, ink, 6)
      }
  }
  for (let i = -1; i <= 1; i++) {
    const x = i * 49,
      y = -45
    cap(x, y, 20, 20, 21, 4, ink, 36)
    cap(x, y, 23, 18, 19, 3, [0x1ba5d8, 0xffd52e, 0xef3741][i + 1], 36)
    cap(x, y, 25, 16.8, 16.8, 3, 0x111317, 36)
    for (let j = 0; j < 12; j++) {
      const a = (j * TAU) / 12
      cap(
        x + 14.7 * Math.cos(a),
        y + 14.7 * Math.sin(a),
        27,
        0.9,
        0.9,
        1,
        0xf1f1f1,
        6,
      )
    }
    cap(x, y, 30, 11, 12, 10, trim, 28)
    // Knurled grip on the rotary switches and white detent witness marks.
    for (let tooth = 0; tooth < 20; tooth++) {
      const a = (tooth * TAU) / 20
      part(
        new T.BoxGeometry(1.4, 2.4, 7).rotateZ(a),
        x + 11.6 * Math.cos(a),
        y + 11.6 * Math.sin(a),
        31,
        0x11141b,
      )
    }
    cap(x, y, 35, 9, 10.7, 1.5, 0x3b3e42, 28)
    part(
      new RoundedBoxGeometry(7, 24, 8, 2, 2).rotateZ(-i * 0.84),
      x,
      y,
      36,
      ink,
    )
    part(
      new T.BoxGeometry(2, 8, 1).rotateZ(-i * 0.84),
      x + 6 * Math.sin(i * 0.84),
      y + 6 * Math.cos(i * 0.84),
      40,
      0xfffce1,
    )
    legends.push([x, -69, 20, ['DIFF', 'STRAT', 'ERS'][i + 1], 6])
  }
  // Recessed status lights and their stamped metal ferrules.
  for (const sign of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      const x = sign * (76 + j * 8),
        y = -63
      cap(x, y, 19.8, 3.3, 3.7, 2.2, 0x393c43, 12)
      cap(x, y, 21, 2.1, 2.6, 1.6, [0x305143, 0x694822, 0x542020][j], 12)
    }
    for (let j = 0; j < 4; j++) {
      const x = sign * [90, 91, 92, 91][j],
        y = 53 - j * 33
      for (const side of [-1, 1])
        cap(x + side * 9, y + side * 9, 20, 1.3, 1.6, 2, 0x797e84, 8)
    }
    // Lever shanks are behind the handles. The working shift tabs remain
    // on the moving fingertip rig, which supplies the paddle travel.
    box(sign * 86, 24, -23, 47, 12, 9, 3, 0x252832)
    cap(sign * 84, 25, -29, 4, 4, 6, 0x787b87)
    box(sign * 108, -35, -25, 33, 14, 5, 2, 0x1b1d21)
  }
  const model = mesh(
    pivot,
    mergeGeometries(hard),
    new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.49,
      metalness: 0.21,
    }),
  )
  model.receiveShadow = true
  mesh(
    pivot,
    mergeGeometries(carbon),
    new T.MeshStandardMaterial({
      map: woven,
      color: 0x1d1e22,
      roughness: 0.32,
      metalness: 0.29,
    }),
  )
  const text = paint(256, 128 * legends.length, (c) => {
    legends.forEach(([, , , str, size], j) =>
      label(
        c,
        str,
        128,
        j * 128 + 64,
        size === 6 ? 117 : 107,
        'white',
        'tall',
        245,
      ),
    )
  })
  const plaques = legends.map(([x, y, z, , size], idx) => {
    const g = new T.PlaneGeometry(size * 2, size).translate(x, y, z),
      uv = g.attributes.uv
    for (let i = 0; i < 4; i++)
      uv.setY(i, 1 - (idx + 1 - uv.getY(i)) / legends.length)
    return g
  })
  mesh(
    pivot,
    mergeGeometries(plaques),
    new T.MeshBasicMaterial({ map: text, alphaTest: 0.24 }),
  )
  lining(car, woven)
  const arms = driversArms(mount, pivot, badges, getTeam)
  const dial = paint(640, 368, (c) => {
    c.fillStyle = '#080a11'
    c.fillRect(0, 0, 640, 368)
  })
  mesh(
    pivot,
    new T.PlaneGeometry(132, 78),
    new T.MeshBasicMaterial({ map: dial }),
    V(0, 17, 27.1),
  )
  // Use a roughness-controlled clear surface on the LCD without washing
  // out the digits when the sun crosses the cockpit.
  const glass = mesh(
    pivot,
    new T.PlaneGeometry(132.1, 78.1),
    new T.MeshStandardMaterial({
      color: 0x17243a,
      metalness: 0.68,
      roughness: 0.22,
      transparent: true,
      opacity: 0.093,
      depthWrite: false,
      envMapIntensity: 0.55,
    }),
    V(0, 17, 27.25),
  )
  glass.renderOrder = 1
  const ctx = dial.image.getContext('2d')
  let lastKey = ''
  function update(p, dt, angle) {
    const steer = clamp(
      Number.isFinite(p?.wheelAngle) ? p.wheelAngle : angle * 7.5,
      -1.94,
      1.94,
    )
    pivot.rotation.z =
      dt && !Number.isFinite(p?.wheelAngle)
        ? mix(pivot.rotation.z, steer, dt * 31)
        : steer
    arms(p, dt)
    if (!p) {
      if (lastKey !== 'park') {
        lastKey = 'park'
        ctx.fillStyle = '#080c13'
        ctx.fillRect(0, 0, 640, 368)
        for (let j = 0; j < 15; j++) {
          ctx.beginPath()
          ctx.arc(26 + j * 42, 24, 11, 0, TAU)
          ctx.fillStyle = '#18202e'
          ctx.fill()
        }
        label(ctx, 'APEX GP', 320, 171, 103, '#bfcad5')
        label(ctx, 'S T A N D B Y', 320, 254, 27, '#84b6cb', 'tall')
        dial.needsUpdate = true
      }
      return
    }
    const speed = Math.round(p.v * 3.6),
      gear = p.retired ? 'N' : p.reverse ? 'R' : p.gear,
      n = Math.round(revs(p, p.s < 0 && p.v < 0.3) * 15)
    const mode = p.retired
      ? 'OFF'
      : p.pit
        ? 'PIT'
        : p.limiter
          ? 'SHIFT'
          : p.manual
            ? 'MAN'
            : 'AUTO'
    const key = [
      speed,
      n,
      gear,
      Math.floor(p.boost),
      mode,
      Math.round(p.temperature),
      Math.round(100 * p.wear),
      p.laps,
      Math.floor(p.throttle * 12),
      Math.floor(p.pressure * 12),
      p.firing,
    ].join(',')
    if (lastKey === key) return
    lastKey = key
    const c = ctx
    c.fillStyle = '#03050a'
    c.fillRect(0, 0, 640, 368)
    for (let j = 0; j < 15; j++) {
      const colour = j < 6 ? '#2fff72' : j < 11 ? '#ff2a0b' : '#8972ff'
      c.shadowBlur = n > j ? 15 : 0
      c.shadowColor = colour
      c.fillStyle = n > j ? colour : '#282c3a'
      c.beginPath()
      c.arc(26 + j * 42, 24, 12, 0, TAU)
      c.fill()
    }
    c.shadowBlur = 0
    c.fillStyle = '#121820'
    c.fillRect(6, 52, 628, 242)
    c.fillStyle = p.limiter ? '#960719' : '#030409'
    c.fillRect(206, 52, 228, 242)
    label(c, gear, 320, 156, 238, 'white', 'tall')
    label(c, mode, 320, 270, 39, p.firing ? '#27ffbf' : '#ffdb55', 'tall')
    label(c, speed, 105, 124, 105, '#fff', 'tall')
    label(c, 'KM/H', 105, 215, 41, '#94b0c7', 'tall')
    label(c, Math.floor(p.boost), 535, 124, 100, '#54ffc7', 'tall')
    label(c, 'ERS', 535, 215, 41, '#94b0c7', 'tall')
    for (let i = 0; i < 12; i++) {
      c.fillStyle = 12 * p.throttle > i ? '#38f096' : '#2a3442'
      c.fillRect(17 + i * 15, 262, 11, 17)
      c.fillStyle = 12 * p.pressure > i ? '#ff2637' : '#2a3442'
      c.fillRect(445 + i * 15, 262, 11, 17)
    }
    label(
      c,
      'TYRE  ' + Math.round(p.temperature) + '°',
      107,
      330,
      44,
      '#cfdeff',
      'tall',
    )
    label(c, 'L' + (p.laps + 1), 320, 330, 44, '#fff', 'tall')
    label(
      c,
      'LIFE  ' + Math.round(100 * (1 - p.wear)) + '%',
      528,
      330,
      44,
      '#cfdeff',
      'tall',
    )
    dial.needsUpdate = true
  }
  return { update }
}
