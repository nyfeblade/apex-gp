import * as T from 'three'
import { V, mesh, paint } from './base.js'

// A chassis footprint and four independently placed wheel footprints
// share one transparent draw. Preserve the surviving half of the wing.
export function shadows() {
  return Array.from({ length: 8 }, (_, lost) => {
    const map = paint(256, 640, (c) => {
      function shade(x, y, u, v, a) {
        c.save()
        c.translate(x, y)
        c.scale(u, v)
        const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
        g.addColorStop(0, 'rgba(0,0,0,' + a + ')')
        g.addColorStop(0.43, 'rgba(0,0,0,' + a * 0.81 + ')')
        g.addColorStop(1, 'rgba(0,0,0,0)')
        c.fillStyle = g
        c.fillRect(-1, -1, 2, 2)
        c.restore()
      }
      shade(128, 267, 95, 205, 0.87)
      shade(128, 263, 76, 216, 0.97)
      shade(128, 273, 99, 136, 0.88)
      if (!(lost & 4)) {
        shade(128, 429, 61, 33, 0.53)
        shade(128, 437, 64, 19, 0.46)
      }
      // Diffuse sky occlusion under both wishbone triangles, the floor
      // lip and the low wing endplates. Keep the original single draw.
      function link(x, y, dx, dy) {
        c.save()
        c.translate(x + dx / 2, y + dy / 2)
        c.rotate(Math.atan2(dy, dx))
        shade(0, 0, 12 + Math.hypot(dx, dy) / 2, 14, 0.39)
        c.restore()
      }
      for (const s of [-1, 1]) {
        for (const [axle, width] of [
          [129, 60],
          [389, 58],
        ]) {
          for (const reach of [-28, 35])
            link(128 + s * width, axle, -s * (width - 16), reach)
        }
        shade(128 + s * 54, 273, 26, 103, 0.42)
      }
      for (const s of [-1, 1])
        if (!(lost & (s < 0 ? 1 : 2))) {
          shade(128 + s * 33, 68, 61, 29, 0.86)
          shade(128 + s * 36, 65, 50, 21, 0.91)
          shade(128 + s * 71, 72, 9, 30, 0.66)
          shade(128 + s * 37, 56, 48, 9, 0.41)
        }
      shade(128, 576, 59, 59, 0.78)
      shade(128, 576, 37, 33, 0.87)
      shade(128, 576, 23, 18, 0.99)
      for (const x of [-14, 0, 14]) shade(128 + x, 576, 15, 22, 0.97)
    })
    return new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      vertexColors: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  })
}

export function footprint(root, patches) {
  const g = new T.BufferGeometry()
  const points = new T.BufferAttribute(new Float32Array(60), 3).setUsage(
    T.DynamicDrawUsage,
  )
  const alpha = new T.BufferAttribute(new Float32Array(80).fill(1), 4).setUsage(
    T.DynamicDrawUsage,
  )
  const uv = [],
    index = []
  for (let i = 0; i < 20; i += 4) {
    const a = i ? 0.25 : 0,
      b = 1 - a,
      u = i ? 0.2 : 1,
      v = i ? 0 : 0.2
    uv.push(a, u, b, u, a, v, b, v)
    index.push(i, i + 2, i + 1, i + 2, i + 3, i + 1)
  }
  for (let i = 0; i < 4; i++)
    points.setXYZ(i, i & 1 ? 1.7 : -1.7, 0.004, i & 2 ? 3.475 : -3.475)
  g.setIndex(index)
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('position', points)
  g.setAttribute('color', alpha)
  g.boundingSphere = new T.Sphere(V(), 4.3)
  const blob = mesh(root, g, patches[0])
  blob.name = 'Ground occlusion'
  const center = V()
  return {
    begin(bits, height) {
      blob.material = patches[bits]
      for (let i = 0; i < 4; i++) points.setY(i, 0.005 - height)
      points.needsUpdate = alpha.needsUpdate = true
    },
    wheel(id, axis, car, yaw, camber, loss, plane, rise) {
      const s = Math.sin(yaw),
        c = Math.cos(yaw)
      const front = id[0] === 'F'
      const j = 4 + (front ? 0 : 8) + (id[1] === 'L' ? 0 : 4)
      const side = front ? 0.145 : 0.184
      const support =
        0.345 * Math.sin(camber) -
        side * Math.tanh(camber * 8) * Math.cos(camber)
      center
        .copy(axis.position)
        .applyQuaternion(car.quaternion)
        .add(car.position)
      const dx = side + 0.325 + 0.064 * loss,
        dz = 0.54 + 0.116 * loss
      for (let i = 0; i < 4; i++) {
        const x = (i & 1 ? dx : -dx) + support * 0.82,
          z = i & 2 ? dz : -dz
        points.setXYZ(
          i + j,
          center.x + c * x + s * z,
          plane + 0.004,
          center.z - s * x + c * z,
        )
        alpha.setW(i + j, 1 - T.MathUtils.smoothstep(rise, 0, 0.19) * 0.8)
      }
    },
  }
}
