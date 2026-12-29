// Use the assembled car. A pose can be individually valid yet still cut
// through the seat cushion, grip or paddle at an intermediate steering angle.
import assert from 'node:assert/strict'
import * as T from 'three'
import { MeshBVH } from 'three-mesh-bvh'

import { mirrorTarget } from './broadcast.js'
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
    // Project every original glass coordinate through the cropped camera.
    // Its new UV must address the very same texel, with room for filtering.
    const inverse = view.projectionMatrixInverse.clone()
    const { texture: target } = mirrorTarget(glass)
    const map = target.texture
    assert(target.width * target.height < 0.7 * 480 * 146)
    map.updateMatrix()
    for (let i = 0; i < uv.count; i++) {
      const v = new T.Vector2().fromBufferAttribute(uv, i)
      p.set(2 * v.x - 1, 2 * v.y - 1, 0)
        .applyMatrix4(inverse)
        .applyMatrix4(view.projectionMatrix)
      v.applyMatrix3(map.matrix)
      assert(
        Math.abs(p.x - (2 * v.x - 1)) < 1e-6 &&
          Math.abs(p.y - (2 * v.y - 1)) < 1e-6,
      )
      assert(Math.min(v.x, 1 - v.x) * target.width >= 1)
      assert(Math.min(v.y, 1 - v.y) * target.height >= 1)
    }
    target.dispose()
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
  const blades = paddles.map(
    (hand) => new MeshBVH(hand.getObjectByName('Shift blade').geometry.clone()),
  )
  const driver = {
    gear: 3,
    compound: 0,
    v: 24,
    temperature: 99,
    boost: 60,
    wear: 0,
    rpm: 9000,
    throttle: 0,
    pressure: 0,
  }
  const bvh = new Map()
  for (const o of [...fixed, ...cloth])
    bvh.set(o, new MeshBVH(o.geometry.clone()))
  const mat = new T.Matrix4()
  const samples = 32
  for (let step = 0; step <= samples; step++) {
    const angle = 1.94 * ((2 * step) / samples - 1)
    const pull = step % 8 === 4 ? 0 : Math.cos((Math.PI * step) / 8)
    Object.assign(driver, {
      wheelAngle: angle,
      shiftPull: pull,
      boxPress: Math.abs(pull),
      boostPress: 1 - Math.abs(pull),
    })
    player.move(0, 0, 0, 0, driver)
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
    for (const [i, hand] of paddles.entries()) {
      const blade = hand.getObjectByName('Shift blade')
      const finger = hand.getObjectByName('Index glove')
      const active = Math.max(0, (2 * i - 1) * pull)
      assert(
        Math.abs(blade.rotation.y + (2 * i - 1) * 0.138 * active) < 1e-6,
        'paddle direction or travel',
      )
      const glove = bvh.get(finger)
      glove.geometry.boundsTree = glove
      const dist = blades[i].closestPointToGeometry(
        glove.geometry,
        mat.copy(blade.matrix).invert(),
      ).distance
      assert(dist > 0 && dist < 0.05, 'finger contact with ' + hand.name)
      if ((i ? driver.boostPress : driver.boxPress) === 1) {
        const pad = find('Thumb panels').geometry.attributes.position
        const tip = ((i + 1) * pad.count) / 2 - 1
        assert(
          new T.Vector3()
            .fromBufferAttribute(pad, tip)
            .distanceTo(new T.Vector3((2 * i - 1) * 91, 18.3, 26.45)) < 0.1,
          'thumb misses button',
        )
      }
    }
  }
  // A legacy car only supplied gear changes. A seek to a recorded frame
  // must immediately replace that transient, including at zero time step.
  const left = paddles[0].getObjectByName('Shift blade')
  const right = paddles[1].getObjectByName('Shift blade')
  delete driver.shiftPull
  driver.gear++
  player.move(0, 0, 1 / 60, 0, driver)
  assert(right.rotation.y < 0 && !left.rotation.y, 'legacy upshift')
  driver.gear--
  player.move(0, 0, 1 / 60, 0, driver)
  assert(left.rotation.y > 0 && !right.rotation.y, 'legacy downshift')
  driver.shiftPull = 0
  player.move(0, 0, 0, 0, driver)
  assert(!left.rotation.y && !right.rotation.y, 'replay reset')
  player.move(0, 0, 0)
  console.log(
    'Both mirrors and glove, knee, wheel and seat clearance across',
    samples + 1,
    'steering poses verified with paddle and switch contact',
  )
}
