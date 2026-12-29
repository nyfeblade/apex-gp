import {
  combustion,
  steady,
  shiftImpulses,
  referenceRPM,
  kerbSpeed,
  kerbStrikes,
  voiceFor,
} from './power.js'
// Real-time, throttle-driven engine, air, transmission and tyre noise.
import { stages, gap } from './race.js'
import { clamp } from './base.js'
import { CircuitSound } from './acoustics.js'
import { decodeClip } from './audio-source.js'
export function revs(p, start) {
  if (p.retired) return 0
  if (!start && p.rpm) return clamp((p.rpm - 7300) / 5090, 0, 1)
  return start
    ? p.throttle
      ? 0.93
      : 0.19
    : clamp(
        (p.v - stages[p.gear - 1]) / (stages[p.gear] - stages[p.gear - 1]),
        0,
        1,
      )
}
export class AudioDrive {
  constructor(settings) {
    this.options = settings
  }
  // Two independent revs and gearboxes. Only the engines and effects move
  // off centre. The race score stays on the shared stereo master.
  localSeat(seat) {
    if (!this.ctx) return
    this.headroom(seat != null)
    this.trim.disconnect()
    this.localPan?.disconnect()
    if (seat == null) {
      this.trim.connect(this.mixOut)
      this.mix()
      return
    }
    const pan = (this.localPan ??= this.ctx.createStereoPanner())
    pan.pan.value = seat ? 0.36 : -0.36
    this.trim.connect(pan).connect(this.mixOut)
    this.trim.gain.setTargetAtTime(
      (this.options.effects / 100) * 0.62,
      this.ctx.currentTime,
      0.022,
    )
  }
  // The compressor can miss the first few samples of a pileup. Keep the
  // ordinary mix linear and bend just the peaks. Two independent contexts
  // share one hardware output in split screen, so reserve half for each.
  headroom(split) {
    const ceiling = split ? 0.48 : 0.96
    const knee = ceiling * 0.8
    const width = ceiling - knee
    this.guard.curve = Float32Array.from({ length: 2049 }, (_, i) => {
      const x = i / 512 - 2
      const over = Math.abs(x) - knee
      return over <= 0
        ? x
        : Math.sign(x) * (knee + width * Math.tanh(over / width))
    })
  }
  mix() {
    if (!this.ctx) return
    this.trim.gain.setTargetAtTime(
      this.options.effects / 100,
      this.ctx.currentTime,
      0.022,
    )
  }
  // Make a little room for radio speech without hiding the driver's
  // shift, lock-up or impact cues. This is independent of score ducking.
  radio(active) {
    if (!this.ctx) return
    this.crewMix.gain.setTargetAtTime(
      active ? 0.57 : 1,
      this.ctx.currentTime,
      active ? 0.028 : 0.21,
    )
  }
  // Separate the sustained engine band from short feedback sounds. Leave
  // tire scrub, paddle shifts, impacts and crew tools on their original bus.
  musicSpace(amount) {
    if (!this.ctx || this.space === amount) return
    this.space = amount
    const t = this.ctx.currentTime
    this.motorBed.gain.setTargetAtTime(1 - 0.21 * amount, t, 0.22)
    this.carve.gain.setTargetAtTime(-3.7 * amount, t, 0.23)
  }
  // Carry the musical phrase across service. Let impacts and pneumatic
  // transients cut through without compressing the engine underneath.
  pitMusic(p, trackside) {
    if (!this.ctx) return
    const c = this.ctx,
      t = c.currentTime
    if (!p || !this.options.music || p.pit !== 2 || trackside) {
      if (this.bed) {
        this.bed.g.gain.setTargetAtTime(0, t, 0.042)
        this.bed.src.stop(t + 0.27)
        this.bed = null
      }
      return
    }
    if (!this.cue) return
    if (!this.bed) {
      const src = c.createBufferSource(),
        g = c.createGain(),
        notch = c.createBiquadFilter()
      notch.type = 'peaking'
      notch.frequency.value = 2250
      notch.Q.value = 0.86
      notch.gain.value = -3.6
      src.buffer = this.cue
      g.gain.value = 0
      src.connect(notch).connect(g).connect(this.mixOut)
      const offset = Math.min(this.cue.duration - 0.1, p.pitTime / 0.34)
      src.start(t, offset)
      this.bed = { src, g }
    }
    const v = p.pitTime
    const guns =
      v < 0.28 || (v > 1.39 && v < 1.92) || v >= (p.pitWing ? 4.96 : 2.045)
    this.bed.g.gain.setTargetAtTime(
      ((guns ? 0.25 : 0.72) * this.options.music) / 100,
      t,
      guns ? 0.024 : 0.115,
    )
  }
  // Dialogue and menu unlocks also create the context. Only an audible
  // driving frame needs the race layers, and only pit approach needs tools.
  sampleLayer(k) {
    const c = this.ctx
    if (this.sampleTimes.get(k) > c.currentTime) return
    this.sampleTimes.set(k, Infinity)
    decodeClip(c, k === 'pit' ? DATA.score.pit : DATA[k])
      .then((buffer) => {
        if (k === 'pit') {
          this.cue = buffer
          return
        }
        if (['crumple', 'fracture', 'metal', 'airgun'].includes(k)) {
          this.impacts[k] = buffer
          if (k !== 'metal') return
        }
        if (k === 'pass') {
          this.sample = buffer
          return
        }
        const source = c.createBufferSource(),
          g = c.createGain()
        g.gain.value = 0
        source.buffer = [
          'motor',
          'underload',
          'bark',
          'overrun',
          'metal',
        ].includes(k)
          ? steady(c, buffer)
          : buffer
        source.loop = true
        const tone = c.createBiquadFilter()
        tone.frequency.value = 17000
        tone.Q.value = 0.31
        const pan = c.createStereoPanner()
        source
          .connect(tone)
          .connect(g)
          .connect(pan)
          .connect(
            ['motor', 'bark', 'underload', 'overrun'].includes(k)
              ? this.driveline
              : this.master,
          )
        source.start(0, k === 'motor' ? 0.41 : 0)
        this.fx[k] = { g, source, pan, tone }
      })
      .catch(() => this.sampleTimes.set(k, c.currentTime + 12))
  }
  init() {
    if (this.ctx) {
      this.ctx.resume()
      return
    }
    const c = (this.ctx = new AudioContext())
    // Sum the music with effects before the safety limiter. Only catches
    // simultaneous peaks. The effects compressor stays off the score.
    this.mixOut = c.createDynamicsCompressor()
    this.mixOut.threshold.value = -2.8
    this.mixOut.knee.value = 2
    this.mixOut.ratio.value = 17
    this.mixOut.attack.value = 0.002
    this.mixOut.release.value = 0.16
    const scale = c.createGain()
    scale.gain.value = 0.5
    this.guard = c.createWaveShaper()
    this.headroom(false)
    this.mixOut.connect(scale).connect(this.guard).connect(c.destination)
    const compressor = c.createDynamicsCompressor()
    this.trim = c.createGain()
    this.trim.gain.value = this.options.effects / 100
    compressor.connect(this.trim).connect(this.mixOut)
    this.sampleTimes = new Map()
    compressor.threshold.value = -19
    compressor.ratio.value = 4
    this.master = c.createGain()
    this.master.gain.value = 0
    this.master.connect(compressor)
    this.motorBed = c.createGain()
    // Cut torque on this car without ducking opponents, crew or music.
    this.driveline = c.createGain()
    // The helmet softens the highest exhaust harmonics without muffling
    // control clicks, the tire warning, radio or the score.
    this.helmet = c.createBiquadFilter()
    this.helmet.type = 'highshelf'
    this.helmet.frequency.value = 2450
    this.helmet.gain.value = 0
    this.collector = c.createBiquadFilter()
    this.collector.type = 'peaking'
    this.driveline
      .connect(this.collector)
      .connect(this.helmet)
      .connect(this.motorBed)
    this.carve = c.createBiquadFilter()
    this.carve.type = 'peaking'
    this.carve.frequency.value = 1440
    this.carve.Q.value = 0.72
    this.carve.gain.value = 0
    this.crewMix = c.createGain()
    this.motorBed.connect(this.carve).connect(this.crewMix).connect(this.master)
    this.space = 0
    this.fx = {}
    this.impacts = {}
    this.lastBurst = -10
    this.last = -10
    this.prevLift = 0
    this.lastPop = -1
    this.surge = 0
    this.spool = 0
    this.exhaust = combustion(c)
    this.speakers = new Map()
    this.pipes = this.bank(-0.075, 0, this.driveline)
    this.intake = this.bank(0.15, 0, this.driveline)
    this.intake.f.type = 'bandpass'
    this.intake.f.Q.value = 1.28
    this.pipes.f.Q.value = 0.68
    const feed = c.createGain()
    this.helmet.connect(feed)
    this.rivalFeed = c.createGain()
    this.rivalFeed.connect(this.motorBed)
    this.rivalFeed.connect(feed)
    this.circuit = new CircuitSound(c, feed, this.motorBed)
    const noise = c.createBuffer(
        1,
        Math.round(c.sampleRate * 5.41),
        c.sampleRate,
      ),
      samples = noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    const voice = (type, freq, filter, Q, pan = 0) => {
      let source =
        type === 'noise' ? c.createBufferSource() : c.createOscillator()
      if (type === 'noise') {
        source.buffer = noise
        source.loop = true
      } else {
        source.type = type
        source.frequency.value = 100
      }
      let f = c.createBiquadFilter()
      f.type = filter
      f.frequency.value = freq
      f.Q.value = Q
      let g = c.createGain()
      g.gain.value = 0
      let st = c.createStereoPanner()
      st.pan.value = pan
      source.connect(f).connect(g).connect(st).connect(this.master)
      if (type === 'noise') source.start(0, Math.random() * 4.81)
      else source.start()
      return { source, f, st, g }
    }
    this.airLoss = voice('noise', 4350, 'bandpass', 0.81)
    this.flatTire = voice('noise', 169, 'bandpass', 1.65)
    this.chatter = voice('noise', 1194, 'bandpass', 2.18)
    this.bass = voice('noise', 162, 'bandpass', 2.35)
    this.fire = voice('noise', 1100, 'bandpass', 0.93, 0.19)
    this.whine = voice('triangle', 4100, 'lowpass', 0.1, -0.15)
    this.air = voice('noise', 640, 'lowpass', 0.43)
    this.kerbs = voice('noise', 145, 'bandpass', 3)
    const joints = c.createBufferSource()
    joints.buffer = kerbStrikes(c)
    joints.loop = true
    const suspension = c.createGain(),
      side = c.createStereoPanner()
    suspension.gain.value = 0
    joints.connect(suspension).connect(side).connect(this.master)
    joints.start()
    this.kerbHits = { source: joints, g: suspension, st: side }
    this.otherSkid = voice('noise', 1200, 'bandpass', 7)
    this.otherKerb = voice('noise', 255, 'bandpass', 2.6)
    this.hiss = voice('noise', 1910, 'bandpass', 0.5)
    this.tyre = voice('noise', 1060, 'bandpass', 18)
    this.rearTyre = voice('noise', 695, 'bandpass', 12)
    this.spray = voice('noise', 3340, 'bandpass', 0.73)
    this.hybrid = voice('sine', 2700, 'lowpass', 0.34, -0.22)
    this.buffet = voice('noise', 640, 'lowpass', 0.9, -0.62)
    this.rush = voice('noise', 1050, 'lowpass', 0.97, 0.62)
    this.bleed = voice('noise', 2450, 'bandpass', 2.13, 0.34)
    this.road = voice('noise', 202, 'bandpass', 1.12, -0.07)
    this.breath = voice('noise', 930, 'bandpass', 0.88)
    this.throat = voice('noise', 450, 'bandpass', 2.7)
    this.shoes = voice('noise', 3440, 'bandpass', 2.15)
    this.helmetRain = voice('noise', 2740, 'bandpass', 0.74)
    this.gearSounds = shiftImpulses(c)
    this.turbo = voice('sine', 4200, 'lowpass', 0.11, 0.1)
    this.lastPaddle = -1
    this.hit = voice('noise', 215, 'lowpass', 2)
  }
  bank(position, offset, bus = this.motorBed) {
    const ctx = this.ctx,
      src = ctx.createBufferSource(),
      g = ctx.createGain(),
      f = ctx.createBiquadFilter(),
      pan = ctx.createStereoPanner()
    src.buffer = this.exhaust
    src.loop = true
    pan.pan.value = position
    g.gain.value = 0
    src.connect(f).connect(g).connect(pan).connect(bus)
    src.start(0, offset)
    return { src, f, pan, g }
  }
  pop(t, amount) {
    let c = this.ctx
    for (let i = 0; i < 1 + Math.random() * 3; i++) {
      const start = t + i * (0.037 + Math.random() * 0.066)
      const snap = c.createBufferSource(),
        f = c.createBiquadFilter(),
        g = c.createGain(),
        st = c.createStereoPanner()
      snap.buffer = this.hit.source.buffer
      st.pan.value = Math.random() * 0.44 - 0.22
      f.frequency.setValueAtTime(1600 + Math.random() * 2900, start)
      f.frequency.exponentialRampToValueAtTime(170, start + 0.041)
      g.gain.setValueAtTime(0.0001, start)
      g.gain.linearRampToValueAtTime(
        amount * (0.47 + Math.random() * 0.66),
        start + 0.0016,
      )
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.09)
      snap.connect(f).connect(g).connect(st).connect(this.master)
      snap.start(start, Math.random() * 4)
      snap.stop(start + 0.11)
    }
  }
  mute() {
    this.pitMusic(null)
    this.previousGear = this.prevTime = undefined
    this.blipUntil = this.surge = this.prevLift = this.spool = 0
    this.voicing = null
    if (this.ctx)
      this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.022)
  }
  // The driving bus is muted during the podium. Reuse the grandstand
  // recording on its own fader and time the swell to the trophy lift.
  celebrate() {
    const c = this.ctx
    const buffer = this.fx?.crowd?.source.buffer
    if (!this.options.sound || !c || !buffer) return
    const crowd = c.createBufferSource()
    const fader = c.createGain()
    crowd.buffer = buffer
    crowd.loop = true
    const t = c.currentTime
    fader.gain.setValueAtTime(0, t)
    fader.gain.linearRampToValueAtTime(0.58, t + 0.37)
    fader.gain.linearRampToValueAtTime(1.1, t + 2.94)
    fader.gain.setTargetAtTime(0.43, t + 4.5, 1.15)
    crowd.connect(fader).connect(this.trim)
    crowd.start(t)
    return () => {
      const now = c.currentTime
      const level = fader.gain.value
      fader.gain.cancelScheduledValues(now)
      fader.gain.setValueAtTime(level, now)
      fader.gain.linearRampToValueAtTime(0, now + 0.22)
      crowd.stop(now + 0.25)
    }
  }
  pass(pan, closing, time) {
    const c = this.ctx,
      now = c.currentTime
    if (!this.sample || now - this.last < 1.25) return
    this.last = now
    // Align the recorded flyby peak with the cars drawing level. Draw
    // the sound outward on approach, then let the Doppler tail recede.
    const src = c.createBufferSource(),
      gain = c.createGain(),
      sp = c.createStereoPanner()
    const rate = clamp(0.81 + closing * 0.007, 0.94, 1.22)
    src.buffer = this.sample
    src.playbackRate.value = rate
    const crossing = now + time
    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(
      0.38 + 0.004 * Math.min(55, closing),
      crossing,
    )
    gain.gain.setTargetAtTime(0, crossing + 0.15, 0.31)
    sp.pan.setValueAtTime(pan * 0.19, now)
    sp.pan.linearRampToValueAtTime(pan, crossing)
    sp.pan.setTargetAtTime(0, crossing + 0.09, 0.35)
    src.connect(gain).connect(sp).connect(this.master)
    src.start(now, Math.max(0, 2.4 - time * rate))
    src.stop(crossing + 2.25)
  }
  impact(e, p) {
    if (!this.ctx) return
    const ctx = this.ctx,
      t = ctx.currentTime
    const amount = clamp(e.force / 17, 0.06, 1)
    const load = clamp(Math.sqrt(e.kJ / 134), 0, 1)
    const contact = e.contacts?.[e.ids?.indexOf(p.id)] ?? e.contacts?.[0]
    const sidewall =
      contact &&
      Math.abs(contact.x) > 0.62 &&
      Math.abs(Math.abs(contact.z) - 1.76) < 0.45
    const broken = e.parts.length > 0
    const level =
      (0.075 + 0.57 * amount + 0.41 * load) *
      (e.player ? 1 : 0.72 / (1 + Math.abs(gap(e, p)) * 0.14))
    if (level < 0.038) return
    const bus = ctx.createStereoPanner()
    const side = e.player
      ? (contact?.x ?? e.playerSide)
      : clamp((e.x - p.x) * 0.19, -1, 1)
    bus.pan.value = side * (e.player ? 0.42 : 0.85)
    bus.connect(this.master)
    // Separate compression, crack, guardrail resonance and bouncing debris.
    // Envelope and pitch follow closing energy. A glancing hit picks up
    // scraping from tangential speed. Only the impact gasps for mix space.
    function one(key, delay, vol, rate, offset = 0, len = 4) {
      const buffer = this.impacts[key]
      if (!buffer || vol < 0.014) return
      const src = ctx.createBufferSource(),
        g = ctx.createGain()
      src.buffer = buffer
      src.playbackRate.value = rate
      const start = t + delay,
        stop = start + Math.min(len, buffer.duration - offset) / rate
      g.gain.setValueAtTime(vol * level, start)
      g.gain.setValueAtTime(vol * level, Math.max(start, stop - 0.074))
      g.gain.exponentialRampToValueAtTime(0.0001, stop)
      src.connect(g).connect(bus)
      src.start(start, offset, len)
    }
    const play = one.bind(this)
    const pitch = 0.96 + 0.19 * Math.random() - 0.15 * load
    // A wheel rub gives a short, damped thud. Save the full brittle
    // crack and scattered fragments for actual breakage or a hard hit.
    const crack = broken
      ? 1
      : clamp(0.12 + load * 1.2 - (sidewall ? 0.27 : 0), 0, 1)
    play(
      'fracture',
      0.001,
      crack * (1.42 - 0.61 * load),
      pitch,
      0,
      0.32 + amount * 2.72,
    )
    if (e.kJ > 6) play('crumple', 0.008, 0.34 + 1.09 * load, pitch * 0.94)
    if (e.wall || e.force > 9)
      play(
        'metal',
        0.037,
        0.57 + 0.64 * clamp(e.rub / 58, 0, 1),
        pitch * 1.13,
        0,
        0.19 + Math.min(1.8, e.rub * 0.032),
      )
    if (broken)
      play(
        'fracture',
        0.11 + 0.09 * amount,
        0.89,
        0.78 + Math.random() * 0.41,
        0.56,
        1.54,
      )
    if (e.player) {
      this.lastBurst = t
      this.duck = amount * 0.67
    }
    const knock = (start, frequency, end, duration, volume) => {
      let src = ctx.createOscillator(),
        g = ctx.createGain()
      src.frequency.setValueAtTime(frequency, start)
      src.frequency.exponentialRampToValueAtTime(end, start + duration)
      g.gain.setValueAtTime(level * volume, start)
      g.gain.exponentialRampToValueAtTime(0.0001, start + duration)
      src.connect(g).connect(bus)
      src.start(start)
      src.stop(start + duration + 0.02)
    }
    knock(
      t,
      sidewall ? 98 : 111 + 51 * (1 - amount),
      32,
      0.14 + 0.28 * amount,
      sidewall ? 0.66 : 0.48,
    )
    knock(t + 0.012, 441, 118, 0.18, 0.124 * crack)
    const fragments = broken ? 2 + amount * 7 : amount * 3
    for (let i = 0; i < 1 + Math.floor(fragments); i++) {
      const start =
        t + (i === 0 ? 0 : Math.random() ** 1.81 * (0.3 + amount * 0.8))
      const end = i === 0 ? 0.28 + 0.38 * amount : 0.055 + Math.random() * 0.16
      const src = ctx.createBufferSource(),
        g = ctx.createGain(),
        f = ctx.createBiquadFilter()
      src.buffer = this.hit.source.buffer
      f.type = 'bandpass'
      f.Q.value = i === 0 ? 0.34 : 2 + Math.random() * 5.5
      f.frequency.setValueAtTime(
        i === 0 ? 540 : 1200 + 3200 * Math.random(),
        start,
      )
      f.frequency.exponentialRampToValueAtTime(i === 0 ? 74 : 520, start + end)
      g.gain.setValueAtTime(level * (i === 0 ? 0.62 : 0.33), start)
      g.gain.exponentialRampToValueAtTime(0.0001, start + end)
      src.connect(f).connect(g)
      if (i && broken) {
        const scatter = ctx.createStereoPanner()
        scatter.pan.value = clamp(
          side * 0.65 + (Math.random() - 0.5) * 0.85,
          -1,
          1,
        )
        g.connect(scatter).connect(this.master)
      } else g.connect(bus)
      src.start(start, 0.25 * Math.random())
      src.stop(start + end)
    }
  }
  tools(r) {
    const p = r.player
    if (!p.pit) {
      this.toolTime = -1
      return
    }
    let last = this.toolTime ?? -1,
      t = p.pitTime
    this.toolTime = p.pit === 1 ? -1 : t
    if (p.pit !== 2) return
    const ctx = this.ctx
    for (const [cue, offset, len, type] of [
      [0, 0, 0.91, 0],
      [1.419, 1.38, 1.49, 1],
      [p.pitWing ? 4.99 : 2.08, 0, 0.37, 2],
    ]) {
      if (last >= cue || t < cue) continue
      const buffer = this.impacts[type === 2 ? 'metal' : 'airgun']
      if (!buffer) continue
      for (let i = 0; i < (type === 2 ? 1 : 4); i++) {
        const src = ctx.createBufferSource(),
          amp = ctx.createGain(),
          pan = ctx.createStereoPanner()
        src.buffer = buffer
        const start = ctx.currentTime + i * 0.043
        const ratio = type === 2 ? 0.64 : 1.06 + i * 0.087
        src.playbackRate.value = ratio
        pan.pan.value = type === 2 ? 0 : i % 2 ? 0.65 : -0.65
        amp.gain.setValueAtTime(type === 2 ? 1.24 : i < 2 ? 0.55 : 0.3, start)
        amp.gain.setTargetAtTime(0, start + len / ratio - 0.09, 0.025)
        src.connect(amp).connect(pan).connect(this.master)
        src.start(start, offset, len)
      }
    }
  }
  signal(kind) {
    const c = this.ctx
    if (!c) return
    let t = c.currentTime
    if (kind === 'pitEntry' || kind === 'release') kind = 'go'
    if (kind !== 'go' && kind !== 'light') return
    let osc = c.createOscillator(),
      gain = c.createGain()
    osc.frequency.value = kind === 'go' ? 1160 : 735
    osc.connect(gain).connect(this.master)
    gain.gain.setValueAtTime(0.18, t)
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      t + (kind === 'go' ? 0.63 : 0.23),
    )
    osc.start()
    osc.stop(t + 0.65)
  }
  strike(key, time, gain, rate, pan) {
    const ctx = this.ctx
    const src = ctx.createBufferSource()
    const amp = ctx.createGain()
    const pos = ctx.createStereoPanner()
    src.buffer = this.gearSounds[key]
    src.playbackRate.value = rate
    amp.gain.value = gain
    pos.pan.value = pan
    src.connect(amp).connect(pos).connect(this.master)
    src.start(time)
  }
  // Reassign the collector only when selecting a car. Keep its engine
  // running continuously through all throttle and gearbox changes.
  colour(filter, profile, t) {
    filter.frequency.setTargetAtTime(profile.hz, t, 0.018)
    filter.Q.setTargetAtTime(profile.q, t, 0.018)
    filter.gain.setTargetAtTime(profile.db, t, 0.018)
  }
  paddle(t, down, p, rejected = false) {
    if (!p.manual || t - this.lastPaddle < 0.046) return
    this.lastPaddle = t
    const side = down ? -0.37 : 0.37
    const force = this.inside ? 0.41 : 0.24
    const rate = (down ? 0.94 : 1.05) * (0.96 + 0.08 * Math.random())
    this.strike('switch', t, force, rate, side)
    // The spring return is lighter and higher than the initial pull.
    this.strike(
      'switch',
      t + (rejected ? 0.034 : down ? 0.063 : 0.052),
      force * 0.54,
      rate * 1.26,
      side,
    )
  }
  change(t, down, p, trackside) {
    if (!trackside) this.paddle(t, down, p)
    const load = clamp(p.v / 46, 0, 1)
    const strength = down ? 0.1 + 0.13 * load : 0.16 + 0.24 * p.throttle
    const scale = trackside ? 0.42 * trackside.level : 1
    const rate =
      (down ? 1.07 : 0.98) + (p.gear - 4) * 0.016 + Math.random() * 0.051
    this.strike(
      'selector',
      t + (down ? 0.021 : 0.012),
      strength * scale,
      rate,
      down ? -0.06 : 0.07,
    )
    // Set the ignition cut and recovery on the audio clock. Do not gate
    // the exhaust phase or hold a low gain until the next animation frame.
    const gain = this.driveline.gain
    gain.setTargetAtTime(
      down ? 1 + load * 0.23 : 0.71 - 0.43 * p.throttle,
      t,
      0.004,
    )
    const restore = t + (down ? 0.064 : 0.034)
    gain.setTargetAtTime(1, restore, 0.007)
    if (!down && p.throttle > 0.28) {
      this.strike(
        'bark',
        restore,
        scale * p.throttle * 0.43 * voiceFor(p.team).overrun,
        rate * 0.94,
        0.04,
      )
    }
    const jump = down ? p.v / stages[p.gear] - p.v / stages[p.gear + 1] : 0
    this.blipScale = clamp(jump * 4.6, 0, 1)
    this.blipUntil = down ? t + 0.102 : 0
  }
  reactions(
    p,
    t,
    dt,
    reset,
    battle,
    rain,
    water,
    roadV,
    shoulder,
    trackside,
    set,
  ) {
    const rough = p.kerb || 0
    const hop = p.hop || 0
    const pressure = p.pressure || 0
    const load = clamp(Math.abs(p.lateral || 0) / 40, 0, 1)
    if (reset) {
      this.effort = this.battle = this.cheer = this.lung = 0
      this.rank = p.rank
      this.rough = rough
      this.hop = hop
      this.pressure = pressure
      this.bumpTime = this.pickupTime = -1
    }
    this.battle = Math.max(battle, this.battle * Math.exp(-dt * 0.94))
    const pass =
      p.rank && this.rank && this.rank !== p.rank && this.battle > 0.29
    this.rank = p.rank
    // The crowd swells at a pass or a substantial impact. Direction and
    // brightness follow the occupied grandstands, even on other layouts.
    const impact = t - this.lastBurst < 0.12 && this.duck > 0.24
    this.cheer = Math.max(
      pass || impact ? 1 : 0,
      this.cheer * Math.exp(-dt * 0.74),
    )
    if (this.fx.crowd) {
      const [l, r] = this.circuit.sides
      const stands = Math.max(l.audience, r.audience)
      const lift = this.cheer + 0.24 * this.battle
      const crowd = this.fx.crowd
      set(
        crowd.g.gain,
        (0.045 + 0.55 * stands + (0.13 + 0.7 * stands) * lift) *
          (this.inside ? 0.77 : 1),
        0.143,
      )
      set(crowd.tone.frequency, 1350 + 4820 * stands + 1970 * lift, 0.12)
      set(crowd.pan.pan, (r.audience - l.audience) * 0.77, 0.13)
    }
    // A short intake and slower exhale, held briefly under heavy braking.
    // Recovery lags the physical effort, so leaving a battle feels gradual.
    const exertion = clamp(
      0.35 * load + 0.36 * pressure + 0.71 * this.battle + 0.43 * this.cheer,
      0,
      1,
    )
    this.effort +=
      (exertion - this.effort) *
      (1 - Math.exp(-dt * (exertion > this.effort ? 1.22 : 0.24)))
    const effort = this.effort
    this.lung =
      (this.lung + dt * (0.285 + 0.4 * effort) * (1 - pressure * 0.31)) % 1
    const inhale = this.lung < 0.4
    const u = inhale ? this.lung / 0.4 : (this.lung - 0.4) / 0.6
    const envelope = Math.sin(Math.PI * u) ** 2
    const air =
      this.inside && this.options.breath !== 0 && !p.retired
        ? (0.015 + 0.105 * effort) * envelope * (1 - 0.64 * pressure)
        : 0
    set(this.breath.g.gain, air * (inhale ? 0.71 : 0.41), 0.048)
    set(this.breath.f.frequency, (inhale ? 1250 : 695) + 470 * envelope, 0.085)
    set(this.throat.g.gain, air * (inhale ? 0.64 : 1.3), 0.045)
    set(this.throat.f.frequency, (inhale ? 498 : 357) + 162 * envelope, 0.063)
    set(
      this.helmetRain.g.gain,
      this.inside ? rain * (0.013 + 0.032 * roadV) : 0,
    )
    // The undertray kisses the road at high load and on raised shoulders.
    // Space strikes by distance so their cadence stays independent of FPS.
    const grounded = hop < 0.022 && !p.pit
    const block = grounded
      ? Math.max(
          clamp((p.v - 68) / 24, 0, 1) ** 2,
          rough * roadV,
          (p.floor || 0) * roadV,
        )
      : 0
    const grain = Math.max(
      0,
      Math.sin(p.s * 0.38) + 0.53 * Math.cos(p.s * 0.727) - 0.37,
    )
    const close = trackside ? trackside.level * 0.43 : this.inside ? 1 : 0.74
    set(
      this.shoes.g.gain,
      close * 0.24 * block * grain * (1 - 0.42 * water),
      0.009,
    )
    set(this.shoes.st.pan, shoulder * 0.62)
    const entry = (rough - this.rough) * roadV
    const landing = hop < 0.003 && this.hop >= 0.003
    const brake = (pressure - this.pressure) * roadV
    if (t > this.bumpTime && (entry > 0.085 || landing || brake > 0.12)) {
      const scale = landing
        ? 0.73
        : Math.min(0.58, 0.14 + Math.max(entry, brake * 0.38))
      this.strike('bump', t, scale * close, 0.8 + 0.39 * roadV, 0.62 * shoulder)
      this.bumpTime = t + 0.113
    }
    this.rough = rough
    this.hop = hop
    this.pressure = pressure
    const loose = Math.max(
      p.marbles || 0,
      clamp((Math.abs(p.x) - 8.4) * 0.81, 0, 1),
    )
    if (grounded && loose * roadV > 0.065 && t > this.pickupTime) {
      this.strike(
        'pickup',
        t,
        0.058 + 0.15 * loose,
        0.73 + Math.random() * 0.66,
        Math.sign(p.x) * 0.68,
      )
      this.pickupTime =
        t + (0.029 + Math.random() * 0.093) / (0.22 + loose * roadV)
    }
  }
  update(r, on, trackside = null, camera = this.options.camera) {
    if (!this.ctx) return
    if (!on) {
      this.mute()
      return
    }
    this.inside = !trackside && camera === 1
    const pit = r.player.pit === 1 || r.player.pit === 2
    if (this.options.effects) {
      for (const k of [
        'motor',
        'underload',
        'bark',
        'overrun',
        'rumble',
        'crowd',
        'fracture',
        'crumple',
        'metal',
      ])
        this.sampleLayer(k)
      if (r.cars.length > 1) this.sampleLayer('pass')
      if (pit) this.sampleLayer('airgun')
    }
    if (pit && !trackside && this.options.music) this.sampleLayer('pit')
    this.pitMusic(r.player, trackside)
    this.tools(r)
    let p = r.player,
      t = this.ctx.currentTime,
      rev = revs(p, r.countdown > 0)
    // Ignore the first frame, resets and replay seeks. A blocked
    // downshift only moves the paddle, never the engine or selector.
    const elapsed = r.elapsed - this.previousElapsed
    const connected =
      this.previousGear !== undefined &&
      elapsed > 0 &&
      elapsed < 0.24 &&
      r.countdown <= 0 &&
      !p.retired &&
      !p.reverse &&
      p.pit !== 2
    if (
      connected &&
      Math.abs(p.gear - this.previousGear) === 1 &&
      (p.shift > 0 || elapsed >= 0.075)
    )
      this.change(t, p.gear < this.previousGear, p, trackside)
    else if (connected && !trackside && p.overRev > this.previousOverRev + 0.02)
      this.paddle(t, true, p, true)
    this.previousGear = p.gear
    this.previousElapsed = r.elapsed
    this.previousOverRev = p.overRev || 0
    const lift = p.throttle ?? 0,
      blip =
        t < this.blipUntil
          ? this.blipScale * clamp((this.blipUntil - t) / 0.081, 0, 1)
          : 0
    const throttle = clamp(lift + blip * 0.65, 0, 1)
    const start = r.countdown > 0
    const launch = start
      ? 0.265 + 0.45 * lift
      : Math.min(0.72, 0.247 + 0.256 * throttle)
    let wheelSpeed = p.v / stages[p.gear]
    const fraction = clamp(
      p.rpm ? p.rpm / 12400 : Math.max(wheelSpeed, p.gear === 1 ? launch : 0),
      0.245,
      1.039,
    )
    const airSpeed = clamp(p.v / 86, 0, 1.2)
    const dropping = this.prevLift - lift
    const fresh = this.prevTime == null
    const dt = clamp(t - (this.prevTime ?? t), 0, 0.1)
    // Compressor speed lags the crank, including across a paddle shift.
    const target = p.retired ? 0 : fraction * (0.27 + throttle * 0.73)
    this.spool +=
      (target - this.spool) *
      (1 - Math.exp(-dt * (target > this.spool ? 7.8 : 3.9)))
    this.surge = clamp(
      this.surge * Math.exp(-dt * 11) + Math.max(0, dropping) * fraction,
      0,
      1,
    )
    this.prevTime = t
    if (
      !p.retired &&
      this.surge > 0.27 &&
      t - this.lastPop > 0.46 &&
      p.v > 20
    ) {
      this.pop(t, 0.39 * this.surge * (trackside ? trackside.level : 1))
      this.lastPop = t
    }
    this.prevLift = lift
    const flutter =
      1 +
      (1 - fraction) * 0.021 * Math.sin(47 * t) +
      0.0032 * Math.sin(18.7 * t + 0.44 * Math.sin(7.31 * t)) +
      0.0027 * (Math.random() - 0.5)
    const limiter = p.limiter ? 0.63 + 0.36 * Math.sin(84 * t) : 1
    // Crank turns per second. A four-stroke V6 fires three times per turn.
    let f =
      ((12400 / 60) * fraction + blip * 8.5 + 3 * (p.slipRatio || 0)) * flutter
    if (trackside) f *= trackside.doppler
    const running = p.retired
      ? 0
      : (1 -
          (this.duck || 0) * Math.exp(-Math.max(0, t - this.lastBurst) * 5.5)) *
        (1 - (1 - (p.power ?? 1)) * (0.55 + 0.36 * Math.sin(78 * t))) *
        (trackside ? 0.52 + 0.48 * trackside.level : 1)
    const load =
      running *
      (0.51 + 0.49 * throttle) *
      (p.shift > 0.021 && blip === 0 ? 0.92 : 1) *
      limiter
    const set = (param, v, soft = 0.034) => param.setTargetAtTime(v, t, soft)
    const bite = clamp(1 - 0.9 * fraction, 0.16, 1)
    const exhaustRate = (f * 60) / referenceRPM
    const inside = this.inside
    const profile = voiceFor(p.team ?? this.options.paint)
    if (this.voicing !== profile) {
      this.voicing = profile
      this.colour(this.collector, profile, t)
    }
    const map = (p.engineMap ?? 1) - 1
    set(this.helmet.gain, inside ? -3.2 : 0, 0.09)
    const rate = (source, value, lag) => {
      if (!fresh) set(source.playbackRate, value, lag)
      else source.playbackRate.setValueAtTime(value, t)
    }
    rate(this.pipes.src, exhaustRate, 0.016)
    rate(this.intake.src, exhaustRate, 0.016)
    set(
      this.pipes.f.frequency,
      660 + f * 5 + throttle * (980 + f * 10) * (profile.pipe + 0.09 * map),
      0.033,
    )
    set(this.intake.f.frequency, 110 + f * 1.12 + 72 * throttle, 0.073)
    set(
      this.pipes.g.gain,
      ((inside ? 0.155 : 0.22) + 0.12 * bite) * profile.pipe * load +
        0.028 * running,
      0.026,
    )
    set(
      this.intake.g.gain,
      ((inside ? 0.36 : 0.23) + 0.17 * bite) * profile.intake * load +
        0.038 * running,
    )
    const rain = r.rain ?? Number(this.options.weather === 2)
    const water = clamp(p.water ?? r.wetness ?? rain, 0, 1)
    const reset = fresh || elapsed < 0 || elapsed > 0.35 || r.seek
    this.circuit.update(t, p, inside, water, reset)
    set(
      this.pipes.pan.pan,
      0.04 * Math.sin(t * 1.47) - 0.045 * clamp(p.lateral / 22 || 0, -1, 1),
    )
    const vent = this.surge * this.spool
    set(this.bleed.g.gain, vent * (0.48 + 0.14 * Math.cos(141 * t)), 0.009)
    set(this.bleed.f.frequency, 1150 + vent * 3400, 0.016)
    let sound = (k, level, freq, cut) => {
      set(k.g.gain, level)
      if (freq) set(k.source.frequency, freq)
      if (cut) set(k.f.frequency, cut)
    }
    set(
      this.master.gain,
      r.player.pit === 2
        ? 0.53
        : trackside
          ? trackside.level * 0.415 + 0.249
          : 0.68,
    )
    const motor = this.fx.motor,
      growl = this.fx.underload,
      kerb = this.fx.rumble
    if (motor) {
      set(motor.g.gain, (0.26 + 0.105 * (1 - fraction)) * load)
      rate(motor.source, (f * 3) / 399.5, 0.018)
      set(motor.tone.frequency, 1100 + throttle * 4220)
    }
    if (growl) {
      set(
        growl.g.gain,
        (0.24 + fraction * 0.23 + 0.18 * throttle) * load,
        0.026,
      )
      rate(growl.source, (f * 3) / 402.5, 0.018)
      set(growl.tone.frequency, 1800 + fraction * 1450 + throttle * 7890)
    }
    // Independently paced coarse exhaust and crackling overrun. The load
    // crossfade is continuous even during braking and successive gear cuts.
    if (this.fx.bark) {
      const a = this.fx.bark
      set(
        a.g.gain,
        ((0.18 + 0.15 * bite) * running + (0.55 + 0.16 * throttle) * load) *
          (0.96 + 0.055 * Math.sin(t * 19.3)),
        0.045,
      )
      rate(a.source, 0.39 + f * 0.00462, 0.038)
      set(a.tone.frequency, 385 + throttle * 1890 + f * 3.1)
      set(a.pan.pan, 0.08 + 0.041 * Math.sin(4.9 * t))
    }
    if (this.fx.overrun) {
      const a = this.fx.overrun
      const liftOff = (1 - throttle) * clamp(p.v / 27, 0, 1)
      set(
        a.g.gain,
        running *
          profile.overrun *
          (0.52 * this.surge +
            0.27 * liftOff +
            0.15 * blip +
            0.048 * load +
            0.18 * (p.shift > 0.044 ? 1 : 0)),
        0.019,
      )
      rate(a.source, 0.52 + 0.0065 * f + blip * 0.21, 0.034)
      set(a.tone.frequency, 1290 + this.surge * 3620 + liftOff * 1257)
      set(a.pan.pan, -0.18 - 0.13 * Math.cos(4.7 * t))
    }
    const roadV = clamp(p.v / 65, 0, 1.15)
    const wheel = Math.abs(p.x)
    const rough = p.kerb || 0
    const shoulder = (p.kerbR || 0) - (p.kerbL || 0)
    if (kerb) {
      set(
        kerb.g.gain,
        (rough * 1.25 + (!p.pit && wheel > 8.45 ? 0.89 : 0)) *
          Math.sqrt(roadV) *
          (trackside ? 0.53 : 1),
      )
      set(kerb.source.playbackRate, 0.53 + roadV * 1.47)
      set(kerb.pan.pan, clamp(p.x * 0.061 + shoulder * 0.21, -0.7, 0.7))
    }
    for (let a of r.cars)
      if (p !== a && !a.finish && !a.retired) {
        const closing = a.v - (p.reverse ? -p.v : p.v),
          d = gap(p, a)
        if (Math.abs(closing) > 14 && d / closing > 0.36 && d / closing < 0.67)
          this.pass(
            clamp((a.x - p.x) / 3.2, -1, 1),
            Math.abs(closing),
            d / closing,
          )
      }
    sound(this.bass, 0.39 * load, null, 90 + f * 0.97)
    sound(this.fire, 0.137 * load, null, 670 + throttle * 471 + rev * 547)
    // Gear mesh winds down with the shaft. Unloading the dogs briefly
    // takes its edge off. A stationary gearbox cannot sustain this tone.
    const mesh = clamp(p.v / 28, 0, 1) * (p.shift > 0.028 ? 0.34 : 1)
    sound(
      this.whine,
      mesh * (inside ? 0.029 : 0.015) * load,
      p.v * 13.15 + f * 2.18,
    )
    sound(
      this.turbo,
      running * (0.006 + 0.014 * this.spool + 0.028 * vent) * this.spool,
      (810 + this.spool * 1710) * profile.turbo * (trackside?.doppler ?? 1),
    )
    // The electric drive winds up under deployment and back down on regen.
    const electric = p.firing ? 1 : (p.pressure || 0) * 0.47
    sound(
      this.hybrid,
      running * electric * mesh * (inside ? 0.04 : 0.017),
      455 + f * 6.7,
    )
    const wind = (trackside ? 0.36 : 1) * airSpeed ** 1.37
    sound(this.air, wind * 0.176, null, 580 + p.v * 9)
    sound(
      this.buffet,
      wind * (0.137 + 0.04 * Math.sin(t * 3.3)),
      null,
      560 + f * 3.2,
    )
    sound(
      this.rush,
      wind * (0.14 + 0.042 * Math.cos(t * 4.12)),
      null,
      670 + f * 4.2,
    )
    sound(
      this.road,
      roadV * (0.178 + 0.137 * water + 0.093 * (p.slipLoad || 0)),
      null,
      120 + 220 * water + p.v * 2.23,
    )
    sound(
      this.hiss,
      (p.firing ? 0.036 : 0) + 0.069 * blip + 0.044 * rev * (1 - throttle),
    )
    // Follow the wheel on the serrations, including both entry and exit.
    set(
      this.kerbHits.source.playbackRate,
      Math.max(0.08, p.v / kerbSpeed),
      0.014,
    )
    set(
      this.kerbHits.g.gain,
      rough * Math.sqrt(roadV) * (trackside ? 0.29 : 0.73),
      0.008,
    )
    set(this.kerbHits.st.pan, shoulder * 0.82, 0.013)
    set(this.kerbs.st.pan, shoulder * 0.57, 0.021)
    sound(this.kerbs, (0.024 + rough * 0.13) * roadV, null, 129 + roadV * 82)
    // Front scrub rises before a lock-up. Wheelspin and a rear breakaway
    // excite a lower, broader band. Airborne water softens the squeal.
    const transfer = clamp((p.lateral || 0) / 30, -1, 1)
    const cornering = Math.abs(p.lateral || 0) / Math.max(10, p.grip || 0)
    const loaded = clamp((cornering - 0.61) / 0.39, 0, 1)
    const slide = p.slipLoad || 0
    const locked = p.lock || 0
    const spin = p.spin ? 1 : 0
    const front = Math.max(0.35 * loaded, 0.72 * slide, locked, spin)
    const rear = Math.max(p.slipRatio || 0, 0.46 * slide, p.drift || 0, spin)
    const scrub = Math.min(1, p.v / 13) * (1 - 0.38 * water)
    set(this.tyre.st.pan, -transfer * 0.53)
    set(this.rearTyre.st.pan, -transfer * 0.32)
    sound(
      this.tyre,
      scrub * (0.61 * front + 0.05 * (p.pressure || 0)),
      null,
      847 + 310 * roadV + 121 * front - 202 * locked + 23 * Math.sin(t * 26),
    )
    sound(
      this.rearTyre,
      scrub * 0.52 * rear,
      null,
      542 + 159 * roadV + 191 * rear + 32 * Math.sin(t * 19),
    )
    sound(
      this.spray,
      water * roadV * (0.061 + 0.115 * (p.dirty || 0)),
      null,
      1490 + 1830 * roadV,
    )
    set(this.spray.st.pan, -transfer * 0.4)
    // Wheel-frequency beats follow road travel, not a free-running timer.
    const rolling = clamp(p.v / 22, 0, 1),
      thump = (0.5 + 0.5 * Math.cos(p.s / 0.36)) ** 5
    const pan = (p.pull || p.hitSide || 0) * 0.6
    const leak = p.punctures ? 1 - p.flat : 0
    sound(
      this.airLoss,
      leak * 0.34 + clamp((p.heat - 111) / 22, 0, 1) * 0.068,
      0,
      3100 + leak * 1900,
    )
    sound(
      this.flatTire,
      rolling * p.flat * (0.36 + thump * 0.85),
      0,
      145 + p.v * 3.6,
    )
    sound(
      this.chatter,
      rolling *
        (0.051 * p.floor + 0.12 * p.gearbox + 0.072 * p.flat) *
        (0.55 + 0.45 * Math.sin(t * 63)),
      0,
      760 + p.v * 7,
    )
    for (const layer of [this.airLoss, this.flatTire, this.chatter])
      set(layer.st.pan, pan)
    if (this.fx.metal) {
      const a = this.fx.metal
      const grind =
        rolling *
        (p.scrape * 0.83 +
          Math.max(0, p.floor - 0.18) * 0.5 +
          p.flat * (0.24 + 0.26 * thump))
      set(a.g.gain, grind, 0.055)
      set(
        a.source.playbackRate,
        0.53 + p.v * 0.018 + 0.05 * Math.sin(7 * t),
        0.09,
      )
      set(a.tone.frequency, 1170 + grind * 4700)
      set(a.pan.pan, pan)
    }
    // Each rival keeps its own combustion phase, even across position changes.
    // Distance and radial velocity determine level, panning and Doppler shift.
    let battle = 0
    const playing = new Set()
    let skid = 0,
      curb = 0
    for (const [j, a] of r.cars.entries()) {
      if (a === p || a.finish || a.retired) continue
      const id = a.id ?? j,
        d = gap(a, p),
        side = a.x - p.x
      const dist = Math.hypot(d, side)
      if (dist > 86) continue
      if (!a.pit && !p.pit && p.v > 9 && a.v > 9)
        battle = Math.max(battle, clamp((29 - dist) / 24, 0, 1))
      if (r.players?.includes(a)) continue
      playing.add(id)
      if (!this.speakers.has(id)) {
        const tone = this.ctx.createBiquadFilter()
        tone.type = 'peaking'
        tone.connect(this.rivalFeed)
        this.speakers.set(id, { ...this.bank(0, (id * 0.671) % 6, tone), tone })
      }
      const o = this.speakers.get(id)
      const profile = voiceFor(a.team)
      if (o.profile !== profile) {
        this.colour(o.tone, profile, t)
        o.profile = profile
      }
      const radial =
        ((a.v - p.v) * d + (a.dx - p.dx || 0) * side) / Math.max(dist, 1.5)
      const doppler = clamp(343 / (343 + radial), 0.74, 1.36)
      const rpm = clamp((a.rpm || 0) / 12400, 0.26, 1.026)
      if (o.gear > a.gear && o.gear === a.gear + 1) o.blip = t + 0.09
      o.gear = a.gear
      const revRate =
        (rpm + (o.blip > t ? 0.065 : 0)) * doppler * (12400 / referenceRPM)
      const pan = clamp(side / Math.max(2.48, dist * 0.52), -0.91, 0.91)
      const near = 1 / (1 + (dist / 7.3) ** 1.52)
      const sliding =
        near *
        Math.max(a.lock, a.spin ? 1 : 0, 0.18 * a.slipLoad) *
        clamp(a.v / 17, 0, 1)
      if (sliding > skid) {
        skid = sliding
        set(this.otherSkid.st.pan, pan)
        set(this.otherSkid.f.frequency, (1020 + 4 * a.v) * doppler)
      }
      const riding = near * a.kerb * clamp(a.v / 33, 0, 1)
      if (riding > curb) {
        curb = riding
        set(this.otherKerb.st.pan, pan)
        set(this.otherKerb.f.frequency, (127 + 3 * a.v) * doppler)
      }
      const energy =
        (0.48 + 0.52 * a.throttle) * 0.206 * near * (a.shift > 0.03 ? 0.62 : 1)
      rate(o.src, revRate, 0.041)
      set(
        o.f.frequency,
        950 + rpm * 3020 * profile.pipe + 2100 / (1 + dist * 0.22),
      )
      set(o.g.gain, energy, 0.088)
      set(o.pan.pan, pan, 0.077)
    }
    set(this.otherSkid.g.gain, skid * 0.095, 0.038)
    set(this.otherKerb.g.gain, curb * 0.16, 0.027)
    for (let [id, o] of this.speakers)
      if (!playing.has(id)) set(o.g.gain, 0, 0.096)
    this.reactions(
      p,
      t,
      dt,
      reset,
      battle,
      rain,
      water,
      roadV,
      shoulder,
      trackside,
      set,
    )
  }
}
