import { combustion, steady, shiftImpulses } from './power.js'
// Real-time, throttle-driven engine, air, transmission and tyre noise.
import { stages, gap } from './race.js'
import { clamp, length, mod } from './base.js'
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
  mix() {
    if (!this.ctx) return
    this.trim.gain.setTargetAtTime(
      this.options.effects / 100,
      this.ctx.currentTime,
      0.022,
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
    this.mixOut.connect(c.destination)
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
    this.driveline.connect(this.motorBed)
    this.carve = c.createBiquadFilter()
    this.carve.type = 'peaking'
    this.carve.frequency.value = 1440
    this.carve.Q.value = 0.72
    this.carve.gain.value = 0
    this.motorBed.connect(this.carve).connect(this.master)
    this.space = 0
    this.fx = {}
    this.impacts = {}
    this.lastBurst = -10
    this.last = -10
    this.prevLift = 0
    this.lastPop = -1
    this.surge = 0
    this.breath = 0
    this.exhaust = combustion(c)
    this.speakers = new Map()
    this.pipes = this.bank(-0.075, 0, this.driveline)
    this.intake = this.bank(0.15, 0, this.driveline)
    this.intake.f.type = 'bandpass'
    this.intake.f.Q.value = 1.28
    this.pipes.f.Q.value = 0.68
    // Short asymmetric wall reflections preserve a separate dry signal.
    this.echo = c.createGain()
    this.echo.gain.value = 0.04
    this.pipes.g.connect(this.echo)
    for (const side of [-1, 1]) {
      const delay = c.createDelay(0.16),
        pan = c.createStereoPanner(),
        tone = c.createBiquadFilter()
      delay.delayTime.value = side < 0 ? 0.041 : 0.069
      tone.frequency.value = 3200
      pan.pan.value = 0.73 * side
      this.echo.connect(delay).connect(tone).connect(pan).connect(this.motorBed)
    }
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
    this.otherSkid = voice('noise', 1200, 'bandpass', 7)
    this.otherKerb = voice('noise', 255, 'bandpass', 2.6)
    this.hiss = voice('noise', 1910, 'bandpass', 0.5)
    this.tyre = voice('noise', 1060, 'bandpass', 11)
    this.buffet = voice('noise', 640, 'lowpass', 0.9, -0.62)
    this.rush = voice('noise', 1050, 'lowpass', 0.97, 0.62)
    this.bleed = voice('noise', 2450, 'bandpass', 2.13, 0.34)
    this.road = voice('noise', 202, 'bandpass', 1.12, -0.07)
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
    this.previousGear = undefined
    this.blipUntil = this.surge = this.prevLift = 0
    if (this.ctx)
      this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.022)
  }
  pass(pan) {
    const c = this.ctx
    if (!this.sample || c.currentTime - this.last < 2.2) return
    let o = c.createBufferSource(),
      gain = c.createGain(),
      sp = c.createStereoPanner()
    this.last = c.currentTime
    o.buffer = this.sample
    gain.gain.value = 0.24
    sp.pan.value = pan
    o.connect(gain).connect(sp).connect(this.master)
    o.start(0, 1.21)
  }
  impact(e, p) {
    if (!this.ctx) return
    const ctx = this.ctx,
      t = ctx.currentTime
    const amount = clamp(e.force / 17, 0.06, 1)
    const load = clamp(Math.sqrt(e.kJ / 134), 0, 1)
    const level =
      (0.075 + 0.57 * amount + 0.41 * load) *
      (e.player ? 1 : 0.72 / (1 + Math.abs(gap(e, p)) * 0.14))
    if (level < 0.038) return
    const bus = ctx.createStereoPanner()
    const side = e.player ? e.playerSide : clamp((e.x - p.x) * 0.19, -1, 1)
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
    play('fracture', 0.001, 1.42 - 0.61 * load, pitch, 0, 0.32 + amount * 2.72)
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
    if (e.parts.length)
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
    knock(t, 111 + 51 * (1 - amount), 32, 0.14 + 0.28 * amount, 0.48)
    knock(t + 0.012, 441, 118, 0.18, 0.124)
    for (let i = 0; i < 2 + amount * 7; i++) {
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
      src.connect(f).connect(g).connect(bus)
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
  paddle(t, down, p, rejected = false) {
    if (!p.manual || t - this.lastPaddle < 0.046) return
    this.lastPaddle = t
    const side = down ? -0.37 : 0.37
    const force = this.options.camera === 1 ? 0.41 : 0.24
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
    const strength = down ? 0.13 + 0.2 * load : 0.15 + 0.22 * p.throttle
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
      down ? 1 + load * 0.12 : 0.76 - 0.18 * p.throttle,
      t,
      0.004,
    )
    gain.setTargetAtTime(1, t + (down ? 0.049 : 0.029), 0.011)
    const jump = down ? p.v / stages[p.gear] - p.v / stages[p.gear + 1] : 0
    this.blipScale = clamp(jump * 4.6, 0, 1)
    this.blipUntil = down ? t + 0.102 : 0
  }
  update(r, on, trackside = null) {
    if (!this.ctx) return
    if (!on) {
      this.mute()
      return
    }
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
      !start && p.rpm
        ? p.rpm / 12400
        : Math.max(wheelSpeed, p.gear === 1 ? launch : 0),
      0.245,
      1.039,
    )
    const airSpeed = clamp(p.v / 86, 0, 1.2)
    const dropping = this.prevLift - lift
    this.surge = clamp(
      this.surge * Math.exp(-Math.min(0.1, t - (this.prevTime || t)) * 11) +
        Math.max(0, dropping) * fraction,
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
      this.pop(t, 0.34 * this.surge)
      this.lastPop = t
    }
    this.prevLift = lift
    const flutter =
      1 +
      (1 - fraction) * 0.021 * Math.sin(47 * t) +
      0.0032 * Math.sin(18.7 * t + 0.44 * Math.sin(7.31 * t)) +
      0.0027 * (Math.random() - 0.5)
    const limiter = p.limiter ? 0.63 + 0.36 * Math.sin(84 * t) : 1
    let f = (181 * fraction + blip * 7.5 + 3 * (p.slipRatio || 0)) * flutter
    if (trackside) f *= trackside.doppler
    const running = p.retired
      ? 0
      : (1 -
          (this.duck || 0) * Math.exp(-Math.max(0, t - this.lastBurst) * 5.5)) *
        (1 - (1 - (p.power ?? 1)) * (0.55 + 0.36 * Math.sin(78 * t))) *
        (trackside ? 0.52 + 0.48 * trackside.level : 1)
    const load =
      running *
      (0.62 + 0.38 * throttle) *
      (p.shift > 0.021 && blip === 0 ? 0.92 : 1) *
      limiter
    const set = (param, v, soft = 0.034) => param.setTargetAtTime(v, t, soft)
    const bite = clamp(1 - 0.9 * fraction, 0.16, 1)
    set(this.pipes.src.playbackRate, f / 180, 0.023)
    set(this.intake.src.playbackRate, f / 180, 0.023)
    set(this.pipes.f.frequency, 660 + f * 5 + throttle * (980 + f * 10), 0.033)
    set(this.intake.f.frequency, 110 + f * 1.12 + 72 * throttle, 0.073)
    set(
      this.pipes.g.gain,
      (0.174 + 0.14 * bite) * load + 0.038 * running,
      0.026,
    )
    set(this.intake.g.gain, (0.265 + 0.21 * bite) * load + 0.038 * running)
    set(
      this.echo.gain,
      0.076 +
        (0.057 * Math.abs(p.x)) / 7 +
        0.09 * Math.exp(-Math.abs(mod(p.s + 300, length) - 300) / 160),
      0.13,
    )
    set(
      this.pipes.pan.pan,
      0.04 * Math.sin(t * 1.47) - 0.045 * clamp(p.lateral / 22 || 0, -1, 1),
    )
    set(this.bleed.g.gain, this.surge * 0.42)
    set(this.bleed.f.frequency, 1350 + this.surge * 2950)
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
    if (this.fx.crowd) {
      const s = mod(p.s, length),
        stands = Math.min(
          s,
          length - s,
          Math.abs(s - 372),
          Math.abs(s - 1513),
          Math.abs(s - 2206),
        )
      set(this.fx.crowd.g.gain, 0.065 + 0.45 * Math.exp(-stands / 104))
    }
    const motor = this.fx.motor,
      growl = this.fx.underload,
      kerb = this.fx.rumble
    if (motor) {
      set(motor.g.gain, (0.21 + 0.153 * (1 - fraction)) * load)
      set(motor.source.playbackRate, (f * 3) / 399.5)
      set(motor.tone.frequency, 1100 + throttle * 4220)
    }
    if (growl) {
      set(growl.g.gain, (0.285 + fraction * 0.34) * load, 0.041)
      set(growl.source.playbackRate, (f * 3) / 402.5, 0.031)
      set(growl.tone.frequency, 1800 + fraction * 1450 + throttle * 7890)
    }
    // Independently paced coarse exhaust and crackling overrun. The load
    // crossfade is continuous even during braking and successive gear cuts.
    if (this.fx.bark) {
      const a = this.fx.bark
      set(
        a.g.gain,
        ((0.33 + 0.19 * bite) * running + 0.63 * load) *
          (0.96 + 0.055 * Math.sin(t * 19.3)),
        0.045,
      )
      set(a.source.playbackRate, 0.45 + f * 0.00587, 0.061)
      set(a.tone.frequency, 385 + throttle * 1890 + f * 3.1)
      set(a.pan.pan, 0.08 + 0.041 * Math.sin(4.9 * t))
    }
    if (this.fx.overrun) {
      const a = this.fx.overrun
      const liftOff = (1 - throttle) * clamp(p.v / 27, 0, 1)
      set(
        a.g.gain,
        running *
          (0.32 * this.surge +
            0.155 * liftOff +
            0.15 * blip +
            0.048 * load +
            0.18 * (p.shift > 0.044 ? 1 : 0)),
        0.019,
      )
      set(a.source.playbackRate, 0.52 + 0.0065 * f + blip * 0.21)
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
        (rough * 1.25 + (wheel > 8.45 ? 0.89 : 0)) *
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
        if (Math.abs(closing) > 14 && d / closing > 0.56 && d / closing < 0.65)
          this.pass(clamp((a.x - p.x) / 5, -1, 1))
      }
    sound(this.bass, 0.39 * load, null, 90 + f * 0.97)
    sound(this.fire, 0.137 * load, null, 670 + throttle * 471 + rev * 547)
    // Gear mesh winds down with the shaft. Unloading the dogs briefly
    // takes its edge off. A stationary gearbox cannot sustain this tone.
    const mesh = clamp(p.v / 28, 0, 1) * (p.shift > 0.028 ? 0.34 : 1)
    sound(this.whine, mesh * 0.014 * load, p.v * 13.15 + f * 2.18)
    sound(
      this.turbo,
      running * (0.004 + 0.011 * throttle) * fraction * fraction,
      990 + f * 8.2,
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
      roadV *
        ((this.options.weather === 2 ? 0.315 : 0.178) +
          0.093 * (p.slipLoad || 0)),
      null,
      (this.options.weather === 2 ? 340 : 120) + p.v * 2.23,
    )
    sound(
      this.hiss,
      (p.firing ? 0.036 : 0) + 0.069 * blip + 0.044 * rev * (1 - throttle),
    )
    // Follow the wheel on the serrations, including both entry and exit.
    set(this.kerbs.st.pan, shoulder * 0.57, 0.021)
    sound(this.kerbs, (0.024 + rough * 0.13) * roadV, null, 129 + roadV * 82)
    sound(
      this.tyre,
      Math.max(
        (p.pressure || 0) * 0.052,
        (p.slipLoad || 0) * 0.091,
        p.drift * 0.21,
        (p.lock || 0) * 0.22,
        p.spin ? 0.27 : 0,
        (p.slipRatio || 0) * 0.145,
      ) * Math.min(1, p.v / 13),
      null,
      810 + Math.abs(p.turn) * 211 + 120 * roadV,
    )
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
    const playing = new Set()
    let skid = 0,
      curb = 0
    for (const [j, a] of r.cars.entries()) {
      if (a === p || r.players?.includes(a) || a.finish || a.retired) continue
      const id = a.id ?? j,
        d = gap(a, p),
        side = a.x - p.x
      const dist = Math.hypot(d, side)
      if (dist > 86) continue
      playing.add(id)
      if (!this.speakers.has(id))
        this.speakers.set(id, this.bank(0, (id * 0.671) % 6))
      const o = this.speakers.get(id)
      const radial =
        ((a.v - p.v) * d + (a.dx - p.dx || 0) * side) / Math.max(dist, 1.5)
      const doppler = clamp(343 / (343 + radial), 0.74, 1.36)
      const rpm = clamp((a.rpm || 0) / 12400, 0.26, 1.026)
      if (o.gear > a.gear && o.gear === a.gear + 1) o.blip = t + 0.09
      o.gear = a.gear
      const revRate =
        (rpm + (o.blip > t ? 0.065 : 0)) * doppler * (0.961 + 0.018 * (id % 5))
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
        (0.48 + 0.52 * a.throttle) * 0.134 * near * (a.shift > 0.03 ? 0.62 : 1)
      set(o.src.playbackRate, revRate, 0.041)
      set(o.f.frequency, 950 + rpm * 3020 + 2100 / (1 + dist * 0.22))
      set(o.g.gain, energy, 0.088)
      set(o.pan.pan, pan, 0.077)
    }
    set(this.otherSkid.g.gain, skid * 0.095, 0.038)
    set(this.otherKerb.g.gain, curb * 0.16, 0.027)
    for (let [id, o] of this.speakers)
      if (!playing.has(id)) set(o.g.gain, 0, 0.096)
  }
}
