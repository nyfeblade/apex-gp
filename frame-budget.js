// Measure the display cadence before asking for 90 or 120 fps. A slow
// monitor should never be a reason to throw pixels away. The render target
// is resized at most once per measurement window.
export function frameBudget() {
  let total = 0,
    count = 0,
    fast = 0,
    steady = 0,
    limit = 60,
    misses = 0,
    time = 0
  // A few clean seconds at a lower cost do not prove that the previous
  // resolution is affordable. Remember failures at each 5% step.
  const retry = new Float64Array(21),
    failures = new Uint8Array(21)
  function clear() {
    total = count = steady = misses = 0
  }
  function reset() {
    clear()
    fast = 0
    time = 0
    retry.fill(0)
    failures.fill(0)
    limit = 60
  }
  function step(dt, scale, target, pixels, compact) {
    if (dt <= 0 || dt > 0.12) {
      clear()
      return scale
    }
    if (dt < 1 / 78 && dt > 0.004) {
      fast = Math.min(24, fast + 1)
      const hz = dt < 0.0094 ? 120 : 90
      if (fast >= 16 && hz > limit) {
        limit = hz
        clear()
      }
    }
    const goal = Math.min(limit, target || 60)
    time += dt
    total += Math.min(dt, 2 / goal)
    if (dt > 1.35 / goal) misses++
    ++count
    if (total < (time < 4 ? 0.62 : 1.1)) return scale
    const load = (total * goal) / count,
      miss = misses / count
    const late = misses
    total = count = misses = 0
    const floor = Math.min(
      1,
      Math.max(0.52, Math.sqrt((compact ? 305000 : 505000) / pixels)),
    )
    // Ignore a single long task. Only repeated misses or consistently
    // slow delivery justify resizing both the canvas and the MSAA target.
    if ((late >= 3 && miss > 0.04) || load > 1.075) {
      steady = 0
      if (scale <= floor) return scale
      const bin = Math.ceil(scale * 20)
      failures[bin] = Math.min(3, failures[bin] + 1)
      retry[bin] = time + 18 * 2 ** (failures[bin] - 1)
      const safe = scale * Math.min(0.96, Math.sqrt(1 / load))
      return Math.max(floor, Math.floor(20 * safe) / 20)
    }
    if (load < 1.02 && miss < 0.02 && scale < 1) {
      const bin = Math.floor(scale * 20) + 1
      if (++steady >= (failures[bin] ? 4 : 2) && time >= retry[bin]) {
        steady = 0
        return bin / 20
      }
    } else steady = 0
    return scale
  }
  return { clear, reset, step }
}
