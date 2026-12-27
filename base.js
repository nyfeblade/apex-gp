import * as T from 'three'
export const V = (...args) => new T.Vector3(...args),
  PI = Math.PI,
  TAU = 2 * PI,
  clamp = T.MathUtils.clamp,
  lerp = T.MathUtils.lerp,
  mix = (a, b, s) => lerp(a, b, 1 - Math.exp(-s))
let seed = 292
export const rnd = () =>
  (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
export function bytes(b64) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(b64)
  const value = atob(b64),
    result = new Uint8Array(value.length)
  for (let i = 0; i < value.length; i++) result[i] = value.charCodeAt(i)
  return result
}
export function paint(w, h, draw, linear = false) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  let c = el.getContext('2d')
  draw(c, w, h)
  const tex = new T.CanvasTexture(el)
  tex.anisotropy = 8
  if (!linear) tex.colorSpace = T.SRGBColorSpace
  return tex
}
export function tile(tex, n = 1, m = n) {
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.repeat.set(n, m)
  return tex
}
// Dynamic crew batches share storage across wheel-only and wing stops.
// Upload just the live prefix, even after a skipped or hidden frame.
export function updateBatch(attribute, count) {
  if (!count) return
  attribute.clearUpdateRanges()
  attribute.addUpdateRange(0, count * attribute.itemSize)
  attribute.needsUpdate = true
}
export const mesh = (root, g, m, p) => {
  const o = new T.Mesh(g, m)
  root.add(o)
  if (p) o.position.copy(p)
  return o
}
export const sun = V(0.61, 0.382, 0.73).normalize()
import { route } from './circuits.js'
import { layout, worldScale } from './course-data.js'
const path = route(layout)
export const trackPts = path.points.map((p) => [p.x, p.z])
export const length = path.getLength(),
  mod = (a, b) => ((a % b) + b) % b
const N = 4096,
  dt = length / N
const points = Array.from({ length: N }, (_, i) => {
  const p = path.getPointAt(i / N)
  p.y = height(p.x, p.z)
  return p
})
function height(x, z) {
  x /= worldScale
  z /= worldScale
  return (
    (1 - Math.cos(Math.min(PI, Math.max(0, x - 8) * 0.006))) *
    (0.8 + 3 * (1 + Math.sin(x * 0.013 + z * 0.011)))
  )
}
export function point(s) {
  let k = mod(s / dt, N),
    i = Math.floor(k)
  return points[i].clone().lerp(points[(i + 1) % N], k - i)
}
export function road(s, x = 0, y = 0) {
  let p = point(s),
    f = point(s + 1.5)
      .sub(point(s - 1.5))
      .normalize(),
    r = V(-f.z, 0, f.x).normalize(),
    u = r.clone().cross(f)
  p.addScaledVector(r, x).addScaledVector(u, y)
  return { p, f, r, u, yaw: Math.atan2(-f.x, -f.z), pitch: Math.asin(f.y) }
}
export function at(s, x, y) {
  return road(s, x, y).p
}
export function bend(s, d = 7) {
  let p = point(s),
    f = point(s + d)
      .sub(p)
      .normalize(),
    g = p.sub(point(s - d)).normalize()
  return (f.x * g.z - f.z * g.x) / d
}
export function label(
  c,
  t,
  x,
  y,
  size,
  color = 'white',
  font = 'barlow',
  w = 10000,
) {
  c.font = size + 'px ' + font
  c.fillStyle = color
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(t, x, y, w)
}
