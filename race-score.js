import { decodeClip, hostedClip } from './audio-source.js'
import { clamp, length, mix, mod } from './math.js'

// Exit each recording after the last full drum phrase. The next pickup
// sits under the decay. The incoming downbeat is clear of the old kit.
// The pulse tracks were extracted from the player's original recordings.
export const cues = {
  ticking: {
    start: 0.07,
    trim: 0.89,
    change: 175.58,
    end: 179.1,
    next: 'air',
    pickup: 7.34,
    rise: 2.76,
  },
  air: {
    beat: 0.34561,
    start: 11.236,
    trim: 1,
    change: 141.07,
    end: 147.15,
    next: 'garage',
    pickup: 17.39,
    rise: 4.27,
  },
  garage: {
    beat: 0.53844,
    start: 21.692,
    trim: 0.83,
    change: 105.64,
    end: 111.75,
    next: 'result',
    pickup: 18.657,
    rise: 4.24,
  },
  result: {
    beat: 0.35665,
    start: 22.93,
    trim: 0.94,
    change: 89.94,
    end: 94.7,
    next: 'air',
    pickup: 5.7,
    rise: 3.34,
  },
}
// Only Continuous is a four-song rotation. The battle cues keep their
// original loop, including the guitar pickup at the end of Post-Race Drift.
const restart = { ...cues.result, next: 'ticking', pickup: 0, rise: 2.64 }
export const opener = (mode, qualifying) =>
  mode === 2 ? 'ticking' : qualifying ? 'garage' : 'air'

// Use unwrapped race distance and adjacent positions. A backmarker can
// be right beside us, and two cars fighting for P2 can straddle the line.
export function racePressure() {
  let heat = 0,
    hold = 0,
    charge = 0,
    tail = 0
  return function read(r, dt) {
    const p = r.player
    const open =
      !r.solo &&
      !r.finished &&
      !p.retired &&
      !p.pit &&
      !p.flag &&
      r.elapsed > 3 &&
      p.v > 12
    let close = 0
    if (open)
      for (const c of r.cars) {
        if (
          c === p ||
          c.finish ||
          c.pit ||
          c.cleared ||
          c.retired ||
          c.spin ||
          c.v < 9 ||
          Math.abs(c.rank - p.rank) !== 1
        )
          continue
        const delta = c.s - p.s,
          d = Math.abs(delta)
        const reach = clamp(Math.max(p.v, c.v) * 0.75, 17, 50)
        if (d > reach) continue
        const closing = Math.sign(delta) * (p.v - c.v)
        close = Math.max(
          close,
          clamp(
            0.23 + 0.86 * (1 - d / reach) + clamp(closing / 32, -0.15, 0.22),
            0,
            1,
          ),
        )
      }
    if (!open) hold = tail = charge = 0
    charge = clamp(charge + (close > 0.28 ? dt : -1.9 * dt), 0, 1)
    if (charge > 0.5 && close > 0.28) {
      hold = Math.max(hold, close)
      tail = 3.4
    } else if ((tail = Math.max(0, tail - dt)) === 0) hold = 0
    const final =
      open && Number.isFinite(r.laps) && r.laps > 0 && p.laps === r.laps - 1
    const progress = clamp(p.s / length - p.laps, 0, 1)
    const target = final
      ? Math.min(1, 0.57 + progress * 0.36 + hold * 0.37)
      : hold
    heat = mix(heat, target, dt * (target > heat ? 1.45 : open ? 0.42 : 3.3))
    return { heat, final, engaged: !!hold || final }
  }
}
export function raceScore(options, audio) {
  const memories = new WeakMap(),
    cache = new Map()
  let state,
    run,
    bus,
    deck,
    next,
    duck = 0
  function load(id) {
    const entry = cache.get(id)
    if (entry && (entry.retryAt ?? Infinity) > audio.ctx.currentTime)
      return entry
    const data = {}
    cache.set(id, data)
    const ctx = audio.ctx
    // A missing or slow optional stem cannot delay the main recording.
    const main = decodeClip(ctx, DATA.score[id])
    if (DATA.pulse[id])
      decodeClip(ctx, DATA.pulse[id])
        .then((pulse) => {
          data.pulse = pulse
        })
        .catch(() => {})
    main
      .then((song) => {
        data.song = song
      })
      .catch(() => {
        // A failed request must not be retried at the display frame rate.
        data.retryAt = ctx.currentTime + 12
      })
    return data
  }
  function prepare(r) {
    if (!audio?.ctx || !options.sound || !options.music || !options.battleMusic)
      return
    const id = opener(options.battleMusic, false)
    // Keep the offline head start. Hosted stems wait for an active race
    // or an actual battle, avoiding a second download during the movie.
    if (!hostedClip(DATA.score[id])) load(id)
  }
  function add(id, offset, when, fade = 0) {
    const data = load(id)
    if (!data.song) return
    const ctx = audio.ctx,
      cue = cues[id]
    const master = ctx.createGain(),
      sources = []
    let extra, bass, attack
    master.connect(bus.output)
    const start = when - offset
    const end = start + cue.end
    function source(buffer, gain, at, pos, loop = 0) {
      const node = ctx.createBufferSource()
      node.buffer = buffer
      node.connect(gain)
      if (loop) {
        node.loop = true
        node.loopEnd = loop
      }
      node.start(at, pos)
      node.stop(end + 0.015)
      sources.push(node)
    }
    // Ticking's mechanical hits and orchestral swells are already in the
    // recording. Open up the low end and the transients in place so their
    // timing survives seeks, without adding a second rhythm or buffer.
    if (id === 'ticking') {
      bass = ctx.createBiquadFilter()
      bass.type = 'lowshelf'
      bass.frequency.value = 125
      attack = ctx.createBiquadFilter()
      attack.type = 'highshelf'
      attack.frequency.value = 4200
      bass.connect(attack)
      attack.connect(master)
    }
    source(data.song, bass || master, when, offset)
    if (data.pulse) {
      extra = ctx.createGain()
      extra.connect(master)
      extra.gain.value = 0
      const period = cue.beat * 32
      const lead = cue.start - 0.02
      source(
        data.pulse,
        extra,
        Math.max(when, start + lead),
        mod(Math.max(0, offset - lead), period),
        period,
      )
    }
    // Gains run on the sample clock, so a slow graphics frame never cuts
    // through a phrase. Restore the correct fade even after a replay seek.
    const fadeStart = start + cue.change
    const phase = clamp((when - fadeStart) / (end - fadeStart), 0, 1)
    const level = cue.trim
    master.gain.setValueAtTime(
      fade > 0 ? 0 : level * Math.cos((phase * Math.PI) / 2),
      when,
    )
    if (fade > 0) master.gain.linearRampToValueAtTime(level, when + fade)
    if (phase === 0) master.gain.setValueAtTime(level, fadeStart)
    for (let i = 1; i <= 20; i++) {
      const t = phase + ((1 - phase) * i) / 20
      master.gain.linearRampToValueAtTime(
        level * Math.cos((t * Math.PI) / 2),
        fadeStart + (end - fadeStart) * t,
      )
    }
    return { id, start, end, extra, bass, attack, sources }
  }
  function pause(seconds = 0.16) {
    if (!bus) return
    const now = audio.ctx.currentTime
    const cur = next && now >= next.start + state.pickup + 0.5 ? next : deck
    if (cur)
      state.saved = { id: cur.id, position: Math.max(0, now - cur.start) }
    bus.output.gain.setTargetAtTime(0, now, seconds / 5)
    for (const d of [deck, next])
      if (d) for (const src of d.sources) src.stop(now + seconds)
    bus = deck = next = null
    audio.musicSpace(0)
  }
  function drive(r, dt, continuation) {
    const ctx = audio?.ctx,
      p = r.player,
      mode = options.battleMusic
    if (
      !ctx ||
      !mode ||
      !options.sound ||
      !options.music ||
      r.finished ||
      p.retired ||
      document.hidden
    ) {
      pause()
      return
    }
    if (run !== r || state.mode !== mode) {
      pause()
      run = r
      state = memories.get(r)
      if (!state || state.mode !== mode) {
        state = {
          mode,
          read: racePressure(),
          saved: null,
          release: 0,
          pickup: 0,
        }
        memories.set(r, state)
      }
      duck = 0
    }
    const { heat, engaged } = state.read(r, dt)
    if (p.pit === 2) {
      pause(0.25)
      return
    }
    if (mode === 1) {
      state.release = engaged ? 2.6 : Math.max(0, state.release - dt)
      if (!engaged && !state.release) {
        pause(0.55)
        return
      }
    }
    const now = ctx.currentTime
    if (!bus) {
      const saved = state.saved
      const id = saved?.id ?? opener(mode, r.qualifying)
      if (!load(id).song) return
      const start =
        saved?.position ??
        (continuation?.id === id
          ? continuation.position
          : mode === 1
            ? 9.86
            : cues[id].start - 0.07)
      const output = ctx.createGain()
      output.gain.value = 0
      output.connect(audio.mixOut)
      bus = { output }
      const pos = Math.min(start, cues[id].end - 0.12)
      deck = add(id, pos, now + 0.016)
      bus.since = now
      state.saved = null
    }
    const cue = mode === 2 && deck.id === 'result' ? restart : cues[deck.id],
      time = now - deck.start
    if (time > cue.change - 16 && !next) {
      const data = load(cue.next)
      if (data.song && time >= cue.change - 4) {
        const late = Math.max(0, time - cue.change + 0.016)
        state.pickup = cue.pickup
        next = add(
          cue.next,
          cue.pickup + late,
          deck.start + cue.change + late,
          Math.max(0.05, cue.rise - late),
        )
      }
    }
    if (next && now >= deck.end) {
      cache.delete(deck.id)
      deck = next
      next = null
    }
    const incident = p.scrape > 0.075 || Math.abs(p.knock) > 0.095
    duck = incident ? 0.43 : Math.max(0, duck - dt)
    const slip = p.lock > 0.11 || p.slipLoad > 0.9
    const relief = duck > 0 ? 0.48 : slip ? 0.83 : p.shift > 0.01 ? 0.94 : 1
    const road = p.pit ? 0.53 : p.flag ? 0.69 : r.countdown > 0 ? 0.79 : 1
    const intensity = heat * heat * (3 - 2 * heat)
    for (const d of [deck, next])
      if (d) {
        const a = cues[d.id]
        const phrase =
          clamp((now - d.start - a.start) / 1.2, 0, 1) *
          clamp((d.start + a.change + 0.75 - now) / 2, 0, 1)
        const push = intensity * phrase
        if (d.bass) {
          d.bass.gain.setTargetAtTime(1.6 * push, now, 0.18)
          d.attack.gain.setTargetAtTime(1.15 * push, now, 0.18)
        }
        if (d.extra) {
          const amount = { air: 0.39, garage: 0.53, result: 0.62 }[d.id] * push
          d.extra.gain.setTargetAtTime(amount, now, 0.14)
        }
      }
    const tail = mode === 1 ? clamp(state.release / 2.6, 0, 1) : 1
    const level = (mode === 2 ? 0.89 : 0.62) + heat * 0.19
    const volume = (options.music / 100) * level * road * relief * tail
    const inTime = mode === 1 ? 0.39 : 0.18
    const slope =
      now - bus.since < 0.6 ? inTime : duck > 0 ? 0.055 : slip ? 0.09 : 0.24
    bus.output.gain.setTargetAtTime(volume, now, slope)
    audio.musicSpace(clamp((options.music / 70) * tail * road, 0, 1))
  }
  return { drive, prepare, pause, active: () => !!bus }
}
