// One 720-degree cycle contains six ignition pulses. The exhaust, intake
// and wall reflections share a running clock. It never restarts on a shift.
// Generated at 10,800 rpm, then resampled in the audio thread by the browser.
export const referenceRPM = 10800

// Voicing is independent of gear ratios and combustion rate. Different
// collector resonances, intake balance and turbine speeds colour the same
// six-cylinder cycle for players and opponents, including replays.
const voices = [
  // Hz, Q, dB, exhaust, intake, turbine ratio, overrun
  [610, 1.27, 3.6, 1.09, 0.86, 0.94, 1.16],
  [1350, 1.18, 4.5, 0.95, 1.07, 1.18, 0.69],
  [290, 1.35, 5.1, 0.79, 1.36, 0.89, 0.92],
  [2180, 1.03, 5.0, 1.21, 0.68, 1.13, 1.24],
  [835, 1.51, 4.8, 1.14, 0.74, 1.05, 0.77],
  [422, 1.61, 4.2, 0.88, 1.22, 0.82, 1.28],
].map(([hz, q, db, pipe, intake, turbo, overrun]) => ({
  hz,
  q,
  db,
  pipe,
  intake,
  turbo,
  overrun,
}))
export const voiceFor = (team) => voices[team] ?? voices[0]

export function combustion(ctx) {
  const hz = 44100,
    period = (hz * 120) / referenceRPM,
    cycles = 727,
    N = period * cycles
  const buffer = ctx.createBuffer(2, N, hz)
  const banks = [buffer.getChannelData(0), buffer.getChannelData(1)]
  const firing = [1, 0.8, 0.95, 0.685, 1.13, 0.825]
  // Precompute the impulse envelope once for all 4,362 sparks.
  const response = new Float32Array(238),
    turbulence = new Float32Array(238)
  for (let j = 0; j < response.length; j++) {
    response[j] =
      Math.exp(-j / 13) -
      0.214 * Math.exp(-j / 64) +
      0.14 * Math.sin(j * 0.208) * Math.exp(-j / 59)
    turbulence[j] = 0.76 * Math.exp(-j / 26)
  }
  // The same ignition event reaches both ears with slightly different delays.
  for (let cycle = 0; cycle < cycles; cycle++) {
    for (let n = 0; n < 6; n++) {
      const bank = n & 1
      const amplitude = firing[n] * (0.79 + 0.4 * Math.random())
      const when =
        cycle * period +
        Math.floor(
          ((n + (bank ? 0.049 : -0.032)) * period) / 6 + Math.random() * 4,
        )
      for (let j = 0; j < response.length; j++) {
        const sound =
          amplitude * (response[j] + (Math.random() - 0.5) * turbulence[j])
        for (let k = 0; k < 2; k++) {
          let a = banks[k]
          let i = when + j + N + (k === bank ? 0 : 3)
          a[i % N] += sound * (k === bank ? 1 : 0.65)
          a[(i + 42 + k * 5) % N] -= sound * 0.29
          a[(i + 116 - k * 7) % N] += sound * 0.31
          a[(i + 268 + k * 31) % N] += sound * 0.21
        }
      }
    }
  }
  // Cylinder imbalance gives the collector quieter half- and first-order
  // pulses. Vary their strength over successive cycles, while keeping
  // their phase locked to ignition across the loop boundary.
  const pressure = Float32Array.from({ length: period }, (_, j) => {
    const phase = (2 * Math.PI * j) / period
    return 0.19 * Math.sin(phase) + 0.1 * Math.sin(phase * 2)
  })
  for (let i = 0; i < N; i += period) {
    const load = 0.65 + 0.7 * Math.random()
    for (const a of banks) {
      for (let j = 0; j < period; j++)
        a[i + j] = Math.tanh((a[i + j] + load * pressure[j]) * 1.37) * 0.62
    }
  }
  return buffer
}
// Match energy across the recorded layers, remove codec padding at the seam,
// and overlap a tail with a head before it reaches the real-time graph.
export function steady(ctx, source) {
  const hz = source.sampleRate,
    pad = Math.floor(hz * 0.047),
    fade = Math.floor(hz * 0.25)
  const n = source.length - pad * 2 - fade
  if (n < fade * 2) return source
  const output = ctx.createBuffer(source.numberOfChannels, n, hz)
  for (let k = 0; k < source.numberOfChannels; k++) {
    const a = source.getChannelData(k),
      b = output.getChannelData(k)
    const sum = new Float64Array(a.length + 1)
    for (let i = 0; i < a.length; i++) sum[i + 1] = sum[i] + a[i] * a[i]
    const block = Math.round(0.087 * hz)
    const frame = (i) => {
      const l = Math.max(pad, i - block),
        r = Math.min(source.length - pad, i + block)
      const rms = Math.sqrt((sum[r] - sum[l]) / Math.max(1, r - l))
      return a[i] * Math.min(2.45, 0.098 / Math.max(0.008, rms))
    }
    for (let i = 0; i < n; i++) {
      const index = pad + i
      const theta = (i * Math.PI) / (2 * fade)
      b[i] =
        i >= fade
          ? frame(index)
          : frame(index) * Math.sin(theta) + frame(index + n) * Math.cos(theta)
    }
  }
  return output
}

// Short, one-shot mechanical impulses. The paddle hits a stop and springs
// back. The selector has a dry detent, a hydraulic shush and a much lower
// casing resonance. Synthesize once per context, never in a driving frame.
export function shiftImpulses(ctx) {
  const hz = ctx.sampleRate
  let seed = 8543
  function strike(duration, tones, air) {
    const out = ctx.createBuffer(1, Math.ceil(duration * hz), hz)
    const samples = out.getChannelData(0)
    const random = () =>
      (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2147483648 - 1
    let low = 0,
      high = 0
    for (let i = 0; i < samples.length; ++i) {
      const t = i / hz
      const grain = random()
      low += 0.09 * (grain - low)
      high += 0.51 * (grain - high)
      let value = (high - low) * Math.exp(-t / air)
      for (const [f, amplitude, decay, drop] of tones) {
        // Integrate a falling instantaneous frequency as the case relaxes.
        const phase = f * t + drop * 0.014 * (1 - Math.exp(-t / 0.014))
        value +=
          amplitude * Math.sin(2 * Math.PI * phase) * Math.exp(-t / decay)
      }
      const edge = Math.min(1, t / 0.00048, (duration - t) / 0.006)
      samples[i] = Math.tanh(value) * edge
    }
    return out
  }
  return {
    // A damper hitting its bump stop excites the upright then the tub.
    bump: strike(
      0.172,
      [
        [68, 0.95, 0.044, 113],
        [119, 0.59, 0.026, 52],
        [373, 0.26, 0.012, 243],
      ],
      0.008,
    ),
    pickup: strike(
      0.039,
      [
        [420, 0.55, 0.006, 314],
        [978, 0.24, 0.004, 632],
      ],
      0.002,
    ),
    // Combustion resumes under load. The exhaust collector rings at a
    // different pitch from the paddle and the gearbox casing.
    bark: strike(
      0.129,
      [
        [107, 0.88, 0.026, 126],
        [262, 0.65, 0.014, 298],
        [720, 0.34, 0.01, 434],
      ],
      0.018,
    ),
    switch: strike(
      0.032,
      [
        [710, 0.72, 0.004, 90],
        [1730, 0.58, 0.0033, 250],
        [3390, 0.39, 0.0018, 320],
      ],
      0.0032,
    ),
    selector: strike(
      0.097,
      [
        [73, 0.92, 0.024, 89],
        [202, 0.51, 0.012, 31],
        [482, 0.31, 0.009, 60],
        [1043, 0.18, 0.005, 120],
      ],
      0.0105,
    ),
  }
}

// The cast kerb has one joint per 1.56 m. Store 28 joints at 43.68 m/s
// (one second of road) so an audio-rate loop carries both axle strikes
// even when the car crosses several joints in a single rendered frame.
export const kerbSpeed = 28 * 1.56
export function kerbStrikes(ctx) {
  const hz = ctx.sampleRate
  const out = ctx.createBuffer(1, hz, hz)
  const samples = out.getChannelData(0)
  let seed = 2813
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < 28; i++) {
    const height = 0.68 + 0.32 * random()
    for (const axle of [0, 3.525]) {
      const start = Math.round(((i * 1.56 + axle) * hz) / kerbSpeed)
      const pitch = (axle ? 97 : 137) * (0.94 + random() * 0.12)
      for (let j = 0; j < 0.052 * hz; j++) {
        const t = j / hz
        const weight = Math.min(1, t * 2500) * Math.exp(-t * 117) * height
        const ring = Math.sin(2 * Math.PI * t * pitch)
        const clack = Math.sin(2 * Math.PI * t * pitch * 4.17)
        samples[(start + j) % hz] +=
          weight * (0.68 * ring + 0.27 * clack + (random() - 0.5) * 0.3)
      }
    }
  }
  return out
}
