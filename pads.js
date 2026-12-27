// Standard Gamepad positions are shared by Xbox and DualSense. Labels use
// the device family. Unmapped HID layouts need a browser with standard mapping.
const clamp = (x, a, b) => Math.max(a, Math.min(x, b))
const family = (id) =>
  /dualsense|playstation|054c|sony|wireless controller/i.test(id) &&
  !/xbox|045e/i.test(id)
    ? 'PS5'
    : /xbox|xinput|045e/i.test(id)
      ? 'Xbox'
      : 'Controller'
export function controller(options, action) {
  let resync = false,
    current = null,
    known = new Map(),
    used = false,
    lastTime = 0,
    repeat = 0,
    dir = 0,
    rumbleEnd = 0
  const state = {
    name: '',
    steer: 0,
    throttle: 0,
    brake: 0,
    boost: false,
    back: false,
    drift: false,
  }
  const banner = document.getElementById('padInfo')
  const prompt = document.getElementById('padHelp')
  function reset() {
    if (current && used) action('disconnect')
    used = false
    current = null
    dir = repeat = 0
    known.clear()
    Object.assign(state, {
      name: '',
      steer: 0,
      throttle: 0,
      brake: 0,
      boost: false,
      back: false,
      drift: false,
    })
    banner.hidden = true
    prompt.textContent = ''
  }
  window.addEventListener('gamepaddisconnected', (e) => {
    known.delete(e.gamepad.index)
    if (current?.index === e.gamepad.index) reset()
  })
  function poll(now) {
    let list = []
    try {
      list = Array.from(navigator.getGamepads?.() || []).filter(
        (p) => p && p.connected !== false && p.mapping === 'standard',
      )
    } catch {
      return
    }
    if (!list.length) {
      if (current) reset()
      return
    }
    let pad = list.find((p) => p.index === current?.index)
    if (!pad && current) reset()
    const mask = (p) =>
      p.buttons.reduce(
        (bits, b, i) => bits | (b.pressed || b.value > 0.53 ? 1 << i : 0),
        0,
      )
    const dt = clamp((now - lastTime) * 0.001, 0, 0.08)
    lastTime = now
    // A browser can expose the pad while its wake button is still held.
    // Use that first sample as the baseline for each device. A new pad
    // must neither steal the active seat nor launch a race on connection.
    for (let candidate of list) {
      const bits = mask(candidate),
        old = known.get(candidate.index) ?? bits
      if (!pad || (bits & ~old) !== 0) pad = candidate
    }
    const before = resync ? mask(pad) : (known.get(pad.index) ?? mask(pad))
    resync = false
    for (let a of list) known.set(a.index, mask(a))
    current = pad
    const label = family(pad.id),
      sony = label === 'PS5'
    if (label !== state.name) {
      state.name = label
      banner.hidden = false
      banner.textContent = sony
        ? 'PS5    ·    ✕ Start     □ Setup     △ Inspect     R3 Split screen'
        : ' ' +
          label +
          '    ·    A Start     X Setup     Y Inspect     R3 Split screen'
      prompt.textContent = sony
        ? 'PS5     R2 Gas    L2 Brake    L1 R1 Shift    Options Pause'
        : label + '     RT Gas    LT Brake    LB RB Shift    Menu Pause'
    }
    const button = (i) => clamp(pad.buttons[i]?.value || 0, 0, 1)
    const bits = mask(pad),
      pressed = bits & ~before
    const axis = (i) => {
      let val = pad.axes[i] || 0
      const dead = options.deadzone ?? 0.105
      return Math.sign(val) * clamp((Math.abs(val) - dead) / (1 - dead), 0, 1)
    }
    const x = axis(0),
      y = axis(1)
    state.steer = options.assist ? Math.sign(x) * Math.abs(x) ** 1.36 : x
    state.throttle = clamp((button(7) - 0.028) / 0.972, 0, 1)
    state.brake = clamp((button(6) - 0.028) / 0.972, 0, 1)
    state.boost = button(0) > 0.45
    state.drift = button(1) > 0.45
    state.back = button(3) > 0.45
    if (!document.hasFocus() && document.hidden) return
    if (x || state.throttle || state.brake || bits) used = true
    const held = (i) => !!(bits & (1 << i))
    const edge = (i) => !!(pressed & (1 << i))
    const direction =
      held(12) || y < -0.67
        ? -2
        : held(13) || y > 0.67
          ? 2
          : held(14) || x < -0.67
            ? -1
            : held(15) || x > 0.67
              ? 1
              : 0
    let move = 0
    if (direction && (dir !== direction || now >= repeat)) {
      move = direction
      repeat = now + (dir === direction ? 185 : 410)
    }
    dir = direction
    action('poll', {
      held,
      edge,
      move,
      x,
      y,
      zoom: state.throttle - state.brake,
      dt,
    })
  }
  function vibrate(strong, weak, duration, urgent = false) {
    const actuator = current?.vibrationActuator
    if (
      !used ||
      !options.rumble ||
      !actuator?.playEffect ||
      (!urgent && lastTime < rumbleEnd)
    )
      return
    rumbleEnd = lastTime + duration
    try {
      actuator
        .playEffect('dual-rumble', {
          startDelay: 0,
          duration,
          strongMagnitude: clamp(strong, 0, 1),
          weakMagnitude: clamp(weak, 0, 1),
        })
        ?.catch(() => {})
    } catch {}
  }
  function feedback(p) {
    if (!used || !options.rumble) return
    const onKerb = p.kerb > 0.02 && p.v > 4
    if (p.lock > 0.2 || p.spin) vibrate(0.29, 0.58, 79)
    else if (p.flat > 0.1 && p.v > 2)
      vibrate(
        0.18 * p.flat,
        (0.25 + 0.28 * Math.sin(p.s * 2.74) ** 2) * p.flat,
        56,
      )
    else if (p.limiter) vibrate(0.09, 0.22, 48)
    else if (onKerb) vibrate(0.2 * p.kerb, 0.17 + p.kerb * 0.46, 62)
    else if (Math.abs(p.x) > 8.45 && p.v > 4) vibrate(0.105, 0.19, 85)
    else if (p.shift > 0.04) vibrate(0.18, 0.23, 53)
    else if (p.slipLoad > 0.26)
      vibrate(0.04 * p.slipLoad, p.slipLoad * 0.28, 48)
  }
  // A held button that closed a local menu must not also start a solo race.
  return {
    state,
    poll,
    feedback,
    vibrate,
    sync() {
      resync = true
    },
  }
}
