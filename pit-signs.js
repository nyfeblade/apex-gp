import * as T from 'three'
import { V, road, at, mesh, paint, label } from './base.js'
import { ease } from './pit.js'
export function pitSigns(scene) {
  const post = new T.MeshStandardMaterial({ color: 0x697683, metalness: 0.44 })
  const blue = '#0064b4'
  const board = (s, x, h, title, w, angle = 0) => {
    const t = road(s, x),
      o = new T.Group()
    o.position.copy(t.p)
    o.rotation.y = t.yaw + angle
    scene.add(o)
    const tall = w * 0.33
    const map = paint(1024, 336, (c) => {
      c.fillStyle = blue
      c.fillRect(0, 0, 1024, 336)
      c.strokeStyle = 'white'
      c.lineWidth = 13
      c.strokeRect(14, 14, 996, 308)
      label(c, title, 400, 159, 212, '#fff', 'cond', 680)
      c.beginPath()
      c.moveTo(795, 238)
      c.lineTo(927, 98)
      c.moveTo(796, 98)
      c.lineTo(927, 98)
      c.lineTo(927, 233)
      c.lineWidth = 38
      c.stroke()
    })
    mesh(o, new T.BoxGeometry(w, 0.082, 0.11), post, V(0, h - tall / 2, 0))
    mesh(
      o,
      new T.BoxGeometry(0.09, h + 4, 0.09),
      post,
      V(0.34 * w, h / 2 - 2, 0),
    )
    mesh(
      o,
      new T.PlaneGeometry(w, tall),
      new T.MeshBasicMaterial({ map }),
      V(0, h, 0.07),
    )
  }
  board(-377, 15.03, 2.72, 'PIT 150', 4.3, -0.25)
  board(-281, 15.03, 2.72, 'PIT 50', 4.25, -0.25)
  board(-224, 15.4, 2.97, 'PIT IN', 5.76, -0.18)
  board(-134, 18.27, 2.44, 'PIT IN', 3.18)
  const path = (s) =>
    4.15 + 9.24 * ease(s, -244, -143) - 9.96 * ease(s, 148, 211)
  const points = [],
    cols = []
  function line(a, b, x, w, c) {
    const col = new T.Color(c)
    for (let i = a; i < b; i++) {
      const v = (j, k) => at(j, path(j) + x + k, 0.019)
      const q = [v(i, 0), v(i, w), v(i + 1, 0), v(i + 1, w)]
      for (const k of [0, 1, 2, 2, 1, 3]) {
        points.push(...q[k].toArray())
        cols.push(...col.toArray())
      }
    }
  }
  for (let k of [-1, 1]) {
    line(k < 0 ? -189 : -226, -131, k * 2.04, 0.43 * k, blue)
    line(k < 0 ? -189 : -226, -131, k * 2.02, k * 0.12, 0xffffff)
    line(146, k < 0 ? 167 : 193, k * 2, 0.22 * k, blue)
  }
  line(-144, -143, -2.1, 4.2, 0xfafafa)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(cols, 3))
  mesh(
    scene,
    geometry,
    new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }),
  )
  const tile = new T.MeshBasicMaterial({
    map: paint(512, 768, (c) => {
      c.fillStyle = blue
      c.fillRect(0, 0, 512, 768)
      c.fillStyle = 'white'
      c.beginPath()
      for (const [x, y] of [
        [65, 268],
        [256, 48],
        [447, 268],
        [333, 268],
        [333, 422],
        [179, 422],
        [179, 268],
      ])
        c.lineTo(x, y)
      c.fill()
      label(c, 'PIT', 256, 557, 268, 'white', 'cond', 430)
    }),
  })
  for (const s of [-211, -190, -165, -124]) {
    const t = road(s, path(s), 0.031)
    const p = mesh(scene, new T.PlaneGeometry(2.68, 7.3), tile, t.p)
    p.rotation.set(
      -Math.PI / 2,
      t.yaw - Math.atan((path(s + 3) - path(s - 3)) / 6),
      0,
      'YXZ',
    )
  }
  const face = new T.MeshBasicMaterial({
    transparent: true,
    map: paint(256, 256, (c) => {
      c.fillStyle = 'white'
      c.beginPath()
      c.arc(128, 128, 126, 0, Math.PI * 2)
      c.fill()
      c.strokeStyle = '#db161c'
      c.lineWidth = 23
      c.beginPath()
      c.arc(128, 128, 111, 0, Math.PI * 2)
      c.stroke()
      label(c, '80', 128, 120, 141, '#070707', 'cond')
    }),
  })
  for (let x of [9.54, 17.65]) {
    const s = x < 10 ? -130 : -143
    const t = road(s, x, 1.51)
    mesh(scene, new T.PlaneGeometry(1.09, 1.09), face, t.p).rotation.y = t.yaw
    mesh(scene, new T.BoxGeometry(0.066, 1.51, 0.066), post, at(s, x, 0.747))
  }
}
