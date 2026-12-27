import assert from 'node:assert/strict'
import * as T from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { session } from './session.js'

function travel(actor, gap, height) {
  const position = new T.Vector3()
  const transform = new T.Matrix4()
  const roll = new Map()
  const links = new Set()
  const profile = new Map()
  let worst = 0
  for (let i = 0; i <= 32; i++) {
    const t = i / 32
    const speed = 44
    const axis = {
      v: speed,
      wear: 0.84,
      temperature: 116,
      slipRatio: 0.2,
      lock: i === 29 ? 1 : 0,
      frontRoll: -19.3 * t,
      rearRoll: -31.9 * t,
    }
    actor.car.rotation.set(
      -0.024 * Math.cos(t * 9),
      0,
      0.023 * Math.sin(t * 11 + 1),
    )
    if (i % 16 === 0)
      actor.car.rotation.set(
        i === 16 ? 0.024 : -0.026,
        0,
        i === 0 ? -0.024 : 0.024,
      )
    actor.move(speed, 0.74 * t - 0.37, 1 / 120, gap, axis, t, height)
    actor.root.updateMatrixWorld(true)
    for (const [name, unit] of Object.entries(actor.wheels)) {
      const slick = unit.getObjectByName('Slick')
      const front = name.startsWith('Front')
      const code = name[0] + name.slice(-1)
      const q = actor.root.getObjectByName('Suspension ' + code)
      assert(q?.children.length)
      const g = slick.geometry
      if (!profile.has(g)) {
        profile.set(g, new MeshBVH(g.clone()))
        const { uv, position: p } = g.attributes
        const index = g.index
        // Opposite edges of the unwrapped sheet must only meet along
        // the closing seam, never on adjacent vertices of one triangle.
        for (let j = 0; j < index.count; j += 3) {
          const triangle = [index.getX(j), index.getX(j + 1), index.getX(j + 2)]
          if (triangle.some((k) => Math.hypot(p.getY(k), p.getZ(k)) < 0.32))
            continue
          const v = triangle.map((k) => uv.getY(k))
          assert(Math.max(...v) - Math.min(...v) < 0.041, 'Tyre UV wrap')
        }
      }
      const p = g.attributes.position
      let low = Infinity
      for (let j = 0; j < p.count; j++)
        low = Math.min(
          low,
          position.fromBufferAttribute(p, j).applyMatrix4(slick.matrixWorld).y +
            height,
        )
      worst = Math.max(worst, Math.abs(low))
      assert(
        Math.abs(low) < (gap > 26 ? 0.003 : 0.0012),
        code + ' wheel height ' + low,
      )
      const shader = { uniforms: {}, fragmentShader: '' }
      slick.material.onBeforeCompile(shader)
      const state = shader.uniforms.contactState.value
      assert.equal(state.x, 0.84)
      assert.equal(state.z, front && axis.lock ? 0 : 1)
      const face = unit.children.find(
        (o) => o.geometry.type === 'PlaneGeometry',
      )
      if (i === 0) roll.set(name, face.material)
      if (i === 29) assert.equal(roll.get(name) === face.material, !front)
      if (i % 16 === 0)
        for (const o of actor.car.children) {
          if (!o.isMesh || !o.geometry.attributes.color || !o.geometry.index)
            continue
          const h = o.geometry
          if (!h.boundingBox) h.computeBoundingBox()
          if (h.boundingBox.max.x < 0.47 && h.boundingBox.min.x > -0.47)
            continue
          if (!links.has(h)) {
            h.boundsTree = new MeshBVH(h, { indirect: true })
            links.add(h)
          }
          transform.copy(slick.matrixWorld).invert().multiply(o.matrixWorld)
          assert(
            !profile.get(g).intersectsGeometry(h, transform),
            code + ' body cuts through tyre at ' + i + ' distance ' + gap,
          )
        }
      for (const o of q.children) {
        const h = o.geometry
        if (!links.has(h)) {
          h.boundsTree = new MeshBVH(h, { indirect: true })
          links.add(h)
        } else h.boundsTree.refit()
        transform.copy(slick.matrixWorld).invert().multiply(o.matrixWorld)
        assert(
          !profile.get(g).intersectsGeometry(h, transform),
          code + ' suspension through tyre at ' + i + ' distance ' + gap,
        )
      }
    }
  }
  for (const h of links) delete h.boundsTree
  return worst
}

export function checkTyres(factory, colors) {
  const driver = factory.create(),
    opponent = factory.create(colors[1])
  const results = [
    travel(driver, 0, 0.012),
    travel(opponent, 6, 0.01),
    travel(opponent, 42, 0.01),
  ]
  const drive = session({ practice: 1, paint: 0, laps: 3 })
  const p = drive.player
  let spinning, stationary
  for (let i = 0; i < 3600; i++) {
    drive.update(1 / 60, {})
    if (!spinning && p.v > 20) spinning = { ...p }
    if (!stationary && p.pit === 2 && !p.service) stationary = { ...p }
    if (p.service) break
  }
  assert.equal(p.service, 1)
  assert.equal(p.wear, 0)
  assert.equal(p.oldWear, 0.65)
  assert.equal(p.frontRoll, 0)
  assert.equal(p.rearRoll, 0)
  const snapshot = (c, dt) => {
    driver.move(c.v, c.frontAngle, dt, 0, c)
    return Object.values(driver.wheels).map((w) => w.rotation.x)
  }
  const frame = snapshot(spinning, 1 / 60)
  assert.notDeepEqual(snapshot(stationary, 1 / 60), frame)
  assert.deepEqual(snapshot(spinning, 0.28), frame)
  console.log(
    'Tyre clearance, UV seams, lock-up, pit wear and recorded angle verified. Peak plane errors in mm',
    results.map((v) => +(v * 1000).toFixed(3)),
  )
}
