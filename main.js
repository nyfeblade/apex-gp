import { weekendStage } from './garage-tour.js'
import { frameBudget, frameMeter } from './frame-budget.js'
import { rainTexture } from './rain-skin.js'
import { rainTread } from './rain-tread.js'
import { visorState } from './rain-optics.js'
import { contactMarks } from './contact-marks.js'
import { circuitSun, followSun } from './sunlight.js'
import { lightStage, frameCar } from './studio.js'
import { localPlay } from './local-play.js'
import { storyStage } from './story-stage.js'
import { teamRadio } from './team-radio.js'
import { director } from './director.js'
import { lapTrace } from './lap-trace.js'
import { worldScale } from './course-data.js'
import { marshals } from './marshal.js'
import { service, cinema, rate } from './box-scene.js'
import { failures } from './damage.js'
import { destruction } from './impact.js'
import { archive, rearView } from './broadcast.js'
import { effects } from './particles.js'
import { corner, gap, entryList } from './race.js'
import { session as race } from './session.js'
import { AudioDrive } from './engine.js'
import { options, views, controls } from './controls.js'
import { display, format } from './hud.js'
import { finish } from './post.js'
import * as T from 'three'
import {
  V,
  PI,
  road,
  at,
  length,
  clamp,
  lerp,
  mix,
  mod,
  bend,
  point,
  paint,
} from './base.js'
import { garage, colors, names } from './car.js'
import { weather } from './weather.js'
import { environment } from './world.js'
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)]
const compactGPU =
  matchMedia('(pointer:coarse)').matches ||
  (navigator.deviceMemory || 8) <= 4 ||
  (navigator.hardwareConcurrency || 8) <= 4
let renderer
try {
  renderer = new T.WebGLRenderer({
    canvas: $('#screen'),
    // Only the scene target needs MSAA, never the final screen quad.
    antialias: false,
    powerPreference: 'high-performance',
  })
} catch (e) {
  $('#loading').textContent =
    'Apex GP needs WebGL 2. Enable hardware acceleration or open the file in another browser.'
  throw e
}

renderer.toneMapping = T.NeutralToneMapping
renderer.toneMappingExposure = 0.91
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFSoftShadowMap
const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(43, 1, 0.055, 2500),
  loader = new T.TextureLoader()
const tex = {},
  timer = performance.now()
// Resizing a visible WebGL canvas can stall until the GPU drains. Only
// change its backing store for a new screen size or pixel budget. The
// frame pacer changes the offscreen scene and grading passes together.
let scale = 1,
  nativeRatio = 1,
  redraw = true
const pacer = frameBudget()
const meterNode = $('#frameMeter')
const meter = frameMeter(meterNode, renderer.domElement)
function sizes() {
  cam.aspect = innerWidth / Math.max(1, innerHeight)
  cam.updateProjectionMatrix()
  nativeRatio = Math.min(
    devicePixelRatio,
    Math.sqrt(
      (compactGPU
        ? [510000, 960000, 1880000]
        : [
            880000,
            1750000,
            [3350000, 3686400, 8294400][options.resolution] ?? 3350000,
          ])[options.quality] / Math.max(1, innerWidth * innerHeight),
    ),
  )
  scale = 1
  pacer.reset()
  if (
    renderer.getPixelRatio() !== nativeRatio ||
    renderer.domElement.width !== Math.floor(innerWidth * nativeRatio) ||
    renderer.domElement.height !== Math.floor(innerHeight * nativeRatio)
  )
    renderer.setDrawingBufferSize(innerWidth, innerHeight, nativeRatio)
  redraw = true
}
function paceFrames(dt) {
  if (options.quality === 2 && options.fixedPixels) return
  const pixels = innerWidth * innerHeight * nativeRatio ** 2
  const next = pacer.step(
    document.hidden ? 0 : dt,
    scale,
    options.frameTarget,
    pixels,
    compactGPU,
  )
  scale = next
}
addEventListener('resize', sizes)
sizes()
async function init() {
  const images = Object.keys(DATA).filter(
    (k) =>
      typeof DATA[k] === 'string' &&
      (DATA[k].startsWith('data:image') || DATA[k].endsWith('.webp')),
  )
  const web = DATA.car.startsWith('./')
  let loaded = 0
  const status = $('#loading small')
  async function prepare(job) {
    try {
      await job()
    } catch (e) {
      if (!web) throw e
      await new Promise((resolve) => setTimeout(resolve, 310))
      await job()
    }
    const progress = ++loaded / (images.length + 1)
    if (web) {
      status.textContent =
        progress === 1
          ? 'Preparing the grid'
          : 'Loading circuit · ' + Math.floor(progress * 100) + '%'
      $('.progress').style.setProperty('--ready', progress * 100 + '%')
    }
  }
  await Promise.all([
    prepare(async () => {
      if (!web) return
      const res = await fetch(DATA.car)
      if (!res.ok) throw new Error('Could not load car. Reload to retry.')
      DATA.car = new Uint8Array(await res.arrayBuffer())
    }),
    ...images.map((k) =>
      prepare(async () => {
        tex[k] = await loader.loadAsync(DATA[k])
        tex[k].anisotropy = k === 'sky' ? 1 : [2, 6, 12][options.quality]
      }),
    ),
    ...['barlow', 'inter', 'cond', 'tall'].map((name) =>
      document.fonts.load('20px ' + name),
    ),
  ])
  // Let the loading screen paint before the first shader compilation.
  await new Promise((resolve) =>
    requestAnimationFrame(() => setTimeout(resolve, 0)),
  )
  const env = environment(scene, tex)
  let key = new T.DirectionalLight(0xffebce, 3.05),
    fill = new T.HemisphereLight(0xc1d9ff, 0xe1d2c1, 0.9)
  let bounce = new T.DirectionalLight(0xfff2df, 0.51)
  bounce.position.set(-5, 4, -2)
  scene.add(fill, key, key.target, bounce)
  const farSun = new T.DirectionalLight(0xffebce, 3.58)
  farSun.target.position.set(338 * worldScale, 8, 29 * worldScale)
  const atlas = compactGPU ? 2048 : 4096
  farSun.shadow.mapSize.set(atlas, atlas)
  farSun.shadow.normalBias = 0.105
  farSun.shadow.bias = -0.00015
  farSun.castShadow = true
  farSun.shadow.autoUpdate = false
  farSun.shadow.needsUpdate = true
  scene.add(farSun, farSun.target)
  key.castShadow = true
  Object.assign(key.shadow.camera, {
    left: -15,
    right: 15,
    top: 14,
    bottom: -14,
    near: 0.5,
    far: 246,
  })
  const nearShadow = compactGPU ? 1024 : 2048
  key.shadow.mapSize.set(nearShadow, nearShadow)
  key.shadow.bias = -0.00009
  key.shadow.normalBias = 0.009
  key.shadow.radius = 2
  circuitSun(key, farSun)
  function shadow(p) {
    followSun(key, p)
  }
  const factory = garage(tex, env.roadY),
    hero = factory.create()
  let showroom = -166,
    here = road(showroom, 0, 0)
  hero.root.position.copy(here.p)
  hero.root.rotation.y = here.yaw
  shadow(here.p)
  env.update(here.p, 0)
  let probe = new T.WebGLCubeRenderTarget(compactGPU ? 192 : 384, {
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  let eyes = new T.CubeCamera(0.15, 2200, probe)
  eyes.position.copy(here.p).add(V(0, 1.11, 0))
  scene.environmentIntensity = 0.69
  // Capture only the circuit. Moving cars and crew join the scene below.
  const conditions = weather(
    scene,
    renderer,
    { key, fill, bounce, farSun },
    tex,
    eyes,
  )
  scene.add(hero.root)
  let studio
  const post = finish(renderer, scene, cam)
  const flags = marshals(scene),
    box = service(scene, hero, factory)
  // Keep one spotlight in the race lighting layout. Adding a light when
  // the crew comes into view would relink every lit shader mid-approach.
  const pitLamp = new T.SpotLight(0xe6f6ff, 0, 8, 1.09, 0.79, 1.8)
  pitLamp.position.y = 3.46
  scene.add(pitLamp, pitLamp.target)
  // Draw a nearby rival box as well. Keep one crew active per bay and
  // reuse each rig on replays. The player camera always stays on their stop.
  const rivalRigs = new Map()
  let otherBox, secondBox, factory2, hero2, mirror2
  function endService() {
    box.clear()
    pitLamp.intensity = 0
    secondBox?.clear()
    otherBox?.clear()
    otherBox = null
  }
  function animateStops(r) {
    const p = r.player,
      q = r.player2
    const distance = (c) =>
      Math.min(Math.abs(gap(c, p)), q ? Math.abs(gap(c, q)) : Infinity)
    if (q) {
      if (q.pit && !secondBox) secondBox = service(scene, hero2, factory2)
      secondBox?.work(q)
    }
    let closest = null
    for (const c of r.cars) {
      if (
        c === p ||
        c === q ||
        !c.pit ||
        c.pitPos < -20 ||
        c.pitPos > 10 ||
        distance(c) > 66
      )
        continue
      if (c.team === p.team && p.pit && p.pitPos >= c.pitPos - 5) continue
      if (q?.pit && c.team === q.team && q.pitPos >= c.pitPos - 5) continue
      if (!closest || distance(c) < distance(closest)) closest = c
    }
    let next = null
    if (closest && options.quality > 0) {
      const actor = rivals[closest.id]
      if (!rivalRigs.has(actor))
        rivalRigs.set(actor, service(scene, actor, factory, false))
      next = rivalRigs.get(actor)
    }
    if (otherBox && otherBox !== next) otherBox.clear()
    otherBox = next
    if (otherBox) otherBox.work(closest)
    box.work(p)
    if (otherBox && p.pit === 1 && p.team === closest.team) box.clear()
    if (otherBox && q?.pit === 1 && q.team === closest.team) secondBox?.clear()
  }
  const mirror = rearView(renderer, scene, hero),
    clips = archive()
  const audio2 = new AudioDrive(
    Object.assign(Object.create(options), { music: 0 }),
  )
  let screening = false,
    camLean = 0,
    heading = 0,
    lookIn = 0
  const contactLayer = new T.Group()
  contactLayer.name = 'Tyre effects'
  scene.add(contactLayer)
  const marks = contactMarks(contactLayer, env.roadY),
    fx = effects(contactLayer, env.roadY),
    hud = display(scene),
    audio = new AudioDrive(options)
  const radio = teamRadio(audio, options)
  let boostView = 0,
    playing = false,
    paused = false,
    r = null,
    shake = 0,
    time = 0,
    last = 0
  const fleet = new Map()
  function opponent(col, n) {
    if (!fleet.has(n)) {
      const actor = factory.create(col, n)
      actor.root.visible = false
      scene.add(actor.root)
      fleet.set(n, actor)
      // Rivals have batched carbon and a separate paint shader. The
      // player's damage preview cannot warm these two program variants.
      // All opponents share them, including on split-screen starts.
      if (fleet.size === 1) post.prepare(actor.damagePreview())
    }
    return fleet.get(n)
  }
  // Use small, interruptible jobs in the garage. A quick start still builds
  // any remaining cars on demand and never waits on a background queue.
  let queued = false,
    nextJob = 0,
    preparedFor = -1
  function prepareGrid() {
    if (
      queued ||
      playing ||
      preparedFor === options.paint ||
      performance.now() < nextJob
    )
      return
    queued = true
    const task = () => {
      queued = false
      if (playing || document.hidden || options.solo) return
      const next = entryList(options.paint).find(
        (row, i) => i !== 7 && !fleet.has(row[2]),
      )
      if (!next) {
        preparedFor = options.paint
        return
      }
      const actor = opponent(next[1], next[2])
      const maps = new Set()
      actor.root.traverse((obj) => {
        const map = obj.material?.map
        if (map && !map.isRenderTargetTexture) maps.add(map)
      })
      for (const map of maps) renderer.initTexture(map)
      nextJob = performance.now() + 65
    }
    if (window.requestIdleCallback)
      window.requestIdleCallback(task, { timeout: 115 })
    else setTimeout(task, 55)
  }
  let rivals
  const debris = destruction(
    scene,
    () => rivals,
    (hit, state) => {
      if (!options.sound || (paused && !screening) || state.paused) return
      audio.impact(hit, state.player)
      if (state.player2)
        audio2.impact(
          { ...hit, player: hit.player2, playerSide: hit.playerSide2 },
          state.player2,
        )
    },
  )
  const unlock = $('#audioFocus')
  const resumeAudio = () => {
    if (!playing || paused || !options.sound) return
    for (const drive of r?.local ? [audio, audio2] : [audio]) {
      if (drive.ctx?.state === 'suspended') drive.ctx.resume().catch(() => {})
    }
  }
  unlock.onclick = resumeAudio
  addEventListener('keydown', resumeAudio)
  addEventListener('pointerdown', resumeAudio)
  function event(type, arg) {
    if (options.sound) audio.signal(type)
    if (type === 'noStop') hud.shout(arg || 'Pit entry closed')
    if (type === 'pitExit') hud.shout('Pit limiter off')
    if (type === 'pass')
      hud.news(r.cars[arg[0]].name + ' passes ' + r.cars[arg[1]].name, 2)
    if (type === 'lock' && Math.abs(gap(r.cars[arg], r.player)) < 110)
      hud.news(r.cars[arg].name + '  ·  Lock-up', 1.6)
    if (type === 'spin') hud.news(r.cars[arg].name + '  ·  Spin', 3.1)
    if (type === 'collision' && !arg.player && arg.force > 2.1)
      hud.news(
        arg.ids.map((i) => r.cars[i].name).join(' / ') + '  ·  Contact',
        3,
      )
    if (type === 'go') hud.shout('GO!', 1)
    if (type === 'lap')
      hud.shout('Lap  ' + r.player.laps + '   ·   ' + format(arg), 2.5)
    if (type === 'collision' && arg.player) {
      input.pad.vibrate(
        arg.force / 13,
        arg.force / 10,
        Math.min(465, 72 + arg.force * 16),
        true,
      )
      shake = Math.min(0.198, 0.028 + arg.force * 0.009)
      const p = r.player
      const lost = arg.parts.find((a) => a.id === p.id)
      if (p.retired) hud.shout(failures[p.retired], 1.3)
      else if (p.punctures) hud.shout('Tire losing pressure', 1.3)
      else if (lost)
        hud.shout(
          lost.bits === 4
            ? 'Rear wing lost'
            : lost.bits === 7
              ? 'Heavy damage'
              : 'Front wing damage',
          1.65,
        )
      else if (arg.force > 3)
        hud.shout(arg.wall ? 'Barrier contact' : 'Contact', 0.68)
    }
  }
  const film = director(options, audio)
  function skipScene() {
    const playingShot = film.active()
    if (!playingShot) return
    film.stop()
    last = 0
    if (playingShot === 'intro') {
      $('#hud').hidden = false
      raceCamera(0, {}, r)
      hud.update(r, options, 0)
    } else {
      clips.show(false)
      fx.reset()
      marks.show()
      debris.reset()
      raceCamera(0, {}, r)
      debris.draw(r, options.quality)
      input.finish(r)
    }
  }
  $('#skipFilm').onclick = skipScene
  const cinemaStory = storyStage(renderer, factory, options, audio, post)
  const split = localPlay(options, views, {
    lobby() {
      input.releaseCamera()
      $('#home').hidden = $('.tools').hidden = $('#hud').hidden = true
      film.stop()
    },
    home() {
      audio2.mute()
      audio2.ctx?.suspend().catch(() => {})
      audio.localSeat(null)
      if (hero2) hero2.root.visible = false
      factory.livery(colors[options.paint])
      input.pad.sync()
      input.home()
      r = null
      last = 0
    },
    start(race, panes, setup) {
      film.stop()
      radio.stop()
      endService()
      flags(null)
      marks.reset()
      clips.clear()
      hud.clear()
      fx.reset()
      debris.reset()
      if (!hero2) {
        factory2 = garage(tex, env.roadY)
        hero2 = factory2.create()
        scene.add(hero2.root)
        mirror2 = rearView(renderer, scene, hero2, 1)
      }
      factory.livery(colors[setup.paint])
      factory2.livery(colors[setup.paint2])
      factory2.wet(options.weather === 2, options.weather === 3)
      for (const o of fleet.values()) o.root.visible = false
      r = race
      rivals = []
      for (const c of r.cars) {
        rivals[c.id] =
          c === r.player
            ? hero
            : c === r.player2
              ? hero2
              : opponent(colors[c.team], c.num)
      }
      for (const [i, pane] of panes.entries()) {
        pane.actor = i ? hero2 : hero
        pane.mirror = i ? mirror2 : mirror
        pane.actor.inSeat(false)
        pane.actor.car.rotation.set(0, 0, 0)
        pane.actor.car.position.y = 0
        pane.audio = i ? audio2 : audio
        if (options.sound) {
          pane.audio.init()
          pane.audio.localSeat(i)
        }
      }
      playing = true
      paused = false
      redraw = true
      last = 0
    },
    signal(type, seat) {
      if (!options.sound) return
      if (seat !== 1) audio.signal(type)
      if (seat !== 0) audio2.signal(type)
    },
    pause() {
      paused = true
      audio.mute()
      audio2.mute()
      film.stop()
    },
    resume() {
      paused = false
      last = 0
      resumeAudio()
    },
  })
  const weekend = weekendStage(renderer, factory, options, post, radio, audio)
  const input = controls({
    weekend,
    openLocal: split.open,
    inLocal: split.active,
    cinemaStory,
    inScene: film.active,
    skipScene,
    music() {
      film.garage()
      audio.mix()
    },
    badges: factory.badges,
    canReplay: () => clips.ready(),
    current: () => r?.player,
    session: () => r,
    hasHighlights: clips.hasHighlights,
    replay(active, highlights = false) {
      if (active && !clips.ready()) return false
      radio.stop()
      screening = active
      film.highlights(active, highlights)
      clips.show(active, highlights)
      last = 0
      if (active) {
        cam.clearViewOffset()
        fx.reset()
        debris.reset()
        hud.ribbon.visible = false
        if (options.sound) audio.init()
      } else {
        audio.mute()
        fx.reset()
        marks.show()
        debris.reset()
        raceCamera(0, { back: false }, r)
        if (cinema(r.player)) box.direct(cam, r.player)
        debris.draw(r, options.quality)
      }
      return true
    },
    paint(i) {
      factory.livery(colors[i])
      prepareGrid()
      hero.move(0, 0, 0)
    },
    audio() {
      if (!options.sound) radio.stop()
      film.garage()
      audio.mix()
      if (options.sound && playing) audio.init()
      else audio.mute()
    },
    resize: sizes,
    home() {
      radio.reset()
      film.stop()
      film.garage()
      playing = false
      paused = false
      if (scale !== 1) sizes()
      flags(null)
      endService()
      audio.mute()
      marks.reset()
      hud.clear()
      fx.reset()
      debris.reset()
      if (rivals) for (let o of rivals) if (o) o.root.visible = false
      hero.root.visible = true
      hero.car.rotation.set(0, 0, 0)
      hero.car.position.y = 0
      hero.root.position.copy(here.p)
      hero.root.rotation.set(0, here.yaw, 0)
      hero.move(0, 0, 0)
      shadow(here.p)
      env.lights.forEach((m) => m.color.set(0x381215))
    },
    start(practice, setup = {}) {
      endService()
      flags(null)
      marks.reset()
      clips.clear()
      boostView = camLean = heading = lookIn = 0
      if (options.sound) audio.init()
      for (let o of fleet.values()) o.root.visible = false
      rivals = entryList(options.paint).map(([name, col, n], i) => {
        if (i === 7) return hero
        if ((setup.solo ?? options.solo) || practice) return null
        return opponent(col, n)
      })
      playing = true
      paused = false
      last = 0
      shake = 0
      r = race(
        Object.assign(Object.create(options), {
          seed: 1 + Math.floor(Math.random() * 65535),
          practice: +practice,
          ...setup,
          get auto() {
            return input.wheelEnabled() ? 0 : options.auto
          },
        }),
        event,
      )
      r.trace = lapTrace()
      r.chapter = setup.chapter
      radio.reset(r)
      hud.clear()
      fx.reset()
      debris.reset()
      cam.clearViewOffset()
      film.stop()
      if (!practice && !input.wheelEnabled() && (!r.solo || r.qualifying))
        film.play('intro', r, clips)
    },
    pause() {
      radio.stop()
      film.stop()
      paused = true
      audio.mute()
    },
    resume() {
      paused = false
      last = 0
      if (options.sound) audio.init()
    },
    seat() {
      hud.shout(
        'Cockpit  ·  ' + (options.seat > 0 ? '+' : '') + options.seat + ' cm',
        0.95,
      )
    },
    view() {
      hud.shout(views[options.camera], 0.76)
    },
    shift(dir) {
      if (playing && !paused && !r.player.pit) r.shift(dir)
    },
    recover() {
      if (!r || r.countdown > 0 || r.finished) return
      if (r.player.retired) {
        hud.shout('Car retired')
        return
      }
      const damaged = r.player.strikes
      if (!r.recover()) {
        hud.shout('Wait for a gap')
        return
      }
      r.trace.recover()
      heading = lookIn = camLean = 0
      hud.shout(damaged ? 'Rejoined · damage remains' : 'Back on track')
    },
  })
  function menuCamera() {
    cam.up.set(0, 1, 0)
    if (!options.solo) prepareGrid()
    const a = cam.aspect,
      portrait = a <= 1
    if (input.orbit.active) {
      frameCar(cam, input.orbit, 9.961, here.p, here.yaw)
      return 0
    }
    let theta = 0.712 + 0.032 * Math.sin(0.23 * time),
      distance = portrait ? 8.8 : 8.34
    cam.fov = T.MathUtils.radToDeg(
      2 * Math.atan((portrait ? 0.328 : 0.456) / a),
    )
    cam.position
      .copy(here.p)
      .add(V(-Math.sin(theta) * distance, 1.684, -Math.cos(theta) * distance))
    cam.lookAt(here.p.clone().add(V(0, 0.69, -0.52)))
    cam.setViewOffset(
      innerWidth,
      innerHeight,
      (portrait ? -0.024 : -0.158) * innerWidth,
      (portrait ? -0.198 : -0.036) * innerHeight,
      innerWidth,
      innerHeight,
    )
    return distance - 0.3
  }
  // Move the grid once per simulation frame, regardless of camera count.
  function placeGrid(dt, r) {
    const player = r.player,
      other = r.player2
    for (let c of r.cars) {
      let actor = rivals[c.id],
        o = actor.root,
        isHero = c === player || c === other
      let d = isHero
        ? 0
        : Math.min(
            Math.abs(gap(c, player)),
            other ? Math.abs(gap(c, other)) : Infinity,
          )
      o.visible = (!c.finish && !c.cleared && Math.abs(d) < 415) || isHero
      if (!o.visible) continue
      let t = road(c.s, c.x, isHero ? 0.012 : 0.01)
      o.position.copy(t.p)
      o.rotation.set(t.pitch, t.yaw - c.angle - c.slip - c.rotation, 0, 'YXZ')
      let roll = clamp(c.lateral / 1880, -0.025, 0.025)
      const left = c.kerbL,
        right = c.kerbR
      const mount = c.v > 0 ? 0.057 : 0
      actor.car.position.y = mix(
        actor.car.position.y,
        Math.max(left, right) * mount * 0.64 + c.hop - 0.023 * c.flat,
        dt * 34,
      )
      actor.car.rotation.z = mix(
        actor.car.rotation.z,
        roll + (right - left) * 0.48 * mount + c.knock * 0.075 - c.pull * 0.036,
        dt * 18,
      )
      actor.car.rotation.x = mix(
        actor.car.rotation.x,
        -c.a * 0.00053 + c.hop * 0.43,
        dt * 9.8,
      )
      actor.move(
        c.reverse ? -c.v : c.v,
        c.frontAngle,
        dt,
        Math.abs(d),
        c,
        r.elapsed,
      )
    }
    scene.userData.actors = rivals
    scene.userData.heat = !!options.motion
    factory.reflections(r, rivals, options.quality === 2)
    if (other) factory2.reflections(r, rivals, options.quality === 2, other)
    flags(r)
    animateStops(r)
    box.light(pitLamp)
    const n = r.countdown > 0 ? Math.floor((4.25 - r.countdown) / 0.635) : 0
    env.lights.forEach((m, i) => m.color.set(i < n ? 0xff1017 : 0x381215))
  }
  function raceCamera(dt, driver, r) {
    placeGrid(dt, r)
    aimCamera(dt, driver, r, hero, options.camera)
  }
  function aimCamera(dt, driver, r, actor, view, pane) {
    const player = r.player,
      track = road(player.s, player.x, 0.012),
      pos = track.p
    cam.userData.visor = visorState(player, r.elapsed)
    if (pane) ({ heading, camLean, lookIn, boostView, shake } = pane)
    const motion = options.motion ? 1 : 0.07
    let speed = player.v / 90
    shake = mix(shake, 0, dt * 7)
    let vibration =
      (player.v > 3
        ? 0.032 * player.kerb + (Math.abs(player.x) > 8.45 ? 0.012 : 0)
        : 0) +
      shake +
      player.flat *
        Math.min(0.026, player.v * 0.0015) *
        Math.abs(Math.sin(player.s / 0.36)) +
      0.003 * speed
    const body = player.angle + player.slip + player.rotation
    const dir = track.f.clone().applyAxisAngle(track.u, -body)
    if (
      (!screening && player.retired && player.stopped > 0.36) ||
      (pane && player.finish)
    ) {
      // Once the wreck settles choose a low three-quarter view inside the
      // barriers. Leave space for the report when it appears.
      const side = player.hitSide || 1,
        end = player.hitEnd || 0.25
      const theta = body + Math.atan2(side * 0.91, end * 0.84)
      let lateral = Math.sin(theta),
        along = Math.cos(theta)
      if (Math.abs(player.x + lateral * 7.9) > 10.4) {
        lateral = -Math.sign(player.x) * 0.8
        along = Math.sign(along) * 0.6
      }
      const dolly = options.motion
        ? clamp(player.stopped * 0.21, 0, 0.73)
        : 0.55
      const distance = (8.25 - dolly) * Math.max(1, 1.49 / cam.aspect)
      cam.position
        .copy(pos)
        .addScaledVector(track.u, 1.84 - dolly * 0.42)
        .addScaledVector(track.r, lateral * distance)
        .addScaledVector(track.f, along * distance)
      cam.up.set(0, 1, 0)
      cam.fov = r.finished && innerWidth > 640 ? 39 : 31
      cam.lookAt(pos.clone().addScaledVector(track.u, 0.4))
      if (r.finished && !pane) {
        if (innerWidth > 640)
          cam.setViewOffset(
            innerWidth,
            innerHeight,
            innerWidth * 0.176,
            0,
            innerWidth,
            innerHeight,
          )
        else
          cam.setViewOffset(
            innerWidth,
            innerHeight,
            0,
            innerHeight * 0.27,
            innerWidth,
            innerHeight,
          )
      }
      cam.updateProjectionMatrix()
      shadow(pos)
      return
    }
    const smooth = 1 - Math.exp(-dt * (options.assist ? 9 : 17))
    heading = lerp(heading, player.angle + 0.16 * player.slip, smooth)
    camLean = lerp(camLean, clamp(player.lateral / 570, -0.059, 0.059), smooth)
    lookIn = lerp(
      lookIn,
      options.assist
        ? clamp(-corner(player.s + 18) * speed * 5.8, -0.095, 0.095)
        : 0,
      smooth,
    )
    let aim
    const chicane =
      Math.sin(player.s * 4) * 0.0013 * speed +
      Math.sin(player.s * 1.4) * 0.0017
    if (driver.back) {
      cam.fov = 61
      cam.position
        .copy(pos)
        .addScaledVector(dir, -2.68)
        .addScaledVector(track.u, 1.24)
      aim = cam.position
        .clone()
        .addScaledVector(dir, -32)
        .addScaledVector(track.u, -2.06)
    } else if (view === 0) {
      let follow = track.f.clone().applyAxisAngle(track.u, -heading * 0.52)
      let boost = (boostView = mix(
        boostView,
        player.firing ? 0.39 : 0,
        dt * 6.8,
      ))
      let side = clamp(
        player.x + Math.sin(heading * 0.52) * -6.62,
        -10.78,
        mod(player.s, length) < 152 || mod(player.s, length) > length - 128
          ? 8.42
          : 10.78,
      )
      cam.position
        .copy(pos)
        .addScaledVector(follow, -6.65 - speed * 0.65 - boost)
        .addScaledVector(track.u, 2.03 + speed * 0.19 + motion * chicane)
        .addScaledVector(
          track.r,
          side - player.x + Math.sin(heading * 0.52) * 6.62,
        )
      aim = at(player.s + 11, player.x, 0.46).addScaledVector(
        track.r,
        heading * 6.85 + lookIn * 6,
      )
      cam.fov = 53 + 6.8 * speed + boost * 4
    } else {
      const onboard = view === 1
      cam.position
        .copy(pos)
        .addScaledVector(dir, onboard ? -0.284 : 2.1)
        .addScaledVector(track.u, onboard ? 1.17 : 0.52)
      aim = cam.position
        .clone()
        .addScaledVector(dir, 25)
        .addScaledVector(track.u, onboard ? -5.59 : -1.04)
        .addScaledVector(track.r, lookIn * (onboard ? 0.18 : 3))
      cam.fov = onboard ? 67 : 66 + speed * 3.45 + (player.firing ? 1.3 : 0)
    }
    if (cam.aspect < 1.3) cam.fov += clamp(1.3 - cam.aspect, 0, 1) * 32
    if (view === 1 && !driver.back) {
      // The optical centre is inside the helmet. It moves with the chassis.
      // Small inertial movements are relative to the driver's headrest.
      const sway = motion * clamp(-player.lateral * 0.00032, -0.014, 0.014)
      const nod = motion * clamp(-player.a * 0.0006, -0.012, 0.016)
      const eye = V(
        sway + vibration * motion * 0.024 * Math.sin(time * 77),
        0.785 +
          motion *
            (vibration * 0.047 * Math.cos(time * 92) - 0.004 * player.hop) +
          0.01 * (options.seat || 0) -
          nod * 0.18,
        -0.018 - nod,
      )
      actor.car.updateWorldMatrix(true, false)
      cam.position.copy(actor.car.localToWorld(eye.clone()))
      aim.copy(
        actor.car.localToWorld(
          eye.clone().add(V(lookIn * 1.9 + sway * 12, -1.74 - nod * 5, -25)),
        ),
      )
      cam.up.copy(V(0, 1, 0).transformDirection(actor.car.matrixWorld))
      cam.up.addScaledVector(track.r, sway * 0.86).normalize()
      cam.fov = clamp((360 / Math.PI) * Math.atan(1.43 / cam.aspect), 61, 100)
    } else if (view === 3 && !driver.back) {
      // Glue the optical centre to the roll-hoop mount. Suspension movement
      // moves the entire image, keeping the halo and cockpit fixed in frame.
      actor.car.updateWorldMatrix(true, false)
      cam.position.copy(actor.car.localToWorld(V(0.003, 1.165, 0.25)))
      aim.copy(
        actor.car.localToWorld(
          V(
            0.003 + motion * vibration * 0.48 * Math.sin(97 * time),
            -7.06 + motion * vibration * 0.8 * Math.sin(113 * time),
            -24.75,
          ),
        ),
      )
      cam.up.copy(V(0, 1, 0).transformDirection(actor.car.matrixWorld))
      cam.fov = T.MathUtils.clamp(
        (2 * Math.atan(1.148 / cam.aspect) * 180) / Math.PI,
        54,
        84,
      )
    } else {
      cam.up.set(0, 1, 0)
      cam.position.x += Math.sin(time * 117) * vibration * 0.34 * motion
      cam.position.y += vibration * Math.cos(time * 139) * motion * 0.7
    }
    if (pane) {
      // Keep a normal horizontal lens in a wide half-screen. The chase
      // dolly steps back enough to keep the whole rear wing in frame.
      const wide = clamp((cam.aspect - 1.45) / 1.15, 0, 1)
      if (view === 0 && !driver.back) {
        cam.position.addScaledVector(track.f, -1.45 * wide)
        cam.position.addScaledVector(track.u, 0.12 * wide)
      }
      cam.fov = lerp(
        cam.fov,
        driver.back
          ? 46
          : view === 0
            ? 41 + speed * 4
            : view === 1
              ? 52
              : view === 3
                ? 45
                : 43,
        wide,
      )
    }
    cam.lookAt(aim)
    if ((view === 1 || view === 3) && !driver.back) {
      const shock =
        motion * (Math.min(vibration, 0.15) * 0.119 + player.shift * 0.008)
      cam.rotateX(shock * (Math.sin(time * 76) + 0.49 * Math.sin(time * 48)))
      cam.rotateZ(0.6 * shock * Math.sin(time * 58))
    } else cam.rotateZ(motion * camLean * (view === 0 ? 0.7 : 0.28))
    cam.updateProjectionMatrix()
    shadow(cinema(player) ? pos : pos.clone().addScaledVector(dir, 6))
    if (pane)
      Object.assign(pane, { heading, camLean, lookIn, boostView, shake })
  }

  let frozen = false,
    shadowScene = ''
  function shadowSettings(close, staticPose) {
    const span = close ? 5 : 15
    if (key.shadow.camera.right !== span) {
      Object.assign(key.shadow.camera, {
        left: -span,
        right: span,
        top: span * 0.94,
        bottom: -span * 0.94,
      })
      key.shadow.camera.updateProjectionMatrix()
      key.shadow.normalBias = close ? 0.0027 : 0.009
      key.shadow.bias = close ? -0.000024 : -0.00009
      key.shadow.needsUpdate = true
    }
    key.shadow.autoUpdate = !staticPose
    if (staticPose && staticPose !== shadowScene) key.shadow.needsUpdate = true
    shadowScene = staticPose
  }
  function drawSplit(dt, still) {
    const panes = split.panes
    if (!still) {
      split.update(dt)
      fx.update(r, dt, options.quality > 0)
      debris.draw(r, options.quality)
      if (!paused) film.drive(r, dt)
      for (const pane of panes) {
        pane.audio.update(
          pane.frame,
          options.sound && !paused && !pane.frame.player.finish,
          null,
          pane.camera,
        )
      }
    }
    placeGrid(dt, r)
    if (!still)
      marks.record(
        r,
        rivals,
        options.weather === 2 || r.wetness > 0.12,
        options.quality > 0,
      )
    shadowSettings(false, '')
    // Both views share the same WebGL context, animated world and depth
    // target. Scissor the final pass so it never clears the other driver.
    const h = innerHeight * 0.5
    cam.clearViewOffset()
    cam.aspect = innerWidth / Math.max(1, h)
    renderer.setScissorTest(true)
    for (const [i, pane] of panes.entries()) {
      const { frame, actor, camera, driver } = pane
      const p = frame.player,
        other = panes[1 - i]
      const back = driver.back || p.reverse
      const mounted =
        !p.retired && !p.finish && !back && (camera === 1 || camera === 3)
      const inside = mounted && camera === 1
      const y = i ? 0 : h
      renderer.setViewport(0, y, innerWidth, h)
      renderer.setScissor(0, y, innerWidth, h)
      actor.root.visible = true
      other.actor.root.visible =
        !other.frame.player.finish && !other.frame.player.cleared
      actor.inSeat(inside)
      cam.near = inside ? 0.161 : 0.055
      aimCamera(dt, { back }, frame, actor, camera, pane)
      hud.guide(p, r, options.line && !back)
      env.update(cam.position, time)
      conditions.update(options.weather, cam, frame, time, dt, options.quality)
      // Each split view gets its own bay without adding another light.
      if (i && secondBox) secondBox.light(pitLamp)
      pane.mirror(false, p, mounted && options.quality === 2)
      const speed =
        options.motion && !p.finish ? clamp((p.v - 17) / 64, 0, 1) : 0
      post(
        0,
        speed,
        options.quality,
        false,
        true,
        0,
        mounted,
        scale,
        null,
        0.5,
        {
          slot: i + 1,
          time: r.elapsed,
          view: back ? -2 : camera,
          actors: rivals,
        },
      )
      for (const glass of actor.mirrors) glass.visible = false
      actor.inSeat(false)
    }
    renderer.setScissorTest(false)
    renderer.setViewport(0, 0, innerWidth, innerHeight)
    cam.aspect = innerWidth / Math.max(1, innerHeight)
    cam.near = 0.055
    cam.updateProjectionMatrix()
  }
  function savePhoto() {
    if (!input.orbit.save) return
    input.orbit.save = false
    const name =
      names[options.paint] +
      ' - ' +
      (input.orbit.studio ? 'Studio' : 'Trackside')
    renderer.domElement.toBlob((blob) => {
      if (!blob) return
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = name + '.png'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 30000)
    }, 'image/png')
  }
  let rainPrepared = false
  function prepareShower() {
    rainPrepared = true
    const steps = [
      () => conditions.prepareRain(post),
      () => renderer.initTexture(rainTexture()),
      () => renderer.initTexture(rainTread(true)),
      () => renderer.initTexture(rainTread(false)),
      post.prepareVisor,
    ]
    const next = () => {
      if (!steps.length) return
      const job = () => {
        if (renderer.getContext().isContextLost()) return
        steps.shift()()
        next()
      }
      if (window.requestIdleCallback)
        window.requestIdleCallback(job, { timeout: 1800 })
      else setTimeout(job, 240)
    }
    next()
  }
  function draw(now) {
    requestAnimationFrame(draw)
    if (!split.poll(now)) input.pad.poll(now)
    unlock.hidden = !(
      playing &&
      options.sound &&
      (audio.ctx?.state === 'suspended' ||
        (split.onTrack() && audio2.ctx?.state === 'suspended')) &&
      !paused
    )
    let dt = last ? clamp((now - last) * 0.001, 0, 0.1) : 0
    last = now
    film.tick(dt)
    const inStory = input.storyVisible()
    if (options.frameMeter || !meterNode.hidden)
      meter(
        now,
        !!options.frameMeter &&
          playing &&
          !paused &&
          !film.active() &&
          !screening &&
          !inStory &&
          !weekend.active() &&
          !document.hidden,
        scale,
        split.onTrack(),
      )
    if (weekend.active()) return weekend.draw(dt)
    if (!inStory && !playing && input.orbit.active && input.orbit.studio) {
      factory.wet(false)
      studio ??= lightStage(renderer, tex, hero, compactGPU)
      studio.draw(input.orbit, options.paint, options.quality, post)
      savePhoto()
      return
    }
    studio?.restore()
    const dynamic = options.weather === 3
    if (dynamic && !rainPrepared) prepareShower()
    const wet =
      !inStory &&
      (options.weather === 2 || (dynamic && playing && r?.wetness > 0.12))
    if (!dynamic || (!film.active() && !screening) || inStory)
      factory.wet(wet, dynamic)
    if (split.onTrack()) factory2?.wet(wet, dynamic)
    if (inStory) return cinemaStory.draw()
    if (film.active() && film.over()) skipScene()
    const still = paused && !screening && !film.active()
    if (still && frozen && !redraw) return
    frozen = still
    redraw = false
    if (playing && !still && !film.active()) paceFrames(dt)
    else pacer.clear()
    scene.userData.renderScale = scale
    let lookingBack = false
    if (!paused && !screening) time += dt
    if (split.onTrack()) return drawSplit(still ? 0 : dt, still)
    let weatherFrame = playing ? r : null
    let focus = 0,
      speed = 0
    if (film.active()) {
      const frame = film.sample(r, clips, dt)
      marks.show(frame.surface)
      weatherFrame = frame
      if (dynamic) factory.wet(frame.wetness > 0.12, true)
      if (frame.seek) fx.reset()
      if (frame.dt) fx.update(frame, frame.dt, options.quality > 0)
      debris.draw(frame, options.quality)
      raceCamera(frame.seek ? 0.24 : (frame.dt ?? dt), {}, frame)
      focus = film.direct(cam, r, frame)
    } else if (screening) {
      const frame = clips.sample(dt)
      if (!frame) {
        input.stopReplay()
        return
      }
      marks.show(frame.surface)
      weatherFrame = frame
      if (dynamic) factory.wet(frame.wetness > 0.12, true)
      time += frame.dt
      if (frame.seek) fx.reset()
      if (frame.dt) fx.update(frame, frame.dt, options.quality > 0)
      debris.draw(frame, options.quality)
      raceCamera(frame.seek ? 0.28 : frame.dt, {}, frame)
      focus = clips.aim(cam, frame.player)
      if (cinema(frame.player)) focus = box.direct(cam, frame.player)
      film.mixReplay(frame)
      audio.update(frame, options.sound && !frame.paused, cam.userData.sound)
    } else if (!playing) focus = menuCamera()
    else if (!paused) {
      let driver = input.read()
      lookingBack = driver.back
      const before = r.player.manual
      dt *= rate(r.player)
      r.update(dt, driver)
      r.player.mfdTurn = driver.mfdTurn
      r.trace.record(r)
      r.player.wheelAngle = r.player.pit ? undefined : driver.wheelAngle
      if (r.player.manual !== before)
        hud.shout(r.player.manual ? 'Manual gears' : 'Automatic gears', 0.97)
      input.pad.feedback(r.player)
      fx.update(r, dt, options.quality > 0)
      debris.draw(r, options.quality)
      raceCamera(dt, driver, r)
      clips.save(
        r,
        marks.record(
          r,
          rivals,
          options.weather === 2 || r.wetness > 0.12,
          options.quality > 0,
        ),
      )
      if (cinema(r.player)) focus = box.direct(cam, r.player)
      hud.update(r, options, dt)
      input.instruments(r, dt)
      radio.update(r)
      film.drive(r, dt)
      audio.update(r, options.sound)
      if (r.finished) {
        paused = true
        audio.mute()
        hud.ribbon.visible = false
        input.releaseCamera()
        input.storyCheckpoint(r)
        const pole = r.qualifying && !r.player.retired && input.pole(r)
        if (!(
          (r.player.retired || !r.solo || pole) &&
          film.play(r.player.retired ? 'crash' : 'result', r, clips)
        ))
          input.finish(r)
      }
    }
    if (
      playing &&
      !film.active() &&
      !screening &&
      options.motion &&
      !cinema(r.player)
    )
      speed = clamp((r.player.v - 17) / 64, 0, 1)
    env.update(cam.position, time)
    conditions.update(
      options.weather,
      cam,
      weatherFrame,
      time,
      dt,
      options.quality,
    )
    const reversing =
      playing &&
      !screening &&
      !film.active() &&
      !r?.player.retired &&
      r?.player.reverse &&
      !lookingBack &&
      !$('#hud').classList.contains('clean')
    const onboard =
      playing &&
      !screening &&
      !film.active() &&
      !r?.player.retired &&
      !cinema(r?.player) &&
      (options.camera === 1 || options.camera === 3) &&
      !lookingBack &&
      options.quality === 2
    // Only the camera moves over a stationary showroom or opening grid.
    // Keep the existing shadow atlas while that pose and sunlight persist.
    const staticPose = !playing
      ? 'garage' + options.weather
      : film.active() === 'intro'
        ? 'intro' + options.weather
        : ''
    // Give small details a tighter shadow texel footprint in the garage
    // and during service. On track keep the full width for nearby traffic.
    const close = !playing || (playing && cinema(r.player))
    shadowSettings(close, staticPose)
    mirror(false, r?.player, onboard, reversing)
    // Clip only the inside of the helmet, including during pit entry.
    const near =
      playing &&
      !film.active() &&
      !screening &&
      options.camera === 1 &&
      !cinema(r.player) &&
      !r.player.retired &&
      !lookingBack
        ? 0.161
        : 0.055
    if (cam.near !== near) {
      cam.near = near
      cam.updateProjectionMatrix()
    }
    hero.inSeat(near === 0.161)
    post(
      focus,
      speed,
      options.quality,
      screening || !!film.active() || cinema(r?.player),
      playing,
      (screening || film.active()) && options.motion ? cam.userData.pan : 0,
      playing &&
        !screening &&
        !film.active() &&
        !r?.player.retired &&
        !cinema(r?.player) &&
        (options.camera === 1 || options.camera === 3) &&
        !lookingBack,
      scale,
      null,
      1,
      speed && !r.player.retired
        ? {
            slot: 0,
            time: r.elapsed,
            view: lookingBack ? -2 : options.camera,
            actors: rivals,
          }
        : null,
    )
    if (reversing) mirror(true, r.player, onboard)
    if (input.orbit.active) savePhoto()
  }
  draw(0)
  // Queue damage shaders after first paint, without delaying menu input
  // or making the first wall strike wait for every paint variant to link.
  const prepareDamage = () => {
    if (renderer.getContext().isContextLost()) return
    const preview = hero.damagePreview()
    flags.prepare(preview)
    // The first sparks typically appear just before the strike, with the
    // first marks and smoke following it. Compile the hidden batches too.
    for (const mesh of contactLayer.children) preview.add(mesh.clone(false))
    // Detached panels and trackside geometry can introduce a different
    // shadow program when they first enter the moving light's frustum.
    // Prime the winding variants for both bare and painted surfaces.
    const printed = preview.children.find((o) => o.material?.map)
    const shadow = new T.Group()
    if (printed) {
      for (const map of [null, printed.material.map])
        for (const side of [T.FrontSide, T.BackSide, T.DoubleSide]) {
          const depth = new T.MeshDepthMaterial({
            map,
            side,
            depthPacking: T.RGBADepthPacking,
          })
          shadow.add(new T.Mesh(printed.geometry, depth))
        }
    }
    post.prepare(preview, shadow)
  }
  if (window.requestIdleCallback)
    window.requestIdleCallback(prepareDamage, { timeout: 240 })
  else setTimeout(prepareDamage, 100)
  // Warm the crew once, after the first garage frame. Materials share
  // programs across liveries. Never pose the preview over an active stop.
  const preparePit = () => {
    if (renderer.getContext().isContextLost() || document.hidden) return
    box.prepare(options.paint, post)
  }
  if (window.requestIdleCallback)
    window.requestIdleCallback(preparePit, { timeout: 650 })
  else setTimeout(preparePit, 320)
  if (globalThis.finishPreview) {
    $('#loading').hidden = true
    globalThis.finishPreview()
  }
  $('#loading').style.opacity = 0
  setTimeout(() => ($('#loading').hidden = true), 400)
}
init().catch((e) => {
  console.error(e)
  $('#loading').textContent =
    'The circuit could not load. ' +
    (e.message || 'Check your connection and reload.')
})
