// Two fixed grip references for a textured, rigid object facing the lens.
// Markers on the preview sit at (0.32, 0.5) and (0.68, 0.5). Retain the
// original appearance until reset, so tracking noise cannot move neutral.
import { createWheel } from './wheel-math.js'

function blur(g, image, w, h) {
  for (let y = 1; y < h - 1; y++) {
    for (let i = y * w + 1, end = i + w - 2; i < end; i++)
      image[i] =
        (g[i - w - 1] +
          g[i - w] +
          g[i - w + 1] +
          g[i - 1] +
          g[i] +
          g[i + 1] +
          g[i + w - 1] +
          g[i + w] +
          g[i + w + 1]) /
        9
  }
}

function read(image, w, x, y) {
  const i = x | 0,
    j = y | 0,
    k = j * w + i,
    a = x - i,
    b = y - j
  return (
    (1 - b) * ((1 - a) * image[k] + a * image[k + 1]) +
    b * ((1 - a) * image[k + w] + a * image[k + w + 1])
  )
}

// Zero-mean unit-length signatures at two sample densities. Reject flat
// surfaces and one-dimensional edges that cannot locate a grip in 2D.
function template(image, w, x, y, step) {
  const r = 12 / step,
    n = 2 * r + 1,
    v = new Float32Array(n * n)
  let sum = 0,
    k = 0,
    xx = 0,
    yy = 0,
    xy = 0
  for (let j = -r; j <= r; j++)
    for (let i = -r; i <= r; i++) {
      const p = read(image, w, x + i * step, y + j * step)
      if (i > -r && j > -r) {
        const dx = p - v[k - 1],
          dy = p - v[k - n]
        xx += dx * dx
        yy += dy * dy
        xy += dx * dy
      }
      sum += p
      v[k++] = p
    }
  const mean = sum / k
  let power = 0
  for (let i = 0; i < k; i++) power += (v[i] - mean) ** 2
  if (power < 60 * k || xx * yy - xy * xy < 0.009 * (xx + yy) ** 2) return null
  const inv = 1 / Math.sqrt(power)
  for (let i = 0; i < k; i++) v[i] = (v[i] - mean) * inv
  return { v, step, r }
}

// Normalized cross-correlation after warping by the proposed similarity
// transform. a = scale*cos(rotation), b = scale*sin(rotation).
function score(frame, t, x, y, a, b) {
  const { w, h, image } = frame
  const extent = 12 * (Math.abs(a) + Math.abs(b)) + 2
  if (x < extent || x >= w - extent || y < extent || y >= h - extent) return -1
  const { r, step, v } = t
  const u = a * step,
    d = b * step
  let dot = 0,
    sum = 0,
    ss = 0,
    k = 0
  for (let j = -r; j <= r; j++) {
    let px = x - j * d - r * u,
      py = y + j * u - r * d
    for (let i = -r; i <= r; i++) {
      const value = read(image, w, px, py)
      dot += value * v[k++]
      sum += value
      ss += value * value
      px += u
      py += d
    }
  }
  const power = ss - (sum * sum) / k
  return power < 18 * k ? -1 : dot / Math.sqrt(power)
}

function find(frame, t, px, py, a, b, radius, step) {
  // Wide re-entry searches need a lighter distance penalty than frame-to-
  // frame refinement or an unrelated nearby feature beats the actual grip.
  const penalty = radius > 8 ? 0.00004 : 0.0005
  let best = { x: px, y: py, match: -1 }
  for (let j = -radius; j <= radius; j++)
    for (let i = -radius; i <= radius; i++) {
      const x = px + i * step,
        y = py + j * step
      const match =
        score(frame, t, x, y, a, b) - penalty * step * step * (i * i + j * j)
      if (match > best.match) best = { x, y, match }
    }
  return best
}

function fit(frame, start, radius) {
  const { left, right, half } = frame
  let { x, y, a, b } = start
  for (const step of [2, 0.75, 0.3]) {
    const n = step === 2 ? radius : 2
    const l = find(
      frame,
      step === 2 ? left.low : left.high,
      x - half * a,
      y - half * b,
      a,
      b,
      n,
      step,
    )
    const r = find(
      frame,
      step === 2 ? right.low : right.high,
      x + half * a,
      y + half * b,
      a,
      b,
      n,
      step,
    )
    x = (l.x + r.x) / 2
    y = (l.y + r.y) / 2
    a = (r.x - l.x) / (2 * half)
    b = (r.y - l.y) / (2 * half)
  }
  const size = Math.hypot(a, b)
  if (size < 0.62 || size > 1.6 || a < size * 0.37) return null
  const l = score(frame, left.high, x - half * a, y - half * b, a, b)
  const r = score(frame, right.high, x + half * a, y + half * b, a, b)
  if (Math.min(l, r) < 0.56 || l + r < 1.36) return null
  return { x, y, a, b, confidence: (l + r) * 0.5 }
}

// A large steering movement can take both grips beyond the local windows.
// Test paired grips about a common pivot, including a lowered drift pose.
// A single visible patch never produces commands.
function recover(frame, start) {
  const { w, h, half, left, right } = frame
  let best = null,
    value = 1.04
  const pivots = [
    [start.x, start.y],
    [w * 0.5, h * 0.5],
    // Lowering a pushed wheel moves its image farther than lowering a
    // pulled one. Search by fractions of the proposed grip span, just
    // as the gesture detector does, before giving up a rapid drift input.
    [w * 0.5, h * 0.5, 0.24],
    [w * 0.5, h * 0.5, 0.18],
    [w * 0.5, h * 0.5, 0.3],
  ]
  for (let j = 0; j < pivots.length; j++) {
    const [x, centre, drop] = pivots[j]
    if (j === 1 && Math.hypot(x - start.x, centre - start.y) < 2) continue
    for (let i = 10; i < 44; i++) {
      const a = (i * 2) / half
      for (let k = -34; k <= 34; k++) {
        const b = (k * 2) / half,
          s = a * a + b * b
        if (s < 0.39 || s > 2.48 || a * a < 0.15 * s) continue
        const y = drop ? centre + 2 * half * drop * Math.sqrt(s) : centre
        const l = score(frame, left.low, x - half * a, y - half * b, a, b)
        if (l < 0.35) continue
        const r = score(frame, right.low, x + half * a, y + half * b, a, b)
        if (r > 0.35 && l + r > value) {
          best = { x, y, a, b }
          value = l + r
        }
      }
    }
    if (value > 1.68) {
      const refined = fit(frame, best, 2)
      if (refined && refined.confidence > 0.9) return refined
    }
  }
  return best && fit(frame, best, 2)
}

// A returned prop can have shifted sideways. Search translations of the
// pair together first, so repeated print cannot slide one reference onto a
// neighbouring motif and accidentally become a pedal input.
function realign(frame, origin) {
  const { left, right, half } = frame
  let best,
    value = 1.36
  const range = Math.ceil(half * 0.5)
  for (let dy = -range; dy <= range; dy++)
    for (let dx = -range; dx <= range; dx++) {
      const x = origin.x + dx,
        y = origin.y + dy
      const l = score(frame, left.low, x - half, y, 1, 0)
      if (l < 0.52 || l + 1 < value) continue
      const r = score(frame, right.low, x + half, y, 1, 0)
      if (r > 0.52 && l + r > value) {
        value = l + r
        best = { x, y, a: 1, b: 0 }
      }
    }
  return best && fit(frame, best, 2)
}

export function createTracker() {
  const wheel = createWheel()
  let frame, pose, locked, lastSeen, lastSearch, previous, interval
  function reset() {
    wheel.reset()
    frame = pose = previous = null
    locked = false
    lastSeen = lastSearch = -Infinity
  }
  reset()
  function update(gray, w, h, t) {
    if (!gray || w < 128 || h < 96 || gray.length !== w * h)
      return wheel.update([], w, h, t)
    if (frame && (w !== frame.w || h !== frame.h)) reset()
    frame ??= { w, h, half: w * 0.18, image: new Float32Array(w * h) }
    const { image, half } = frame
    blur(gray, image, w, h)
    const origin = { x: w * 0.5, y: h * 0.5, a: 1, b: 0 }
    if (!pose) {
      const capture = (x) => {
        const low = template(image, w, x, h * 0.5, 4),
          high = template(image, w, x, h * 0.5, 2)
        return low && high ? { low, high } : null
      }
      frame.left = capture(w * 0.32)
      frame.right = capture(w * 0.68)
      if (!frame.left || !frame.right) return wheel.update([], w, h, t)
      pose = origin
    } else {
      const gap = t - lastSeen
      const home = gap > 450
      let p
      // A fast turn moves opposite details in opposite directions. Predict
      // each from the last two matched poses, then verify both against the
      // original patches. No prediction is ever sent to the driving inputs.
      if (locked && previous && interval > 0 && gap > 0 && gap < 110) {
        const speed = Math.min(1.1, gap / interval)
        const guess = {}
        for (const k of ['x', 'y', 'a', 'b'])
          guess[k] = pose[k] + speed * (pose[k] - previous[k])
        const travel =
          Math.hypot(guess.x - pose.x, guess.y - pose.y) +
          half * Math.hypot(guess.a - pose.a, guess.b - pose.b)
        if (travel > 3 && travel < 28) p = fit(frame, guess, 6)
      }
      if (!p || p.confidence < 0.88) {
        const near = fit(frame, home ? origin : pose, locked ? 7 : 4)
        if (near && (!p || near.confidence > p.confidence)) p = near
      }
      if (
        (!p || p.confidence < 0.88 || home) &&
        locked &&
        (t - lastSearch >= 80 || (home && p))
      ) {
        let alt = home ? realign(frame, origin) : recover(frame, pose)
        // Returning the same object level but a little to the side used to
        // require matching its centre to within 14 pixels. Let the wheel
        // module validate a wider neutral hold before re-arming the pedals.
        if (!alt && !p && gap >= 115) alt = fit(frame, origin, 15)
        if (
          alt &&
          (!p || alt.confidence > p.confidence + (home ? 0.012 : 0.04))
        )
          p = alt
        lastSearch = t
      }
      if (
        !p ||
        (!locked &&
          (Math.hypot(p.x - origin.x, p.y - origin.y) > 10 ||
            Math.hypot(p.a - 1, p.b) > 0.12))
      ) {
        if (!locked && gap > 210) {
          pose = previous = null
          wheel.reset()
        }
        return wheel.update([], w, h, t)
      }
      previous = gap < 110 ? pose : null
      interval = gap
      pose = p
    }
    lastSeen = t
    // Reuse the same calibration, axis filtering, loss and re-arm logic as
    // hand mode. The controller samples five points around each palm centre.
    const hands = [-half, half].map((d) =>
      Array(21).fill({
        x: (pose.x + d * pose.a) / w,
        y: (pose.y + d * pose.b) / h,
      }),
    )
    const out = wheel.update(hands, w, h, t)
    if (out.status === 'ready') locked = true
    return out
  }
  return { reset, update }
}
