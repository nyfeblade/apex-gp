// Camera input only. Coordinates are unmirrored MediaPipe image landmarks.
// Keep this independent of frame delivery, permissions and simulation time.
const rad = Math.PI / 180
const unit = (x) => Math.max(0, Math.min(1, x))
const ramp = (x, dead, full) => unit((x - dead) / (full - dead))

// Palm bases move much less than fingertips when wrapping a solid grip.
// Mirror once, then order by screen position, never the detector's IDs.
function grip(hand) {
  let x = 0,
    y = 0
  for (const i of [0, 5, 9, 13, 17]) {
    const p = hand?.[i]
    if (!Number.isFinite(p?.x) || !Number.isFinite(p?.y)) return null
    const weight = i ? 0.21 : 0.16
    x += (1 - p.x) * weight
    y += p.y * weight
  }
  if (x < 0.01 || x > 0.99 || y < 0.01 || y > 0.99) return null
  return { x, y }
}

function pose(points, w, h) {
  if (points.length !== 2 || !(w > 0 && h > 0)) return null
  const [l, r] = points
  const dx = (r.x - l.x) * w,
    dy = (r.y - l.y) * h
  const span = Math.hypot(dx, dy)
  // A near-vertical grip can swap sides. Do not invert the steering.
  if (span < 0.22 * Math.min(w, h) || dx < span * 0.29) return null
  const roll = Math.atan2(dy, dx)
  // In a pinhole projection, width and displacement from the optical
  // centre scale together. Divide by width so pushing doesn't trigger drift.
  const x = ((r.x + l.x - 1) * w) / (2 * span)
  const y = ((r.y + l.y - 1) * h) / (2 * span)
  return { roll, x, y, span: span / w }
}

// Compare a steady pose or reject a one-frame leap from a false detection.
function near(a, b, angle, depth, move) {
  return (
    Math.abs(a.roll - b.roll) < angle &&
    Math.abs(a.span / b.span - 1) < depth &&
    Math.hypot(a.x - b.x, a.y - b.y) < move
  )
}

// The render loop runs faster than the detector. A dropped frame should not
// snap the driver's wrists straight. Remove drive and drift immediately on
// a reported loss and fade steering independently, even if the stream stalls.
export function sampleWheel(last, age, visible) {
  if (!last || !Number.isFinite(age) || age < 0 || age >= 225)
    return { angle: 0, steer: 0, throttle: 0, brake: 0, drift: false }
  if (visible && age < 100) return last
  const turn = 1 - ramp(age, visible ? 115 : 55, 225)
  const power = visible ? 1 - ramp(age, 100, 185) : 0
  return {
    angle: last.angle * turn,
    steer: last.steer * turn,
    throttle: last.throttle * power,
    brake: last.brake * power,
    drift: last.drift && visible && age < 115,
  }
}

export function createWheel() {
  let neutral, held, since, samples, lastGood, lastPose, candidate, relock
  let angle, pedal, down, drift, unsettled

  function release() {
    angle = pedal = down = 0
    drift = false
  }
  function reset() {
    neutral = held = lastPose = candidate = null
    relock = unsettled = false
    lastGood = -Infinity
    release()
  }
  reset()

  // Accumulate an actual elapsed second, not a fixed number of frames.
  function settle(p, t, duration, minSamples) {
    // One poor landmark estimate should not throw away a second of steady
    // samples. Two consecutive divergent frames mean the grip really moved.
    const steady = held && near(p, held, 5 * rad, 0.074, 0.075)
    if (held && !steady && !unsettled) {
      unsettled = true
      return unit(Math.min(0.96, (t - since) / duration, samples / minSamples))
    }
    if (!steady) {
      held = { ...p }
      since = t
      samples = 1
    } else {
      samples++
      for (const k of ['roll', 'x', 'y', 'span'])
        held[k] += (p[k] - held[k]) / samples
    }
    unsettled = false
    return unit(Math.min((t - since) / duration, samples / minSamples))
  }

  function update(hands, width, height, nowMs) {
    const points = (hands || [])
      .map(grip)
      .filter(Boolean)
      .sort((a, b) => a.x - b.x)
    const idle = (status, progress = 0) => {
      return {
        status,
        progress,
        steer: 0,
        throttle: 0,
        brake: 0,
        drift: false,
        points,
        angle: 0,
      }
    }
    const gap = nowMs - lastGood
    if (gap > 225 || gap < 0) {
      held = candidate = null
      release()
    }
    if (neutral && (gap > 450 || gap < 0)) relock = true
    const p = pose(points, width, height)
    if (
      !p ||
      !Number.isFinite(nowMs) ||
      (!neutral && Math.abs(p.roll) > 17 * rad) ||
      (neutral &&
        (p.span < 0.58 * neutral.span || p.span > 1.75 * neutral.span))
    ) {
      candidate = null
      return idle(neutral ? 'lost' : 'search')
    }
    if (!neutral) {
      lastGood = nowMs
      const progress = settle(p, nowMs, 1000, 8)
      if (progress < 1) return idle('centering', progress)
      neutral = held
      held = null
      lastPose = p
      return idle('ready', 1)
    }

    // Never reapply throttle from a changed grip after a long interruption.
    if (relock) {
      if (!near(p, neutral, 9 * rad, 0.092, 0.26)) {
        held = null
        return idle('lost')
      }
      lastGood = nowMs
      const progress = settle(p, nowMs, 250, 4)
      if (progress < 1) return idle('lost', progress)
      // Only a deliberate near-neutral hold can establish a new rest
      // position. Never slowly steer the centre towards a sustained bend.
      neutral = held
      held = candidate = null
      relock = false
      lastPose = p
      return idle('ready', 1)
    }

    if (
      gap < 150 &&
      !near(
        p,
        lastPose,
        0.37 + 0.008 * gap,
        0.14 + 0.003 * gap,
        0.18 + 0.003 * gap,
      ) &&
      (!candidate || !near(p, candidate, 0.28, 0.13, 0.16))
    ) {
      candidate = p
      return idle('lost')
    }
    candidate = null
    lastPose = p
    lastGood = nowMs
    // A resumed detector has one measurement, not an entire history of
    // turning. Bound the first correction instead of integrating a long gap.
    const dt = Math.min(gap > 115 ? 32 : 68, Math.max(0, gap))
    if (gap > 115) {
      const retained = 1 - ramp(gap, 55, 225)
      angle *= retained
      pedal = down = 0
      drift = false
    }
    const smooth = (old, value, tau) =>
      old + (value - old) * (1 - Math.exp(-dt / tau))
    const roll = p.roll - neutral.roll
    // Small oscillations need damping. A deliberate change of direction
    // gets a much shorter time constant so rapid countersteer stays direct.
    const response = ramp(Math.abs(roll - angle), 1.4 * rad, 7 * rad)
    angle = smooth(angle, roll, 72 - 53 * response)
    // Physical travel is proportional to inverse projected grip span.
    const travel = 1 - neutral.span / p.span
    pedal = smooth(
      pedal,
      travel,
      94 - 65 * ramp(Math.abs(travel - pedal), 0.024, 0.102),
    )
    down = smooth(down, p.y - neutral.y, 52)
    drift =
      down > (drift ? 0.105 : 0.158) && Math.abs(angle) > (drift ? 6 : 10) * rad
    const raw = ramp(Math.abs(angle), 2.1 * rad, 37 * rad)
    // Smooth the dead-zone edge while retaining full travel. The analog
    // rack in the simulation applies the user's own response curve.
    const magnitude = raw * (0.55 + 0.45 * ramp(raw, 0, 0.22))
    return {
      status: 'ready',
      progress: 1,
      points,
      angle,
      steer: magnitude ? Math.sign(angle) * magnitude : 0,
      throttle: ramp(pedal, 0.047, 0.185),
      brake: ramp(-pedal, 0.048, 0.2),
      drift,
    }
  }
  return { reset, update }
}
