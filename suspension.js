import { tyreLoad, loadedRadius } from './tyre-load.js'
// Positions in the baked link batches are relative to the chassis. The
// separate upright, vane and brake inlet rotate about the steering axis,
// while each wishbone blends from its chassis bracket to the hub carrier.
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { V, clamp } from './base.js'

function ranges(g, visit) {
  const ix = g.index.array
  let start = 0,
    end = -1,
    from = 0
  for (let i = 0; i < ix.length; i += 3) {
    if (i && Math.min(ix[i], ix[i + 1], ix[i + 2]) > end) {
      visit(start, end, from, i)
      start = end + 1
      from = i
    }
    end = Math.max(end, ix[i], ix[i + 1], ix[i + 2])
  }
  visit(start, end, from, ix.length)
}

// OpenWeld's display model bakes the rotor covers and hydraulic lines
// into the chassis. Move the complete primitives into the corresponding
// corner batches before assigning the carrier weights, including at low LOD.
export function bindUprights(parts) {
  const stack = new Map()
  for (const [type, finish] of [
    ['Aero', 'Aero'],
    ['CarbonEdge', 'Carbon'],
    ['Alloy', 'Magnesium'],
    ['Carbon', 'Carbon'],
    ['Titanium', 'Magnesium'],
  ]) {
    const g = parts['Body_' + type]
    const p = g.attributes.position
    const keep = []
    const box = new T.Box3(),
      v = V()
    ranges(g, (first, last, begin, end) => {
      box.makeEmpty()
      for (let i = first; i <= last; i++)
        box.expandByPoint(v.fromBufferAttribute(p, i))
      const front = box.max.z < 0
      const z = front ? -1.721 : 1.804
      const min = Math.min(Math.abs(box.min.x), Math.abs(box.max.x)),
        max = Math.max(Math.abs(box.min.x), Math.abs(box.max.x))
      const attached =
        box.min.y > 0.155 &&
        box.max.y < 0.56 &&
        box.min.z > z - 0.508 &&
        box.max.z < z + 0.508 &&
        min > 0.064 &&
        max > 0.46 &&
        max < 0.68
      const indices = g.index.array.subarray(begin, end)
      if (!attached) {
        for (const k of indices) keep.push(k)
        return
      }
      const link =
        'Link' +
        (front ? 'F' : 'R') +
        (box.max.x < 0 ? 'L' : 'R') +
        '_' +
        finish
      const part = new T.BufferGeometry()
      for (const [name, a] of Object.entries(g.attributes)) {
        part.setAttribute(
          name,
          new T.BufferAttribute(
            a.array.slice(first * a.itemSize, (last + 1) * a.itemSize),
            a.itemSize,
            a.normalized,
          ),
        )
      }
      part.setIndex(Array.from(indices, (j) => j - first))
      if (!stack.has(link)) stack.set(link, [parts[link]])
      stack.get(link).push(part)
    })
    g.setIndex(keep)
    // Sweep the trailing floor edge inboard ahead of the rear sidewall.
    if (type === 'Carbon') {
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          u = Math.abs(x),
          z = p.getZ(i)
        if (Math.abs(z - 1.55) < 0.0002 && p.getY(i) < 0.114) p.setZ(i, 1.426)
        if (z > 1.32 && z < 2.11 && u > 0.48 && p.getY(i) < 0.16) {
          const w = T.MathUtils.smoothstep(z, 1.32, 1.53)
          p.setX(i, x - Math.sign(x) * w * Math.max(0, u - 0.48) * 0.36)
        }
      }
    }
  }
  for (const [key, entries] of stack) parts[key] = mergeGeometries(entries)
  for (const [key, g] of Object.entries(parts))
    if (key.startsWith('Link'))
      prepareLinks(g, key[4] === 'F', key.endsWith('_Aero'))
}

function prepareLinks(g, front, aero) {
  const p = g.attributes.position
  const weights = new Float32Array(p.count)
  // The exporter concatenates each primitive in draw order. Locate the
  // outboard pieces by their extent, independent of tessellation level.
  function fit(start, end) {
    let inner = 1
    for (let i = start; i <= end; i++)
      inner = Math.min(inner, Math.abs(p.getX(i)))
    const rigid = inner > (front ? 0.59 : 0.545)
    for (let i = start; i <= end; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        s = Math.sign(x),
        u = Math.abs(x)
      if (rigid) {
        // Leave room for the sidewall and rolled edge of the inboard rim.
        p.setX(
          i,
          x -
            s *
              (front ? 0.017 : 0.008) *
              (1 - T.MathUtils.smoothstep(y, 0.478, 0.69)),
        )
        // Keep the support below the painted lip of the deflector.
        if (front && aero && y > 0.69) p.setY(i, 0.69 + (y - 0.69) * 0.77)
        weights[i] = 1
      } else {
        // Terminate lower ball joints within the barrel. The original
        // display geometry ran the pushrod through the inner bead.
        const atHub = T.MathUtils.smoothstep(u, 0.39, front ? 0.645 : 0.572)
        const lower = 1 - T.MathUtils.smoothstep(y, 0.207, 0.36)
        const high = clamp(0.219 - y, 0, 0.11)
        // Seat the inboard end of the front pushrod inside the tapered
        // monocoque. The original tip protruded through the upper paint.
        const mount =
          front &&
          !aero &&
          inner < 0.16 &&
          p.getZ(i) > -1.79 &&
          p.getZ(i) < -1.51 &&
          y > 0.32
            ? 0.061 * (1 - T.MathUtils.smoothstep(u, 0.14, 0.46))
            : 0
        p.setY(i, y + (high * 0.64 + lower * 0.02) * atHub - mount)
        weights[i] = T.MathUtils.smoothstep(u, 0.123, front ? 0.661 : 0.588)
      }
    }
  }
  ranges(g, fit)
  g.setAttribute('carrier', new T.BufferAttribute(weights, 1))
}

// Blend the hub's rigid transform at the original OpenWeld carrier weights.
// Fold the pivot and the identity into the matrix once per corner. Keep
// positions and normals on the CPU so contact tests and replays see the
// same mesh as the game, without per-vertex quaternion and attribute calls.
function applyTravel(base, posed, m) {
  const { position, normal, carrier } = base.attributes
  const p = position.array,
    q = posed.attributes.position.array
  const n = normal.array,
    out = posed.attributes.normal.array
  const weight = carrier.array
  const packed = normal.normalized
  const xx = m[0] - 1,
    xy = m[4],
    xz = m[8],
    dx = m[12]
  const yx = m[1],
    yy = m[5] - 1,
    yz = m[9],
    dy = m[13]
  const zx = m[2],
    zy = m[6],
    zz = m[10] - 1,
    dz = m[14]
  for (let i = 0, j = 0; i < weight.length; i++, j += 3) {
    const w = weight[i]
    if (!w) continue
    const a = p[j],
      b = p[j + 1],
      c = p[j + 2]
    q[j] = a + (a * xx + b * xy + c * xz + dx) * w
    q[j + 1] = b + (a * yx + b * yy + c * yz + dy) * w
    q[j + 2] = c + (a * zx + b * zy + c * zz + dz) * w
    // Normalized signed bytes in the original mesh. Bending during a
    // collision recomputes these as floating point normals.
    const x = Math.max(n[j], -127),
      y = Math.max(n[j + 1], -127),
      z = Math.max(n[j + 2], -127)
    const nx = x + (x * xx + y * xy + z * xz) * w
    const ny = y + (x * yx + y * yy + z * yz) * w
    const nz = z + (x * zx + y * zy + z * zz) * w
    out[j] = packed ? Math.round(nx) : nx
    out[j + 1] = packed ? Math.round(ny) : ny
    out[j + 2] = packed ? Math.round(nz) : nz
  }
  posed.attributes.position.needsUpdate = true
  posed.attributes.normal.needsUpdate = true
}

function joint(mesh) {
  let base,
    posed,
    valid = false
  const lastPose = new T.Quaternion(),
    lastHub = V()
  return (axis, transform) => {
    // Damage swaps the source buffers at impacts, repair and LOD changes.
    // Keep the original buffers pristine for other cars and replay seeks.
    if (mesh.geometry !== posed && mesh.geometry !== base) {
      posed?.dispose()
      valid = false
      base = mesh.geometry
      posed = base.clone()
      posed.attributes.position.setUsage(T.DynamicDrawUsage)
      posed.attributes.normal.setUsage(T.DynamicDrawUsage)
      posed.computeBoundingSphere()
      posed.boundingSphere.radius += 0.24
    }
    if (!axis) {
      mesh.geometry = base
      return
    }
    mesh.geometry = posed
    if (
      valid &&
      lastPose.equals(axis.quaternion) &&
      lastHub.equals(axis.position)
    )
      return
    lastPose.copy(axis.quaternion)
    lastHub.copy(axis.position)
    valid = true
    applyTravel(base, posed, transform.elements)
  }
}

export function suspension(car, links, wheels, nodes, shade) {
  const up = V(),
    align = new T.Quaternion()
  const rigs = Object.entries(wheels).map(([name, w]) => {
    const corner = name[0] + name.slice(-1)
    const group = links['Link' + corner]
    group.name = 'Suspension ' + corner
    return {
      axis: w.parent,
      load: tyreLoad(w),
      corner,
      origin: nodes[name],
      arms: group.children.map(joint),
    }
  })
  const probe = V(),
    transform = new T.Matrix4()
  const root = car.parent
  return (driver, height, roadY) => {
    up.set(0, 1, 0).applyQuaternion(align.copy(car.quaternion).invert())
    const jacking = driver?.pit === 2
    for (const { axis, corner, origin, arms, load } of rigs) {
      const camber = axis.rotation.z
      const loss = jacking ? 0 : axis.userData.airLoss || 0
      const radius = loadedRadius(corner[0] === 'F', camber, loss)
      load(loss, camber, radius)
      const yaw = axis.rotation.y
      let ground = -height
      if (!jacking) {
        const p = axis.position
        const left = corner[1] === 'L'
        const kerb = driver?.[left ? 'kerbL' : 'kerbR'] || 0
        let plane = kerb * 0.052 - height
        if (roadY && Number.isFinite(driver?.s)) {
          // Probe both shoulders at the edge of the circuit. A narrow
          // contact on one raised rib lifts this wheel, not both axles.
          const shoulder = corner[0] === 'F' ? 0.113 : 0.156
          const span = Math.abs(driver.x) > 5.8 ? 1 : 0
          let high = -Infinity
          for (let j = -span; j <= span; j++) {
            probe
              .set(
                p.x + j * shoulder * Math.cos(yaw),
                0,
                p.z - j * shoulder * Math.sin(yaw),
              )
              .applyQuaternion(root.quaternion)
              .add(root.position)
            const y = roadY(driver.s, probe.x, probe.z)
            if (y !== null) high = Math.max(high, y - probe.y - (j ? 0.002 : 0))
          }
          if (Number.isFinite(high)) plane = high
        }
        // Solve wheel travel relative to the local road plane. Preserve
        // airborne motion and the reduced loaded radius of a puncture.
        ground = plane
        const center = radius + plane + (driver?.hop || 0)
        const y = (center - car.position.y - up.x * p.x - up.z * p.z) / up.y
        const travel = driver?.['link' + corner] > 0.001 ? 0.24 : 0.082
        p.y += clamp(y - p.y, -travel, travel)
        axis.quaternion.premultiply(align)
      }
      shade.wheel(
        corner,
        axis,
        car,
        yaw,
        camber,
        loss,
        ground,
        jacking ? car.position.y : driver?.hop || 0,
      )
      probe
        .fromArray(origin)
        .applyQuaternion(axis.quaternion)
        .negate()
        .add(axis.position)
      transform.makeRotationFromQuaternion(axis.quaternion).setPosition(probe)
      for (const pose of arms) pose(axis, transform)
    }
  }
}
