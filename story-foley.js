// Short, dry contacts in the garage. Build each variation once, so seeking
// never changes a performance or leaves a filter ringing in the old scene.
const sounds = new WeakMap()
const rate = 24000
const levels = new Map([
  ['step', 0.116],
  ['brush', 0.051],
  ['radio', 0.084],
  ['lift', 0.083],
  ['place', 0.133],
  ['tap', 0.074],
])

function render(ctx, kind, variant) {
  let seed = 83569 ^ ((variant + 1) * 7919) ^ (kind.charCodeAt(0) * 997)
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const buffer = ctx.createBuffer(1, rate * 0.56, rate)
  const samples = buffer.getChannelData(0)
  const size = 0.93 + random() * 0.14

  // A short noise burst through a damped resonator. Hard contacts have a
  // steep leading edge. A dragged sole has a slower, uneven pressure curve.
  function band(t, freq, q, level, decay, rise = 0.001, roughness = 0) {
    const w = (2 * Math.PI * freq * size) / rate
    const alpha = Math.sin(w) / (2 * q)
    const coeff = alpha / (1 + alpha)
    const a = (2 * Math.cos(w)) / (1 + alpha),
      b = (alpha - 1) / (1 + alpha)
    const attack = Math.exp(-1 / (rise * rate))
    const release = Math.exp(-1 / (decay * rate))
    const first = Math.round(t * rate)
    const last = Math.min(
      samples.length,
      first + Math.ceil((rise * 3 + decay * 6) * rate),
    )
    let x1 = 0,
      x2 = 0,
      y1 = 0,
      y2 = 0,
      tail = 1,
      edge = 1,
      grain = 1,
      target = 1
    const amp = level / Math.sqrt(coeff)
    for (let i = first; i < last; i++) {
      if (roughness && i % 137 === 0)
        target = 1 + roughness * (2 * random() - 1)
      grain += (target - grain) * 0.02
      const x = random() - 0.5
      const y = coeff * (x - x2) + a * y1 + b * y2
      samples[i] += amp * tail * (1 - edge) * grain * y
      x2 = x1
      x1 = x
      y2 = y1
      y1 = y
      edge *= attack
      tail *= release
    }
  }
  // A small hard surface that flexes briefly under the initial knock.
  function knock(t, freq, level, decay) {
    const start = Math.round(rate * t),
      count = Math.ceil(rate * decay * 6)
    const release = Math.exp(-1 / (rate * decay))
    const w = (2 * Math.PI * freq * size) / rate
    let tail = 1,
      phase = 0
    for (let i = 0; i < count; i++) {
      samples[start + i] += Math.sin(phase) * tail * level
      phase += w * (0.87 + 0.32 * tail)
      tail *= release
    }
  }

  if (kind === 'step') {
    // Heel strike, transfer to the ball of the foot, short rubber scuff.
    const toe = 0.053 + random() * 0.037
    knock(0, 86, 0.53, 0.031)
    band(0, 258, 1.32, 1, 0.029)
    band(0.002, 1830, 0.82, 0.55, 0.009)
    knock(toe, 133, 0.27, 0.022)
    band(toe, 490, 1.12, 0.62, 0.019)
    band(toe + 0.009, 2250, 1.03, 0.14 + random() * 0.26, 0.049, 0.013, 0.82)
  } else if (kind === 'brush') {
    band(0, 765, 1.35, 1, 0.05, 0.033, 0.62)
    band(0.018, 3870, 0.87, 0.7, 0.059, 0.028, 0.74)
    band(0.067 + random() * 0.047, 1940, 0.63, 0.43, 0.039, 0.019, 0.7)
  } else if (kind === 'radio') {
    // A sprung microphone switch clicks at both ends of its travel.
    for (const [t, level] of [
      [0, 1],
      [0.064 + random() * 0.029, 0.76],
    ]) {
      knock(t, 1120, 0.36 * level, 0.004)
      band(t, 2920, 1.5, level, 0.004, 0.0003)
      band(t, 640, 1.6, 0.71 * level, 0.009)
    }
    band(0, 2450, 1.17, 0.14, 0.059, 0.012, 0.6)
  } else if (kind === 'lift') {
    // Leather flexes, then the loose fastening clears the bench.
    band(0, 410, 1.4, 1, 0.055, 0.008, 0.48)
    band(0.009, 1480, 1.13, 0.64, 0.069, 0.024, 0.96)
    band(0.086, 635, 1.83, 0.79, 0.056, 0.018, 0.94)
    const strap = 0.15 + random() * 0.044
    band(strap, 3230, 1.12, 0.41, 0.016, 0.002)
    band(strap + 0.011, 1090, 0.68, 0.64, 0.041, 0.014, 0.88)
  } else if (kind === 'place') {
    knock(0, 144, 0.89, 0.038)
    band(0, 352, 0.85, 1.13, 0.029)
    band(0.003, 1890, 0.78, 0.39, 0.013)
    band(0.021, 552, 1.12, 0.58, 0.051, 0.012, 0.79)
    band(0.103, 2570, 1.37, 0.2, 0.019)
  } else {
    knock(0, 687, 0.52, 0.008)
    band(0, 1360, 2.64, 1, 0.008, 0.0005)
    band(0.002, 3780, 0.72, 0.64, 0.006)
    band(0.015, 476, 0.96, 0.43, 0.018)
  }

  // Quiet early reflections from the workbench and concrete. Walk backwards
  // so the delayed copies contain only the original sound.
  let peak = 0
  for (let i = samples.length - 1; i >= 0; i--) {
    if (i >= 241) samples[i] += 0.16 * samples[i - 241]
    if (i >= 557) samples[i] -= 0.096 * samples[i - 557]
    if (i >= 939) samples[i] += 0.064 * samples[i - 939]
    peak = Math.max(peak, Math.abs(samples[i]))
  }
  const scale = levels.get(kind) / peak
  for (let i = 0; i < samples.length; i++)
    samples[i] *= scale * Math.min(1, (samples.length - 1 - i) / 240)
  return buffer
}

export function foley(ctx, bus, origin, at, events = []) {
  let cache = sounds.get(ctx)
  if (!cache) sounds.set(ctx, (cache = new Map()))
  const sources = []
  for (const [index, { t, kind, pan = 0, gain = 1 }] of events.entries()) {
    if (!(t >= at) || !levels.has(kind) || !(gain > 0)) continue
    const key = kind + (index % 3)
    if (!cache.has(key)) cache.set(key, render(ctx, kind, index % 3))
    const src = ctx.createBufferSource()
    const level = ctx.createGain(),
      side = ctx.createStereoPanner()
    src.buffer = cache.get(key)
    src.playbackRate.value = 1 + 0.044 * Math.sin(13.1 * t + index * 4.7)
    level.gain.value = Math.min(2, gain)
    side.pan.value = Math.max(-1, Math.min(1, pan))
    src.connect(level).connect(side).connect(bus)
    src.start(origin + (t - at))
    sources.push(src)
  }
  return sources
}
