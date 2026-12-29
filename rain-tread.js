// One unwrapped patch spans four blocks. The OpenWeld mould rolls toward
// decreasing V. The front and rear tread each repeat 14 times around the rim.
import * as T from 'three'

const treads = []
export function rainTread(intermediate = false) {
  const index = +intermediate
  if (treads[index]) return treads[index]
  const W = 512,
    H = 256
  const profile = new Float32Array(W * H)
  const field = new Uint8ClampedArray(W * H * 4)
  const period = (2 * Math.PI * 363) / 14
  const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))
  // Dimensions in millimetres on the front casing. A wider rear stretches
  // the blocks transversely, preserving the centre rib and four gutters.
  const pitch = period / 4
  for (let x = 0; x < W; x++) {
    const lateral = ((x + 0.5) / W - 0.5) * 292,
      a = Math.abs(lateral)
    // Intermediates keep a larger contact patch, two continuous rain
    // channels and staggered narrow cuts. Full wets open four gutters.
    const inner =
      Math.abs(a - (intermediate ? 53 : 30)) - (intermediate ? 2.8 : 4.6)
    const outer = intermediate ? 100 : Math.abs(a - 91) - 5.23
    const bevel = 1 - smooth((a - 137) / 8)
    const offset = lateral < 0 ? pitch * 0.48 : 0
    const tail = a - 91
    const bend =
      a < 91
        ? 0.91 * a - 0.00298 * a * a
        : 58.13 + tail * (0.53 - tail * 0.00338)
    const steep = a < 91 ? 0.91 - 0.00596 * a : 0.53 - 0.00676 * tail
    const dir = 1 / Math.sqrt(1 + steep * steep)
    // Stagger the shoulders, leaving a solid land around the centre.
    const mouth = smooth((a - 3) / 12)
    const fork = intermediate
      ? 0
      : smooth((a - 46) / 26) * (1 - smooth((a - 118) / 21))
    const cross = (intermediate ? 1.4 : 2.35) + 1.4 * smooth((a - 64) / 57)
    let average = 0
    for (let y = 0; y < H; y++) {
      const d = ((y + 0.5) / H) * period - offset - bend + period
      const j = Math.floor(d / pitch + 0.5)
      const dz = d - j * pitch - (j & 1 ? 1.03 : -1.03)
      const cut = Math.abs(dz) * dir - cross
      const slot =
        Math.abs(d - pitch * (Math.floor(d / pitch) + 0.5)) * dir - 1.44
      const depth =
        bevel *
        Math.max(
          smooth((1.04 - Math.min(inner, outer)) / 2.07),
          smooth((1.06 - cut) / 2.13) * mouth,
          smooth((0.76 - slot) / 1.5) * fork * 0.78,
        )
      profile[y * W + x] = depth
      average += depth
    }
    for (let y = 0; y < H; y++) field[4 * (y * W + x) + 3] = (255 * average) / H
  }
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x
      const sx = x > 0 && x < W - 1 ? profile[i + 1] - profile[i - 1] : 0
      const sy = profile[(i + W) & (W * H - 1)] - profile[(i - W) & (W * H - 1)]
      field[4 * i] = profile[i] * 255
      field[4 * i + 1] = 128 + sx * 168
      field[4 * i + 2] = 128 + sy * 157
    }
  const grooves = new T.DataTexture(new Uint8Array(field.buffer), W, H)
  grooves.name = intermediate ? 'Intermediate tread' : 'Directional wet tread'
  grooves.wrapT = T.RepeatWrapping
  grooves.magFilter = T.LinearFilter
  grooves.minFilter = T.LinearMipmapLinearFilter
  grooves.generateMipmaps = true
  grooves.anisotropy = 4
  grooves.needsUpdate = true
  treads[index] = grooves
  return grooves
}
