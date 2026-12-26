import { direction } from './story-blocking.js'
import { samplePath } from './story-walk.js'
import * as T from 'three'
import { V, lerp, clamp } from './base.js'

const smooth = (x, a, b) => T.MathUtils.smoothstep(x, a, b)
export function rigLights(scene, quality = 2) {
  const ambient = new T.HemisphereLight(0xd6e4ff, 0xb99b94, 0.79)
  const key = new T.DirectionalLight(0xffe6d0, 2.3)
  const rim = new T.DirectionalLight(0xffd7ad, 2.8)
  const fill = new T.DirectionalLight(0xb2d4ff, 0.62)
  // The red service lamp is shielded above the bench. Keep its pool
  // of light on the equipment and away from faces and the upper set.
  const practical = new T.SpotLight(0xff4330, 1.1, 4.3, 1.18, 0.78)
  practical.target.position.set(-0.13, 0, -0.67)
  scene.add(key, key.target, fill, rim, ambient, practical, practical.target)
  key.position.set(-3.63, 4.45, 3.61)
  key.target.position.set(0, 1.01, 0.52)
  key.castShadow = quality > 0
  Object.assign(key.shadow.camera, {
    left: -4.9,
    right: 4.9,
    top: 3.31,
    bottom: -3.31,
    near: 0.1,
    far: 13,
  })
  key.shadow.mapSize.setScalar(quality === 2 ? 2048 : 1024)
  key.shadow.bias = -0.00009
  key.shadow.normalBias = 0.00115
  rim.position.set(1.43, 1.06, -1.54)
  fill.position.set(1.46, 0.57, 1.92)
  practical.position.set(-0.13, 1.13, -0.92)
  scene.background = new T.Color(0x182434)
  scene.fog = new T.FogExp2(0x26304b, 0.039)
  return ({ weather, phase, chapter }) => {
    const wet = weather === 2,
      evening = weather === 1 || phase === 'ending'
    key.color.set(evening ? 0xffe4ce : wet ? 0xdce9ff : 0xfff4e1)
    key.intensity = wet ? 2.89 : 3.37
    ambient.intensity = wet ? 0.87 : 0.9
    rim.color.set(evening ? 0xffb269 : 0xd5eeff)
    rim.intensity = evening ? 4.1 : wet ? 2.76 : 3.33
    fill.intensity = wet ? 0.87 : 0.75
    practical.intensity = chapter === 3 || wet ? 1.75 : 1.1
    scene.environmentIntensity = wet ? 0.23 : 0.28
  }
}

// Cuts are keyed to performances, including the different race outcomes.
// Let the last words continue over a reaction or the next physical action.
export function shotPlan(lines, chapter, phase) {
  const beats = []
  let at = phase === 'debrief' ? 0.68 : phase === 'ending' ? 1.36 : 1.75
  lines.forEach((l, i) => {
    l.at = at
    l.end = at + l.duration
    at = l.end + 0.37 + ((chapter + i) % 3) * 0.085
  })
  const duration =
    lines.at(-1).end +
    (phase === 'ending' ? 1.65 : phase === 'debrief' ? 0.86 : 1.17)
  const block = direction(lines, chapter, phase, duration)
  const [a, b, c, d, e] = lines.map((l) => l.at)
  const m = 'mara',
    n = 'nico'
  const cut = (time, style, who = m) => beats.push({ time, style, who })
  if (phase === 'debrief') cut(0, 'follow', lines[0].who)
  else if (phase === 'ending') {
    cut(0, 'both')
    cut(a + 0.61, 'mid', lines[0].who)
    cut(b - 0.31, 'tight', lines[1].who)
    cut(duration - 2.05, 'two', lines[1].who)
  } else
    switch (chapter) {
      case 0:
        cut(0, 'entry')
        cut(a + 1.82, 'mid')
        cut(b - 0.24, 'follow', n)
        cut(c - 0.32, 'across')
        cut(c + 1.88, 'tight')
        cut(d - 0.6, 'business', n)
        cut(d + 2.26, 'tight', n)
        cut(e + 0.19, 'two')
        cut(e + 1.48, 'tight')
        break
      case 1:
        cut(0, 'follow')
        cut(b - 0.38, 'mid', n)
        cut(b + 2.52, 'wide', n)
        cut(c - 0.33, 'tight')
        cut(d - 0.32, 'wheel', n)
        cut(d + 2.27, 'tight', n)
        break
      case 2:
        cut(0, 'wide', n)
        cut(a + 0.92, 'mid', n)
        cut(b - 0.51, 'mid')
        cut(b + 2.23, 'two')
        cut(c + 0.03, 'tight', n)
        cut(d - 0.64, 'follow')
        cut(d + 1.85, 'tight')
        break
      case 3:
        cut(0, 'wide', n)
        cut(a + 0.81, 'across', n)
        cut(b + 0.12, 'two')
        cut(b + 2.8, 'mid')
        cut(c - 0.89, 'follow', n)
        cut(c + 1.63, 'tight', n)
        cut(d - 0.26, 'mid')
        break
      case 4:
        cut(0, 'wheel', n)
        cut(a + 1.47, 'tight', n)
        cut(b - 0.65, 'mid')
        cut(c - 0.22, 'two', n)
        cut(d - 0.37, 'mid')
        cut(d + 2.06, 'tight')
        break
      case 5:
        cut(0, 'entry')
        cut(a + 0.34, 'mid')
        cut(b - 0.66, 'both', n)
        cut(b + 0.37, 'mid', n)
        cut(c - 0.32, 'follow')
        break
      case 6:
        cut(0, 'mid')
        cut(a + 1.23, 'wide', n)
        cut(b + 0.16, 'mid', n)
        cut(c - 0.36, 'across')
        cut(c + 1.83, 'two')
        cut(d - 0.47, 'follow', n)
        break
      case 7:
        cut(0, 'wide', n)
        cut(a + 0.62, 'mid', n)
        cut(b - 0.42, 'follow')
        cut(b + 2.19, 'across')
        cut(c - 0.46, 'both', n)
        cut(c + 1.03, 'mid', n)
        cut(d - 0.64, 'two')
        cut(d + 0.48, 'tight')
    }
  return { beats, duration, block }
}
export function frameCamera(camera, plan, t, actors, chapter, motion) {
  const { beats, block } = plan
  let i = 0
  while (i + 1 < beats.length && beats[i + 1].time <= t) i++
  const shot = beats[i],
    dt = t - shot.time
  const span = (beats[i + 1]?.time ?? plan.duration) - shot.time
  const u = clamp(dt / span, 0, 1),
    f = motion ? 0.7 * u + 0.3 * smooth(u, 0, 1) : 0.46
  const { who } = shot
  const side = who === 'mara' ? -1 : 1,
    other = side < 0 ? 'nico' : 'mara'
  const aspect = camera.aspect
  const pos = V(),
    aim = V()
  const eye = actors[who].eyes
  const mate = actors[other].eyes
  const point = (name, offset = 0) => {
    const p = samplePath(block[name], t + offset, name === 'nico')
    return V(p.x, name === 'nico' ? 1.705 : 1.604, p.z)
  }
  const pivot = point(who)
  const follow = point(who, motion ? -0.082 : 0)
  let style = shot.style
  if (aspect < 1.14 && ['entry', 'both', 'two', 'across'].includes(style))
    style = style === 'entry' ? 'wide' : 'mid'
  let fov = 35
  let focus = eye
  if (style === 'entry') {
    // A low, lateral dolly from the open shutter, tracking a real walk.
    pos.set(
      follow.x + lerp(2.48, 1.54, f),
      lerp(0.84, 1.25, f),
      follow.z + lerp(2.97, 2.66, f),
    )
    aim.set(pivot.x + 0.22, lerp(0.908, 1.032, f), pivot.z)
    fov = lerp(39, 40, f)
  } else if (style === 'wide') {
    pos.set(
      follow.x - side * lerp(2.22, 1.04, f),
      lerp(0.95, 1.32, f),
      follow.z + 3.05,
    )
    aim.set(pivot.x - side * 0.28, lerp(0.94, 1.11, f), pivot.z)
    fov = 40
  } else if (style === 'both' || style === 'two') {
    const e1 = point('mara'),
      e2 = point('nico')
    aim.copy(e1).lerp(e2, 0.5)
    const gap = e1.distanceTo(e2),
      wide = style === 'both'
    const range = wide
      ? Math.max(3.55, gap * 0.84 + 1.3)
      : Math.max(2.14, gap * 0.94 + 1.13)
    pos.set(
      aim.x + side * lerp(0.6, -0.28, f),
      wide ? 1.01 + 0.29 * f : 1.56 - 0.038 * f,
      aim.z + range + 0.27 * (1 - f),
    )
    aim.y = wide ? 1.01 : 1.432
    fov = wide ? 39 : 35
    focus = eye.clone().lerp(mate, 0.19)
  } else if (style === 'across') {
    const start = point(other),
      axis = start.clone().sub(pivot)
    axis.y = 0
    const length = axis.length()
    axis.normalize()
    const cross = V(-axis.z, 0, axis.x).multiplyScalar(-side)
    pos
      .copy(pivot)
      .addScaledVector(axis, length + 0.61)
      .addScaledVector(cross, 0.338 + 0.033 * f)
    pos.y = pivot.y + 0.028
    aim.copy(pivot).addScaledVector(cross, 0.152)
    aim.y -= 0.115
    fov = T.MathUtils.radToDeg(2 * Math.atan(0.455 / pos.distanceTo(aim)))
  } else {
    const tight = style === 'tight',
      work = style === 'business' || style === 'wheel'
    const angle =
      style === 'wheel'
        ? 0.52
        : work
          ? -0.13
          : style === 'follow'
            ? -side * 0.28
            : -side * (tight ? 0.43 : 0.54)
    const theta = angle + (0.5 - f) * side * 0.24
    const distance =
      (work ? 2.52 : style === 'follow' ? 2.78 : tight ? 1.22 : 1.89) -
      (work ? 0.37 : style === 'follow' ? 1.38 : 0.24) * f
    pos
      .copy(follow)
      .add(
        V(
          Math.sin(theta) * distance,
          work
            ? -0.34
            : tight
              ? 0.016
              : style === 'follow'
                ? -0.41 + 0.34 * f
                : -0.133,
          Math.cos(theta) * distance,
        ),
      )
    aim.copy(pivot).lerp(eye, 0.25)
    aim.x += work
      ? style === 'wheel'
        ? -0.282
        : 0.111
      : -side * (tight ? 0.066 : 0.105)
    aim.y -= work
      ? 0.264
      : tight
        ? 0.026
        : style === 'follow'
          ? 0.33 - 0.21 * f
          : 0.208
    fov = work ? 34 : tight ? 29 : 33
    if (work)
      focus = eye.clone().lerp(V(block.cart[0], 1.31, block.cart[1]), 0.43)
  }
  if (motion) {
    pos.y += 0.0031 * Math.cos(t * 2.16) + 0.0015 * Math.sin(t * 3.63)
    pos.x += 0.0022 * Math.sin(t * 1.77)
    aim.y += 0.0017 * Math.sin(t * 2.29)
  }
  camera.position.copy(pos)
  camera.fov = fov * Math.pow(Math.max(1, 1.45 / aspect), 0.43)
  camera.updateProjectionMatrix()
  camera.lookAt(aim)
  return pos.distanceTo(focus)
}
