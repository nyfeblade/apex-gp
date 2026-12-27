// Check physical fit even where the helmet hides the shoulder from the camera.
import assert from 'node:assert/strict'
import * as T from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { armhole, sleeveJoin } from './driver-seat.js'

const tol = 2e-7 // metres, accommodates Float32 storage in two different frames
const plane = sleeveJoin.z / 1000
const point = new T.Vector3()
const contact = { intersectsTriangles: (a, b) => a.intersectsTriangle(b) }

function seam(s, u) {
  return armhole(u)
    .add(new T.Vector3(s * sleeveJoin.x, sleeveJoin.y, sleeveJoin.z))
    .multiplyScalar(0.001)
}

// Everything aft of the seam is separated by a plane checked at each pose.
// Keep whole triangles that cross the plane, including straps and side pads.
function frontOfSeat(g) {
  const p = g.attributes.position
  const idx = []
  for (let i = 0; i < g.index.count; i += 3) {
    const a = g.index.getX(i),
      b = g.index.getX(i + 1),
      c = g.index.getX(i + 2)
    if (Math.min(p.getZ(a), p.getZ(b), p.getZ(c)) < plane - tol)
      idx.push(a, b, c)
  }
  assert(idx.length > 0)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', p)
  geo.setIndex(idx)
  return new MeshBVH(geo)
}

function sleeve(actor, seat, side, segments) {
  const name = side < 0 ? 'Left sleeve' : 'Right sleeve'
  const mesh = actor.car.getObjectByName(name)
  const geo = mesh.geometry.clone()
  const tree = new MeshBVH(geo)
  const p = geo.attributes.position
  const offset = p.count - segments - 1
  const edge = Array.from({ length: segments + 1 }, (_, i) =>
    seam(side, i / segments),
  )
  const pad = seat.geometry.attributes.position
  // Check both LODs against the actual shoulder mesh, not just the pattern.
  for (let i = 0; i < 24; i++) {
    const v = seam(side, i / 24)
    let j = 0
    while (
      j < pad.count &&
      point.fromBufferAttribute(pad, j).distanceTo(v) > tol
    )
      j++
    assert(j < pad.count, name + ' shoulder edge missing')
  }
  const frame = new T.Matrix4()
  return {
    tree,
    frame,
    pose(body, turn) {
      p.copyArray(mesh.geometry.attributes.position.array)
      tree.refit()
      frame.copy(seat.matrixWorld).invert().multiply(mesh.matrixWorld)
      const problem = name + ' crossed the shoulder plane at ' + turn
      for (let i = 0; i < offset; i++) {
        point.fromBufferAttribute(p, i).applyMatrix4(frame)
        assert(point.z < plane - tol, problem)
      }
      for (let i = 0; i < edge.length; i++) {
        point.fromBufferAttribute(p, offset + i).applyMatrix4(frame)
        assert(point.distanceTo(edge[i]) < tol, name + ' open seam at ' + turn)
      }
      assert(
        !body.bvhcast(tree, frame, contact),
        name + ' through the driver or belts at ' + turn,
      )
    },
  }
}

export function checkSeat(factory, colors) {
  for (const rival of [false, true]) {
    const actor = rival ? factory.create(colors[1]) : factory.create()
    const seat = actor.car.getObjectByName('Driver and restraints')
    const wheel = rival
      ? actor.car.getObjectByName('Race steering')
      : actor.car.getObjectByName('Wheel hardware').parent
    actor.move(0, 0, 0, 0)
    actor.inSeat(true)
    assert(!seat.parent.visible)
    actor.inSeat(false)
    assert(seat.parent.visible)
    const body = frontOfSeat(seat.geometry)
    const arms = [-1, 1].map((side) =>
      sleeve(actor, seat, side, rival ? 12 : 48),
    )
    const relative = new T.Matrix4()
    for (let i = -64; i <= 64; i++) {
      const turn = (1.94 * i) / 64
      actor.move(0, turn / 7.5, 0, 0, {
        wheelAngle: turn,
        frontAngle: turn / 7.5,
      })
      actor.car.updateMatrixWorld(true)
      assert(seat.visible)
      assert.equal(
        wheel.rotation.z,
        turn,
        'Steering did not reach the requested pose',
      )
      for (const arm of arms) arm.pose(body, turn)
      relative.copy(arms[0].frame).invert().multiply(arms[1].frame)
      assert(
        !arms[0].tree.bvhcast(arms[1].tree, relative, contact),
        'sleeves overlap at ' + turn,
      )
    }
    actor.move(0, 0, 0, 16)
    assert(!seat.visible)
  }
  console.log(
    'Sleeve seams and belt clearance on player and rival checked at 129 steering angles',
  )
}
