// Standalone games carry base64 bytes. Web games supply same-origin,
// content-addressed files relative to the page, including subpath deploys.
export const hostedClip = (source) => source.startsWith('./')
export const audioSource = (source) =>
  hostedClip(source) ? source : 'data:audio/mpeg;base64,' + source

function unpack(source) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(source).buffer
  const raw = atob(source),
    bytes = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return bytes.buffer
}

// Both split-screen players can request a clip in the same frame. Share
// the in-flight decode at a given sample rate, then let each subsystem own
// its buffers. In particular, don't retain an entire race album here.
const pending = new Map()
async function download(source) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 30000)
  try {
    const response = await fetch(source, {
      mode: 'same-origin',
      signal: controller.signal,
    })
    if (!response.ok) throw Error('Audio response ' + response.status)
    return await response.arrayBuffer()
  } finally {
    clearTimeout(timer)
  }
}
export async function decodeClip(ctx, source) {
  if (!hostedClip(source)) return ctx.decodeAudioData(unpack(source))
  const key = ctx.sampleRate + ' ' + source
  if (!pending.has(key))
    pending.set(
      key,
      download(source)
        .then((bytes) => ctx.decodeAudioData(bytes))
        .finally(() => pending.delete(key)),
    )
  return pending.get(key)
}

// Some static hosts ignore HTTP Range. Chromium then reports a buffered
// track with a zero-length seekable range and silently starts every cut at
// zero. Only fall back for that case, keeping native streaming otherwise.
export function seekClip(player, source, position) {
  if (hostedClip(source) && position > 0 && !player.src.startsWith('blob:')) {
    let tried = false
    const retry = async () => {
      if (tried) return
      tried = true
      const ranges = player.seekable
      if (
        !ranges ||
        (ranges.length && ranges.end(ranges.length - 1) >= position) ||
        player.currentTime >= position - 0.07
      )
        return
      try {
        const bytes = await download(source)
        if (player.oncanplay !== retry || player.paused) return
        const file = URL.createObjectURL(
          new Blob([bytes], { type: 'audio/mpeg' }),
        )
        player.oncanplay = null
        player.addEventListener('loadeddata', () => URL.revokeObjectURL(file), {
          once: true,
        })
        const at = position + player.currentTime
        player.src = file
        player.currentTime = at
        await player.play()
      } catch {
        // The camera clock is independent and can finish a muted cut.
      }
    }
    player.oncanplay = retry
  }
  player.currentTime = position
}
