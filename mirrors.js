// Mirror frames are in car space, in metres. Keep the moulded shells,
// load-bearing stays and optical surfaces on the same mounting datum.
import * as T from 'three'
import { V, mesh } from './base.js'

const centre = V(0.569, 0.71, -0.575)
const yaw = 0.196
const swing = yaw - T.MathUtils.degToRad(8)
const fore = V(0, 1, 0)
const ease = T.MathUtils.smoothstep

// The post starts under the top skin of the sidepod. The diagonal stay
// comes from the survival cell. Keep both feet fixed and sweep only
// their upper ends forward to meet the new mirror location.
export function fitMirrorParts(g, key) {
  if (
    ![
      'Body_Pods',
      'Body_Scarlet',
      'Body_Carbon',
      'Body_Aero',
      'Body_Alloy',
    ].includes(key)
  )
    return
  const { position: p, normal: n } = g.attributes,
    point = V(),
    norm = V()
  for (let i = 0; i < p.count; i++) {
    point.fromBufferAttribute(p, i)
    const s = Math.sign(point.x)
    let x = Math.abs(point.x),
      y = point.y,
      z = point.z
    if (
      x < 0.258 ||
      x > 0.736 ||
      z < -0.604 ||
      z > -0.344 ||
      y < 0.533 ||
      y > 0.76
    )
      continue
    let amount = 1
    if (key === 'Body_Scarlet') {
      if (x < 0.597 || x > 0.638 || z < -0.446 || z > -0.39) continue
      amount = ease(y, 0.557, 0.681)
    } else if (key === 'Body_Aero' && x < 0.66) {
      if (x > 0.55 || y < 0.556 || z > -0.443) continue
      amount = ease(x, 0.272, 0.529)
    } else if (key === 'Body_Carbon') {
      if (x < 0.464 || y < 0.66 || y > 0.674 || z < -0.51) continue
      // Trim the fences to follow the rounded housing.
      x = 0.598 + (x - 0.602) * 0.87
      y = 0.673 + (y - 0.667) * 0.55
      z = -0.435 + (z + 0.42) * 0.75
    } else if (key === 'Body_Aero') {
      if (x < 0.699 || y < 0.661 || z < -0.51) continue
      x = 0.699 + (x - 0.718) * 0.71
      y = 0.6735 + (y - 0.6635) * (0.46 + 0.25 * ease(z, -0.495, -0.381))
      z = -0.434 + (z + 0.437) * 0.76
    } else if (
      key === 'Body_Alloy' &&
      (y < 0.682 || y > 0.738 || x < 0.505 || x > 0.688)
    )
      continue
    if (!amount) continue
    point
      .set(x - 0.598, 0, z + 0.443)
      .applyAxisAngle(fore, -swing)
      .add(centre)
    p.setXYZ(
      i,
      s * T.MathUtils.lerp(x, point.x, amount),
      y,
      T.MathUtils.lerp(z, point.z, amount),
    )
    norm.fromBufferAttribute(n, i).applyAxisAngle(fore, -s * swing * amount)
    n.setXYZ(i, norm.x, norm.y, norm.z)
  }
}

// A shallow, rounded convex blank. Trace the outgoing direction for
// every vertex and project it into the corresponding offscreen camera.
// This reverses the image and gives the outer edges a wider field.
const radius = 0.481,
  halfW = 0.0865,
  halfH = 0.024,
  corner = 0.0047
const glassZ = 0.0518,
  off = 0.00415
function pointOnGlass(x, y) {
  const sag = (halfW * halfW + halfH * halfH - x * x - y * y) / (2 * radius)
  return V(x, y, glassZ + sag)
}
function place(s, o) {
  o.position.set(centre.x * s, centre.y, centre.z)
  o.rotation.y = -s * yaw
  return o
}

export function mirrorFittings(kit, s) {
  const grey = 0x34373d
  function fitted(g, col) {
    kit.add(g.rotateY(-s * yaw), col, centre.x * s, centre.y, centre.z)
  }
  const rows = []
  for (const [pad, z, tint] of [
    [0.004, -0.0055, 0x13151c],
    [0.003, -0.0019, grey],
    [0.0023, 0.0006, 0x1b1e25],
    [0.0015, 0.001, 0x51565a],
    [-0.00012, 0.00032, 0x14161b],
    [-0.00012, -0.0012, 0x090c10],
  ]) {
    const pts = []
    for (let j = 0; j < 4; j++) {
      const sx = j === 0 || j === 3 ? 1 : -1,
        sy = j < 2 ? 1 : -1
      for (let k = 0; k <= 6; k++) {
        const a = ((j + k / 6) * Math.PI) / 2
        const x = sx * (halfW - corner) + Math.cos(a) * (corner + pad)
        const y = sy * (halfH - corner) + Math.sin(a) * (corner + pad)
        const h = rows.length ? pointOnGlass(x, y).z : glassZ
        if (k === 0 && j % 2) {
          for (let l = 1; l < 24; l++) {
            const xx = sy * (halfW - corner) * (1 - l / 12)
            pts.push(
              V(
                xx + s * off,
                y,
                (rows.length ? pointOnGlass(xx, y).z : glassZ) + z,
              ),
            )
          }
        }
        pts.push(V(x + s * off, y, h + z))
      }
    }
    if (rows.length) {
      const pos = [],
        ix = []
      for (let i = 0; i < pts.length; i++) {
        pos.push(...rows.at(-1)[i], ...pts[i])
        const a = i * 2,
          b = (a + 2) % (2 * pts.length)
        ix.push(a, b, a + 1, a + 1, b, b + 1)
      }
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
      g.setAttribute(
        'uv',
        new T.BufferAttribute(new Float32Array((pos.length * 2) / 3), 2),
      )
      g.setIndex(ix)
      g.computeVertexNormals()
      fitted(g, tint)
    }
    rows.push(pts)
  }
  // Recessed fasteners belong to the casing rather than the field of view.
  for (const sign of [-1, 1]) {
    const x = off + sign * 0.0898
    fitted(
      new T.CylinderGeometry(0.0039, 0.0039, 0.008, 16)
        .rotateX(Math.PI / 2)
        .translate(s * x, 0, 0.0496),
      0x24262c,
    )
    for (const [r, d, tint] of [
      [0.002, 0.0539, 0x212326],
      [0.00155, 0.0543, 0x8a929b],
      [0.0008, 0.05465, 0x141520],
    ])
      fitted(
        new T.CylinderGeometry(r, r, 0.0009, 8)
          .rotateX(Math.PI / 2)
          .translate(s * x, 0, d),
        tint,
      )
  }
  fitted(
    new T.CylinderGeometry(0.014, 0.012, 0.009, 16).translate(
      s * 0.013,
      -0.038,
      0.008,
    ),
    grey,
  )
  // Fair the post into its flush mounting collar on top of the inlet.
  for (const [r, h, shade] of [
    [0.019, 0.5908, 0x14141a],
    [0.016, 0.5925, 0x383b45],
  ])
    kit.add(
      new T.CylinderGeometry(r - 0.002, r, 0.006, 20)
        .scale(1, 1, 1.47)
        .rotateX(-0.138),
      shade,
      s * 0.613,
      h,
      -0.438,
    )
}

export function wingMirror(car, s) {
  const cols = 36,
    rows = 18
  const g = new T.PlaneGeometry(1, 1, cols, rows)
  const { position: p, uv } = g.attributes
  const eye = V(
    -centre.x * s,
    0.785 - centre.y,
    -0.018 - centre.z,
  ).applyAxisAngle(fore, s * yaw)
  const view = new T.PerspectiveCamera(20, 3.28, 0.075, 2300)
  view.name = 'Reflection'
  const origin = pointOnGlass(0, 0)
  origin.x = off * s
  view.position.copy(origin)
  const axis = origin.clone().sub(eye).normalize()
  axis.reflect(V(0, 0.027, 1).normalize())
  view.lookAt(origin.clone().add(axis))
  view.updateMatrixWorld()
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) * Math.PI
    const y = Math.sin(t) * halfH
    const inset = Math.max(0, Math.abs(y) - halfH + corner)
    const x =
      2 *
      p.getX(i) *
      (halfW - corner + Math.sqrt(Math.max(0, corner * corner - inset * inset)))
    const q = pointOnGlass(x, y)
    q.x = x + off * s
    p.setXYZ(i, q.x, q.y, q.z)
    const ray = q
      .sub(eye)
      .normalize()
      .reflect(V(x / radius, 0.027 + y / radius, 1).normalize())
    const pt = ray.add(origin).project(view)
    uv.setXY(i, 0.5 + 0.5 * pt.x, 0.5 + 0.5 * pt.y)
  }
  g.computeVertexNormals()
  const glass = place(
    s,
    mesh(car, g, new T.MeshBasicMaterial({ color: 0xe1ebfc })),
  )
  glass.visible = false
  glass.name = s < 0 ? 'Left mirror' : 'Right mirror'
  glass.add(view)
  return glass
}
