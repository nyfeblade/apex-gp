// Shot motion is evaluated from the edit clock, not accumulated per frame.
// A late render or a replay seek lands on the very same camera path.
import { at, clamp, lerp } from './base.js'
import { circuitNames, layout, length } from './course-data.js'
import { names } from './originals.js'
import { failures } from './damage.js'

const unit = (x) => clamp(x, 0, 1)
function phase(t, start, end) {
  // Ease the acceleration at cuts but never stop a travelling camera.
  const u = unit((t - start) / (end - start))
  return 0.64 * u + 0.36 * u * u * (3 - 2 * u)
}
const tag = circuitNames[layout].toUpperCase()
const distance = (length / 1000).toFixed(2) + ' KM'
const resultTime = (track, clock) => clock + (track === 'win' ? 11.39 : 0)
const lastCut = (track, origin) =>
  resultTime(track, origin) < 15 ? 31.19 : 27.93
const introTime = (track, t) =>
  track === 'air'
    ? t < 2.69
      ? lerp(0.16, 4.47, unit((t - 0.08) / 2.61))
      : t + 10.4
    : t

export function filmCamera({ caption }) {
  let sequence = null,
    lastEdit = null,
    side = 1,
    crashSession = null,
    strike
  function contactFor(r) {
    if (crashSession === r) return strike
    crashSession = r
    // A disabled car can tap the barrier repeatedly after the critical
    // impact. Anchor the replay at the hit that actually disabled the car.
    const failed = r.elapsed - (r.player.disabled || 0)
    const hits = (r.incidents || []).filter(
      (hit) => hit.player && hit.t >= r.elapsed - 16,
    )
    const primary = hits.filter((hit) => Math.abs(hit.t - failed) < 0.2)
    strike = (primary.length ? primary : hits).sort(
      (a, b) => b.force - a.force,
    )[0]
    return strike
  }
  function sample(r, clips, dt, edit, track, clock, origin, impact) {
    if (edit === 'intro') return r
    let when
    if (edit === 'crash') {
      // Preserve the instant of contact before expanding the separation
      // of the debris. Spend most of the follow-through on moving frames.
      impact = contactFor(r)?.t ?? impact
      const u = clock - 0.13
      const after = Math.max(0.025, r.elapsed - impact)
      const travel = Math.max(
        0.04,
        after - Math.max(0, (r.player.stopped || 0) - 0.58),
      )
      const first = Math.min(0.72, travel * 0.63)
      const time =
        u < 0
          ? Math.max(-impact, u * 1.42)
          : u < 2.25
            ? (u * first) / 2.25
            : first + (travel - first) * (1 - Math.exp(-(u - 2.25) * 0.37))
      when = impact + Math.min(time, after)
    } else {
      const t = resultTime(track, clock),
        finish = r.player.lapStart
      // The lead camera crosses on the main accent. The photo-finish
      // replay uses the entire remaining edit, including the extended cut.
      // Never project cars beyond the last recorded time or freeze a frame.
      const tail = lastCut(track, origin) - 22.99
      const rel =
        t < 22.99 ? t - 22.99 : -tail * 0.315 * (1 - unit((t - 22.99) / tail))
      when = finish + rel
    }
    return clips.sample(dt, when)
  }
  function direct(cam, r, frame, edit, track, clock, origin) {
    const p = frame.player,
      s = p.s,
      x = p.x
    const t =
      edit === 'intro' ? introTime(track, clock) : resultTime(track, clock)
    if (sequence !== r || lastEdit !== edit) {
      lastEdit = edit
      sequence = r
      // Keep the rail on one side of the subject, even if it drifts across
      // the racing line. For collisions shoot toward the impacted barrier.
      const contact = edit === 'crash' ? contactFor(r) : null
      side = (contact?.x ?? r.player.x) > 0 ? -1 : 1
    }
    const cameraSide = edit === 'intro' ? (x > 0 ? -1 : 1) : side
    const team = names[p.team],
      info = team + '   /   ' + String(p.num).padStart(2, '0')
    let eye,
      look,
      fov = 38,
      roll = 0,
      pan = 0.045,
      lift = 0.037,
      blur = 0
    // Camera rails follow the circuit rather than continuing through a
    // wall at the exit of a corner. Pit-side gantry starts at x=9.7 m.
    const rail = (ahead, right, height) => {
      let lane = x + right * cameraSide
      if (edit !== 'intro' && right * cameraSide * x > 0) {
        const k = unit((Math.abs(x) - 3) / 4)
        lane = x + right * cameraSide * (1 - 2 * k * k * (3 - 2 * k))
        height += k * (1 - k) * 8
      }
      return at(s + ahead, clamp(lane, -9.96, 8.26), height)
    }
    const aim = (ahead = 0, height = 0.49, side = 0) =>
      at(s + ahead, x + side * cameraSide, height + (p.hop || 0) * 0.78)
    const clear = () => caption('', '', '', 0)
    const amount = (start, end) => phase(t, start, end)
    const startPosition = 'P' + ((p.gridSlot ?? p.rank - 1) + 1)
    if (edit === 'intro') {
      if (t < 4.47) {
        // Low helicopter pass over the crowd, down the centre of the grid.
        const u = amount(0.16, 4.47)
        eye = at(-161 + u * 105, -19 + 27 * u, 37 - 23 * u)
        look = at(-55 + u * 49, 2 - 3 * u, 0.9)
        fov = 47 - 11 * u
        roll = 0.042 - 0.072 * u
        caption(
          r.chapter
            ? 'THE SECOND SEAT   /   CHAPTER 0' + (r.chapter.index + 1)
            : 'France   /   Circuit d’Azur',
          r.chapter?.title || 'Riviera',
          tag + '   ·   ' + distance,
          t - 0.16,
        )
      } else if (t < 8.78) {
        if (t < 6.62) {
          const v = amount(4.47, 6.62)
          eye = rail(-4.81 + 0.76 * v, -1.54 + 3.8 * v, 0.31 + 1.08 * v)
          look = aim(-1.78 + 0.49 * v, 0.58 + 0.16 * v)
          fov = 39 - 9 * v
        } else {
          const v = amount(6.62, 8.78)
          eye = rail(-2.83 + 5.04 * v, 3.28 + 0.79 * v, 0.9 + 0.56 * v)
          look = aim(-0.81 + 1.46 * v, 0.53)
          fov = 34 + 7 * v
          roll = -0.026 + 0.052 * v
        }
        caption('Constructor', team, 'CAR ' + p.num, t - 4.47)
      } else if (t < 13.09) {
        if (t < 10.94) {
          const u = amount(8.78, 10.94)
          eye = rail(3.85 - 0.89 * u, 2.18 - 1.06 * u, 0.17 + 0.28 * u)
          look = aim(1.56 + 0.62 * u, 0.36 - 0.1 * u, 0.28)
          fov = 31 + 9 * u
        } else {
          const u = amount(10.94, 13.09)
          eye = rail(2.94 - 5.96 * u, 1.55 - 0.97 * u, 5.02 + 1.52 * u)
          look = aim(-0.31 + 0.51 * u, 0.36)
          fov = 53 - 9 * u
          roll = 0.092 - 0.13 * u
        }
        caption(
          'On the line',
          r.qualifying ? 'One lap' : startPosition,
          r.qualifying
            ? 'SET YOUR GRID POSITION'
            : r.laps + (r.laps === 1 ? ' LAP' : ' LAPS'),
          t - 8.78,
        )
      } else if (t < 15.25) {
        // Long-lens pull through the starting field to the selected car.
        const u = amount(13.09, 15.25)
        eye = rail(-27 + 19 * u, 6.49 - 4.93 * u, 9.36 - 6.95 * u)
        look = aim(1.65 - 1.28 * u, 0.43)
        fov = 29 + 6 * u
        roll = -0.048 * (1 - u)
        caption(
          tag + '   /   ' + distance,
          r.chapter?.track || 'Circuit d’Azur',
          r.qualifying
            ? 'SINGLE-LAP QUALIFYING'
            : r.laps +
                (r.laps === 1 ? ' LAP' : ' LAPS') +
                '   ·   ' +
                r.cars.length +
                ' DRIVERS',
          t - 13.09,
        )
      } else if (t < 17.4) {
        const u = amount(15.25, 17.4)
        eye = rail(
          4.37 + 0.73 * Math.sin(u * Math.PI),
          2.94 - 4.71 * u,
          0.33 + 0.79 * u,
        )
        look = aim(1.16 - 0.85 * u, 0.39 + 0.21 * u)
        fov = 34 - 6 * u
        caption(
          'On the grid',
          r.qualifying ? 'Qualifying' : startPosition,
          r.chapter?.goal || info,
          t - 15.25,
        )
      } else if (t < 19.56) {
        const u = amount(17.4, 19.56)
        eye = rail(0.19 + 1.04 * u, 1.61 - 0.86 * u, 0.84 + 0.055 * u)
        look = aim(-0.057 + 0.065 * u, 0.753 + 0.012 * u)
        fov = 24 - 3 * u
        roll = 0.02 - 0.038 * u
        pan = 0.087
        lift = 0.064
        caption('In the cockpit', team, 'CAR ' + p.num, t - 17.4)
      } else if (t < 21.15) {
        const u = amount(19.56, 21.15)
        eye = rail(
          -6.64 + 4.23 * u,
          2.15 * (1 - u),
          1.28 + 1.17 * Math.sin(u * 2.18),
        )
        look = aim(-0.89 + 0.98 * u, 0.63)
        fov = 34 + 23 * u
        pan = 0.044 * (1 - u)
        lift = 0.03 * (1 - u)
        clear()
      } else {
        const u = amount(21.15, 21.7)
        eye = rail(-0.79 + 0.53 * u, 0.13 * (1 - u), 1.54 - 0.31 * u)
        look = aim(3.35 + 6 * u, 0.53)
        fov = 58 + 8 * u
        pan = lift = 0
        clear()
      }
    } else if (edit === 'crash') {
      // A damped impact impulse, then a dolly along the wreck and a
      // retreating crane over the incident. The camera never orbits through
      // the outside barrier, even if the damaged car has come to rest.
      const event = contactFor(r)
      const hitPoint = event?.contacts?.[event.ids.indexOf(p.id)]
      const rear = hitPoint?.end < 0
      const span = unit((event?.normal || 0) / 32)
      const lateralHit = hitPoint && Math.abs(hitPoint.z) < 1.36
      // Keep the leading shot on the struck end. A broadside needs room for
      // the second car, and a high closure rate needs more space for debris.
      const firstAngle = rear ? -1 : 1
      const wide = event && !event.wall ? 0.74 : 0
      if (t < 1.26) {
        const u = amount(-0.74, 1.26)
        const hit = t > 0.13 ? Math.exp(-5.3 * (t - 0.13)) : 0
        eye = rail(
          firstAngle *
            (9.15 - 4.52 * u + span * 0.61 - (lateralHit ? 1.81 : 0)),
          5.28 + 0.96 * u + wide,
          1.82 +
            0.85 * span +
            wide +
            0.91 * u +
            (0.028 + 0.075 * span) * hit * Math.cos(t * 48),
        )
        look = aim(0.26 - 0.45 * u, 0.48)
        fov = 26 + 6 * u
        roll = -0.024 + 0.037 * u + 0.023 * hit * Math.sin(51 * t)
      } else if (t < 3.75) {
        const u = amount(1.26, 3.75)
        eye = rail(
          -firstAngle * (6.15 - 2.51 * u),
          3.91 + 2.1 * u + wide,
          1.02 + 0.32 * span + 0.72 * u,
        )
        look = aim(-0.24 + 0.39 * u, 0.46)
        fov = 35 - 4 * u
        roll = 0.02 - 0.035 * u
      } else if (t < 6.04) {
        const u = amount(3.75, 6.04)
        eye = rail(
          firstAngle * (2.24 - 4.32 * u),
          4.92 + 0.8 * u,
          2.26 + 0.58 * span - 1.08 * u,
        )
        look = aim(0.32 - 0.65 * u, 0.36)
        fov = 36 + 5 * u
      } else {
        const u = amount(6.04, 10.98)
        eye = rail(
          -5.85 + 14.4 * u,
          4.31 + 1.21 * Math.sin(u * 3.14),
          3.74 + u * 1.98,
        )
        look = aim(0.39 - 0.47 * u, 0.41)
        fov = 37 + 14 * u
        roll = 0.039 - 0.077 * u
      }
      if (hitPoint) {
        const yaw = p.angle + p.slip + p.rotation
        const along = -hitPoint.z * Math.cos(yaw) - hitPoint.x * Math.sin(yaw)
        const across = hitPoint.x * Math.cos(yaw) - hitPoint.z * Math.sin(yaw)
        const target = at(s + along, x + across, hitPoint.y + p.hop)
        look.lerp(target, t < 1.26 ? 0.21 : t < 3.75 ? 0.12 : 0.16)
      }
      caption(
        'Lap ' + Math.max(1, r.player.laps + 1) + '   /   ' + info,
        'Retired',
        failures[r.player.retired],
        t - 0.32,
      )
    } else {
      const final = lastCut(track, origin),
        from = resultTime(track, origin)
      if (t < 16.52 && from < 15) {
        const u = amount(from, 16.52)
        eye = rail(-17 + 8 * u, -5.6 + 9.61 * u, 5.4 - 2.93 * u)
        look = aim(4.13 - 2.87 * u, 0.51)
        fov = 34 + 6 * u
        roll = 0.05 - 0.086 * u
      } else if (t < 18.06) {
        const u = amount(Math.max(16.35, from), 18.06)
        eye = rail(-8.67 + 2.63 * u, 3.22 - 2 * u, 2.06 - 0.96 * u)
        look = aim(0.77, 0.47)
        fov = 38 + 6 * u
      } else if (t < 21.86) {
        const u = amount(18.06, 21.86)
        eye = rail(
          5.42 - 8.73 * u,
          5.83 + 1.19 * Math.sin(Math.PI * u),
          1.65 + 1.08 * u,
        )
        look = aim(0.38 - 0.5 * u, 0.45)
        fov = 33 + 4 * Math.sin(Math.PI * u)
        blur = 0.014
        roll = 0.03 - 0.045 * u
      } else if (t < 22.99) {
        const u = amount(21.86, 22.99)
        eye = rail(-6.87 + 1.46 * u, 1.61 * (1 - u), 1.47 + 0.42 * u)
        look = aim(0.58 + 1.23 * u, 0.56)
        fov = 45 + 9 * u
        pan = lift = 0
      } else if (t < 25.47) {
        const u = amount(22.99, 25.47)
        eye = rail(7.37 - 4.02 * u, 3.08 + 2.71 * u, 1.21 + 0.51 * u)
        look = aim(0.42, 0.45)
        fov = 27 + 8 * u
        roll = -0.032 + 0.041 * u
        blur = 0.007
      } else if (t < 27.21) {
        const u = amount(25.47, 27.21)
        eye = rail(0.82 - 4.72 * u, 5.91 - 0.44 * u, 1.87 + 0.74 * u)
        look = aim(-0.26, 0.52)
        fov = 41 - 6 * u
        blur = 0.009
      } else {
        const u = amount(27.21, final)
        eye = rail(-5.46 - 3.46 * u, 2.1 + 3.39 * u, 1.89 + 1.98 * u)
        look = aim(0.37 + 0.65 * u, 0.58)
        fov = 38 - 7 * u
      }
      if (t < 21.86)
        caption(
          tag + (r.qualifying ? '   /   QUALIFYING' : '   /   FINAL LAP'),
          team,
          'CAR ' + p.num,
          t - from,
        )
      else if (t < 22.99) clear()
      else
        caption(
          'Chequered flag   /   ' + tag,
          r.qualifying
            ? 'Pole position'
            : r.player.rank === 1
              ? 'Victory'
              : 'P' + r.player.rank,
          info,
          t - 22.99,
        )
    }
    if (cam.view?.enabled) cam.clearViewOffset()
    cam.up.set(0, 1, 0)
    cam.position.copy(eye)
    cam.fov = clamp(fov * Math.max(1, 1.51 / cam.aspect), 16, 92)
    cam.lookAt(look)
    // Leave clean negative space below the car for the live lower third.
    const tan = Math.tan((cam.fov * Math.PI) / 360)
    cam.rotateY(Math.atan(2 * pan * Math.min(2, cam.aspect) * tan))
    cam.rotateX(-Math.atan(2 * lift * tan))
    cam.rotateZ(roll)
    cam.userData.pan = blur * cameraSide
    cam.updateProjectionMatrix()
    return eye.distanceTo(look)
  }
  return { sample, direct }
}
