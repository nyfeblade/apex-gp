import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { colors } from './car.js'
import { fresh } from './damage.js'
import { tearOff, visorState } from './rain-optics.js'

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
  const rubber = (unit) => read(unit.getObjectByName('Slick'))
  const cover = (unit) =>
    unit.children.find((m) => m.geometry?.type === 'PlaneGeometry')
  const model = rubber(player.wheels.FrontL)
  assert.equal(model.wetFilm.value, 0)
  assert.equal(
    model.treadMap.value,
    null,
    'no tread allocation for dry weather',
  )
  factory.wet(true)
  const sheet = model.treadMap.value
  const { width, height, data } = sheet.image
  assert.ok(sheet.generateMipmaps)
  // Each column of the spin exposure must be the angular mean of the
  // stationary block depth. Four circumferential grooves remain at speed.
  let channels = 0,
    channel = false
  for (let x = 0; x < width; x++) {
    let sum = 0
    const blur = data[4 * x + 3]
    for (let y = 0; y < height; y++) {
      const n = 4 * (x + y * width)
      sum += data[n]
      assert.equal(data[n + 3], blur)
    }
    assert(Math.abs(blur - sum / height) < 1)
    if (blur > 233 && !channel) channels++
    channel = blur > 233
  }
  assert.equal(channels, 4)
  for (const actor of [player, rival]) {
    const spin = (lock) =>
      actor.move(
        52,
        0,
        0,
        actor === player ? 1 : 46,
        { ...driver, lock, compound: 1 },
        7,
      )
    spin(1)
    const pose = cover(actor.wheels.FrontL).material
    for (const [name, unit] of Object.entries(actor.wheels)) {
      const rubberState = rubber(unit)
      assert.equal(rubberState.treadMap.value, sheet)
      assert.equal(
        rubberState.contactState.value.z,
        name.startsWith('Front') ? 0 : 1,
      )
      assert.equal(read(cover(unit)).wetFilm, model.wetFilm)
    }
    spin(0)
    assert.notEqual(cover(actor.wheels.FrontL).material, pose)
    spin(1)
    assert.equal(cover(actor.wheels.FrontL).material, pose)
    assert.equal(rubber(actor.wheels.FrontL).contactState.value.z, 0)
  }
  // Service uses removable wheel copies. Their temperature and wear are
  // independent, while grade markings and weather follow the active garage.
  const spare = player.wheels.FrontL.clone(true)
  const install = factory.dress(spare, 'FrontL')
  const used = factory.tyre(0, 1),
    freshFace = factory.tyre(0, 0)
  assert.notEqual(used.map, freshFace.map)
  assert.equal(cover(player.wheels.FrontL).material, used)
  cover(spare).material = freshFace
  install(0, 78, 0)
  assert.equal(read(cover(spare)).wetFilm, model.wetFilm)
  assert.equal(rubber(spare).treadMap.value, sheet)
  assert.notEqual(rubber(spare).contactState, model.contactState)
  player.move(0, 0, 0, 0, { ...driver, compound: 0, pit: 2, service: 1 }, 9)
  assert.equal(cover(player.wheels.FrontL).material, freshFace)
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
  assert.equal(rubber(spare).wetFilm.value, 0)
  assert.equal(read(cover(spare)).wetFilm.value, 0)
  console.log(
    'Four wet channels, lock and replay, service tyre handoff and dry reset verified',
  )
  for (const actor of [player, rival]) {
    actor.move(0, 0, 0, 0, driver, 1)
    assert.equal(film(actor).damp.value, 0)
    assert.ok(!actor.car.getObjectByName('Rain lamp scatter').visible)
  }
  // Changing weather can leave one runner on intermediate tyres and
  // another on slicks. A spare in the pit still carries its own tread.
  factory.wet(true, true)
  const p = { ...driver, id: 0, s: 8300, water: 0.31, compound: 3 }
  const q = { ...driver, id: 1, s: 8300, water: 0.34, compound: 0 }
  player.move(0, 0, 0, 0, p, 150)
  rival.move(0, 0, 0, 0, q, 150)
  install(0, 59, 0, 4)
  assert.equal(model.wetFilm.value, 0)
  assert.equal(model.casing.value.y, p.water)
  assert.equal(model.casing.value.x, 1)
  assert.equal(rubber(rival.wheels.FrontL).casing.value.x, 0)
  assert.notEqual(model.treadMap.value, sheet)
  assert.equal(rubber(spare).treadMap.value, sheet)
  assert.notEqual(factory.tyre(0, 3).map, factory.tyre(0, 4).map)
  const channelsOnInter = model.treadMap.value.image.data
  let continuous = 0
  for (let i = 3; i < width * 4; i += 4)
    if (channelsOnInter[i] > 233 && channelsOnInter[i - 4] <= 233) continuous++
  assert.equal(continuous, 2)

  // The image reflected in the lacquer follows the actual passing car,
  // not its grid position. A tear-off affects only the requesting driver.
  const race = { player: p, cars: [p, q] }
  const actors = [player, rival]
  let coat
  player.car.traverse((o) => {
    if (
      coat ||
      !o.isMesh ||
      !o.material.map ||
      o.material.customProgramCacheKey() !== 'live-body'
    )
      return
    coat = read(o)
  })
  assert(coat.fouling.value > 0)
  rival.root.position.x = 3.1
  factory.reflections(race, actors, true)
  assert.equal(coat.onCircuit.value, 1)
  assert.equal(coat.closeCars.value[0].x, 3.1)
  rival.root.position.x = -4.2
  factory.reflections(race, actors, true)
  assert.equal(coat.closeCars.value[0].x, -4.2)
  factory.reflections(race, actors, false)
  assert.equal(coat.onCircuit.value, 0)
  assert(visorState(p, 150).y > 0.5)
  assert(tearOff(p, 150))
  assert(!tearOff(p, 150.2))
  assert.equal(visorState(p, 150.6).y, 0)
  assert(visorState(q, 150.6).y > 0.5)
  player.move(0, 0, 0)
  assert.equal(coat.fouling.value, 0)
  factory.wet(false)
  console.log(
    'Independent compounds, passing reflections and tear-offs verified',
  )
}
