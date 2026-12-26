// Spoken English poses. Each target is [jaw, lip seal, rounding,
// horizontal stretch, lower lip against upper teeth, lower lip drop].
const neutral = [0, 0, 0, 0, 0, 0]
const closed = [0, 1, 0, 0, 0, 0]
const bite = [0.08, 0, 0, 0.22, 0.98, 0.04]
const edge = [0.13, 0, 0.03, 0.47, 0, 0.16]
const tongue = [0.25, 0, 0.05, 0.26, 0, 0.32]
const back = [0.29, 0, 0.05, 0.17, 0, 0.29]
const hiss = [0.17, 0, 0.45, 0.1, 0, 0.21]
const target = {
  SIL: neutral,
  P: closed,
  B: closed,
  M: closed,
  F: bite,
  V: bite,
  S: edge,
  Z: edge,
  T: edge,
  D: edge,
  N: edge,
  K: back,
  G: back,
  NG: back,
  HH: back,
  DH: tongue,
  TH: tongue,
  L: tongue,
  SH: hiss,
  ZH: hiss,
  CH: hiss,
  JH: hiss,
  R: [0.21, 0, 0.46, 0.02, 0, 0.23],
  ER: [0.34, 0, 0.38, 0.04, 0, 0.33],
  W: [0.15, 0, 0.97, 0, 0, 0.1],
  UW: [0.24, 0, 0.89, 0, 0, 0.17],
  UH: [0.34, 0, 0.61, 0.04, 0, 0.26],
  AO: [0.66, 0, 0.55, 0, 0, 0.65],
  Y: [0.16, 0, 0.02, 0.58, 0, 0.17],
  IY: [0.29, 0, 0, 0.93, 0, 0.34],
  IH: [0.36, 0, 0.03, 0.58, 0, 0.39],
  EH: [0.54, 0, 0, 0.64, 0, 0.58],
  AE: [0.69, 0, 0.03, 0.64, 0, 0.77],
  AH: [0.57, 0, 0.09, 0.18, 0, 0.59],
  AA: [0.88, 0, 0.09, 0.23, 0, 0.95],
  OH: [0.53, 0, 0.74, 0.01, 0, 0.42],
}
const glides = {
  AY: ['AA', 'IH'],
  AW: ['AA', 'UH'],
  OY: ['AO', 'IH'],
  EY: ['EH', 'IY'],
  OW: ['OH', 'UW'],
}
const tracks = new Map()
for (const [offset, encoded] of Object.entries(timings)) {
  const cues = []
  for (const token of encoded.split(' ')) {
    const [, phone, stamp] = token.match(/^([A-Z]+)(\d+)$/)
    const start = Number(stamp) / 1000
    const glide = glides[phone]
    if (glide) cues.push([start, target[glide[0]], target[glide[1]]])
    else cues.push([start, target[phone]])
  }
  tracks.set(Number(offset), cues)
}

const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))
const rest = { open: 0, seal: 0, round: 0, wide: 0, teeth: 0, lower: 0 }

export function viseme(line, local) {
  const track = line && tracks.get(line.start)
  if (!track || !(local >= 0 && local < line.duration)) return rest
  // The visible gesture leads the sound. Crossfade on both sides of the
  // acoustic boundary. Short closures still reach full pressure at centre.
  const t = local + 0.028
  let open = 0,
    seal = 0,
    round = 0,
    wide = 0,
    teeth = 0,
    lower = 0
  for (let i = 0; i < track.length; i++) {
    const [start, a, b] = track[i]
    if (start > t + 0.045) break
    const end = track[i + 1]?.[0] ?? line.duration
    if (end < t - 0.045) continue
    const span = end - start
    const before = Math.min(
      0.044,
      0.47 * span,
      i ? 0.47 * (start - track[i - 1][0]) : 0.044,
    )
    const after = Math.min(
      0.044,
      0.47 * span,
      0.47 * ((track[i + 2]?.[0] ?? end + 0.1) - end),
    )
    const weight =
      ease(0.5 + (t - start) / (2 * before)) *
      ease(0.5 + (end - t) / (2 * after))
    const shift = b ? ease(((t - start) / span - 0.2) / 0.62) * weight : 0
    const one = weight - shift
    open += one * a[0]
    seal += one * a[1]
    round += one * a[2]
    wide += one * a[3]
    teeth += one * a[4]
    lower += one * a[5]
    if (b) {
      open += shift * b[0]
      round += shift * b[2]
      wide += shift * b[3]
      lower += shift * b[5]
    }
  }
  seal = ease(seal * 1.33)
  const active = ease(local / 0.038) * ease((line.duration - local) / 0.065)
  const aperture = active * (1 - seal)
  return {
    open: open * aperture,
    seal: seal * active,
    round: round * active,
    wide: wide * active,
    teeth: teeth * active,
    lower: lower * aperture,
  }
}
