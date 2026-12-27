// Local play never follows "the most recently used controller". A seat owns
// a physical pad connection or one keyboard layout until a deliberate join.
import { pedalTravel } from './pedal-travel.js'

const clamp = (x) => Math.max(0, Math.min(1, x))
const keys = [
  {
    name: 'Keyboard · WASD',
    left: 'KeyA',
    right: 'KeyD',
    gas: 'KeyW',
    brake: 'KeyS',
    boost: 'Space',
    drift: 'ShiftLeft',
    back: 'KeyX',
    camera: 'KeyC',
    recover: 'KeyR',
    pit: 'KeyB',
    tyre: 'KeyT',
    down: 'KeyQ',
    up: 'KeyE',
    auto: 'KeyG',
  },
  {
    name: 'Keyboard · Arrows',
    left: 'ArrowLeft',
    right: 'ArrowRight',
    gas: 'ArrowUp',
    brake: 'ArrowDown',
    boost: 'Enter',
    drift: 'ShiftRight',
    back: 'KeyL',
    camera: 'KeyO',
    recover: 'KeyP',
    pit: 'KeyK',
    tyre: 'KeyI',
    down: 'KeyJ',
    up: 'KeyU',
    auto: 'KeyM',
  },
]
const buttons = Object.entries({
  camera: 2,
  recover: 11,
  pit: 12,
  tyre: 15,
  down: 4,
  up: 5,
  auto: 10,
})
const commands = ['up', 'down', 'left', 'right']
const family = (id) =>
  /xbox|xinput|045e/i.test(id)
    ? 'Xbox'
    : /dualsense|playstation|054c|sony|wireless controller/i.test(id)
      ? 'PS5'
      : 'Controller'
const value = (pad, i) =>
  clamp(pad?.buttons[i]?.value ?? +!!pad?.buttons[i]?.pressed)
function mask(pad) {
  let bits = 0
  for (let i = 0; i < 16; i++)
    if (pad.buttons[i]?.pressed || value(pad, i) > 0.53) bits |= 1 << i
  return bits
}
function direction(d, now) {
  const [x = 0, y = 0] = d.pad.axes
  const move =
    commands.find((_, i) => d.mask & (1 << (12 + i))) ||
    (Math.max(Math.abs(x), Math.abs(y)) > 0.68
      ? Math.abs(y) > Math.abs(x)
        ? y < 0
          ? 'up'
          : 'down'
        : x < 0
          ? 'left'
          : 'right'
      : '')
  // Never use a racing turn or a held pit command as a menu command.
  if (d.waitNeutral) {
    if (move) return null
    d.waitNeutral = false
  }
  const fired = move && (move !== d.direction || now >= d.repeat)
  if (fired) d.repeat = now + (move !== d.direction ? 420 : 165)
  d.direction = move
  return fired ? move : null
}
const blank = () => ({
  throttle: 0,
  brake: 0,
  analog: false,
  steer: 0,
  boost: false,
  back: false,
  drift: false,
})
const available = () => Array.from(navigator.getGamepads?.() || [])

// poll accepts the RAF timestamp. Input acquisition can be supplied by a
// test harness without exposing game-state overrides in the browser.
export function localInputs(options, handlers, scan = available) {
  const pads = new Map(),
    held = new Set(),
    pedals = pedalTravel()
  let mode = 'closed',
    seats = [],
    stamp = 0
  const missing = () => seats.flatMap((d, i) => (d.lost ? [i] : []))
  const devices = () => seats.map((d) => d.name)
  const assigned = () => seats.slice()
  const sources = () => [...keys, ...pads.values()]
  const notify = () => handlers.changed?.()
  function clear() {
    held.clear()
    pedals.reset()
  }
  function switchTo(next) {
    clear()
    for (const d of pads.values()) {
      d.blocked = d.mask
      d.direction = ''
      d.waitNeutral =
        !!(d.mask & 0xf000) ||
        Math.max(Math.abs(d.pad.axes[0] || 0), Math.abs(d.pad.axes[1] || 0)) >
          0.68
      d.repeat = 0
      d.edge = 0
    }
    mode = next
  }
  function disconnect(index) {
    const d = pads.get(index)
    if (!d) return
    pads.delete(index)
    d.lost = true
    if (!seats.includes(d) || mode === 'closed') return
    if (mode === 'lobby') {
      // Make sure the lobby always has a usable pair.
      seats[seats.indexOf(d)] = sources().find(
        (other) => !seats.includes(other),
      )
    } else if (mode === 'race') pause(true)
    notify()
  }
  function discover(opening = false) {
    let list = []
    try {
      list = scan().filter(
        (p) => p && p.connected !== false && p.mapping === 'standard',
      )
    } catch {
      /* Permission policy can leave only the keyboard available. */
    }
    for (const [index, d] of pads)
      if (!list.some((p) => p.index === index && p.id === d.id))
        disconnect(index)
    for (const pad of list) {
      const bits = mask(pad)
      let d = pads.get(pad.index)
      if (!d) {
        const type = family(pad.id)
        d = {
          pad,
          id: pad.id,
          type,
          index: pad.index,
          name: type + ' #' + (pad.index + 1),
          mask: 0,
          blocked: 0,
          until: 0,
        }
        pads.set(pad.index, d)
        // Browsers may reveal a controller only after the first button.
        // Joining on that button must not accidentally start the race.
        if (!opening && mode === 'lobby') {
          const seat = [1, 0].find((i) => !seats[i].type)
          if (seat !== undefined) {
            seats[seat] = d
            d.blocked = bits
            notify()
          }
        }
      }
      d.pad = pad
      d.blocked &= bits
      d.edge = opening ? 0 : bits & ~d.mask & ~d.blocked
      d.mask = bits
    }
  }
  function open() {
    const fresh = mode === 'closed'
    discover(true)
    const list = [...pads.values()]
    if (fresh || !seats.length)
      seats = list.length > 1 ? list.slice(0, 2) : [keys[0], list[0] || keys[1]]
    else
      for (const i of missing())
        seats[i] = sources().find((d) => !seats.includes(d))
    switchTo('lobby')
  }
  // Selecting an occupied layout or controller swaps the other seat,
  // never giving two people the same source.
  function cycle(i, dir) {
    if (mode !== 'lobby') return
    const all = sources()
    const next = all[(all.indexOf(seats[i]) + dir + all.length) % all.length]
    if (next === seats[1 - i]) seats[1 - i] = seats[i]
    seats[i] = next
    notify()
  }
  function resume() {
    if (mode === 'closed' || missing().length) return false
    switchTo('race')
    return true
  }
  function pause(lost = false) {
    if (mode !== 'race') return
    switchTo('pause')
    handlers.pause(lost)
  }
  function action(key, seat) {
    switch (key) {
      case 'camera':
        return handlers.camera(seat)
      case 'recover':
        return handlers.recover(seat)
      case 'pit':
        return handlers.box(seat, 1)
      case 'tyre':
        return handlers.box(seat, 2)
      case 'down':
        return handlers.shift(-1, seat)
      case 'up':
        return handlers.shift(1, seat)
      case 'auto':
        return handlers.shift(2, seat)
    }
  }
  function take(source) {
    const lost = missing()
    if (!lost.length || seats.includes(source)) return false
    const seat =
      lost.find(
        (i) => seats[i].index === source.index && seats[i].id === source.id,
      ) ?? lost[0]
    seats[seat] = source
    if (source.type) source.blocked = source.mask
    notify()
    return true
  }
  function key(code, down, repeat = false, now = performance.now()) {
    if (mode === 'closed') return false
    if (!down) {
      held.delete(code)
      if (code === 'ArrowUp' || code === 'ArrowDown')
        pedals.key(code, false, now)
      return true
    }
    if (mode !== 'race') {
      if (repeat) return true
      if (mode !== 'lobby' && missing().length) {
        const source = keys.find((d) => d.gas === code)
        if (source && take(source)) return true
      }
      const cmd = {
        ArrowLeft: 'left',
        ArrowRight: 'right',
        ArrowUp: 'up',
        ArrowDown: 'down',
        Escape: 'back',
        Enter: 'confirm',
        NumpadEnter: 'confirm',
        Space: 'confirm',
      }[code]
      if (cmd) handlers.action(cmd)
      return true
    }
    if (repeat || held.has(code)) return true
    if (code === 'Escape') {
      pause()
      return true
    }
    for (let i = 0; i < 2; i++) {
      const d = seats[i]
      if (d.type) continue
      const key = Object.keys(d).find((k) => d[k] === code)
      if (!key) continue
      held.add(code)
      if (d === keys[1] && (key === 'gas' || key === 'brake'))
        pedals.key(code, true, now)
      else action(key, i)
    }
    return true
  }
  function poll(now, focused = true) {
    if (mode === 'closed') return false
    stamp = now
    const before = mode
    discover()
    if (!focused || mode !== before) return true
    for (const d of pads.values()) {
      const edge = (i) => !!(d.edge & (1 << i))
      const seat = seats.indexOf(d)
      if (mode === 'race') {
        if (seat < 0) continue
        if (edge(9)) {
          pause()
          break
        }
        for (const [k, b] of buttons) if (edge(b)) action(k, seat)
        continue
      }
      if (mode === 'lobby' && seat < 0 && edge(0)) {
        // A connected but unassigned pad can reclaim a keyboard seat.
        // A third pad cannot launch a race in somebody else's place.
        const slot = [1, 0].find((i) => !seats[i].type)
        if (slot !== undefined) {
          seats[slot] = d
          d.blocked = d.mask
          notify()
        }
        continue
      }
      if (mode === 'lobby' && seat < 0 && seats.every((s) => s.type)) continue
      if (seat < 0 && edge(0) && take(d)) continue
      if (mode !== 'lobby' && seat < 0 && !missing().length) continue
      const move = direction(d, now)
      const cmd = edge(1)
        ? 'back'
        : edge(9)
          ? mode === 'lobby'
            ? 'start'
            : 'back'
          : edge(0)
            ? 'confirm'
            : mode === 'lobby' && edge(2)
              ? 'guide'
              : mode === 'lobby' && seat >= 0 && edge(4)
                ? 'prev'
                : mode === 'lobby' && seat >= 0 && edge(5)
                  ? 'next'
                  : move
      if (cmd) handlers.action(cmd, seat, d.type)
      if (before !== mode) break
    }
    return true
  }
  function read(seat, now = performance.now()) {
    const d = seats[seat]
    if (mode !== 'race' || !d || d.lost) return blank()
    if (!d.type) {
      const drive = held.has(d.gas),
        stop = held.has(d.brake)
      const p =
        d === keys[1]
          ? pedals.read(now)
          : { throttle: drive && !stop ? 1 : 0, brake: +stop }
      return {
        throttle: p.throttle,
        brake: p.brake,
        analog: false,
        steer: +held.has(d.right) - held.has(d.left),
        boost: held.has(d.boost),
        drift: held.has(d.drift),
        back: held.has(d.back),
      }
    }
    const axis = d.pad.axes[0] || 0,
      dead = Math.min(0.95, Math.max(0, options.deadzone ?? 0.105))
    const x = Math.sign(axis) * clamp((Math.abs(axis) - dead) / (1 - dead))
    const active = (i) => !(d.blocked & (1 << i)) && value(d.pad, i) > 0.45
    const assist = seat ? (options.assist2 ?? options.assist) : options.assist
    return {
      analog: Math.abs(x) > 0.001,
      steer: assist ? Math.sign(x) * Math.abs(x) ** 1.36 : x,
      throttle: clamp((value(d.pad, 7) - 0.028) / 0.972),
      brake: clamp((value(d.pad, 6) - 0.028) / 0.972),
      boost: active(0),
      drift: active(1),
      back: active(3),
    }
  }
  function vibrate(seat, strong, weak, duration, urgent = false) {
    const d = seats[seat],
      motor = d?.pad?.vibrationActuator
    if (
      !options.rumble ||
      mode !== 'race' ||
      !motor?.playEffect ||
      d.lost ||
      (!urgent && stamp < d.until)
    )
      return
    d.until = stamp + duration
    try {
      motor
        .playEffect('dual-rumble', {
          startDelay: 0,
          duration,
          strongMagnitude: clamp(strong),
          weakMagnitude: clamp(weak),
        })
        ?.catch(() => {})
    } catch {}
  }
  function feedback(seat, p) {
    if (!p || p.retired || !seats[seat]?.type) return
    if (p.lock > 0.2 || p.spin) vibrate(seat, 0.29, 0.58, 79)
    else if (p.flat > 0.1 && p.v > 2)
      vibrate(
        seat,
        0.18 * p.flat,
        (0.25 + 0.28 * Math.sin(p.s * 2.74) ** 2) * p.flat,
        56,
      )
    else if (p.limiter) vibrate(seat, 0.09, 0.22, 48)
    else if (p.kerb > 0.02 && p.v > 4)
      vibrate(seat, 0.2 * p.kerb, 0.17 + p.kerb * 0.46, 62)
    else if (Math.abs(p.x) > 8.45 && p.v > 4) vibrate(seat, 0.105, 0.19, 85)
    else if (p.shift > 0.04) vibrate(seat, 0.18, 0.23, 53)
    else if (p.slipLoad > 0.26)
      vibrate(seat, 0.04 * p.slipLoad, p.slipLoad * 0.28, 48)
  }
  return {
    open,
    cycle,
    resume,
    overlay: (results) => switchTo(results ? 'results' : 'pause'),
    close() {
      switchTo('closed')
      pads.clear()
      seats = []
    },
    mode: () => mode,
    missing,
    devices,
    assigned,
    key,
    poll,
    read,
    feedback,
    vibrate,
    disconnect,
    blur() {
      clear()
      pause()
    },
  }
}
