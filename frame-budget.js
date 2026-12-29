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
    cooled = false
  function clear() {
    total = count = steady = misses = 0
  }
  function reset() {
    clear()
    fast = 0
    cooled = false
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
    total += Math.min(dt, 0.05)
    if (dt > 1.35 / goal) misses++
    ++count
    if (total < (scale === 1 ? 0.63 : 1.15)) return scale
    const load = (total * goal) / count,
      miss = misses / count
    total = count = misses = 0
    const floor = Math.min(
      1,
      Math.max(0.52, Math.sqrt((compact ? 305000 : 505000) / pixels)),
    )
    let next = scale
    if (load > 1.13 || miss > 0.13) {
      const safe = scale * Math.min(0.92, Math.sqrt(1 / load))
      // Drop multisampling first and reserve the deepest cut for sustained stalls.
      if (scale >= 0.96) cooled = true
      next = Math.max(floor, Math.floor(20 * safe) / 20)
      steady = 0
    } else if (load < 1.032 && miss < 0.04 && scale < 1) {
      // Give the GPU a longer recovery window before re-enabling 4x MSAA.
      if (++steady >= (cooled && scale >= 0.84 ? 7 : 3)) {
        next = Math.min(1, Math.round((scale + 0.12) * 100) / 100)
        steady = 0
      }
    } else steady = 0
    return Math.min(1, next)
  }
  return { clear, reset, step }
}
