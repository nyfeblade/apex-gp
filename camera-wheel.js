import { inflateSync } from 'fflate'
import { createTracker } from './prop-tracker.js'
import { createWheel, sampleWheel } from './wheel-math.js'
import { $, icon } from './ui.js'

// Hosted tools are raw DEFLATE streams. Fetch only after the player has
// enabled Hands, and transfer the heavy model and runtime to the worker.
// In the standalone game the worker still receives embedded base64.
async function handAssets(signal, retry) {
  const hosted = DATA.wheel.worker.startsWith('./')
  const resources = await Promise.all(
    Object.entries(DATA.wheel).map(async ([key, src]) => {
      if (!hosted) return [key, src]
      const response = await fetch(src, {
        signal,
        mode: 'same-origin',
        cache: retry ? 'reload' : 'default',
      })
      if (
        !response.ok ||
        response.headers.get('content-type')?.includes('text/html')
      )
        throw Error('Unavailable hand tracking asset')
      const bytes = new Uint8Array(await response.arrayBuffer())
      if (!bytes.length) throw Error('Empty hand tracking asset')
      return [key, bytes]
    }),
  )
  const { worker, ...payload } = Object.fromEntries(resources)
  const src = hosted
    ? worker
    : Uint8Array.from(atob(worker), (c) => c.charCodeAt(0))
  const script = new Blob([inflateSync(src)], { type: 'text/javascript' })
  const transfer = hosted ? Object.values(payload).map((v) => v.buffer) : []
  return { script, payload, transfer }
}

// The camera and worker exist only while calibrating or using this input.
// Drop stale frames instead of building up a queue behind the render loop.
export function cameraWheel(onLeave, onReady, onLost) {
  const tracking = createWheel(),
    prop = createTracker()
  let objectMode = false,
    lockAt = 0,
    sampler,
    pixels
  function recenter() {
    tracking.reset()
    prop.reset()
    output = lastDriven = null
    starting = lastGood = 0
    lockAt = performance.now() + (objectMode ? 2200 : 0)
  }
  const video = document.createElement('video')
  video.playsInline = video.muted = true
  let serial = 0,
    loading,
    retry = false,
    worker,
    stream,
    busy = false,
    live = false,
    output,
    lastDriven,
    preview,
    launch
  let timer,
    frameRequest,
    timeout,
    watchdog,
    checking,
    lastFrame = 0,
    lastGood = 0,
    currentTime = -1,
    starting = 0
  const chip = $('#wheelStatus')
  const active = () => !!live
  function stop() {
    serial++
    loading?.abort()
    loading = null
    clearInterval(timer)
    if (frameRequest != null) video.cancelVideoFrameCallback(frameRequest)
    frameRequest = null
    clearTimeout(timeout)
    clearInterval(watchdog)
    worker?.terminate()
    worker = null
    stream?.getTracks().forEach((t) => t.stop())
    video.pause()
    video.srcObject = null
    stream = output = null
    busy = live = checking = false
    chip.hidden = true
    currentTime = -1
    lastGood = lastFrame = starting = 0
    recenter()
    if (sampler) sampler.canvas.width = 0
    pixels = sampler = null
    if (preview)
      preview.getContext('2d').clearRect(0, 0, preview.width, preview.height)
  }
  const fail = (msg) => {
    const driving = live
    stop()
    if (driving) {
      onLost(msg, true)
      return
    }
    if (!$('#wheelNote')) return
    $('#wheelNote').textContent = msg
    $('#wheelPanel').dataset.state = 'failed'
    $('#cameraOn').hidden = false
    $('#cameraOn').textContent = 'Try camera again'
    $('#wheelReset').hidden = true
    $('#trackingModes').hidden = false
  }
  function targets(c, w, h) {
    c.save()
    c.shadowBlur = 0
    c.lineCap = 'round'
    for (const x of [0.32, 0.68]) {
      c.beginPath()
      c.arc(w * x, h * 0.5, 0.055 * w, 0, Math.PI * 2)
      c.moveTo(w * x - 0.009 * w, h * 0.5)
      c.lineTo(w * x + 0.009 * w, h * 0.5)
      c.moveTo(w * x, h * 0.5 - 0.009 * w)
      c.lineTo(w * x, h * 0.5 + 0.009 * w)
      c.lineWidth = Math.max(5, w * 0.013)
      c.strokeStyle = '#070c13dd'
      c.stroke()
      c.lineWidth = Math.max(2, w * 0.006)
      c.strokeStyle = '#6affda'
      c.stroke()
    }
    c.restore()
  }
  function paint(result) {
    if (!preview?.isConnected || !video.videoWidth) return
    const c = preview.getContext('2d'),
      w = preview.width,
      h = preview.height
    c.save()
    c.translate(w, 0)
    c.scale(-1, 1)
    c.drawImage(video, 0, 0, w, h)
    c.restore()
    const { status, progress, points } = result
    const tint =
      status === 'ready' ? '#69ffd6' : status === 'lost' ? '#ffcd57' : 'white'
    c.lineWidth = 3
    c.shadowBlur = 5
    c.shadowColor = '#0d172c'
    c.strokeStyle = tint
    c.fillStyle = tint
    // Draw markers on the mirrored preview only. The grayscale tracker
    // always receives the unobstructed, unmirrored video pixels.
    if (objectMode && status !== 'ready') targets(c, w, h)
    if (points.length === 2) {
      c.beginPath()
      c.moveTo(points[0].x * w, points[0].y * h)
      c.lineTo(points[1].x * w, points[1].y * h)
      c.stroke()
    }
    for (const { x, y } of points) {
      c.beginPath()
      c.arc(x * w, y * h, 18, 0, Math.PI * 2)
      c.stroke()
      c.beginPath()
      c.arc(x * w, y * h, 6, 0, Math.PI * 2)
      c.fill()
    }
    c.fillRect(0, h - 6, progress * w, 6)
    $('#wheelPanel').dataset.state = status
    const guide = objectMode
      ? performance.now() < lockAt
        ? 'Line up a button or print in each ring'
        : 'Show two distinct, high-contrast details'
      : 'Hold the wheel level with both hands in view'
    $('#wheelNote').textContent =
      status === 'search'
        ? guide
        : status === 'centering'
          ? 'Hold still to centre   ·   ' + Math.round(progress * 100) + '%'
          : status === 'lost'
            ? progress > 0
              ? 'Hold centre   ·   ' + Math.round(progress * 100) + '%'
              : objectMode
                ? 'Align the same details or re-centre'
                : 'Return to the centre position'
            : 'Locked   ·   ' +
              (checking
                ? 'Test the controls'
                : 'Starting in ' +
                  Math.ceil(
                    Math.max(0, 2 - (performance.now() - starting) / 1000),
                  ))
    $('#wheelGauge').innerHTML =
      '<span>' +
      Math.round((result.angle * 180) / Math.PI) +
      '° steer</span><span>Gas ' +
      Math.round(result.throttle * 100) +
      '%</span><span>Brake ' +
      Math.round(result.brake * 100) +
      '%</span><span class="' +
      (result.drift ? 'lit' : '') +
      '">Drift</span>'
  }
  function accept(result, t) {
    output = result
    lastFrame = t
    if (result.status === 'ready') {
      lastDriven = result
      if (!starting || t - lastGood > 220) starting = t
      lastGood = t
    } else if (t - lastGood > 220) starting = 0
    if (!live) {
      paint(result)
      if (
        !checking &&
        starting &&
        result.status === 'ready' &&
        t - starting >= 2000
      ) {
        live = true
        preview.getContext('2d').clearRect(0, 0, preview.width, preview.height)
        preview = null
        onReady(launch)
      }
    }
    chip.hidden = !live
    if (live) {
      // Don't flash warnings or snap the badge to centre for a single miss.
      if (result.status !== 'ready' && t - lastGood < 110) return
      chip.classList.toggle('warn', result.status !== 'ready')
      chip.firstElementChild.style.transform = 'rotate(' + read().angle + 'rad)'
      chip.lastElementChild.textContent =
        result.status === 'ready'
          ? result.drift
            ? 'Drift'
            : result.throttle
              ? 'Gas ' + Math.round(result.throttle * 100) + '%'
              : result.brake
                ? 'Brake ' + Math.round(result.brake * 100) + '%'
                : 'Wheel'
          : 'Centre wheel'
    }
  }
  async function start() {
    stop()
    if (!navigator.mediaDevices?.getUserMedia) {
      return fail(
        'Camera unavailable here. Use a camera-enabled browser or continue with standard controls.',
      )
    }
    if (
      !objectMode &&
      (!window.createImageBitmap || !window.Worker || !window.OffscreenCanvas)
    ) {
      return fail(
        'Hand tracking needs OffscreenCanvas and web workers. Use Object mode or open the game in a current Chrome window.',
      )
    }
    const id = serial
    $('#wheelPanel').dataset.state = 'starting'
    $('#cameraOn').hidden = true
    $('#trackingModes').hidden = true
    $('#wheelNote').textContent = 'Waiting for camera access…'
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30, max: 40 },
        },
        audio: false,
      })
      if (id !== serial) {
        s.getTracks().forEach((t) => t.stop())
        return
      }
      stream = s
      s.getVideoTracks()[0].onended = () => {
        if (id === serial)
          fail('Camera disconnected. Standard controls are active.')
      }
      video.srcObject = s
      await video.play()
      if (id !== serial) return
      preview.width = video.videoWidth
      preview.height = video.videoHeight
      if (objectMode) {
        const canvas = document.createElement('canvas')
        canvas.width = 320
        canvas.height = Math.max(
          96,
          Math.round((canvas.width * video.videoHeight) / video.videoWidth),
        )
        sampler = canvas.getContext('2d', { willReadFrequently: true })
        pixels = new Uint8Array(canvas.width * canvas.height)
        begin(id)
        return
      }
      $('#wheelNote').textContent = 'Loading hand tracking…'
      loading = new AbortController()
      timeout = setTimeout(() => loading?.abort(), 45000)
      const { script, payload, transfer } = await handAssets(
        loading.signal,
        retry,
      )
      if (id !== serial) return
      clearTimeout(timeout)
      $('#wheelNote').textContent = 'Starting local hand tracking…'
      const link = URL.createObjectURL(script)
      try {
        worker = new Worker(link)
      } finally {
        URL.revokeObjectURL(link)
      }
      const unsupported = () => {
        retry = true
        fail('Hand tracking could not start. Retry or use Object mode.')
      }
      timeout = setTimeout(unsupported, 14000)
      worker.onerror = (e) => {
        if (id === serial) {
          e.preventDefault()
          unsupported()
        }
      }
      worker.onmessage = ({ data }) => {
        if (id !== serial) return
        if (data.error) {
          unsupported()
          return
        }
        if (data.ready) {
          retry = false
          begin(id)
          return
        }
        busy = false
        const t = performance.now()
        accept(
          tracking.update(
            t - data.time > 225 ? [] : data.landmarks,
            data.w,
            data.h,
            data.time,
          ),
          t,
        )
      }
      worker.postMessage(payload, transfer)
      loading = null
    } catch (e) {
      if (id !== serial) return
      if (loading) {
        retry = true
        return fail('Could not load hand tracking. Retry or use Object mode.')
      }
      fail(
        e.name === 'NotAllowedError'
          ? 'Camera permission was declined. You can keep playing with the usual controls.'
          : e.name === 'NotFoundError'
            ? 'No camera detected. Connect a camera or use the usual controls.'
            : 'Could not start the camera. Check that another app isn’t using it.',
      )
    }
  }
  function begin(id) {
    clearTimeout(timeout)
    $('#wheelReset').hidden = false
    checking = $('#wheelTesting').checked
    recenter()
    const first = performance.now()
    // Sample the newest presented video frame instead of racing a 32 Hz
    // timer against a 30 Hz camera. Never queue work behind hand inference.
    const syncFrames =
      video.requestVideoFrameCallback && video.cancelVideoFrameCallback
    const onFrame = async () => {
      if (
        id !== serial ||
        busy ||
        (!syncFrames && video.currentTime === currentTime) ||
        video.readyState < 2 ||
        document.hidden
      )
        return
      busy = true
      currentTime = video.currentTime
      const time = performance.now()
      try {
        if (objectMode) {
          const { width: w, height: h } = sampler.canvas
          let result
          if (time < lockAt) result = prop.update(null, w, h, time)
          else {
            sampler.drawImage(video, 0, 0, w, h)
            const data = sampler.getImageData(0, 0, w, h).data
            for (let i = 0, j = 0; i < pixels.length; i++, j += 4)
              pixels[i] =
                (77 * data[j] + 150 * data[j + 1] + 29 * data[j + 2]) >> 8
            result = prop.update(pixels, w, h, time)
          }
          accept(result, time)
          busy = false
        } else {
          const frame = await createImageBitmap(video)
          if (id !== serial) {
            frame.close()
            return
          }
          worker.postMessage({ frame, time }, [frame])
        }
      } catch {
        if (id === serial)
          fail('The camera stream stopped. Connect a camera and try again.')
      }
    }
    if (syncFrames) {
      const next = () => {
        if (id !== serial) return
        frameRequest = video.requestVideoFrameCallback(next)
        onFrame()
      }
      next()
    } else timer = setInterval(onFrame, 1000 / 60)
    watchdog = setInterval(() => {
      if (id !== serial) return
      const t = performance.now()
      if (t - (lastFrame || first) > 3500)
        return fail('No camera frames received. Standard controls are active.')
      if (live && t - lastGood > 2100) {
        stop()
        onLost(
          (objectMode ? 'Object' : 'Hands') +
            ' lost. Reconnect the wheel or resume with standard controls.',
          false,
        )
      }
    }, 120)
  }
  function open(parent, mode) {
    stop()
    launch = mode
    const pane = document.createElement('section')
    pane.id = 'wheelPanel'
    pane.innerHTML =
      '<div class="row" id="trackingModes"><span class="segmentTitle">Track</span><div class="seg"><button id="trackHands">Hands</button><button id="trackObject">Object</button></div></div>' +
      '<div id="wheelPreview"><canvas width="640" height="360"></canvas>' +
      icon('wheel') +
      '<span id="wheelNote" role="status">Camera off</span></div>' +
      '<div id="wheelGauge"><span>Turn to steer</span><span>Push for gas</span><span>Pull to brake</span><span>Lower + turn to drift</span></div>' +
      '<p id="wheelGuide"></p>' +
      '<div class="wheelChoice"><label><input id="wheelTesting" type="checkbox"> Test first</label><button id="wheelReset" hidden>Re-centre</button></div>' +
      '<button class="primary" id="cameraOn">Enable camera</button>' +
      '<button class="ghost" id="cameraOff">Back to standard controls</button>' +
      '<p class="privacy">Video stays on this device. No recording or microphone. K switches the camera off. Auto-throttle is suspended while steering by camera.</p>'
    parent.append(pane)
    preview = pane.querySelector('canvas')
    function chooseMode(useObject) {
      objectMode = useObject
      const c = preview.getContext('2d')
      c.clearRect(0, 0, preview.width, preview.height)
      if (objectMode) targets(c, preview.width, preview.height)
      const toggle = (id, selected) => {
        $(id).classList.toggle('selected', selected)
        $(id).setAttribute('aria-pressed', String(selected))
      }
      toggle('#trackHands', !useObject)
      toggle('#trackObject', useObject)
      $('#wheelGuide').textContent =
        (useObject
          ? 'Face a book cover or controller toward the camera. Line up a different detail in each ring. Hold level for a second.'
          : 'Hold both grips at 9 and 3. Keep your wrists in view and hold level for a second. Try Object if your grip hides your fingers.') +
        ' Driving starts two seconds after lock.'
      if (pane.dataset.state === 'failed') {
        pane.dataset.state = ''
        $('#wheelNote').textContent = 'Camera off'
        $('#cameraOn').textContent = 'Connect  ·  ' + mode
      }
    }
    $('#trackObject').onclick = () => chooseMode(true)
    $('#trackHands').onclick = () => chooseMode(false)
    chooseMode(objectMode)
    $('#cameraOn').onclick = start
    $('#cameraOff').onclick = onLeave
    $('#wheelReset').onclick = recenter
    $('#wheelTesting').onchange = (e) => {
      checking = e.target.checked
      starting = 0
    }
  }
  function read() {
    if (!live) return
    return sampleWheel(
      lastDriven,
      performance.now() - lastGood,
      output?.status === 'ready',
    )
  }
  addEventListener('pagehide', stop)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden || (!stream && !worker && !$('#cameraOn')?.hidden))
      return
    fail('Camera switched off while the window was hidden.')
  })
  return { open, stop, read, active }
}
