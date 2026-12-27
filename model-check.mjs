import { checkShutter } from './shutter-check.mjs'
import { checkSeat } from './seat-check.mjs'
import { checkRain } from './rain-check.mjs'
import { checkRearWing } from './rear-wing-check.mjs'
import { frameCar } from './studio.js'
import { checkCockpit } from './cockpit-check.mjs'
// Validate actual mesh data with the same rigs as the browser. Canvas calls
// are stubbed here because this pass checks geometry, not the painted pixels.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { inflateRawSync } from 'node:zlib'
import { MeshBVH } from 'three-mesh-bvh'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { pitCorner } from './pit-upright.js'
import { wheelTeam } from './stop-motion.js'
import { face } from './story-faces.js'
import * as T from 'three'
import { actor } from './story-actors.js'
import { storyProps } from './story-props.js'
import { marshals } from './marshal.js'
import { length } from './base.js'
import { checkTyres } from './tyre-check.mjs'
import { garage, colors } from './car.js'

checkShutter()
const blank = () => {}
const noPaint = new Proxy(
  {
    createRadialGradient: () => ({ addColorStop: blank }),
    createLinearGradient: () => ({ addColorStop: blank }),
    measureText: (text) => ({ width: String(text).length * 12 }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
  },
  { get: (obj, key) => obj[key] ?? blank },
)
const canvas = () => ({
  width: 128,
  height: 128,
  getContext: () => noPaint,
  addEventListener: blank,
  removeEventListener: blank,
})
globalThis.document = { createElement: canvas, createElementNS: canvas }
globalThis.DATA = {
  car: readFileSync('media/car.dat').toString('base64'),
  faceRig: readFileSync('media/face-rig.dat').toString('base64'),
}
const mask = JSON.parse(readFileSync('face-source/occlusion.json'))
const packed = Buffer.from(DATA.faceRig, 'base64')
assert.equal(
  createHash('sha256').update(packed).digest('hex'),
  mask.rig,
  'rebake occlusion for this face rig',
)
const geometry = JSON.parse(inflateRawSync(packed))
for (const who of ['mara', 'nico']) {
  assert.equal(mask[who].length, geometry[who].skin.pos.length / 3)
  assert(mask[who].every((v) => Number.isInteger(v) && v >= 0 && v <= 255))
  assert(Math.max(...mask[who]) > 128 && Math.min(...mask[who]) < 15)
}
const textures = new Proxy(
  {},
  { get: (obj, key) => (obj[key] ??= new T.Texture(canvas())) },
)
const visited = new Set()
function validate(root, label) {
  root.updateMatrixWorld(true)
  root.traverse((part) => {
    assert(
      part.matrixWorld.elements.every(Number.isFinite),
      label + ' transform',
    )
    if (!part.isMesh) return
    const g = part.geometry
    if (visited.has(g) && g.attributes.position.usage !== T.DynamicDrawUsage)
      return
    visited.add(g)
    for (const [key, attribute] of Object.entries(g.attributes)) {
      assert(attribute.array.every(Number.isFinite), label + ' invalid ' + key)
    }
    const n = g.attributes.position.count
    if (g.index)
      assert(
        g.index.array.every((i) => i < n),
        label + ' invalid index',
      )
    assert(n > 0, label + ' empty mesh')
  })
}
// Sweep the actual service copies over each complete upright. Test seated
// contact as well as clearance while pulling, rotating and refitting.
function checkCorner(real, name, detailed) {
  const front = name.startsWith('Front'),
    s = name.endsWith('R') ? 1 : -1
  const root = new T.Group()
  const { prepare, assembly } = pitCorner(root, front, s, detailed)
  const unit = real.clone(true)
  prepare(unit)
  const wheel = {
    front,
    s,
    real: real.clone(),
    old: { unit },
    fresh: { unit: unit.clone(true) },
    captureSpin: 1.7,
  }
  const barrel = unit.children.find(
    (o) => o.geometry.name === 'Open wheel barrel',
  )
  assert(barrel)
  validate(unit, 'carried wheel')
  validate(root, 'brake')
  const all = unit.children.map((o) => {
    o.updateMatrix()
    const g = o.geometry.clone().applyMatrix4(o.matrix)
    for (const name in g.attributes)
      if (name !== 'position') g.deleteAttribute(name)
    return g
  })
  const merged = mergeGeometries(all)
  merged.boundsTree = new MeshBVH(merged)
  assembly.updateMatrix()
  const drum = new MeshBVH(
    assembly.geometry.clone().applyMatrix4(assembly.matrix),
  )
  const q = new T.Matrix4()
  const rig = {
    gun() {
      return [new T.Vector3(), new T.Vector3()]
    },
    mechanic() {},
  }
  const x = (front ? 0.835 : 0.808) * s,
    z = front ? -1.721 : 1.804
  const lag = (front ? 0 : 0.067) + (s > 0 ? (front ? 0.039 : 0.018) : 0)
  let tested = 0
  for (let i = 35; i <= 150; i++) {
    const time = i / 120 + lag
    if (!wheelTeam(rig, wheel, time, 0.105)) continue
    for (const { unit } of [wheel.old, wheel.fresh]) {
      const pos = unit.position.clone().sub(new T.Vector3(x, 0.47, z))
      // Permit face contact at the seat. Move 0.05 mm along the axle to
      // distinguish coplanar mounting surfaces from a penetrating triangle.
      pos.x += s * 0.00005
      q.compose(pos, unit.quaternion, unit.scale)
      assert(
        !drum.intersectsGeometry(merged, q),
        name + ' wheel intersects brake at ' + time,
      )
      tested++
    }
  }
  assert.equal(tested, 230)
  q.makeTranslation(-s * 0.0001, 0, 0)
  assert(drum.intersectsGeometry(merged, q), name + ' missed mounting face')
}

const scene = new T.Scene()
const flags = marshals(scene)
// A local caution applies to the post carrying that bit, including the
// opposite side of the course when a second driver is in view.
function checkLocalSignals() {
  const posts = scene.children.filter((o) =>
    o.getObjectByName('Marshal light panel'),
  )
  assert.equal(posts.length, 30)
  const signal = (i) => posts[i].getObjectByName('Marshal light panel').material
  const cloth = (i) => posts[i].getObjectByName('Signal flag')
  const state = { player: { s: 0 }, elapsed: 1, flagMask: 0, green: 0 }
  flags(state)
  const off = signal(0)
  assert(!cloth(0).parent.visible)
  assert(!posts[15].visible)
  state.flagMask = 1 | (1 << 15)
  state.player2 = { s: length / 2 }
  flags(state)
  const yellow = signal(0)
  assert.notEqual(yellow, off)
  assert(posts[15].visible)
  assert.equal(signal(15), yellow)
  assert.equal(signal(1), off)
  assert(!cloth(1).parent.visible)
  for (const id of [0, 15]) {
    assert(cloth(id).parent.visible)
    assert.equal(cloth(id).material.color.getHex(), 0xffcf09)
  }
  state.green = 2.2
  state.flagMask = 1 << 15
  flags(state)
  const green = signal(0)
  assert.notEqual(green, off)
  assert.notEqual(green, yellow)
  assert.equal(cloth(0).material.color.getHex(), 0x13e175)
  assert.equal(signal(15), yellow)
  assert.equal(cloth(15).material.color.getHex(), 0xffcf09)
  flags(null)
  assert(posts.every((post) => !post.visible))
  flags({ player: { s: 0 }, elapsed: 0, flagMask: 0 })
}
checkLocalSignals()
function checkFlagStation() {
  scene.updateMatrixWorld(true)
  // Check the real railings, screen and platform in local station space.
  // Raise the boots a hair so seated soles do not count as penetration.
  const lower = scene.getObjectByName('Marshal boots and trousers'),
    person = lower.parent,
    platform = person.parent,
    hand = person.getObjectByName('Marshal grip'),
    pole = person.getObjectByName('Flagstaff'),
    flag = person.getObjectByName('Signal flag')
  const feet = lower.matrixWorld.clone()
  const fingers = hand.children.find((o) => o.isMesh)
  const hold = new MeshBVH(fingers.geometry.clone())
  const poleInHand = fingers.matrixWorld
    .clone()
    .invert()
    .multiply(pole.matrixWorld)
  // Palm sits flush against the outer surface. Reduce the radius by
  // a tenth of a millimetre to distinguish touch from penetration.
  const core = pole.geometry
    .clone()
    .scale(1 - 0.0001 / 0.0145, 1, 1 - 0.0001 / 0.0145)
  assert(!hold.intersectsGeometry(core, poleInHand), 'Flagstaff through glove')
  assert(
    hold.closestPointToGeometry(pole.geometry, poleInHand).distance < 0.0001,
  )
  const solids = platform.children
    .filter((o) => o.isMesh)
    .map((o) => ({
      tree: new MeshBVH(o.geometry.clone()),
      inverse: o.matrixWorld.clone().invert(),
    }))
  const sample = (elapsed, state = 1) => {
    flags({
      flagMask: state === 1 ? 1 : 0,
      green: state === 2,
      player: { s: 0 },
      elapsed,
    })
    platform.updateMatrixWorld(true)
  }
  const check = new T.Matrix4(),
    local = new T.Matrix4(),
    point = new T.Vector3(),
    prev = new T.Vector3()
  let cuffClearance = Infinity,
    hits = new Map(),
    minimum = Infinity,
    maximum = 0
  const track = new T.Matrix4().copy(platform.matrixWorld).invert()
  for (let j = 0; j <= 480; j++) {
    const state = j < 120 ? 0 : j < 340 ? 1 : 2
    const t = j / 120
    sample(t, state)
    assert.equal(pole.parent.visible, state !== 0)
    assert.deepEqual(lower.matrixWorld.elements, feet.elements)
    person.traverseVisible((o) => {
      if (!o.isMesh) return
      if (j > 0 && o.parent === lower) return
      if (o === flag) {
        o.geometry.boundingBox = null
      } else if (!o.geometry.boundsTree)
        o.geometry.boundsTree = new MeshBVH(o.geometry, { indirect: true })
      local.copy(o.matrixWorld)
      if (o.parent === lower) local.elements[13] += 0.0001
      for (const { tree, inverse } of solids) {
        if (
          tree.intersectsGeometry(
            o.geometry,
            check.multiplyMatrices(inverse, local),
          )
        ) {
          const label = o.parent.name || o.name || 'mesh ' + o.id
          if (!hits.has(label)) hits.set(label, [j, 0])
          hits.get(label)[1]++
        }
      }
      if (o.parent === lower && j === 0) {
        const a = o.geometry.attributes.position
        check.multiplyMatrices(track, o.matrixWorld)
        for (let k = 0; k < a.count; k++) {
          point.fromBufferAttribute(a, k).applyMatrix4(check)
          minimum = Math.min(minimum, point.y)
          if (point.y < 0.124) maximum = Math.max(maximum, Math.abs(point.x))
        }
      }
    })
    if (!state) continue
    const half = pole.geometry.parameters.height / 2
    const contact = point
      .setFromMatrixPosition(hand.matrixWorld)
      .applyMatrix4(check.copy(pole.matrixWorld).invert())
    assert(
      Math.hypot(contact.x, contact.z) < 1e-6 && Math.abs(contact.y) < half,
    )
    for (const sleeve of hand.parent.children.filter((o) => o.isMesh)) {
      // Project the whole cuff, including its inner surface, onto the
      // shaft axis. A surface test alone can miss a buried handle.
      if (!sleeve.geometry.boundingBox) sleeve.geometry.computeBoundingBox()
      const limit = sleeve.geometry.boundingBox
        .clone()
        .applyMatrix4(
          check.copy(pole.matrixWorld).invert().multiply(sleeve.matrixWorld),
        ).min.y
      cuffClearance = Math.min(cuffClearance, limit - half)
    }
    const a = flag.geometry.attributes.position
    check.copy(pole.matrixWorld).invert().multiply(flag.matrixWorld)
    for (let k = 0; k < 25; k++) {
      point.fromBufferAttribute(a, k).applyMatrix4(check)
      assert(Math.abs(point.y) < half && Math.hypot(point.x, point.z) < 0.0145)
      for (let h = 25 + k; h < a.count; h += 25) {
        point.fromBufferAttribute(a, h)
        prev.fromBufferAttribute(a, h - 25)
        assert(Math.abs(point.distanceTo(prev) - 0.039) < 1e-6)
      }
    }
  }
  assert(Math.abs(minimum - 0.122) < 1e-6 && maximum < 0.265, 'Marshal footing')
  assert.equal(
    hits.size,
    0,
    'Rail or screen through marshal ' + JSON.stringify([...hits]),
  )
  assert(cuffClearance > 0.002, 'Flagstaff inside sleeve')
  console.log(
    'Local yellow and green signals, stance, platform clearance, grip and flag attachment verified at 120 Hz',
  )
  sample(1.53)
  const repeat = flag.geometry.attributes.position.array.slice()
  sample(3.98)
  sample(1.53)
  assert.deepEqual(flag.geometry.attributes.position.array, repeat)
}
checkFlagStation()
storyProps(scene)
for (const name of ['mara', 'nico']) {
  const portrait = face(name)
  const sockets = []
  for (const part of portrait.root.children) {
    if (!part.material) continue
    const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' }
    part.material.onBeforeCompile(shader)
    if (shader.uniforms.topLid) sockets.push(shader.uniforms)
  }
  assert.equal(sockets.length, 2)
  for (const blink of [0, 0.5, 1, 0.7, 0]) {
    portrait.act({
      blink,
      eyeX: blink * 2 - 1,
      eyeY: 1 - blink * 2,
      open: blink * 0.65,
    })
    portrait.root.updateMatrixWorld(true)
    for (const { orbit, topLid, lowerLid } of sockets) {
      assert(orbit.value.elements.every(Number.isFinite))
      for (const k of [lowerLid, topLid])
        assert(k.value.toArray().every(Number.isFinite))
      const opening = topLid.value.x - lowerLid.value.x
      if (!blink) assert(opening > 5 && opening < 11, 'neutral aperture')
      if (blink === 1)
        assert(opening < 1.0, 'lid shade should follow the blink')
    }
  }
  const cast = actor(scene, name)
  cast.step(null, 1)
  validate(cast.body, name)
}
validate(scene, 'race control and garage')
const factory = garage(textures)
checkTyres(factory, colors)
checkRearWing(factory)
checkRain(factory)
checkSeat(factory, colors)
const player = factory.create()
// Check both lenses against the actual car, independent of the reference
// points used for framing. Sample the screen-space extremes of each mesh.
function checkFraming() {
  player.move(0, 0, 0)
  player.root.updateMatrixWorld(true)
  const corners = []
  player.root.traverseVisible((part) => {
    if (!part.isMesh || part.name === 'Ground occlusion') return
    const p = part.geometry.attributes.position
    const sample = new T.Vector3()
    const stride = Math.max(1, Math.floor(p.count / 128))
    for (let i = 0; i < p.count; i += stride) {
      sample.fromBufferAttribute(p, i).applyMatrix4(part.matrixWorld)
      corners.push(sample.clone())
    }
  })
  assert(corners.length > 500)
  const camera = new T.PerspectiveCamera(),
    q = new T.Vector3()
  for (const [w, h] of [
    [390, 844],
    [1920, 1080],
    [3440, 1440],
  ]) {
    for (const r of [7.48, 9.961]) {
      const angle = r > 8 ? 0.63 : 0
      const origin = r > 8 ? new T.Vector3(140, 3, 75) : new T.Vector3()
      const model = new T.Matrix4().makeRotationY(angle).setPosition(origin)
      for (const phi of [0.002, 0.219, 0.59, 1.43])
        for (let i = 0; i < 16; i++) {
          const theta = (i * Math.PI) / 8
          frameCar(camera, { theta, phi, zoom: 1 }, r, origin, angle, w, h)
          const projection = camera.projectionMatrix
            .clone()
            .multiply(camera.matrixWorldInverse)
            .multiply(model)
          for (const point of corners) {
            q.copy(point).applyMatrix4(projection)
            if (!(
              Math.abs(q.x) < 0.995 &&
              Math.abs(q.y) < 0.94 &&
              Math.abs(q.z) < 1
            ))
              assert.fail(
                'Inspector crops ' +
                  [w, h, r, theta, phi, point.toArray(), q.toArray()].join(' '),
              )
          }
        }
    }
  }
  console.log('Studio and trackside car framing checked from 384 views')
}
checkFraming()
checkCockpit(player)
for (const [name, wheel] of Object.entries(player.wheels))
  checkCorner(wheel, name, true)
let hoop
player.root.traverse((o) => {
  if (o.geometry?.name === 'Continuous halo') hoop = o.geometry
})
assert(hoop?.index, 'missing continuous halo')
const rail = hoop.attributes.position
// A separate pair of mirrored tubes can have matching silhouettes while
// showing a split highlight. Require the same vertices on both flanks.
const joins = new Map()
for (let i = 0; i < hoop.index.count; i += 3) {
  const tri = [0, 1, 2].map((j) => hoop.index.getX(i + j))
  const x = tri.map((j) => rail.getX(j))
  const flank =
    (Math.min(...x) < -0.002 ? 1 : 0) | (Math.max(...x) > 0.002 ? 2 : 0)
  for (const j of tri)
    if (Math.abs(rail.getX(j)) < 0.0005)
      joins.set(j, (joins.get(j) ?? 0) | flank)
}
assert(
  joins.size >= 12 && [...joins.values()].every((f) => f === 3),
  'halo centre must be shared',
)
for (const [i, color] of colors.entries()) {
  factory.livery(color)
  player.move(0, 0.24 * (i % 2 ? -1 : 1), 0.25)
  assert.equal(player.team, i)
  const seat = player.root.getObjectByName('Driver and restraints')
  assert(seat.visible)
  player.inSeat(true)
  assert(!seat.parent.visible)
  assert(!player.helmet.visible)
  player.inSeat(false)
  assert(player.helmet.visible && seat.parent.visible)
  validate(player.root, 'driver ' + i)
  const other = factory.create(color)
  const steering = other.root.getObjectByName('Race steering')
  assert(steering)
  if (i === 0) {
    const vacant = factory.create(color, 27, true)
    vacant.move(0, 0, 0)
    assert(!vacant.root.getObjectByName('Driver and restraints'))
    const rim = vacant.root.getObjectByName('Race steering')
    assert(
      rim.geometry.attributes.position.count <
        steering.geometry.attributes.position.count,
      'garage steering wheel must omit the driver’s fingers',
    )
  }
  for (const angle of [-0.21, 0.21]) {
    other.move(42, angle, 0.02, 5)
    assert.equal(steering.rotation.z, angle * 7.5)
    validate(other.root, 'close steering ' + i)
  }
  for (const distance of [6, 40]) {
    other.move(55, 0, 0.02, distance)
    assert.equal(steering.parent.parent.visible, distance === 6)
    const driver = other.root.getObjectByName('Driver and restraints')
    assert.equal(driver.visible, distance === 6)
    validate(other.root, 'rival ' + i)
    if (i === 0)
      for (const [name, wheel] of Object.entries(other.wheels))
        checkCorner(wheel, name, false)
    for (const wheel of Object.values(other.wheels)) {
      assert(wheel.children.find((o) => o.geometry.type === 'PlaneGeometry'))
    }
  }
}
console.log(
  'Brake and wheel mesh clearance verified at 120 Hz for all four corners on player and both rival detail levels',
)
console.log(
  visited.size +
    ' unique meshes checked for finite geometry, valid indices and transforms',
)
