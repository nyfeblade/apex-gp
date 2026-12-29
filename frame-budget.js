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
    // Don't spend a whole second below the target while the grid is
    // bunched up. A lone new shader or a single slow frame cannot trip it.
    const pressure = misses >= 4 && misses * 5 > count
    if (total < (pressure ? 0.32 : time < 4 ? 0.62 : 1.1)) return scale
    const load = (total * goal) / count,
      miss = misses / count
    const late = misses
    total = count = misses = 0
    // A percentage floor made a 4K monitor require over 2 million
    // scene pixels even if the same GPU struggled at 1080p. Keep the
    // original minimum pixel counts independent of the output canvas.
    const floor = Math.min(1, Math.sqrt((compact ? 305000 : 505000) / pixels))
    // Ignore a single long task. Only repeated misses or consistently
    // slow delivery justify resizing the offscreen targets.
    if ((late >= 3 && miss > 0.03) || load > 1.075) {
      steady = 0
      if (scale <= floor) {
        const up = Math.floor(scale * 20) + 1
        if (up <= 20) retry[up] = Math.max(retry[up], time + 5)
        return scale
      }
      const bin = Math.ceil(scale * 20)
      failures[bin] = Math.min(3, failures[bin] + 1)
      retry[bin] = time + 18 * 2 ** (failures[bin] - 1)
      const safe = scale * Math.min(0.96, Math.sqrt(1 / load))
      return Math.max(floor, Math.floor(20 * safe) / 20)
    }
    if (load < 1.02 && !late && scale < 1) {
      const bin = Math.floor(scale * 20) + 1
      if (++steady >= (failures[bin] ? 5 : 3) && time >= retry[bin]) {
        steady = 0
        return bin / 20
      }
    } else steady = 0
    return scale
  }
  return { clear, reset, step }
}

// Use raw animation timestamps, before simulation clamping or pit slow
// motion. Report actual intervals, including hitches, even in Fixed mode.
export function frameMeter(node, canvas) {
  const intervals = new Float64Array(512)
  let count = 0,
    start = null,
    last = null
  return (now, active, scale, split) => {
    if (!active || last === null) {
      if (!node.hidden) node.hidden = true
      count = 0
      start = last = active ? now : null
      return
    }
    intervals[count++] = now - last
    last = now
    const elapsed = now - start
    if (elapsed < 1000 && count < intervals.length) return
    const fps = (1000 * count) / elapsed
    const p95 = intervals.subarray(0, count).sort()[Math.ceil(count * 0.95) - 1]
    const width = Math.floor(canvas.width * scale)
    const height = Math.round(
      Math.floor(canvas.height * scale) / (split ? 2 : 1),
    )
    node.textContent = `${fps.toFixed(1)} FPS   ·   ${p95.toFixed(1)} ms P95   ·   ${width}×${height}${split ? ' each' : ''}`
    node.hidden = false
    start = now
    count = 0
  }
}
