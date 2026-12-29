import { pitCorner } from './pit-upright.js'
import { transfer } from './wing-service.js'
import { wheelTeam, support } from './stop-motion.js'
import * as T from 'three'
import { V, mesh, paint, label, road, lerp, clamp } from './base.js'
import { colors, short } from './livery.js'
import { teamRig } from './crew.js'
import { ease as E, pitX, bay, serviceTime } from './pit.js'
const metal = 0x77818d,
  black = 0x11131a,
  chrome = 0xd8e0e7
export const cinema = (c) => !!(c?.pit && c.pitPos >= -45 && c.pitPos < 26)
export const rate = (c) =>
  c.pitWait
    ? 1
    : c.pit === 2
      ? c.pitTime > 2.25 && c.pitTime < 4.67
        ? 0.76
        : 0.34
      : c.pit === 1 && c.pitPos > -8
        ? 0.63
        : 1
const identity = new T.Quaternion()
const sides = [-1, 1]
export function service(scene, hero, factory, detailed = true) {
  const root = new T.Group()
  // A hidden crew still incurs a full matrix walk on every camera pass.
  // Keep idle rigs assembled, outside the circuit's scene graph.
  root.visible = false
  const rig = teamRig(root, factory.badges, detailed)
  const { box } = rig
  const wheels = []
  for (const [name, real] of Object.entries(hero.wheels)) {
    const front = name.startsWith('Front'),
      s = name.endsWith('L') ? -1 : 1
    const { assembly, prepare } = pitCorner(root, front, s, detailed)
    function copy() {
      const unit = real.clone(true)
      prepare(unit)
      root.add(unit)
      const face = unit.children.find(
        (m) => m.geometry?.type === 'PlaneGeometry',
      )
      const finish = factory.dress(unit, name)
      return { unit, face, finish }
    }
    wheels.push({ front, s, real, assembly, old: copy(), fresh: copy() })
  }
  const signals = sides.map((s, i) =>
    mesh(
      root,
      new T.SphereGeometry(0.123, 24, 16),
      new T.MeshBasicMaterial({ color: 0x49141a }),
      V(0.1, s * 0.165 + 2.45, -3.62),
    ),
  )
  const wing = new T.Group()
  for (const k of ['WingL', 'WingR']) wing.add(hero.panelSource(k))
  root.add(wing)
  const logo = mesh(
    root,
    new T.PlaneGeometry(2.56, 0.35),
    new T.MeshStandardMaterial({ roughness: 0.45 }),
    V(0.02, 2.98, -3.64),
  )

  const decals = colors.map((col, i) =>
    paint(1024, 160, (c) => {
      c.fillStyle = '#10121a'
      c.fillRect(0, 0, 1024, 160)
      c.fillStyle = col
      c.fillRect(0, 0, 190, 160)
      label(c, short[i], 95, 80, 72, 'white', 'barlow', 155)
      label(
        c,
        'PIT   •   ' + String(i + 1).padStart(2, '0'),
        534,
        84,
        98,
        'white',
        'barlow',
        480,
      )
      for (let j = 0; j < 3; j++) {
        c.fillStyle = col
        c.fillRect(880 + j * 42, 0, 25, 160)
      }
    }),
  )
  function clear() {
    root.removeFromParent()
    root.visible = false
    for (const w of wheels) w.real.visible = true
  }
  function work(p) {
    if (!p?.pit || p.pitPos < -72 || p.pitPos > 38) {
      if (root.visible) clear()
      return
    }
    if (!root.parent) scene.add(root)
    root.visible = true
    const t = road(bay(p.team), pitX, 0.008)
    root.position.copy(t.p)
    root.rotation.set(t.pitch, t.yaw, 0, 'YXZ')
    const col = colors[p.team],
      accent = [0xffdf61, 0xffc116, 0x50d9f3, 0xf9fafc, 0x91d4ff, 0xd9ed4e][
        p.team
      ]
    const q = p.pitPos,
      time =
        p.pit === 1
          ? -Math.sqrt(Math.max(0, -q) / 8)
          : p.pitTime + (p.pit === 3 ? Math.sqrt(Math.max(0, q) / 5.4) : 0)
    rig.begin(col, accent, time, p.team)
    const end = p.pitWing ? 5.38 : serviceTime
    const lift =
      E(time, 0.04, 0.265) * (1 - E(time, end - 0.42, end - 0.26)) * 0.105

    const release = p.pit === 3

    const team = col
    logo.material.map = decals[p.team]
    box(V(0.21, 2.96, -3.71), 3.48, 0.431, 0.123, team)
    box(V(0.1, 2.44, -3.72), 0.381, 0.72, 0.23, black)
    box(V(3.03, 1.5, -3.72), 0.14, 3.04, 0.14, black)
    box(V(2.23, 2.97, -3.72), 1.7, 0.18, 0.14, metal)
    for (let i = 0; i < 2; i++)
      signals[i].material.color.set(
        i ? (release ? 0x3b1913 : 0xff1312) : release ? 0x33ff65 : 0x0d2717,
      )
    for (let s of sides) {
      box(V(0.43, 3.05, s * 2.08), 5.77, 0.13, 0.15, black)
      box(V(0.46, 2.967, s * 2.08), 3.2, 0.018, 0.069, 0xf2ffff)
      box(V(2.93, 1.52, s * 2.08), 0.12, 3.12, 0.13, metal)
      box(V(1.64 * s, 0.013, 0), 0.066, 0.006, 7.5, 0xffd544)
      box(V(s * 1.1, 0.014, -1.721), 0.84, 0.006, 0.124, 0xffd544)
      box(V(0, 0.014, 3.74 * s), 3.33, 0.006, 0.079, chrome)
      for (let j = 0; j < 5; j++) {
        box(V(3.18, 0.24 + j * 0.18, s * 1.1), 0.48, 0.17, 1.61, team)
        box(V(2.918, 0.29 + j * 0.18, s * 1.1), 0.055, 0.033, 1.52, chrome)
      }
    }
    // Bring the upright back to the service coordinates as the car is jacked.
    // Blend any residual toe/camber and puncture back in after the stop.
    const align = E(time, -0.26, 0.036) * (1 - E(time, end - 0.24, end))
    if (p.pit === 2) {
      root.quaternion.copy(hero.root.quaternion)
      root.position
        .copy(hero.root.position)
        .add(V(0, -0.004, 0).applyQuaternion(root.quaternion))
      hero.car.position.y = lift
      hero.car.rotation.set(0, 0, 0)
    }
    for (const w of wheels) {
      const { s, front, real, old, fresh } = w
      const x = front ? 0.835 : 0.808,
        z = front ? -1.721 : 1.804
      const y = 0.365 + lift
      if (align > 0) {
        const upright = real.parent
        const clearance = detailed ? 0.01 : 0.008
        const seated = 0.361 - clearance * (1 - E(lift, 0, 0.065))
        upright.position.lerp(V(s * x, seated, z), align)
        upright.scale.lerp(V(1, 1, 1), align)
        upright.quaternion.slerp(identity, align)
      }
      // The final roll is determined by distance to the garage. Thus a
      // direct seek to the pull has the same wheel phase as a live arrival.
      w.captureSpin = (bay(p.team) - (front ? 1.721 : -1.804)) / 0.363
      if (p.pit === 1 && q > -6) {
        const spin = w.captureSpin - q / 0.363
        const delta = spin - real.rotation.x
        real.rotation.x +=
          Math.atan2(Math.sin(delta), Math.cos(delta)) * E(q, -6, -1)
      } else if (p.pit === 2) real.rotation.x = p.service ? 0 : w.captureSpin

      const swap = wheelTeam(rig, w, time, lift)
      if (old.unit.visible) rig.treadShadow(old.unit.position)
      if (fresh.unit.visible) rig.treadShadow(fresh.unit.position)
      old.finish(
        p.oldWear ?? p.wear,
        p.oldTemperature ?? p.temperature,
        0,
        p.oldTyre,
        p.water,
        p.marbles,
      )
      fresh.finish(0, 78, 0, p.service ? p.compound : p.nextTyre)
      old.face.material = factory.tyre(p.team, p.oldTyre)
      fresh.face.material = factory.tyre(
        p.team,
        p.service ? p.compound : p.nextTyre,
      )
      w.assembly.visible = swap
      if (swap) w.assembly.position.set(s * x, y, z)
    }
    for (const s of sides) support(rig, s, time, end, lift, col)
    // Preserve the actual damaged (and potentially missing) halves until
    // the fitter carries them away. Only the spare uses the clean geometry.
    wing.visible = !!p.pitWing && time < 4.72
    if (p.pitWing) {
      const { taken, fresh } = transfer(
        rig,
        time,
        lift,
        p.broken,
        wing,
        hero.parts,
      )
      wing.position.copy(fresh)
      wing.position.y += lift + 0.004
      if (time >= 1.98 && time < 4.72)
        for (const key of ['WingL', 'WingR'])
          hero.parts[key].position.copy(taken)
    }
    rig.end()
  }

  function direct(cam, p) {
    const u = p.pitTime,
      d = p.pitPos
    let eye,
      aim,
      fov = 43
    if (p.pit === 1) {
      if (d < -8) {
        eye = V(-3.75, 1.12, -4.72)
        aim = V(p.x - pitX, 0.58, -d)
        fov = clamp(675 / (5 - d), 16, 48)
      } else {
        eye = V(-4.92, 1.96, -5.76)
        aim = V(-0.37, 0.716, -d * 0.82 - 0.931)
        fov = 40
      }
    } else if (p.pit === 3) {
      eye = V(-4.19, 1.31, -8.4 - d * 0.58)
      aim = V(p.x - pitX, 0.55, -d)
      fov = 40 + 11 * E(d, 2, 10)
      if (d > 6.8) {
        eye = V(-0.62, 1.52, -d + 5.91)
        aim = V(p.x - pitX, 0.56, -d - 1.32)
      }
    } else if (p.pitWait) {
      // Look over the airbox at the red light and the occupied fast lane.
      eye = V(0.22 + Math.sin(u * 0.89) * 0.22, 1.62, 2.83)
      aim = V(-0.86, 1.48, -3.67)
      fov = 42
    } else if (u < 0.345) {
      eye = V(-4.92 + u * 0.42, 1.96 - u * 0.4, -5.76)
      aim = V(-0.37, 0.716, -0.931)
      fov = 40 - u * 6
    } else if (u < 0.765) {
      eye = V(-1.705 - u * 0.32, 1.49 + 0.39 * u, -0.797)
      aim = V(-1.15, 0.625, -1.715)
      fov = 46
    } else if (u < 1.45) {
      eye = V(-0.24 - u * 0.24, 2.78, -0.18)
      aim = V(-0.81, 0.39, -1.596)
      fov = 58
    } else if (u < 1.96) {
      eye = V(1.45 + 0.18 * (u - 1.45), 0.805, 1.218)
      aim = V(1.033, 0.47, 1.804)
      fov = 58
    } else if (p.pitWing && u < 3.12) {
      const dolly = E(u, 1.96, 3.12)
      eye = V(-2.42 - 0.29 * dolly, 2.05 + 0.46 * dolly, -5.54 - 0.35 * dolly)
      aim = V(0.12 + 0.47 * dolly, 0.47 + 0.17 * dolly, -2.62 - 0.74 * dolly)
      fov = 40 + 5 * dolly
    } else if (p.pitWing && u < 4.82) {
      // See the fit between the hands and foreplane over the driver's nose.
      // Track the spare down to the locating pins as it comes into view.
      const dolly = E(u, 3.12, 4.68)
      eye = V(0.19 - 0.36 * dolly, 1.57 - 0.42 * dolly, -0.98 - 0.54 * dolly)
      aim = V(0, 0.94 - 0.54 * dolly, -4.69 + 2.03 * dolly)
      fov = 39 + 14 * dolly
    } else {
      const pull = E(u, p.pitWing ? 4.82 : 1.96, p.pitWing ? 5.38 : serviceTime)
      eye = V(-4.46 - 0.31 * pull, 2.45 + 0.37 * pull, -6.8 - 0.67 * pull)
      aim = V(-0.025, 0.8, -0.76)
      fov = 36 + 2 * pull
    }
    const world = (p) => root.localToWorld(p)
    const dest = world(aim)
    cam.up.set(0, 1, 0)
    cam.position.copy(world(eye))
    cam.lookAt(dest)
    cam.fov = clamp(fov * Math.max(1, 1.56 / cam.aspect), 12, 89)
    cam.updateProjectionMatrix()
    return cam.position.distanceTo(dest)
  }
  // A staging pose creates the instance batches and fabrics. Stay far
  // enough from the marks that no axle, wheel spin or wing is reposed.
  function prepare(team, post) {
    if (root.visible) return
    const visibility = wheels.map((w) => w.real.visible)
    try {
      work({
        team,
        pit: 1,
        pitPos: -12,
        pitWing: 1,
        broken: 0,
        wear: 0,
        temperature: 78,
        oldTyre: 1,
        nextTyre: 0,
      })
      root.visible = false
      post.prepare(root)
    } finally {
      root.removeFromParent()
      root.visible = false
      wheels.forEach((w, i) => (w.real.visible = visibility[i]))
    }
  }
  function light(lamp) {
    lamp.intensity = root.visible ? 67 : 0
    if (!root.visible) return
    lamp.position
      .set(-0.5, 3.46, 0.63)
      .applyQuaternion(root.quaternion)
      .add(root.position)
    lamp.target.position.copy(root.position)
  }
  return { work, direct, clear, prepare, light }
}
