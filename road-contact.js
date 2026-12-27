// Use the triangles that are actually drawn. A centreline tangent plane
// misses the raised side of a kerb, and disagrees with the road on crests.
// Range indices are collected during construction, before sector batching.
function sample(surface, from, to, x, z) {
  const { vertices: v, indices: ix } = surface
  let hit = -Infinity
  for (let i = from; i < to; i += 3) {
    const a = ix[i] * 3,
      b = ix[i + 1] * 3,
      c = ix[i + 2] * 3
    const bx = v[b] - v[a],
      bz = v[b + 2] - v[a + 2],
      cx = v[c] - v[a],
      cz = v[c + 2] - v[a + 2]
    const det = bx * cz - cx * bz
    if (Math.abs(det) < 1e-7) continue
    const dx = x - v[a],
      dz = z - v[a + 2]
    const u = (dx * cz - dz * cx) / det
    if (u < -0.00001 || u > 1.00001) continue
    const w = (dz * bx - dx * bz) / det
    if (w < -0.00001 || u + w > 1.00001) continue
    hit = Math.max(hit, (1 - u - w) * v[a + 1] + u * v[b + 1] + w * v[c + 1])
  }
  return hit
}
function data(g) {
  return { vertices: g.attributes.position.array, indices: g.index.array }
}
export function contactSurface(
  step,
  road,
  runoff,
  paint,
  grassStart,
  paintStart,
) {
  const n = paintStart.length - 1
  const asphalt = data(road),
    outer = data(runoff),
    kerbs = data(paint)
  const offsets = [0, 1, -1, 2, -2, 3, -3]
  return (s, x, z) => {
    // Search within one vehicle length on either side. Stay on the
    // correct strip at hairpins and across the finish line wrap.
    const center = Math.floor(s / step)
    for (const offset of offsets) {
      const i = (((center + offset) % n) + n) % n
      const y = sample(asphalt, i * 6, i * 6 + 6, x, z)
      if (y > -Infinity) return y
      const h = sample(kerbs, paintStart[i], paintStart[i + 1], x, z)
      if (h > -Infinity) return h
      const k = sample(outer, grassStart[i], grassStart[i + 1], x, z)
      if (k > -Infinity) return k
    }
    return null
  }
}
