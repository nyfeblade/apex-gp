// Key events anchor the virtual pedal stroke. Sampling it never advances
// the clock, so repeat events and render frequency don't change the curve.
const gasMs = 240
const liftMs = 45
const brakeMs = 125
export function pedalTravel() {
  const held = new Set()
  let from = 0,
    since = 0
  const braking = () => held.has('ArrowDown') || held.has('KeyS')
  const stroke = (now) => {
    const dt = Math.max(0, now - since)
    if (braking()) return Math.min(1, from + dt / brakeMs)
    if (held.has('ArrowUp')) return Math.min(1, from + dt / gasMs)
    return Math.max(0, from - dt / liftMs)
  }
  function key(code, pressed, now = performance.now()) {
    if (!['ArrowUp', 'ArrowDown', 'KeyW', 'KeyS'].includes(code)) return false
    if (held.has(code) === pressed) return true
    const wasBraking = braking()
    const prior = stroke(now)
    if (pressed) held.add(code)
    else held.delete(code)
    // Transfer to the other pedal from zero. In particular, the accelerator
    // cannot wind up behind the brake or prevent reverse at a standstill.
    from = wasBraking === braking() ? prior : 0
    since = now
    return true
  }
  function read(now = performance.now()) {
    const x = stroke(now)
    // A forgiving first part of accelerator travel, faster bite on the
    // brake. The car simulates engine response and brake release separately.
    if (braking())
      return {
        throttle: 0,
        brake: held.has('KeyS') ? 1 : x * (1.35 - 0.35 * x),
        braking: true,
      }
    return {
      throttle: held.has('KeyW') ? 1 : x * (0.72 + 0.28 * x),
      brake: 0,
      braking: false,
    }
  }
  function reset() {
    held.clear()
    from = since = 0
  }
  return { key, read, reset }
}
