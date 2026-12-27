// All inference happens in a dedicated local worker. No camera or network access.
import { HandLandmarker } from '@mediapipe/tasks-vision'
import { inflateSync } from 'fflate'
const unpack = (data) =>
  inflateSync(
    typeof data === 'string'
      ? Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
      : data,
  )
let tracker
self.onmessage = async ({ data }) => {
  const frame = data.frame
  try {
    if (!frame) {
      const local = (data, type) =>
        URL.createObjectURL(new Blob([unpack(data)], { type }))
      const wasmLoaderPath = local(data.loader, 'text/javascript')
      const wasmBinaryPath = local(data.wasm, 'application/wasm')
      try {
        tracker = await HandLandmarker.createFromOptions(
          { wasmLoaderPath, wasmBinaryPath },
          {
            baseOptions: {
              modelAssetBuffer: unpack(data.model),
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            numHands: 2,
            minHandDetectionConfidence: 0.42,
            minHandPresenceConfidence: 0.4,
            minTrackingConfidence: 0.44,
          },
        )
      } finally {
        URL.revokeObjectURL(wasmLoaderPath)
        URL.revokeObjectURL(wasmBinaryPath)
      }
      postMessage({ ready: true })
      return
    }
    const { landmarks } = tracker.detectForVideo(frame, data.time)
    postMessage({ landmarks, w: frame.width, h: frame.height, time: data.time })
  } catch (e) {
    postMessage({ error: String(e).slice(0, 140) })
  } finally {
    frame?.close()
  }
}
