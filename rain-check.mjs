import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { colors } from './car.js'
import { fresh } from './damage.js'

// Exercise both the original rig and its batched distance models. Time
// and distance can move backwards during replay, even across a repair.
export function checkRain(factory) {
  const player = factory.create(),
    rival = factory.create(colors[2], 12)
  const driver = { s: 12 }
  fresh(driver)
  function read(mesh) {
    const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' }
    mesh.material.onBeforeCompile(shader)
    return shader.uniforms
  }
  const film = (actor) => read(actor.helmet.children[0])
  assert.equal(film(player).damp.value, 0)
  factory.wet(true)
  for (const [actor, num, distance] of [
    [player, 27, 0],
    [rival, 12, 40],
  ]) {
    const bright = (1.5 - ((num * 0.618034) % 1)) / 2.25
    const pose = (t, d = driver, v = 64) => actor.move(v, 0, 0, distance, d, t)
    pose(bright)
    const glow = actor.car.getObjectByName('Rain lamp scatter')
    const { geometry: g, material: m } = glow
    const mount = (i, ...target) =>
      assert.ok(
        new Vector3()
          .fromBufferAttribute(g.attributes.position, 4 * i)
          .distanceTo(new Vector3(...target)) < 0.0003,
        'lamp centre',
      )
    assert.ok(glow.visible && m.uniforms.pulse.value === 1)
    assert.equal(g.drawRange.count, 18)
    mount(0, 0, 0.273, 2.4625)
    mount(1, -0.542, 0.7435, 2.565)
    mount(2, 0.542, 0.7435, 2.565)
    const wet = film(actor)
    assert.equal(wet.damp.value, 1)
    assert.ok(wet.showerMap.value?.generateMipmaps)
    assert.equal(wet.runoff, read(actor.helmet.children[1]).runoff)
    const moving = wet.runoff.value.clone()
    assert.equal(moving.x, 1)
    pose(bright + 0.5 / 2.25, { ...driver, s: 77 }, 0)
    assert.ok(!glow.visible)
    assert.equal(wet.runoff.value.x, 0)
    assert.notEqual(wet.runoff.value.y, moving.y)
    pose(bright, { ...driver, broken: 4, rear: 1 })
    assert.equal(g.drawRange.count, 6, 'only the chassis lamp survives')
    const flying = actor
      .panelSource('TailWing')
      .children.find((o) => o.material.emissive?.r)
    assert.equal(flying.material.emissiveIntensity, 0)
    pose(bright)
    assert.equal(g.drawRange.count, 18)
    assert.ok(glow.visible && wet.runoff.value.equals(moving))
  }
  assert.equal(film(player).showerMap.value, film(rival).showerMap.value)
  assert.notEqual(film(player).runoff, film(rival).runoff)
  factory.wet(false)
  for (const actor of [player, rival]) {
    actor.move(0, 0, 0, 0, driver, 1)
    assert.equal(film(actor).damp.value, 0)
    assert.ok(!actor.car.getObjectByName('Rain lamp scatter').visible)
  }
}
