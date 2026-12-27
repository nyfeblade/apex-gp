// Use the assembled car. A pose can be individually valid yet still cut
// through the seat cushion, grip or paddle at an intermediate steering angle.
import assert from 'node:assert/strict'
import * as T from 'three'
import { MeshBVH } from 'three-mesh-bvh'

import { driverDisplay } from './wheel-display.js'

// Exercise the same dynamic glyph buffers and indicators as the assembled
// cars. Two pilots can view independent live or rewound states simultaneously.
function checkTelemetry() {
  function driver() {
    const group = new T.Group()
    let lights
    const write = driverDisplay(group, (...values) => {
      lights = values
    })
    const screen = group.getObjectByName('Telemetry LCD')
    const g = screen.geometry
    const read = () => {
      const count = g.drawRange.count
      assert(
        count > 0 && count <= g.index.count && count % 6 === 0,
        'LCD quad budget',
      )
      const values = Object.values(g.attributes).flatMap((a) =>
        Array.from(a.array.subarray(0, ((count * 2) / 3) * a.itemSize)),
      )
      assert(values.every(Number.isFinite), 'invalid LCD data')
      return [count, ...values]
    }
    return {
      write,
      read,
      atlas: screen.material.map,
      revision: () => g.attributes.position.version,
      lamps: () => lights,
    }
  }
  const a = driver(),
    b = driver()
  assert.equal(a.atlas, b.atlas)
  const textureVersion = a.atlas.version
  const p = {
    gear: 6,
    v: 70,
    s: 20,
    rpm: 10980,
    boost: 36,
    throttle: 0.55,
    pressure: 0,
    wear: 0.29,
    laps: 1,
    rank: 8,
    compound: 1,
    temperature: 98,
  }
  a.write()
  const parked = a.read()
  a.write(p)
  const previous = a.read()
  const revision = a.revision()
  a.write({ ...p })
  assert.equal(a.revision(), revision, 'static frame uploaded twice')
  b.write({ ...p, gear: 3, rank: 2, v: 45, requested: true })
  const second = b.read()
  assert.notDeepEqual(previous, second)
  // Verify each visible field changes the actual display, not just its cache.
  for (const state of [
    { gear: 7 },
    { reverse: true },
    { rpm: 11000 },
    { v: 72 },
    { manual: true },
    { boost: 15 },
    { firing: true },
    { throttle: 0.25 },
    { pressure: 0.8 },
    { wear: 0.94 },
    { laps: 2 },
    { rank: 12 },
    { compound: 0 },
    { temperature: 116 },
    { flag: 1 },
    { requested: 1 },
    { pit: 1 },
    { limiter: true },
    {
      rpm: 12390,
      v: 92,
      gear: 8,
      boost: 100,
      laps: 101,
      pressure: 1,
      throttle: 1,
      temperature: 119,
      wear: 0,
      flag: 1,
      rank: 11,
    },
  ]) {
    a.write({ ...p, ...state })
    assert.notDeepEqual(a.read(), previous, JSON.stringify(state))
  }
  assert.equal(a.lamps()[0], 15)
  assert(a.lamps()[2], 'missing caution lamp')
  a.write({ ...p, retired: true })
  assert.equal(a.lamps()[0], 0)
  assert(a.lamps()[3] && a.lamps()[5], 'engine-off indication')
  a.write()
  assert.deepEqual(a.read(), parked)
  a.write(p)
  assert.deepEqual(a.read(), previous, 'LCD rewind')
  assert.deepEqual(b.read(), second, 'second driver state leaked')
  assert.equal(a.atlas.version, textureVersion, 'LCD atlas re-uploaded')
  console.log(
    'Split telemetry, independent readouts, warning lamps and rewind verified',
  )
}

export function checkCockpit(player) {
  checkTelemetry()
  // Transparent overlays must preserve the opaque backing's car mask,
  // even when the telemetry is lit all the way to full opacity.
  for (const layer of [
    'Telemetry LCD',
    'Display cover',
    'Control legends and lamps',
  ]) {
    const material = player.root.getObjectByName(layer).material
    assert.equal(material.depthWrite, false, layer)
    assert.equal(material.blending, T.CustomBlending, layer)
    assert.equal(material.blendSrcAlpha, T.ZeroFactor, layer)
    assert.equal(material.blendDstAlpha, T.OneFactor, layer)
  }
  const car = player.car
  const find = (name) => {
    const o = car.getObjectByName(name)
    assert(o, name)
    return o
  }
  player.move(0, 0, 0)
  car.updateMatrixWorld(true)
  const eye = new T.PerspectiveCamera(77.6, 16 / 9, 0.161, 2300)
  eye.position.set(0, 0.785, -0.018)
  eye.lookAt(0, -0.955, -25)
  eye.updateMatrixWorld(true)
  assert.equal(player.mirrors.length, 2)
  for (const glass of player.mirrors) {
    const s = Math.sign(glass.position.x)
    const { position, uv } = glass.geometry.attributes
    assert(
      uv.array.every((u) => u > 0 && u < 1),
      'mirror samples beyond camera',
    )
    const p = new T.Vector3()
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i)
        .applyMatrix4(glass.matrixWorld)
        .project(eye)
      assert(
        p.x * s > 0.55 && p.x * s < 1 && Math.abs(p.y) < 0.45,
        'glass outside cockpit view',
      )
    }
    const view = glass.getObjectByName('Reflection')
    const other = new T.Vector3(s * 2.65, 0.49, 4.5).project(view)
    assert(
      Math.max(Math.abs(other.x), Math.abs(other.y)) < 0.9,
      'blind on passing side',
    )
    const across = new T.Vector3(-s * 2.65, 0.49, 4.5).project(view)
    assert(Math.abs(across.x) > 1, 'incorrect mirror direction')
    const mid = Math.floor(uv.count / 2)
    assert(uv.getX(mid - 1) > uv.getX(mid + 1), 'reflection not reversed')
  }

  const fixed = [
    'Wheel hardware',
    'Wheel shell',
    'Cockpit padding',
    'Seat insert',
    'Knees',
  ].map(find)
  const cloth = [
    'Left sleeve',
    'Right sleeve',
    'Grip fingers',
    'Thumb panels',
  ].map(find)
  const paddles = ['Downshift', 'Upshift'].map(find)
  for (const hand of paddles) cloth.push(hand.getObjectByName('Index glove'))
  for (const hand of paddles) {
    const finger = hand.getObjectByName('Index glove')
    const blade = hand.getObjectByName('Shift blade')
    const distance = new MeshBVH(blade.geometry.clone()).closestPointToGeometry(
      finger.geometry,
      blade.matrix.clone().invert(),
    )
    assert(
      distance && distance.distance < 0.05,
      'index fingertip misses shift blade',
    )
  }
  const bvh = new Map()
  for (const o of [...fixed, ...cloth])
    bvh.set(o, new MeshBVH(o.geometry.clone()))
  const mat = new T.Matrix4()
  const samples = 32
  for (let step = 0; step <= samples; step++) {
    const angle = 1.94 * ((2 * step) / samples - 1)
    player.move(0, angle / 7.5, 0)
    for (const [i, hand] of paddles.entries()) {
      hand.rotation.y = ((2 * i - 1) * 0.108 * step) / samples
    }
    car.updateMatrixWorld(true)
    for (const o of cloth) {
      if (o.geometry.attributes.position.usage === T.DynamicDrawUsage) {
        const g = bvh.get(o).geometry
        g.attributes.position.copyArray(o.geometry.attributes.position.array)
        bvh.get(o).refit()
      }
      for (const root of fixed) {
        mat.copy(root.matrixWorld).invert().multiply(o.matrixWorld)
        const hit = bvh.get(root).bvhcast(bvh.get(o), mat, {
          intersectsTriangles: (a, b) => a.intersectsTriangle(b),
        })
        assert(!hit, o.name + ' cuts into ' + root.name + ' at ' + angle)
      }
    }
  }
  player.move(0, 0, 0)
  console.log(
    'Both mirrors and glove, knee, wheel and seat clearance across',
    samples + 1,
    'steering poses verified',
  )
}
