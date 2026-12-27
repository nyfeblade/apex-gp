import { facePerformance } from './story-performance.js'
import { actionAt } from './story-blocking.js'
import { storyProps } from './story-props.js'
import { foley } from './story-foley.js'
import * as T from 'three'
import { actor } from './story-actors.js'
import { prepareFaces } from './story-faces.js'
import { filmSet } from './story-set.js'
import { rigLights, shotPlan, frameCamera } from './story-camera.js'
import { events, two } from './campaign.js'
import { V, clamp } from './base.js'
import { decodeClip, hostedClip } from './audio-source.js'
import { lines, mouthAt } from './story-voices.js'
import { colors } from './car.js'
import { $ } from './ui.js'

const smooth = (x, a, b) => T.MathUtils.smoothstep(x, a, b)
const speaker = { mara: 'Mara Vale', nico: 'Nico Reyes' }
const still = { open: 0, round: 0, wide: 0 }
const stamp = (t) => Math.floor(t / 60) + ':' + two(Math.floor(t % 60))

// Jaw aperture follows the performance envelope. Short-time energy in the
// vowel bands distinguishes rounded vowels, spread vowels and sibilants.
function articulation(line, time, buffer) {
  if (time < -0.04 || time >= line.duration) return still
  let level = mouthAt(line, Math.max(0, time + 0.026))
  if (!buffer) return { open: level, round: 0.22 * level, wide: 0.31 * level }
  const a = buffer.getChannelData(0),
    rate = buffer.sampleRate
  const mid = Math.round((line.start + time + 0.023) * rate)
  let lo = 0,
    hi = 0,
    all = 0,
    zero = 0,
    b = 0,
    c = 0
  const slow = 1 - Math.exp(-4400 / rate),
    fast = 1 - Math.exp(-10300 / rate)
  for (
    let j = Math.max((mid - 0.021 * rate) | 0, 1);
    j < Math.min(mid + 0.021 * rate, a.length);
    j++
  ) {
    const x = a[j]
    b += (x - b) * slow
    c += (x - c) * fast
    all += x * x
    lo += b * b
    hi += (x - c) ** 2
    zero += +(x * a[j - 1] < 0)
  }
  const zcr = zero / (rate * 0.042)
  const breath = smooth(zcr, 0.105, 0.265)
  const low = lo / (all + 0.00004)
  const high = hi / (all + 0.00004)
  const wide = clamp(0.98 - low * 1.12 + 0.22 * high, 0, 1)
  const open = level * (1 - 0.55 * breath)
  return { open, round: smooth(low, 0.62, 0.95) * level, wide: wide * level }
}
function buildStage(renderer, factory, options, post) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(30, 1, 0.03, 2500)
  const light = rigLights(scene, options.quality)
  const set = filmSet(scene, factory)
  const actors = { mara: actor(scene, 'mara'), nico: actor(scene, 'nico') }
  const display = factory.create(colors[0], 27, true)
  display.root.rotation.y = Math.PI / 2
  display.root.position.set(0, 0.008, -1.67)
  display.move(0, 0, 0)
  display.helmet.visible = false
  const props = storyProps(scene)
  const { station } = props
  const spare = display.wheels.FrontR.clone()
  spare.rotation.y =
    spare.children[0].position.x > 0 ? -Math.PI / 2 : Math.PI / 2
  spare.position.set(0, 0.37, 0)
  station.add(spare)
  const probe = new T.WebGLCubeRenderTarget(128, {
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const reflection = new T.CubeCamera(0.15, 36, probe)
  reflection.position.set(0, 1.38, 0.12)
  let lastWeather
  const mouth = { mara: { ...still }, nico: { ...still } }
  function setup(plan) {
    light(plan)
    const { prop, cart } = plan.block
    props.cart.position.set(cart[0], 0, cart[1])
    props.boots.visible = prop === 'boots'
    props.cart.visible = prop !== 'none'
    station.visible = prop === 'soft' || prop === 'medium'
    if (station.visible)
      spare.children[0].material = factory.tyre(0, prop === 'soft' ? 0 : 1)
    set.update({ ...plan, t: 0 })
    if (lastWeather !== plan.weather) {
      const { cart, boots } = props
      const showCart = cart.visible,
        showBoots = boots.visible
      cart.visible = boots.visible = false
      display.root.visible = false
      actors.mara.body.visible = actors.nico.body.visible = false
      scene.environment = null
      reflection.update(renderer, scene)
      scene.environment = probe.texture
      display.root.visible =
        actors.mara.body.visible =
        actors.nico.body.visible =
          true
      cart.visible = showCart
      boots.visible = showBoots
      lastWeather = plan.weather
    }
    if (!scene.children.includes(display.root))
      scene.add(display.root, actors.mara.body, actors.nico.body)
  }
  function render(plan, t, dt, voice) {
    const { phase, chapter, weather, script } = plan
    set.update({ t, chapter, phase, weather })
    let index = 0
    while (index + 1 < script.length && script[index + 1].at - 0.25 < t) index++
    const line = script[index],
      local = t - line.at,
      timeLeft = line.end - t
    const live = local >= -0.045 && timeLeft > 0
    const shapes = articulation(line, local, voice)
    const actions = actionAt(plan, t)
    for (const who of ['mara', 'nico']) {
      const actor = actors[who]
      actor.gait = actor.step(plan.block[who], t)
      actor.body.visible = phase !== 'debrief' || who === line.who
    }
    for (const who of ['mara', 'nico']) {
      const main = who === line.who
      const speaking = live && main
      const m = mouth[who]
      for (const key of ['open', 'round', 'wide']) {
        const target = main ? shapes[key] : 0
        m[key] =
          dt === 1
            ? target
            : m[key] +
              (target - m[key]) *
                (1 - Math.exp(-dt * (key === 'open' ? 39 : 27)))
      }
      const other =
        phase !== 'debrief' &&
        !main &&
        (index > 0 || local > 0.3) &&
        timeLeft > -0.05
      actors[who].pose(
        t,
        {
          line,
          index,
          phase,
          chapter,
          local,
          timeLeft,
          speaking,
          other,
          phoneme: m,
          performance: facePerformance(plan, t, who, m),
          delivery: Math.max(
            0,
            ...script
              .filter((l) => l.who === who)
              .map(
                (l) =>
                  smooth(t, l.at - 0.34, l.at + 0.17) *
                  (1 - smooth(t, l.end - 0.21, l.end + 0.42)),
              ),
          ),
          props,
          actions,
          gait: actors[who].gait,
          partner: actors[who === 'mara' ? 'nico' : 'mara'].body,
          listen: other
            ? Math.sin(local * 6) *
              Math.exp(-Math.pow((local - 1.26) / 0.57, 2))
            : 0,
        },
        dt,
      )
    }
    props.update()
    camera.aspect = innerWidth / innerHeight
    const depth = frameCamera(camera, plan, t, actors, chapter, options.motion)
    post(depth, 0, options.quality, true, false, 0, false, 1, { scene, camera })
    return live ? line : null
  }
  return { setup, render }
}

export function storyStage(renderer, factory, options, audio, post) {
  let stage,
    session,
    decoded,
    voices,
    serial = 0
  let captions = true
  try {
    captions = localStorage.getItem('apex-dialogue-captions') !== 'off'
  } catch {}
  const root = $('#story')
  function unlock() {
    try {
      if (!audio.ctx) audio.init()
      else if (audio.ctx.state === 'suspended')
        audio.ctx.resume().catch(() => {})
    } catch {}
  }
  function preload() {
    if (voices) return voices
    // Keep a mono 24 kHz buffer. A late download joins at the current
    // line, including after a seek or a change from muted playback.
    voices = Promise.resolve()
      .then(() =>
        decodeClip(new OfflineAudioContext(1, 2, 24000), DATA.story.voices),
      )
      .then((buffer) => {
        decoded = buffer
        const s = session
        if (s?.ready && options.sound && !s.audioClock)
          sync(s, clock(s), s.paused)
        return buffer
      })
      .catch(() => {
        voices = null
        return null
      })
    return voices
  }
  function clock(s) {
    if (s.paused || !s.ready) return s.at
    const now = s.audioClock ? audio.ctx.currentTime : performance.now() / 1000
    return clamp(s.at + now - s.origin, 0, s.duration)
  }
  function silence(s) {
    if (s.bus) {
      const ctx = audio.ctx
      const stopAt = ctx.currentTime + 0.018
      s.bus.gain.cancelScheduledValues(ctx.currentTime)
      s.bus.gain.setTargetAtTime(0, ctx.currentTime, 0.004)
      for (const src of s.sources) src.stop(stopAt)
      s.bus = null
      s.sources = []
    }
  }
  function sync(s, t, paused) {
    silence(s)
    s.at = clamp(t, 0, s.duration)
    s.audioClock = !!decoded && !!options.sound && !!audio.ctx
    s.paused = paused || (s.audioClock && audio.ctx.state !== 'running')
    s.origin = s.audioClock ? audio.ctx.currentTime : performance.now() / 1000
    if (!s.paused && s.audioClock) {
      const ctx = audio.ctx
      s.bus = ctx.createGain()
      s.bus.gain.value = 0.96
      s.bus.connect(audio.mixOut)
      s.sources.push(...foley(ctx, s.bus, s.origin, s.at, s.block.sounds))
      for (const line of s.script) {
        const skip = Math.max(0, s.at - line.at)
        const remaining = line.duration - skip
        if (remaining < 0.005) continue
        const source = ctx.createBufferSource(),
          volume = ctx.createGain(),
          pan = ctx.createStereoPanner()
        source.buffer = decoded
        const begin = s.origin + Math.max(0, line.at - s.at)
        pan.pan.value = line.who === 'mara' ? -0.085 : 0.085
        volume.gain.setValueAtTime(0, begin)
        volume.gain.linearRampToValueAtTime(
          1,
          begin + Math.min(0.012, remaining * 0.25),
        )
        volume.gain.setValueAtTime(
          1,
          begin + Math.max(remaining * 0.7, remaining - 0.023),
        )
        volume.gain.linearRampToValueAtTime(0, begin + remaining)
        source.connect(volume).connect(pan).connect(s.bus)
        s.sources.push(source)
        source.start(begin, line.start + skip, remaining)
      }
    }
    s.pause.textContent = s.paused ? 'Play' : 'Pause'
    s.sound.textContent = options.sound ? 'Sound on' : 'Muted'
    root.classList.toggle('filmPaused', s.paused)
    s.wake()
    s.dirty = true
  }
  function close() {
    if (!session) return
    session.rigRequest?.abort()
    silence(session)
    session = null
    document.body.classList.remove('showingStoryFilm')
    root.classList.remove('stCinema', 'filmPaused', 'filmAwake')
    root.onpointermove = root.onpointerdown = null
    serial++
  }
  function finish() {
    if (!session) return
    const end = session.done
    close()
    end()
  }
  function step(direction) {
    const s = session
    if (!s?.ready) return
    const t = clock(s)
    const target =
      direction > 0
        ? s.script.find((l) => l.at > t + 0.35)
        : [...s.script].reverse().find((l) => l.at < t - 0.78)
    if (!target && direction > 0) return finish()
    sync(s, target ? target.at - 0.22 : 0, s.paused)
  }
  function pause() {
    const s = session
    if (s?.retryScene) return s.retryScene()
    if (!s?.ready) return
    const at = clock(s)
    if (s.paused && options.sound) {
      unlock()
      if (audio.ctx?.state === 'suspended') {
        audio.ctx
          .resume()
          .then(() => {
            if (session === s) sync(s, at, false)
          })
          .catch(() => {})
        return
      }
    }
    sync(s, at, !s.paused)
  }
  function mute() {
    const s = session
    if (!s?.ready) return
    const at = clock(s)
    $('.sound').click()
    if (options.sound) {
      unlock()
      if (!decoded) preload()
    }
    sync(s, at, s.paused)
  }
  function cc() {
    captions = !captions
    try {
      localStorage.setItem('apex-dialogue-captions', captions ? 'on' : 'off')
    } catch {}
    session.cc.setAttribute('aria-pressed', String(captions))
    session.dirty = true
  }
  function play(state, phase, done, back) {
    close()
    const id = ++serial
    const script = lines(state, phase).map((l) => ({ ...l }))
    if (!script.length) return done()
    const chapter = Math.min(7, state.rounds.length),
      event = events[chapter]
    const label =
      phase === 'scene'
        ? event.title
        : phase === 'ending'
          ? 'After Harbour'
          : 'After the flag'
    const place =
      phase === 'scene'
        ? event.location
        : phase === 'ending'
          ? 'Contract day'
          : 'Veloce garage'
    const plan = shotPlan(script, chapter, phase)
    if (options.sound) unlock()
    const voicesReady = options.sound ? preload() : Promise.resolve()
    // Slow connections should still get the animated performance and
    // subtitles. The audio clock can take over when speech is ready.
    const loaded =
      options.sound && !decoded && hostedClip(DATA.story.voices)
        ? Promise.race([
            voicesReady,
            new Promise((resolve) => setTimeout(resolve, 2200)),
          ])
        : voicesReady
    root.hidden = false
    document.body.classList.add('showingStoryFilm')
    $('#home').inert = $('.tools').inert = true
    root.className = 'stCinema filmAwake'
    root.innerHTML =
      '<div class="filmScreen"></div><div class="filmSlate"><small>' +
      place +
      '</small><strong>' +
      label +
      '</strong></div>' +
      '<div class="filmCap" role="status" aria-live="polite"><b></b><span></span></div>' +
      '<div class="filmRail"><span class="filmChapter">THE SECOND SEAT &nbsp; / &nbsp; ' +
      two(chapter + 1) +
      '</span><button data-act="mute">Sound on</button><button data-act="cc" aria-label="Subtitles">CC</button><button data-act="next">' +
      (phase === 'scene'
        ? 'Skip to choice'
        : phase === 'ending'
          ? 'Skip ending'
          : 'Skip to result') +
      '  »</button></div>' +
      '<div class="filmPanel"><button data-act="prev" aria-label="Previous line">‹</button><button data-act="pause">Pause</button><button data-act="step" aria-label="Next line">›</button><input type="range" min="0" max="' +
      plan.duration +
      '" value="0" step=".01" aria-label="Scene time"><span></span><button data-act="exit">Back</button></div>' +
      '<div class="filmFade"></div><button class="filmPlay">Preparing scene</button>'
    const get = (selector) => root.querySelector(selector)
    const s = (session = {
      ...plan,
      script,
      chapter,
      phase,
      weather: event.weather,
      done,
      back,
      sources: [],
      at: 0,
      ready: false,
      last: -1,
      dirty: true,
      pause: get('[data-act=pause]'),
      sound: get('[data-act=mute]'),
      cc: get('[data-act=cc]'),
      cap: get('.filmCap'),
      name: get('.filmCap b'),
      words: get('.filmCap span'),
      slate: get('.filmSlate'),
      progress: get('input'),
      clock: get('.filmPanel span'),
      fade: get('.filmFade'),
      wake() {
        s.awake = performance.now() + 2750
        root.classList.add('filmAwake')
      },
    })
    root.onpointerdown = root.onpointermove = s.wake
    const handlers = {
      mute,
      cc,
      next: finish,
      prev: () => step(-1),
      step: () => step(1),
      pause,
      exit: () => {
        close()
        back()
      },
    }
    for (const b of root.querySelectorAll('[data-act]'))
      b.onclick = handlers[b.dataset.act]
    s.cc.setAttribute('aria-pressed', String(captions))
    s.progress.oninput = () => {
      if (s.ready) sync(s, +s.progress.value, s.paused)
    }
    get('.filmScreen').onclick = pause
    get('.filmPlay').onclick = pause
    s.wake()
    document.activeElement.blur()
    // Draw the first frame off the clock so shader compilation never swallows dialogue.
    async function prepare() {
      if (id !== serial) return
      const retry = !!s.retryScene
      s.retryScene = null
      const play = get('.filmPlay')
      play.textContent = 'Preparing scene'
      const request = (s.rigRequest = new AbortController())
      const timeout = setTimeout(() => request.abort(), 35000)
      try {
        await prepareFaces(request.signal, retry)
        if (request.signal.aborted) throw Error('Scene request cancelled')
      } catch {
        if (id !== serial) return
        s.retryScene = prepare
        play.textContent = 'Scene unavailable · Retry'
        play.focus({ preventScroll: true })
        s.wake()
        return
      } finally {
        clearTimeout(timeout)
        s.rigRequest = null
      }
      if (id !== serial) return
      stage ??= buildStage(renderer, factory, options, post)
      stage.setup(s)
      stage.render(s, 0, 1, decoded)
      await loaded
      if (id !== serial) return
      play.textContent = '▶   Play scene'
      root.classList.add('filmReady')
      s.ready = true
      sync(s, 0, document.hidden)
    }
    requestAnimationFrame(prepare)
  }
  function draw() {
    const s = session
    if (!s?.ready) return
    if (s.audioClock && audio.ctx.state !== 'running' && !s.paused)
      sync(s, clock(s), true)
    const t = clock(s)
    if (t >= s.duration - 0.001) return finish()
    if (
      s.paused &&
      s.last === t &&
      !s.dirty &&
      s.w === innerWidth &&
      s.h === innerHeight
    )
      return
    s.w = innerWidth
    s.h = innerHeight
    s.dirty = false
    // The pose filters use 1 as the seek sentinel. A short backward
    // scrub must not blend in the expression from later in the line.
    const dt =
      t < s.last || t - s.last > 0.25 ? 1 : clamp(t - s.last, 0.001, 0.12)
    const line = stage.render(s, t, dt, decoded)
    s.last = t
    const show = !!line && (captions || !decoded || !options.sound)
    s.cap.hidden = !show
    if (show && s.active !== line) {
      s.active = line
      s.words.textContent = line.text
      s.name.textContent = speaker[line.who]
      s.name.className = line.who
    }
    s.fade.style.opacity = String(
      Math.max(
        1 - smooth(t, 0, 0.34),
        smooth(t, s.duration - 0.43, s.duration),
      ),
    )
    s.slate.style.opacity = String(
      s.phase === 'debrief'
        ? 0
        : smooth(t, 0.14, 0.5) * (1 - smooth(t, 2, 2.75)),
    )
    s.progress.value = t
    s.progress.style.setProperty('--played', (100 * t) / s.duration + '%')
    s.clock.textContent = stamp(t) + ' / ' + stamp(s.duration)
    if (performance.now() > s.awake && !s.paused)
      root.classList.remove('filmAwake')
  }
  function keydown(e) {
    const s = session
    if (e.ctrlKey || e.metaKey || e.altKey) return
    s.wake()
    if (e.code === 'Tab') return
    e.preventDefault()
    if (e.repeat) return
    if (e.code === 'Escape') {
      close()
      s.back()
      return
    }
    if (e.code === 'KeyM') mute()
    if (e.code === 'KeyC') cc()
    if (e.code === 'ArrowRight') step(1)
    if (e.code === 'ArrowLeft') step(-1)
    if (e.code === 'KeyS') finish()
    if (e.code === 'Space' || e.code === 'KeyP') pause()
    if (e.code === 'Enter' || e.code === 'NumpadEnter') {
      if (
        root.contains(document.activeElement) &&
        document.activeElement.matches('button')
      )
        document.activeElement.click()
      else if (s.paused) pause()
      else step(1)
    }
  }
  function pad({ edge }) {
    if (edge(1)) {
      const { back } = session
      close()
      back()
    } else if (edge(9) || edge(0)) pause()
    else if (edge(2)) cc()
    else if (edge(3)) finish()
    else if (edge(14) || edge(4)) step(-1)
    else if (edge(15) || edge(5)) step(1)
  }
  document.addEventListener('visibilitychange', () => {
    if (session?.ready && document.hidden && !session.paused)
      sync(session, clock(session), true)
  })
  return { play, close, draw, keydown, pad, active: () => !!session }
}
