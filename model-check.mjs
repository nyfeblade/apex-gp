// Validate actual mesh data with the same rigs as the browser. Canvas calls
// are stubbed here because this pass checks geometry, not the painted pixels.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { inflateRawSync } from 'node:zlib'
import { face } from './story-faces.js'
import * as T from 'three'
import { actor } from './story-actors.js'
import { storyProps } from './story-props.js'
import { marshals } from './marshal.js'
import { garage, colors } from './car.js'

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
const scene = new T.Scene()
const flags = marshals(scene)
flags({ sc: 1, scX: 0, scS: 64, elapsed: 1, player: { s: 58 } })
const safety = scene.getObjectByName('Safety car')
assert(safety?.visible)
safety.updateMatrixWorld(true)
const tyres = safety.children.filter((o) => o.isGroup)
assert.equal(tyres.length, 4)
for (const part of safety.children) {
  if (!part.isMesh || part.material.transparent) continue
  part.geometry.computeBoundingBox()
  assert(
    part.geometry.boundingBox.clone().applyMatrix4(part.matrix).min.y > 0.065,
    'safety car body or arch through road',
  )
}
for (const wheel of tyres) {
  const y = new T.Vector3()
  let lowest = Infinity
  for (const mesh of wheel.children) {
    const a = mesh.geometry.attributes.position
    for (let i = 0; i < a.count; i++) {
      y.fromBufferAttribute(a, i)
        .applyMatrix4(mesh.matrix)
        .applyMatrix4(wheel.matrix)
      lowest = Math.min(lowest, y.y)
    }
  }
  assert(Math.abs(lowest) < 0.006, 'safety car tyre contact')
}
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
const player = factory.create()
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
  player.inSeat(true)
  assert(!player.helmet.visible)
  player.inSeat(false)
  assert(player.helmet.visible)
  validate(player.root, 'driver ' + i)
  const other = factory.create(color)
  for (const distance of [6, 40]) {
    other.move(55, 0, 0.02, distance)
    validate(other.root, 'rival ' + i)
    for (const wheel of Object.values(other.wheels)) {
      assert(wheel.children.find((o) => o.geometry.type === 'PlaneGeometry'))
    }
  }
}
console.log(
  visited.size +
    ' unique meshes checked for finite geometry, valid indices and transforms',
)
