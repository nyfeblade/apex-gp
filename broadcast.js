import { raceMoments } from './moments.js'
import { station as markerAt } from './course-data.js'
import * as T from 'three'
import { V, clamp, lerp, at, road, mod, bend, length } from './base.js'

// The curved glass only samples part of the original sensor. Keep precisely
// the same pixel grid, including the bilinear footprint at the rim. Cropping
// the projection also lets the frustum reject cars outside the glass.
export function mirrorTarget(glass) {
  const view = glass.getObjectByName('Reflection')
  const { uv } = glass.geometry.attributes
  const w = 480,
    h = 146
  let left = w,
    right = 0,
    bottom = h,
    top = 0
  for (let i = 0; i < uv.count; i++) {
    const x = w * uv.getX(i),
      y = h * uv.getY(i)
    left = Math.min(left, Math.floor(x - 1))
    right = Math.max(right, Math.ceil(x + 1))
    bottom = Math.min(bottom, Math.floor(y - 1))
    top = Math.max(top, Math.ceil(y + 1))
  }
  const width = right - left,
    height = top - bottom
  const aspect = view.aspect
  view.setViewOffset(w, h, left, h - top, width, height)
  view.aspect = aspect
  view.updateProjectionMatrix()
  const texture = new T.WebGLRenderTarget(width, height, {
    type: T.HalfFloatType,
  })
  texture.texture.repeat.set(w / width, h / height)
  texture.texture.offset.set(-left / width, -bottom / height)
  glass.material.map = texture.texture
  return { glass, view, texture }
}

// The camera is mounted above the rear crash structure. Use a real second
// view and flip the horizontal axis, as a physical mirror does.
export function rearView(renderer, scene, hero, seat = 0) {
  const node = document.getElementById('mirror')
  const camera = new T.PerspectiveCamera(24, 4.8, 0.08, 2300)
  const rt = new T.WebGLRenderTarget(768, 160, { type: T.HalfFloatType })
  const pass = new T.Scene(),
    ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2)
  const quad = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.MeshBasicMaterial({
      map: rt.texture,
      side: T.DoubleSide,
      depthTest: false,
      depthWrite: false,
    }),
  )
  quad.scale.x = -1
  pass.add(quad)
  const sides = hero.mirrors.map(mirrorTarget)
  let tick = 0,
    pending = 0
  return function draw(active, c, onboard = false, reversing = active) {
    node.hidden = !reversing
    // Both cameras belong to the chassis. Refresh both on entry, then
    // stagger the passes. Hide both surfaces during every reflection.
    if (!active) {
      for (const { glass } of sides) glass.visible = false
      if (!onboard) {
        tick = 0
        return
      }
      // Space the two mirrors across the interval. Give a wet road
      // pass the slot when possible, without starving either mirror.
      const cadence = scene.userData.renderScale < 0.91 ? 5 : 3
      const phase = (tick + seat) % cadence
      const due = phase === 0 ? 1 : phase === cadence >> 1 ? 2 : 0
      const refresh = !tick ? 3 : pending || (scene.userData.wetPass ? 0 : due)
      // A deferred side always goes first next frame, even in heavy rain.
      pending = due & ~refresh
      tick++
      if (refresh) {
        const old = renderer.shadowMap.autoUpdate
        const target = renderer.getRenderTarget()
        renderer.shadowMap.autoUpdate = false
        try {
          for (const [i, { view, texture }] of sides.entries()) {
            if (!(refresh & (1 << i))) continue
            view.updateWorldMatrix(true, false)
            renderer.setRenderTarget(texture)
            renderer.render(scene, view)
          }
        } finally {
          renderer.setRenderTarget(target)
          renderer.shadowMap.autoUpdate = old
        }
      }
      for (const { glass } of sides) glass.visible = true
      return
    }
    const t = road(c.s, c.x, 1.01)
    const dir = t.f
      .clone()
      .applyAxisAngle(t.u, -c.angle - c.slip - (c.rotation || 0))
    camera.position.copy(t.p).addScaledVector(dir, -2.64)
    camera.lookAt(
      t.p.clone().addScaledVector(dir, -22).addScaledVector(t.u, -0.71),
    )

    const old = renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate = false
    hero.root.visible = false
    renderer.setRenderTarget(rt)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    hero.root.visible = true
    renderer.shadowMap.autoUpdate = old
    const { left, bottom, width, height } = node.getBoundingClientRect()
    renderer.setViewport(left, innerHeight - bottom, width, height)
    renderer.setScissor(left, innerHeight - bottom, width, height)
    renderer.setScissorTest(true)
    renderer.render(pass, ortho)
    renderer.setScissorTest(false)
    renderer.setViewport(0, 0, innerWidth, innerHeight)
  }
}

// Capture only states and events. The replay director can look ahead in
// the buffer without touching live physics, even while scrubbing backwards.
export function archive() {
  const frames = [],
    keys = [
      's',
      'x',
      'v',
      'a',
      'angle',
      'turn',
      'slip',
      'lateral',
      'frontAngle',
      'slipRatio',
      'shiftPull',
      'boxPress',
      'boostPress',
      'frontRoll',
      'rearRoll',
      'pressure',
      'slipLoad',
      'drift',
      'throttle',
      'knock',
      'hop',
      'lock',
      'temperature',
      'wear',
      'lossFL',
      'lossFR',
      'lossRL',
      'lossRR',
      'flat',
      'scrape',
      'rpm',
      'pitTime',
      'pitPos',
      'kerb',
      'kerbL',
      'kerbR',
      'clearance',
      'dx',
    ]
  const $ = (id) => document.getElementById(id)
  const panel = $('replay'),
    seek = $('seek'),
    switcher = $('replayCamera'),
    jump = $('jump'),
    rate = $('replayRate'),
    freeze = $('freeze')
  const moments = raceMoments(),
    chapters = $('chapters')
  let view = frames,
    liveIncidents = [],
    playlist = [],
    chapter = 0
  function select(i) {
    const part = playlist[i]
    chapter = i
    view = part?.frames ?? frames
    incidents = part?.incidents ?? liveIncidents
    first = view[0].t
    end = view.at(-1).t
    crash = incidents
      .filter((e) => e.player && e.force > 4 && e.t >= first && e.t <= end)
      .sort((a, b) => b.force - a.force)[0]
    jump.hidden = !crash
    chapters.hidden = !part
    if (part) {
      $('chapterName').textContent = part.title
      $('chapterIndex').textContent =
        'HIGHLIGHTS  /  ' +
        (i + 1) +
        ' OF ' +
        playlist.length +
        '  ·  LAP ' +
        part.lap
      $('prevChapter').disabled = !i
      $('nextChapter').disabled = i + 1 === playlist.length
    }
    shots = 0
    reseed++
    hold(false)
    scrub(first)
  }
  $('prevChapter').onclick = () => {
    if (chapter > 0) select(chapter - 1)
  }
  $('nextChapter').onclick = () => {
    if (chapter + 1 < playlist.length) select(chapter + 1)
  }
  const speeds = [0.8, 1, 0.25, 0.5]
  const modes = ['Director', 'Continuous', 'Aerial']
  let elapsed = 0,
    index = 0,
    shot = null,
    mode = 0,
    pace = 0,
    paused = false,
    first = 0,
    end = 0
  let incidents = [],
    seeking = false,
    crash = null,
    reseed = 0,
    shots = 0,
    traffic = false
  function hold(flag) {
    paused = flag
    freeze.textContent = paused ? 'Play' : 'Pause'
  }
  function scrub(t) {
    elapsed = clamp(t, first, end)
    index = 0
    shot = null
    seeking = true
  }
  seek.oninput = () => scrub(lerp(first, end, Number(seek.value) / 1000))
  freeze.onclick = () => hold(!paused)
  rate.onclick = () => {
    pace = (pace + 1) % speeds.length
    rate.textContent = speeds[pace] + '×'
  }
  switcher.onclick = () => {
    mode = (mode + 1) % modes.length
    switcher.textContent = modes[mode]
    shot = null
  }
  jump.onclick = () => {
    if (crash) {
      scrub(crash.t - 1.15)
      hold(false)
    }
  }
  function plan(p, impact) {
    // Fit the duration to each approach. Scan the next bends for an apex
    // and choose between wide shots, near flybys and a high pursuit view.
    let which = ++shots
    const variation =
      0.5 + 0.5 * Math.sin(0.073 * p.s + which * 5.31 + reseed * 0.93)
    let turn = 0,
      big = 0,
      progress = 0
    const reach = clamp(p.v * (1.4 + 1.23 * variation), 39, 173)
    for (let s = 8; s < reach; s += 5) {
      let k = bend(p.s + s, 12)
      if (Math.abs(k) > big) {
        big = Math.abs(k)
        turn = k
        progress = s
      }
    }
    const corner = big > 0.007,
      flyby = !corner && variation < 0.52
    const pursuit = !impact && which % 4 === 3 && p.v > 16
    let station = p.s + (corner ? clamp(progress + 14, 33, 105) : reach)
    let side = corner ? Math.sign(turn) : variation > 0.5 ? 1 : -1
    let height = flyby
      ? 1.42
      : traffic
        ? 6.6
        : corner
          ? 4.85 + variation * 2.6
          : 2.1
    let width = traffic ? 2.82 : flyby ? 1.79 : 2.16
    let release =
      station +
      (corner
        ? 28 + 42 * variation
        : flyby
          ? 11 + 23 * variation
          : 54 + 37 * variation)
    let minTime =
      elapsed +
      (pursuit
        ? 3.75 + variation * 1.4
        : traffic
          ? 2.36
          : 1.2 + 0.78 * variation)
    if (impact) {
      station = impact.s + 9 + Math.min(17, impact.speed * 0.22)
      side = impact.x > 0 ? -1 : 1
      height = 5.86
      width = 4.32
      release = station + 25
      minTime = impact.t + 2.25
    }
    if (mod(station, length) < 158 || mod(station, length) > length - 155)
      side = -1
    for (const marker of [4, 453, 960, 1540, 2096, 2696]) {
      const offset =
        mod(
          station - (marker === 4 ? 4 : markerAt(marker)) + length * 0.5,
          length,
        ) -
        length * 0.5
      if (Math.abs(offset) < 8) station += 9 - offset
    }
    return {
      station,
      side,
      height,
      width,
      release,
      minTime,
      pursuit,
      impact,
      which,
      start: elapsed,
    }
  }
  return {
    clear() {
      moments.clear()
      view = frames
      liveIncidents = []
      playlist = []
      frames.length = 0
      incidents = []
      panel.hidden = true
    },
    save(r, surface = null) {
      liveIncidents = incidents = r.incidents
      if (
        !r.elapsed ||
        (frames.length &&
          r.elapsed - frames[frames.length - 1].t < 1 / 42 &&
          !r.finished &&
          // Keep the first rendered tick after a strike or a repair even
          // when that tick falls inside the usual replay sampling interval.
          (r.elapsed === frames.at(-1).t ||
            r.cars.every((c, i) => {
              const old = frames.at(-1).cars[i]
              return (
                c.contacts === old.contacts &&
                c.pit === old.pit &&
                c.service === old.service &&
                c.broken === old.broken
              )
            })))
      )
        return
      frames.push({
        control: {
          surface,
          weather: r.weather,
          rain: r.rain,
          wetness: r.wetness,
          rubber: r.rubber,
          dryLine: r.dryLine,
          flagMask: r.flagMask,
          green: r.green,
        },
        t: r.player.finish ? r.player.lapStart : r.elapsed,
        cars: r.cars.map((c) => ({ ...c })),
      })
      moments.capture(r, frames, frames.at(-1))
      while (frames.length > 1 && frames.at(-1).t - frames[0].t > 20)
        frames.shift()
    },
    ready() {
      return frames.length > 12
    },
    hasHighlights() {
      return moments.playlist().length >= 2
    },
    show(active, highlights = false) {
      playlist = highlights ? moments.playlist() : []
      panel.hidden = !active
      $('hud').hidden = active
      if (active && frames.length) select(0)
      else {
        view = frames
        incidents = liveIncidents
        chapters.hidden = true
      }
    },
    sample(dt, absoluteTime) {
      if (absoluteTime != null) {
        const t = clamp(absoluteTime, first, end)
        if (t < elapsed || t - elapsed > 0.18) scrub(t)
        dt = t - elapsed
      }
      if (
        absoluteTime == null &&
        elapsed > end &&
        !paused &&
        chapter + 1 < playlist.length
      )
        select(chapter + 1)
      const seeked = seeking
      seeking = false
      const delta = absoluteTime != null ? dt : paused ? 0 : dt * speeds[pace]
      elapsed += delta
      if (elapsed > end + 0.075 && chapter + 1 >= playlist.length) return
      const t = Math.min(elapsed, end)
      while (index + 2 < view.length && view[index + 1].t <= t) index++
      let a = view[index],
        b = view[index + 1]
      const u = clamp((t - a.t) / Math.max(0.00001, b.t - a.t), 0, 1)
      const cars = a.cars.map((c, i) => {
        const next = b.cars[i]
        const hit = incidents.some(
          (e) => e.t > a.t && e.t <= b.t && e.ids.includes(c.id) && t >= e.t,
        )
        // Keep single-frame service changes on the same clock as the tool
        // animation. Otherwise the old livery or wing can flash for one frame
        // when a seek lands between the last two recorded simulation ticks.
        const inBox = c.pit === 2 && next.pit === 2
        const boxTime = inBox ? lerp(c.pitTime, next.pitTime, u) : 0
        const tyreSwap = inBox && !c.service && next.service
        const wingSwap =
          inBox && c.pitWing && c.pitTime < 4.72 && next.pitTime >= 4.72
        const after =
          (tyreSwap && boxTime >= 1.97) || (wingSwap && boxTime >= 4.72)
        let result = { ...(hit || after || u > 0.9999 ? next : c) }
        const changed = c.contacts !== next.contacts || tyreSwap
        for (let k of keys) {
          // Do not start deflating a tyre or hopping before the contact.
          if (
            changed &&
            (k.startsWith('loss') ||
              k === 'flat' ||
              k === 'hop' ||
              k === 'scrape')
          )
            continue
          // Pit entry and release reset the wheel clock. Never interpolate
          // backwards through an entire stint when arriving on the marks.
          if (
            c.pit !== next.pit &&
            next.pit === 2 &&
            (k === 'frontRoll' || k === 'rearRoll')
          )
            continue
          if (tyreSwap && (k === 'temperature' || k === 'wear')) continue
          if (c[k] !== undefined) result[k] = lerp(c[k], next[k], u)
        }
        let angle = next.rotation - c.rotation
        result.rotation =
          c.rotation + Math.atan2(Math.sin(angle), Math.cos(angle)) * u
        return result
      })
      const player = cars.find((c) => c.id === 7)
      traffic = cars.some((c) => c !== player && Math.abs(c.s - player.s) < 12)
      seek.value = (1000 * (t - first)) / Math.max(0.01, end - first)
      return {
        ...a.control,
        surface: (u >= 1 ? b : a).control.surface,
        player,
        cars,
        incidents,
        elapsed: t,
        dt: delta,
        paused,
        countdown: 0,
        seek: seeked,
      }
    },
    aim(cam, p) {
      cam.up.set(0, 1, 0)
      const impact = incidents.find(
        (e) =>
          e.player &&
          e.force >= 4 &&
          elapsed >= e.t - 1.32 &&
          elapsed < e.t + 2.2,
      )
      if (
        !shot ||
        (impact &&
          shot.impact !== impact &&
          (!shot.impact || elapsed >= shot.minTime)) ||
        (elapsed >= shot.minTime &&
          (p.s > shot.release ||
            shot.pursuit ||
            shot.impact ||
            p.s < shot.station - 194 ||
            elapsed > shot.start + 5.6))
      ) {
        shot = plan(p, impact)
      }
      const helicopter = mode === 2 || (!mode && shot.pursuit)
      const rail = mode === 1
      const eye = helicopter
        ? at(p.s - 9, -5, 14.6)
        : rail
          ? at(p.s + 5.55, -10.14, 2.78)
          : at(shot.station, shot.side * 10.37, shot.height)
      const look = at(p.s + (helicopter ? 3.6 : 0.44), p.x, 0.57)
      const dist = eye.distanceTo(look)
      const frameSize = helicopter
        ? 6.95
        : rail
          ? 2.63
          : shot.width + dist * (shot.impact ? 0.028 : 0.026)
      cam.position.copy(eye)
      cam.fov = clamp(
        ((2 * Math.atan(frameSize / Math.max(0.1, dist)) * 180) / Math.PI) *
          Math.max(1, 1.4 / cam.aspect),
        4.75,
        94,
      )
      cam.lookAt(look)
      cam.updateProjectionMatrix()
      const tangent = road(p.s).f,
        away = look.clone().sub(eye).normalize()
      const transverse = away.clone().cross(tangent).y
      const relative = helicopter || rail ? 0 : p.v
      cam.userData.pan = paused
        ? 0
        : clamp(
            (relative * transverse + (rail || helicopter ? p.v * 0.59 : 0)) /
              (Math.max(1, dist) *
                Math.tan((cam.fov * Math.PI) / 360) *
                cam.aspect *
                238),
            -0.043,
            0.043,
          ) * speeds[pace]
      cam.userData.sound = {
        level: Math.min(1, 19 / Math.max(1, dist)),
        doppler: clamp(343 / (343 + relative * away.dot(tangent)), 0.78, 1.29),
      }
      cam.userData.shot = mode ? modes[mode] : shot.which
      return dist
    },
  }
}
