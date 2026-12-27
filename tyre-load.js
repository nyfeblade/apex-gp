// Support function of the measured cross section. At high camber the
// shoulder, not the crown, carries the car. The rim and bead stay round.
export function loadedRadius(front, camber, loss) {
  const c = Math.cos(camber),
    s = Math.abs(Math.sin(camber))
  const outer = front ? 0.158 : 0.201
  const support = Math.max(
    0.363 * c,
    0.361 * c + (outer - 0.045) * s,
    0.356 * c + (outer - 0.025) * s,
    0.344 * c + (outer - 0.012) * s,
    0.315 * c + (outer - 0.004) * s,
  )
  return Math.max(
    support - 0.0007 - loss * 0.086,
    0.247 * c + (outer + 0.002) * s,
  )
}

// Allocate private position and normal buffers only for a puncture.
// The same mapping drives the carcass and the sidewall lettering. Use
// axle coordinates for the load and wheel coordinates for the folds,
// so the letters travel into the contact patch as the wheel turns.
import * as T from 'three'
const smooth = T.MathUtils.smoothstep
function shell(mesh, side) {
  let base, loaded
  const flat = !!side
  let lastSpin, lastLoss, lastCamber
  return (loss, spin, camber, height) => {
    if (mesh.geometry !== loaded && mesh.geometry !== base) {
      loaded?.dispose()
      loaded = null
      base = mesh.geometry
    }
    if (!loss) {
      mesh.geometry = base
      return
    }
    if (
      loaded &&
      lastSpin === spin &&
      lastLoss === loss &&
      lastCamber === camber
    ) {
      mesh.geometry = loaded
      return
    }
    lastSpin = spin
    lastLoss = loss
    lastCamber = camber
    if (!loaded) {
      loaded = base.clone()
      loaded.attributes.position.setUsage(T.DynamicDrawUsage)
      loaded.setAttribute(
        'normal',
        new T.BufferAttribute(
          new Float32Array(base.attributes.position.count * 3),
          3,
        ).setUsage(T.DynamicDrawUsage),
      )
      loaded.computeBoundingSphere()
      loaded.boundingSphere.radius += 0.075
    }
    mesh.geometry = loaded
    const p = base.attributes.position,
      q = loaded.attributes.position
    const a = Math.sin(spin),
      b = Math.cos(spin)
    const c = Math.cos(camber),
      s = Math.sin(camber)
    for (let i = 0; i < p.count; i++) {
      const x = flat ? mesh.position.x + p.getZ(i) * side : p.getX(i),
        y = p.getY(i),
        z = flat ? -p.getX(i) * side : p.getZ(i)
      const r = Math.sqrt(y * y + z * z)
      if (r < 0.247) continue
      const drop = y * b - z * a,
        along = y * a + z * b
      const slack = smooth(r, 0.247, 0.33)
      const wave = Math.sin(y * 41 + z * 56) + 0.42 * Math.sin(y * 97 - z * 91)
      const collapse = 1 - slack * loss * (0.028 + 0.005 * wave)
      const yy = drop * collapse
      const fold = smooth(-yy * c - x * s, height - 0.102, height + 0.03) * loss
      const wall = smooth(r, 0.247, 0.288) * (1 - smooth(r, 0.29, 0.354))
      const bulge = fold * (0.011 * slack + wall * (0.033 + 0.007 * wave))
      const u = x + Math.sign(x) * bulge
      // Ease the transition onto the supporting plane. Only the lower
      // carcass creases, and the deflated crown cannot slip below it.
      const delta = height + yy * c + u * s
      const band = 0.008 * loss
      const push =
        delta < -band
          ? -delta
          : delta < band
            ? (band - delta) ** 2 / (4 * band)
            : 0
      const v = yy + push / c,
        w = along * collapse
      const localY = v * b + w * a,
        localZ = w * b - v * a
      if (flat)
        q.setXYZ(i, -localZ * side, localY, (u - mesh.position.x) * side)
      else q.setXYZ(i, u, localY, localZ)
    }
    q.needsUpdate = true
    loaded.computeVertexNormals()
  }
}

export function tyreLoad(wheel) {
  const tread = wheel.getObjectByName('Slick')
  const face = wheel.children.find((m) => m.geometry?.type === 'PlaneGeometry')
  const skin = shell(tread, 0),
    decal = shell(face, Math.sign(face.position.x))
  let active = false
  return (loss, camber, height) => {
    if (!loss && !active) return
    active = !!loss
    skin(loss, wheel.rotation.x, camber, height)
    decal(loss, wheel.rotation.x, camber, height)
  }
}
