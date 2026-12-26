import { build } from 'esbuild'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { chromium } from 'playwright'
import path from 'node:path'
let js = await build({
  entryPoints: ['scene.js'],
  bundle: true,
  minify: true,
  write: false,
})
const s =
  '<html><body><script>const DATA={faceRig:"' +
  readFileSync(
    existsSync('face-rig.dat')
      ? 'face-rig.dat'
      : '../media/face-rig.dat',
  ).toString('base64') +
  '"};' +
  js.outputFiles[0].text +
  '</script></body></html>'
writeFileSync('scene.html', s)
const b = await chromium.launch({ channel: 'chromium', args: ['--enable-gpu'] })
try {
  const p = await b.newPage({ viewport: { width: 1120, height: 635 } })
  p.on('pageerror', (e) => console.log(String(e).slice(0, 300)))
  p.on('console', (m) => {
    if (m.type() !== 'warning') console.log(m.text().slice(0, 300))
  })
  await p.goto('file://' + path.resolve('scene.html'))
  await p.waitForFunction(() => window.ready, null, { timeout: 6000 })
  await p.evaluate(() => window.verify())
  await p.evaluate(() => window.bench())
  for (const [name, m] of Object.entries({
    front: {},
    normal: {
      yaw: 0,
      capture: {
        jawOpen: 0.32,
        browInnerUp: 0.33,
        browOuterUpLeft: 0.24,
        mouthUpperUpLeft: 0.12,
        mouthSmileRight: 0.14,
        eyeSquintLeft: 0.22,
      },
    },
    hard: {
      yaw: 0,
      capture: {
        jawOpen: 0.83,
        mouthSmileLeft: 0.26,
        mouthLowerDownLeft: 0.34,
        mouthLowerDownRight: 0.42,
        eyeBlinkLeft: 1,
        eyeWideLeft: 1,
        eyeWideRight: 0.5,
        cheekSquintLeft: 1,
        eyeSquintLeft: 1,
      },
    },
    tight: {
      yaw: 0,
      capture: {
        mouthFunnel: 0.57,
        mouthPucker: 0.65,
        mouthPressLeft: 0.4,
        mouthPressRight: 0.4,
        mouthClose: 1,
        jawOpen: 0.84,
      },
    },
    wink: {
      yaw: 0,
      capture: {
        eyeBlinkLeft: 1,
        eyeWideRight: 0.65,
        browInnerUpRight: 0.8,
        browOuterUpRight: 0.6,
        browDownLeft: 0.6,
        mouthSmileLeft: 0.84,
        mouthDimpleLeft: 0.3,
        cheekSquintLeft: 0.53,
      },
    },
    pain: {
      yaw: 0,
      capture: {
        eyeSquintLeft: 0.76,
        eyeSquintRight: 0.62,
        browDownLeft: 0.75,
        browDownRight: 0.94,
        mouthFrownLeft: 0.5,
        mouthFrownRight: 0.26,
        mouthUpperUpRight: 0.72,
        mouthUpperUpLeft: 0.31,
        mouthLowerDownLeft: 0.52,
        cheekSquintLeft: 0.68,
        cheekSquintRight: 0.67,
        noseSneerRight: 0.81,
        noseSneerLeft: 0.5,
        jawOpen: 0.19,
        jawLeft: 0.27,
        mouthStretchLeft: 0.44,
      },
    },
    seal: {
      yaw: 0,
      capture: {
        jawOpen: 0.81,
        mouthFunnel: 0.68,
        mouthClose: 1,
        mouthUpperUpLeft: 0.5,
      },
    },
    pucker: {
      yaw: 0.32,
      capture: {
        mouthPucker: 0.77,
        mouthClose: 0.94,
        browInnerUp: 0.7,
        browOuterUpRight: 0.34,
        eyeWideRight: 0.4,
      },
    },
    dialogue: {
      yaw: 0,
      capture: {
        jawOpen: 0.42,
        mouthUpperUpLeft: 0.32,
        mouthUpperUpRight: 0.43,
        mouthLowerDownRight: 0.19,
        mouthStretchLeft: 0.46,
        mouthSmileLeft: 0.33,
        mouthSmileRight: 0.17,
        cheekSquintLeft: 0.36,
        browOuterUpLeft: 0.74,
        browInnerUp: 0.28,
        browDownRight: 0.13,
        eyeBlinkRight: 0.12,
        eyeSquintRight: 0.31,
        eyeWideLeft: 0.29,
      },
    },
    grin: {
      yaw: 0,
      capture: {
        jawOpen: 0.34,
        mouthSmileRight: 0.89,
        mouthSmileLeft: 0.91,
        eyeSquintLeft: 0.77,
        eyeSquintRight: 0.81,
        cheekSquintLeft: 0.73,
        cheekSquintRight: 0.79,
        mouthUpperUpRight: 0.19,
        mouthUpperUpLeft: 0.24,
      },
    },
    talk: { yaw: -0.44, open: 0.67, brow: 0.23, eyeX: -0.45 },
    blink: { yaw: 0.23, open: 0.1, blink: 1 },
    smile: { yaw: 0.47, open: 0.31, smile: 0.58, brow: -0.15 },
    side: { yaw: -1.15, open: 0.4, round: 0.44 },
    vowel: { yaw: 0.02, open: 0.59, round: 0.68, eyeX: 0.6 },
  })) {
    await p.evaluate((a) => window.shoot(a), m)
    await p.screenshot({ path: name + '.jpg', quality: 94 })
  }
} finally {
  await b.close()
}
