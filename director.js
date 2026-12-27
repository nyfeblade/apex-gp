import { audioSource, hostedClip, seekClip } from './audio-source.js'
import { clamp, lerp } from './base.js'
import { filmCamera } from './film-camera.js'
import { cues, opener, raceScore } from './race-score.js'
import { $ } from './ui.js'
const sat = (x) => clamp(x, 0, 1)
const mix = (a, b, t) => lerp(a, b, sat(t))
const title = {
  ticking: 'Dry Metallic Ticking',
  air: 'Half-Beat Silence',
  win: 'Finish Line Burst',
  garage: 'Pre-Qualifying Garage',
  result: 'Post-Race Drift',
  impact: 'Dead Silence After Impact',
}
// These trims target a similar loudness across actual excerpts, not peak samples.
const baseGain = {
  ticking: cues.ticking.trim,
  air: 1,
  win: 0.91,
  garage: 0.84,
  result: 0.9,
  impact: 0.75,
}
export function director(options, audio) {
  const music = raceScore(options, audio)
  const shots = filmCamera({ caption })
  let handoff,
    retiring = null
  const album = new Map(),
    layer = $('#movie'),
    label = $('#movieLabel'),
    kicker = $('#movieKicker'),
    hero = $('#movieHero'),
    sub = $('#movieDetail')
  let song,
    track,
    volume = 0,
    destination = 0,
    edit = null,
    clock = 0,
    origin = 0,
    limit = 0,
    impact = 0,
    still = 0,
    lastTime = 0,
    lead = 0,
    unlocked = false,
    hidden = false
  let replayMusic = false,
    dropUntil = 0
  const gain = () => (options.sound ? options.music / 100 : 0)
  let seek
  function playSong() {
    if (!song || !gain() || hidden) return
    if (!song.src) song.src = audioSource(DATA.score[track])
    if (seek != null) {
      seekClip(song, DATA.score[track], seek)
      seek = null
    }
    song.play().catch(() => {})
  }
  function choose(id, position, loop = false) {
    if (retiring) {
      retiring.element.pause()
      retiring = null
    }
    if (song && !song.paused && song.volume > 0.002) {
      retiring = { element: song, from: song.volume, age: 0 }
      if (track === id) album.delete(track)
    } else song?.pause()
    track = id
    if (!album.has(id)) {
      const sound = new Audio()
      sound.preload = 'none'
      album.set(id, sound)
    }
    song = album.get(id)
    song.loop = loop
    seek = position
    volume = song.volume = 0
    playSong()
  }
  function garage() {
    if (replayMusic || music.active()) return
    if (edit || $('#home').hidden || !unlocked || hidden || !gain()) {
      if (!edit) destination = 0
      return
    }
    if (track !== 'garage' || !song.loop) choose('garage', null, true)
    else if (song.paused) playSong()
    destination = 0.42
  }
  function unlock() {
    unlocked = true
    if (replayMusic) return
    if (music.active()) return
    if (edit && clock >= origin && gain() && song?.paused) playSong()
    else garage()
  }
  // Wait for the menu action to run. Starting a race or muting sound
  // should not download the garage track on the way out.
  addEventListener('click', unlock)
  addEventListener('keyup', unlock)
  document.addEventListener('visibilitychange', () => {
    hidden = document.hidden
    if (hidden) {
      song?.pause()
      retiring?.element.pause()
    } else if ((edit || replayMusic) && gain()) playSong()
    else garage()
  })
  function stop() {
    if (edit === 'intro' && options.battleMusic === 2 && song && !song.paused)
      handoff = {
        id: track,
        position: still >= 0.22 ? clock : song.currentTime,
      }
    else handoff = null
    music.pause()
    edit = null
    replayMusic = false
    destination = 0
    layer.hidden = true
  }
  function play(kind, r, clips) {
    stop()
    handoff = null
    if (kind === 'intro') music.prepare(r)
    if (!options.scenes) return false
    const p = r.player,
      long = options.scenes === 2
    let id
    lead = 0
    if (kind === 'intro') {
      id = opener(options.battleMusic, r.qualifying)
      // The first kick of the guitar cue is 11.30. Preserve the pickup
      // in the long edit and cut from the first riff in the short edit.
      origin = r.qualifying ? (long ? 0.16 : 13.09) : long ? 0.08 : 2.69
      limit = r.qualifying ? 21.7 : 11.3
    } else {
      if (!clips.ready()) return false
      if (kind === 'crash') {
        const hit = r.incidents
          .filter((e) => e.player && e.t >= r.elapsed - 16)
          .at(-1)
        if (!hit) return false
        id = 'impact'
        impact = hit.t
        origin = 0
        limit = long ? 10.98 : 6.04
        lead = 0.74
      } else {
        id = p.rank === 1 ? 'win' : 'result'
        const slide = id === 'win' ? 11.39 : 0
        origin = (long ? 12.83 : 16.35) - slide
        limit = (long ? 31.19 : 27.93) - slide
      }
      clips.show(true)
      $('#replay').hidden = true
    }
    edit = kind
    clock = origin - lead
    lastTime = origin
    still = 0
    layer.hidden = false
    $('#hud').hidden = true
    layer.dataset.mode = kind
    label.textContent =
      kind === 'intro'
        ? r.chapter
          ? 'Chapter 0' + (r.chapter.index + 1) + '  /  ' + r.chapter.title
          : r.qualifying
            ? 'Qualifying'
            : 'Grand Prix'
        : kind === 'crash'
          ? 'Incident replay'
          : r.qualifying
            ? 'Qualifying'
            : 'Final lap'
    $('#movieSong').textContent = gain() ? title[id] : ''
    $('#movieBar').style.transform = 'scaleX(0)'
    hero.textContent = kicker.textContent = sub.textContent = ''
    choose(id, origin)
    if (lead) song.pause()
    destination = baseGain[id]
    return true
  }
  function drive(r, dt) {
    if (handoff && song && !song.paused)
      handoff.position = Math.max(handoff.position, song.currentTime)
    music.drive(r, dt, handoff)
    if (music.active()) {
      handoff = null
      destination = 0
    } else if (handoff && hostedClip(DATA.score[handoff.id])) {
      // Continue streaming the intro until the race deck is ready. Its
      // sample clock picks up at the live position when decoding completes.
      destination = options.battleMusic === 2 ? baseGain[handoff.id] : 0
    }
  }
  function highlights(yes, reel = false) {
    if (!yes) {
      stop()
      return
    }
    if (!gain()) return
    replayMusic = true
    choose('air', reel ? 11.26 : 49.4)
    destination = 0.36
  }
  function mixReplay(frame) {
    if (!replayMusic) return
    if (frame.paused) {
      song.pause()
      return
    }
    if (song.paused && !hidden && gain()) playSong()
    const p = frame.player
    const hit = frame.incidents.some(
      (i) => i.player && Math.abs(i.t - frame.elapsed) < 0.3,
    )
    const now = performance.now()
    if (
      hit ||
      p.lock > 0.15 ||
      p.pit === 2 ||
      p.shift > 0.02 ||
      p.scrape > 0.08
    )
      dropUntil = now + 260
    destination = now < dropUntil ? 0.1 : p.v > 55 ? 0.245 : 0.32
  }
  function tick(dt) {
    if (hidden) return
    if (retiring) {
      retiring.age += dt
      retiring.element.volume =
        retiring.from * (1 - sat(retiring.age / 0.52)) ** 2
      if (retiring.age >= 0.52 || !gain()) {
        retiring.element.pause()
        retiring = null
      }
    }
    if (edit) {
      if (clock < origin) {
        clock += dt
        if (clock >= origin && gain()) playSong()
      } else {
        // Media time can be quantized, especially under GPU load. Always
        // advance the camera and gently correct drift without holding frames.
        const t = song.currentTime
        still = t > lastTime + 0.00001 ? 0 : still + dt
        lastTime = t
        const predicted = clock + dt
        const running = gain() && !song.paused && still < 0.22
        const correction = running
          ? clamp(
              (t - predicted) * 0.22,
              -dt * 0.19,
              Math.max(0.075, dt * 0.45),
            )
          : 0
        clock = predicted + correction
      }
      const elapsed = clock - origin + lead
      $('#movieBar').style.transform =
        'scaleX(' + sat(elapsed / (limit - origin + lead)) + ')'
      $('#movieFade').style.opacity = String(sat(1 - elapsed / 0.35) * 0.8)
      destination =
        baseGain[track] * (edit === 'intro' ? 1 : sat((limit - clock) / 1.22))
    }
    if (song) {
      const drama = document.body.classList.contains('showingStoryFilm')
      const want =
        destination *
        gain() *
        (drama ? (document.querySelector('.filmPaused') ? 0 : 0.39) : 1)
      volume = mix(
        volume,
        want,
        1 -
          Math.exp(
            -dt * (want > volume ? 5.8 : edit || music.active() ? 9 : 7),
          ),
      )
      song.volume = volume
      if (!edit && volume < 0.002 && want === 0 && !song.paused) song.pause()
    }
  }
  function caption(k, h, s, t) {
    const f = $('#movieCaption')
    f.style.opacity = String(sat(t * 6))
    f.style.transform = 'translateX(' + -20 * (1 - sat(t * 4)) + 'px)'
    if (kicker.textContent !== k) kicker.textContent = k
    if (hero.textContent !== h) hero.textContent = h
    if (sub.textContent !== s) sub.textContent = s
  }
  function sample(r, clips, dt) {
    return shots.sample(r, clips, dt, edit, track, clock, origin, impact)
  }
  function direct(cam, r, frame) {
    // Keep the grid camera edit independent of the Continuous soundtrack.
    const cut = edit === 'intro' ? opener(0, r.qualifying) : track
    return shots.direct(cam, r, frame, edit, cut, clock, origin)
  }
  return {
    play,
    tick,
    stop,
    garage,
    direct,
    drive,
    highlights,
    mixReplay,
    sample,
    active: () => edit,
    over: () => clock >= limit,
  }
}
