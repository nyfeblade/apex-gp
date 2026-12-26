// Retargeted CMU Graphics Lab motion signals for the Apex GP character rigs.
// The data used in this project was obtained from mocap.cs.cmu.edu.
// The database was created with funding from NSF EIA-0196217.
// 07_01 and 08_01 walking, 18_08 and 19_08 conversation. BVH by Bruce Hahne.
// CMU permits inclusion in commercial products, not direct resale of data.
import { Vector3, MathUtils } from 'three'
import { inflateSync } from 'fflate'
const records = /*CAPTURE*/ null
const { clamp, lerp, smoothstep } = MathUtils
function sample(clip, at) {
  if (!clip.samples) {
    const raw = inflateSync(
      Uint8Array.from(atob(clip.data), (c) => c.charCodeAt(0)),
    )
    const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength)
    clip.samples = Float32Array.from(
      { length: raw.length / 2 },
      (_, i) => view.getInt16(i * 2, true) / 16000,
    )
    clip.count = clip.samples.length / clip.channels
  }
  const a = Math.floor(at) % clip.count
  const b = (a + 1) % clip.count
  const values = []
  for (let j = 0; j < clip.channels; j++)
    values.push(
      lerp(
        clip.samples[a * clip.channels + j],
        clip.samples[b * clip.channels + j],
        at % 1,
      ),
    )
  return values
}
export function captureStride(driver, q, first) {
  const clip = driver ? records.nico : records.mara
  const [drift, heave, hip, lean, yaw, sway, swing, right, left] = sample(
    clip.pelvis,
    (q + 0.075 + (first < 0 ? 1 : 0)) * 24,
  )
  return { drift, heave, hip, lean, yaw, sway, swing, right, left }
}
export function captureStep(driver, side, u) {
  const clip = driver ? records.nico : records.mara
  const [reach, lift, roll, arc] = sample(
    side > 0 ? clip.Left : clip.Right,
    48 * clamp((u + 0.365) / 1.505, 0, 1),
  )
  return { reach, lift, roll, arc }
}
function loop(clip, t) {
  // At 24 Hz the overlap erases jumps between successive runs of the clip.
  if (!clip.samples) sample(clip, 0)
  const overlap = 19,
    period = clip.count - 1 - overlap
  const frame = (t * 24) % period
  const a = sample(clip, frame)
  if (frame >= overlap) return a
  const b = sample(clip, period + frame)
  const blend = smoothstep(frame, 0, overlap)
  return a.map((v, j) => lerp(b[j], v, blend))
}
export function performancePose(t, driver, speaking, chapter = 0, index = 0) {
  // Keep both performances rolling through a dialogue cut. The line index
  // never resets the clip, so an interruption cannot teleport a wrist.
  const time =
    Math.max(0, t) * (driver ? 0.947 : 0.88) +
    chapter * 2.174 +
    (driver ? 2.92 : 0)
  const listen = loop(records.listen, time)
  const explain = loop(records.explain, time)
  const reply = loop(records.reply, time * 0.918)
  const voice = clamp(+speaking, 0, 1)
  const mix = 0.15 + 0.42 * smoothstep(Math.sin(time * 0.639), -0.54, 0.8)
  const pose = listen.map((a, i) =>
    lerp(a, lerp(explain[i], reply[i], mix), voice),
  )
  const [x, y, z] = pose
  function wrist(side, j) {
    const width = driver ? 0.197 : 0.173
    const depth = clamp(0.071 + pose[j + 2] * 0.86, 0.015, 0.44)
    const minWidth = lerp(width + 0.033, 0.048, smoothstep(depth, 0.105, 0.244))
    const spread = clamp(width + 0.62 * side * pose[j], minWidth, 0.438)
    const target = new Vector3(
      side * spread,
      clamp(0.398 + pose[j + 1], -0.114, 0.545),
      depth,
    )
    const shoulder = new Vector3(side * width, 0.398, 0)
    return target.sub(shoulder).clampLength(0.081, 0.526).add(shoulder)
  }
  return {
    x: clamp(x * 0.68, -0.084, 0.084),
    y: clamp(y * 0.46, -0.129, 0.129),
    z: clamp(z * 0.55, -0.099, 0.099),
    right: wrist(-1, 3),
    left: wrist(1, 6),
  }
}
