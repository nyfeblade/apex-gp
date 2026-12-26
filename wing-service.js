// All positions are measured in the pit box. The moving group's coordinates
// are chassis-local offsets, so both wing halves share one rigid path.
import { seatGlove, cradle } from './wing-contact.js'
import { V, lerp } from './base.js'
import { ease as E } from './pit.js'
const sides = [-1, 1]

// Follow a curved body path with discrete planted feet. Each foot stays
// on its last footprint until its next swing, even when scrubbing in reverse.
function steps(path, t, beats, lead) {
  return sides.map((side) => {
    let pos = path(beats[0])
    for (let i = 0; i < beats.length - 1; i++) {
      if (t <= beats[i]) break
      if ((i % 2 ? -lead : lead) !== side) continue
      const next = path(
        i + 2 < beats.length - 1
          ? (beats[i + 1] + beats[i + 2]) * 0.5
          : beats.at(-1),
      )
      const u = E(t, beats[i], beats[i + 1])
      const span = pos.distanceTo(next)
      pos.lerp(next, u)
      pos.y = Math.sin(Math.PI * u) * Math.min(0.081, span * 0.157)
    }
    pos.x += side * 0.142
    pos.z += side * 0.035
    return pos
  })
}
// Pull the damaged assembly straight off the locating pins before lifting
// it clear of the jack and carrying it toward the garage on the right.
export function takeAway(t) {
  return V(
    3.94 * E(t, 2.45, 4.29),
    0.52 * E(t, 2.17, 2.74),
    -0.99 * E(t, 1.98, 2.56) - 0.97 * E(t, 2.48, 3.48),
  )
}
export function replacement(t) {
  const lower = E(t, 3.85, 4.55)
  return V(
    0,
    0.518 * (1 - lower),
    -3.18 + 2.28 * E(t, 3.1, 4.09) + 0.9 * E(t, 4.18, 4.71),
  )
}
// Grip the top of a flap with fingers curling over the leading edge.
// The glove builder uses these local tangent and normal vectors.
function glove(p, release = 0) {
  p.normal = V(0, 1, 0)
  p.fingers = V(0, 0, -1)
  p.contact = 1 - release
  p.shoulder = 0.064
  return p
}
export function transfer(rig, t, lift, broken, spare, attached) {
  const taken = takeAway(t)
  const fresh = replacement(t)
  const y = lift + 0.004
  const carryOffset = taken.clone().add(V(0, y, 0))
  const spareOffset = fresh.clone().add(V(0, y, 0))
  if (spare && t < 4.72) cradle(rig, spareOffset)
  if (attached && t >= 0 && t < 4.72 && !(broken & 3)) cradle(rig, carryOffset)
  function removeDamaged() {
    const half = broken & 1 ? 1 : broken & 2 ? -1 : 0
    const come = E(t, 1.19, 1.96)
    const path = (u) => {
      const inPlace = E(u, 1.19, 1.96)
      const move = takeAway(u)
      // Keep the remover to the right of the diagonal jack shaft,
      // even when only the left half of the damaged assembly remains.
      return V(
        move.x + lerp(1.18, Math.max(-0.12, 0.47 * half), inPlace),
        0,
        move.z + lerp(-4.64, -3.465, inPlace),
      )
    }
    const hip = path(t)
    const stand = 1 - come + E(t, 2, 2.72)
    const hands = sides.map((i) => {
      const x = half ? 0.47 * half + 0.165 * i : 0.321 * i
      const p = V(
        x,
        y + (Math.abs(x) > 0.57 ? 0.21 : 0.224) + 0.028,
        -2.565,
      ).add(taken)
      p.x += (1 - come) * (hip.x - x + i * 0.18)
      p.z += (1 - come) * (hip.z + 0.36 - p.z)
      p.y += 0.52 * (1 - come)
      glove(p, 1 - come)
      seatGlove(
        p,
        attached?.[x < 0 ? 'WingL' : 'WingR'],
        x,
        -2.565,
        carryOffset,
        come,
      )
      return p
    })
    rig.mechanic(
      hip.x,
      hip.z,
      V(0, 0, 1),
      0.471 - 0.15 * stand,
      0.635 + 0.26 * stand,
      hands,
      false,
      {
        boots: steps(
          (u) => path(u).add(V(0, 0, -0.16 * (1 - E(u, 2.26, 2.83)))),
          t,
          [
            1.19, 1.39, 1.59, 1.79, 1.96, 2.2, 2.39, 2.58, 2.77, 2.96, 3.15,
            3.34, 3.53, 3.72, 3.91, 4.1, 4.3, 4.53,
          ],
          1,
        ),
        focus: hands[0],
        twist: -0.15 * E(t, 2.48, 3.14),
      },
    )
  }
  for (const k of sides) {
    const release = E(t, 4.69, 5.04)
    const path = (u) => {
      const back = E(u, 4.7, 5.63)
      // Both fitters retreat on the clear side. The left fitter crosses
      // behind the right one, clear of the front jack as its lever rises.
      if (k < 0)
        return V(
          -0.623 + 0.337 * E(u, 3.96, 4.59) + 1.805 * back,
          0,
          -3.48 + replacement(u).z - 1.22 * back,
        )
      return V(
        k * (0.623 + 1.21 * E(u, 4.71, 5.52)),
        0,
        -3.433 + replacement(u).z - 0.56 * back,
      )
    }
    const hip = path(t)
    const hands = sides.map((i) => {
      const outer = k === i
      const p = V(
        k * (outer ? 0.78 : 0.455),
        y + (outer ? 0.207 : 0.225) + 0.028,
        outer ? -2.49 : -2.535,
      ).add(fresh)
      p.x += (hip.x - k * 0.623) * release
      p.y += 0.428 * release
      p.z -= 0.613 * release + (k < 0 ? 1.22 : 0.56) * E(t, 4.7, 5.63)
      glove(p, release)
      seatGlove(
        p,
        spare?.children[k < 0 ? 0 : 1],
        k * (outer ? 0.78 : 0.455),
        outer ? -2.49 : -2.535,
        spareOffset,
        1 - release,
      )
      return p
    })
    const crouch = E(t, 3.91, 4.48) * (1 - E(t, 4.73, 5.2))
    rig.mechanic(
      hip.x,
      hip.z,
      V(0, 0, 1),
      0.335 + 0.132 * crouch,
      0.882 - 0.262 * crouch,
      hands,
      false,
      {
        boots: steps(
          (u) =>
            path(u).add(
              V(
                0,
                0,
                k < 0 ? -0.18 * E(u, 3.91, 4.36) * (1 - E(u, 4.73, 5.06)) : 0,
              ),
            ),
          t,
          [
            3.04, 3.225, 3.41, 3.585, 3.76, 3.945, 4.13, 4.32, 4.52, 4.71, 4.91,
            5.11, 5.31, 5.51, 5.68,
          ],
          k,
        ),
        focus: V(k * 0.51, y + 0.221 + fresh.y, -2.52 + fresh.z),
        twist: -k * (0.084 + 0.15 * release),
      },
    )
  }
  // Keep the same rig indices for the two fitters before and after the
  // removal operator exits. Each index has its own stature and stance.
  if ((broken & 3) !== 3 && t < 4.72) removeDamaged()
  return { taken, fresh }
}
