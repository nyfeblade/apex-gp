import assert from 'node:assert/strict'
import { controller } from './pads.js'
import { localInputs } from './local-input.js'

// Exercise the same binding and edge detection path as the browser, with
// fresh snapshots on each poll and gaps in the device list.
function pad(index, id = 'Xbox Wireless Controller') {
  const rumble = []
  return {
    index,
    id,
    rumble,
    mapping: 'standard',
    connected: true,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
    vibrationActuator: { playEffect: (...args) => rumble.push(args) },
  }
}
const sony = 'DualSense Wireless Controller'
const wasd = 'Keyboard · WASD',
  arrows = 'Keyboard · Arrows'
let now = 0,
  connected = [],
  events = []
const handlers = Object.fromEntries(
  ['action', 'pause', 'camera', 'recover', 'box', 'shift'].map((name) => [
    name,
    (...args) => events.push([name, ...args]),
  ]),
)
const io = localInputs({ assist: 0, deadzone: 0.1, rumble: 1 }, handlers, () =>
  connected.map(
    (p) =>
      p && {
        ...p,
        axes: [...p.axes],
        buttons: p.buttons.map((b) => ({ ...b })),
      },
  ),
)
const tick = (dt = 16) => io.poll((now += dt))
const button = (p, i, v = 1) => {
  p.buttons[i] = { value: v, pressed: v > 0.53 }
}
const tap = (p, i) => {
  button(p, i)
  tick()
  button(p, i, 0)
  tick()
}
const key = (k, down = true) => io.key(k, down, false, now)
const near = (n, expected) =>
  assert.ok(Math.abs(n - expected) < 1e-6, n + ' != ' + expected)
const check = (expected) => {
  assert.deepEqual(events, expected)
  events = []
}
assert.equal(tick(), false)
assert.equal(key('KeyW'), false)

// No keyboard ghost controls across seats. The arrow pedal can ramp up or
// lift while WASD uses direct pedal pressure independently.
io.open()
assert.deepEqual(io.devices(), [wasd, arrows])
assert(io.resume())
key('KeyW')
key('ArrowLeft')
key('KeyD')
assert.equal(io.read(0, now).throttle, 1)
assert.equal(io.read(1, now).throttle, 0)
assert.equal(io.read(1, now).steer, -1)
assert.equal(io.read(0, now).steer, 1)
key('ArrowUp')
tick(120)
assert(io.read(1, now).throttle > 0.3 && io.read(1, now).throttle < 0.5)
key('KeyS')
tick(120)
assert.equal(io.read(0, now).brake, 1)
assert.equal(io.read(0, now).throttle, 0)
assert.equal(io.read(1, now).throttle, 1)
key('KeyS', false)
key('ArrowDown')
tick(130)
assert.equal(io.read(0, now).throttle, 1)
assert.equal(io.read(1, now).brake, 1)
assert.equal(io.read(1, now).throttle, 0)
key('KeyQ')
key('KeyU')
key('KeyJ')
key('KeyJ')
key('KeyG')
key('KeyO')
key('KeyR')
key('KeyT')
key('KeyK')
check([
  ['shift', -1, 0],
  ['shift', 1, 1],
  ['shift', -1, 1],
  ['shift', 2, 0],
  ['camera', 1],
  ['recover', 0],
  ['box', 0, 2],
  ['box', 1, 1],
])
key('ShiftLeft')
key('Enter')
assert(
  io.read(0).drift &&
    !io.read(1).drift &&
    io.read(1).boost &&
    !io.read(0).boost,
)
io.blur()
io.blur()
check([['pause', false]])
io.overlay(false)
key('ArrowUp')
key('Enter')
check([
  ['action', 'up'],
  ['action', 'confirm'],
])
assert(io.resume())
assert.equal(io.read(0, now).steer, 0)
assert.equal(io.read(1, now).brake, 0)
io.open()
io.cycle(1, 1)
assert.deepEqual(io.devices(), [arrows, wasd])
io.overlay(true)
io.open()
assert.deepEqual(io.devices(), [arrows, wasd])
io.close()

const a = pad(0),
  b = pad(2, sony),
  spare = pad(3)
connected = [a, null, b, spare]
button(a, 0)
io.open()
const pair = io.devices()
assert(pair[0].startsWith('Xbox') && pair[1].startsWith('PS5'))
tick()
tap(spare, 0)
tap(spare, 9)
check([])
button(a, 0, 0)
tick()
tap(a, 5)
tap(b, 4)
check([
  ['action', 'next', 0, 'Xbox'],
  ['action', 'prev', 1, 'PS5'],
])
for (let i = 0; i < 20; i++) {
  io.cycle(i % 2, i % 3 === 0 ? -1 : 1)
  assert.equal(new Set(io.assigned()).size, 2)
}
io.close()
io.open()
assert(io.resume())
a.axes[0] = -0.55
b.axes[0] = 1
button(a, 7, 0.514)
button(b, 6, 1)
button(a, 0)
button(b, 1)
button(a, 4)
button(b, 5)
button(spare, 9)
tick()
tick()
near(io.read(0).steer, -0.5)
near(io.read(1).steer, 1)
near(io.read(0).throttle, 0.5)
near(io.read(0).brake, 0)
near(io.read(1).throttle, 0)
near(io.read(1).brake, 1)
assert(io.read(0).boost && !io.read(0).drift)
assert(io.read(1).drift && !io.read(1).boost)
check([
  ['shift', -1, 0],
  ['shift', 1, 1],
])
io.feedback(1, { lock: 0.35 })
assert.equal(a.rumble.length, 0)
assert.equal(b.rumble.length, 1)
tap(b, 11)
tap(a, 2)
tap(b, 12)
tap(a, 15)
check([
  ['recover', 1],
  ['camera', 0],
  ['box', 1, 1],
  ['box', 0, 2],
])
tap(a, 9)
tick(520)
check([['pause', false]])
assert.equal(io.read(0).throttle, 0)
assert.equal(io.read(1).brake, 0)
assert(io.resume())
assert(!io.read(0).boost && !io.read(1).drift)
button(a, 0, 0)
button(b, 1, 0)
tick()

// Losing a pad pauses once. Keeping the same index with a new device
// cannot silently transfer control. Takeover consumes the join button.
connected[0] = null
tick()
tick()
check([['pause', true]])
assert.deepEqual(io.missing(), [0])
assert(!io.resume())
tap(b, 0)
assert.deepEqual(io.missing(), [0])
check([['action', 'confirm', 1, 'PS5']])
const replacement = pad(0, sony)
connected[0] = replacement
tick()
assert(!io.resume())
button(replacement, 0)
tick()
check([])
assert(io.resume())
assert(!io.read(0).boost)
button(replacement, 0, 0)
tick()
button(replacement, 0)
tick()
assert(io.read(0).boost)
connected[2] = pad(2, 'Xbox')
tick()
check([['pause', true]])
assert.deepEqual(io.missing(), [1])
key('KeyW')
assert(io.resume())
assert.equal(io.devices()[1], wasd)
key('KeyW')
assert.equal(io.read(1, now).throttle, 1)
connected[0] = null
tick()
key('KeyW')
assert.deepEqual(io.missing(), [0])
key('ArrowUp')
assert.deepEqual(io.devices(), [arrows, wasd])
assert(io.resume())
check([['pause', true]])
io.close()
assert(!tick())

// Joining from a fresh browser, then losing both controllers, including
// two of the same family, must preserve the seat of either returning user.
connected = []
io.open()
const c = pad(0),
  d = pad(1)
connected = [c]
tap(c, 0)
assert.equal(io.devices()[0], wasd)
assert(io.devices()[1].startsWith('Xbox'))
connected.push(d)
tap(d, 0)
check([])
assert(io.resume())
io.disconnect(0)
io.disconnect(1)
assert.deepEqual(io.missing(), [0, 1])
check([['pause', true]])
tap(c, 0)
assert.deepEqual(io.missing(), [0])
tap(d, 0)
assert.deepEqual(io.missing(), [])
assert(io.resume())
assert.equal(io.assigned()[0].index, 1)
io.overlay(true)
io.open()
assert.equal(io.assigned()[0].index, 1)
io.close()

const blocked = localInputs({}, handlers, () => {
  throw Error('Gamepads disabled')
})
blocked.open()
assert.deepEqual(blocked.devices(), [wasd, arrows])
console.log(
  'Local keyboard, Xbox and DualSense bindings, analogue isolation, disconnects and reconnects verified',
)

// A controller can already have Start or A held on the first frame.
// Accept held analogue input immediately, but launch only on a new press.
{
  let list = []
  const startEdges = []
  const saved = Object.fromEntries(
    ['document', 'window', 'navigator'].map((key) => [
      key,
      Object.getOwnPropertyDescriptor(globalThis, key),
    ]),
  )
  const install = (key, value) =>
    Object.defineProperty(globalThis, key, { value, configurable: true })
  try {
    install('window', { addEventListener() {} })
    install('document', {
      getElementById: () => ({}),
      hasFocus: () => true,
    })
    install('navigator', { getGamepads: () => list })
    const menu = controller({}, (event, data) => {
      if (event === 'poll' && (data.edge(0) || data.edge(9)))
        startEdges.push(data.edge(0) ? 0 : 9)
    })
    const xbox = pad(0),
      ps5 = pad(1, sony)
    button(xbox, 0)
    button(xbox, 7, 0.73)
    list = [xbox]
    menu.poll(0)
    assert.ok(menu.state.throttle > 0.7)
    menu.poll(16)
    button(ps5, 9)
    list = [xbox, ps5]
    menu.poll(32)
    assert.deepEqual(startEdges, [])
    button(ps5, 9, 0)
    button(xbox, 0, 0)
    menu.poll(48)
    button(ps5, 9)
    menu.poll(64)
    menu.poll(80)
    button(xbox, 0)
    menu.poll(96)
    assert.deepEqual(startEdges, [9, 0])
    list = []
    menu.poll(112)
    list = [xbox]
    menu.poll(128)
    button(xbox, 0, 0)
    menu.poll(144)
    button(xbox, 0)
    menu.poll(160)
    assert.deepEqual(startEdges, [9, 0, 0])
  } finally {
    for (const [key, desc] of Object.entries(saved))
      if (desc) Object.defineProperty(globalThis, key, desc)
      else delete globalThis[key]
  }
  console.log('Pre-held launch buttons ignored, fresh presses verified')
}
