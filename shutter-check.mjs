import assert from 'node:assert/strict'
import * as T from 'three'
import { shutter, vehicleMask } from './shutter.js'

export function checkShutter() {
  const paint = new T.MeshPhysicalMaterial()
  const glass = new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
  })
  const body = new T.Mesh(new T.BoxGeometry(), [paint, glass])
  vehicleMask(body)
  const once = T.ShaderChunk.opaque_fragment
  vehicleMask(body)
  assert.equal(T.ShaderChunk.opaque_fragment, once)
  assert.equal(paint.defines.APEX_CAR, 1)
  assert(!glass.defines?.APEX_CAR)
  assert.equal(glass.blending, T.CustomBlending)
  assert.equal(glass.blendSrcAlpha, T.ZeroFactor)
  assert.equal(glass.blendDstAlpha, T.OneFactor)
  assert.equal(glass.blendSrc, T.SrcAlphaFactor)
  assert.equal(glass.blendDst, T.OneMinusSrcAlphaFactor)

  const cam = new T.PerspectiveCamera(60, 16 / 9, 0.055, 1600)
  const car = new T.Group()
  const actors = [{ root: car, car }]
  const point = new T.Vector3(1, 0, -9)
  function projection(m, travel) {
    const expected = point.clone()
    expected.z -= travel
    expected.applyMatrix4(cam.projectionMatrix)
    assert(point.clone().applyMatrix4(m).distanceTo(expected) < 1e-9)
  }
  for (const hz of [30, 60, 120]) {
    const dt = 1 / hz
    const { measure, uniforms: u } = shutter()
    // Two independent cameras, driving towards opposite ends of the straight.
    function capture(slot, frame, offset, view = 0) {
      const sign = slot === 1 ? 1 : -1
      cam.rotation.y = slot === 1 ? 0 : Math.PI
      cam.position.set(1487, 2, -1500 - sign * frame * 82 * dt)
      cam.updateMatrixWorld()
      car.position.copy(cam.position)
      car.position.z -= sign * (9 + offset)
      car.updateMatrixWorld()
      measure(cam, 1, { slot, view, time: frame * dt, actors })
    }
    for (const slot of [1, 2]) {
      capture(slot, 0, 0)
      assert.equal(u.exposure.value, 0)
    }
    for (const slot of [1, 2]) {
      const loss = slot === 1 ? 0 : 73 * dt
      capture(slot, 1, -loss)
      // A 4.2 ms shutter exposes about 34 cm of road at 82 m/s.
      // Keep it independent of the monitor refresh rate in both panes.
      assert(Math.abs(u.exposure.value * dt - 0.0042) < 1e-10)
      assert.equal(u.vehicles.value, 1)
      projection(u.travel.value, 82 * dt)
      projection(u.movement.value[0], loss)
    }
    capture(1, 2, 70)
    projection(u.movement.value[0], 0)
    capture(1, 3, 70, -2)
    assert.equal(u.exposure.value, 0)
    car.visible = false
    capture(1, 4, 70, -2)
    assert.equal(u.vehicles.value, 0)
    car.visible = true
    capture(1, 5, 69.8, -2)
    projection(u.movement.value[0], 0)
    capture(1, 5, 69.8, -2)
    assert.equal(u.exposure.value, 0)
    measure(cam, 0, { slot: 1 })
    capture(1, 6, 69.8, -2)
    assert.equal(u.exposure.value, 0)
    capture(2, 2, 0)
    assert(u.exposure.value > 0)
    measure(cam, 1, null)
    assert.equal(u.exposure.value, 0)
    capture(2, 3, 0)
    assert.equal(u.exposure.value, 0)
  }
}
