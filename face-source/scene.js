import * as T from '../node_modules/three/build/three.module.js'
import { RoomEnvironment } from '../node_modules/three/examples/jsm/environments/RoomEnvironment.js'
import { face } from '../story-faces.js'
const renderer = new T.WebGLRenderer({
  antialias: true,
  preserveDrawingBuffer: true,
})
renderer.setSize(1120, 635)
renderer.toneMapping = T.NeutralToneMapping
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFSoftShadowMap
const env = new T.PMREMGenerator(renderer)
const scene = new T.Scene()
scene.environment = env.fromScene(new RoomEnvironment(), 0.04).texture
scene.environmentIntensity = 0.34
scene.background = new T.Color(0x26313e)
const cam = new T.PerspectiveCamera(30, 1120 / 635, 0.02, 20)
cam.position.set(0, 0.015, 0.674)
cam.lookAt(0, 0.016, 0)
const key = new T.DirectionalLight(0xffdab8, 2.48)
key.position.set(-0.69, 0.72, 0.65)
key.castShadow = true
key.shadow.mapSize.set(2048, 2048)
Object.assign(key.shadow.camera, {
  left: -0.38,
  right: 0.38,
  bottom: -0.38,
  top: 0.38,
  near: 0.03,
  far: 3,
})
key.shadow.normalBias = 0.0007
scene.add(key)
const fill = new T.HemisphereLight(0xfff1dc, 0xffddd3, 0.51),
  rim = new T.DirectionalLight(0xffbd76, 4.9),
  cold = new T.DirectionalLight(0x9cd8ff, 0.83)
rim.position.set(0.42, 0.46, -0.78)
cold.position.set(0.66, 0.09, 0.42)
scene.add(rim, fill, cold)
document.body.style.margin = '0'
document.body.append(renderer.domElement)
let start = performance.now()
const heads = ['mara', 'nico'].map((name, i) => {
  const obj = face(name)
  scene.add(obj.root)
  obj.root.position.x = i ? 0.148 : -0.148
  return obj
})
console.log('rig initialization ms', performance.now() - start)
const gl = renderer.getContext()
console.log(
  'GL limits',
  gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS),
  gl.getParameter(gl.MAX_TEXTURE_SIZE),
)
window.bench = () => {
  const start = performance.now()
  const capture = {}
  const keys = [
    'browOuterUp',
    'browDown',
    'eyeBlink',
    'eyeSquint',
    'eyeWide',
    'mouthUpperUp',
    'mouthLowerDown',
    'mouthSmile',
    'mouthFrown',
    'cheekSquint',
    'noseSneer',
    'mouthDimple',
    'mouthPress',
    'mouthStretch',
  ]
  for (let i = 0; i < 320; i++) {
    const n = Math.sin(i * 0.1) * 0.2 + 0.23
    for (const key of keys)
      for (const side of ['Left', 'Right']) capture[key + side] = n
    for (const h of heads)
      h.act({ capture, open: n, wide: n, round: n, brow: n })
  }
  console.log(
    'worst-case both faces ms/frame',
    (performance.now() - start) / 320,
  )
}
window.shoot = (a = {}) => {
  heads.forEach((h, i) => {
    h.root.rotation.set(
      a.tilt || 0,
      a.yaw != null ? a.yaw : i ? 0.16 : -0.16,
      0,
      'YXZ',
    )
    h.act(a)
  })
  renderer.render(scene, cam)
  if (gl.getError()) throw Error('GL error')
}
T.DefaultLoadingManager.onLoad = () => {
  window.shoot()
  window.ready = true
}
// Exercise the rendered face API, including the signed lateral shapes.
window.verify = () => {
  const pairs = [
    'browInnerUp',
    'browOuterUp',
    'browDown',
    'eyeBlink',
    'eyeSquint',
    'eyeWide',
    'cheekSquint',
    'noseSneer',
    'mouthSmile',
    'mouthFrown',
    'mouthUpperUp',
    'mouthLowerDown',
    'mouthStretch',
    'mouthPress',
    'mouthDimple',
  ]
  const singles = [
    'jawOpen',
    'jawLeft',
    'jawRight',
    'jawForward',
    'mouthFunnel',
    'mouthPucker',
    'mouthLeft',
    'mouthRight',
    'mouthRollUpper',
    'mouthRollLower',
    'mouthShrugUpper',
    'mouthShrugLower',
    'cheekPuff',
    'browInnerUp',
  ]
  for (const head of heads) {
    const skin = head.root.children[0].geometry,
      p = skin.attributes.position.array
    const pose = (capture) => {
      head.act({ capture, brow: -0.17 })
      return p.slice()
    }
    const neutral = pose({})
    function travel(key, sideSign = 0) {
      const q = pose({ [key]: 1 })
      let same = 0,
        other = 0
      for (let i = 0; i < q.length; i += 3) {
        const v = Math.hypot(
          q[i] - neutral[i],
          q[i + 1] - neutral[i + 1],
          q[i + 2] - neutral[i + 2],
        )
        if (neutral[i] * sideSign >= 0) same += v
        else other += v
      }
      if (!Number.isFinite(same) || same < 0.01 || same < other * 1.4)
        throw Error('Control or laterality: ' + key + ' ' + same + ' ' + other)
    }
    for (const key of pairs) {
      travel(key + 'Left', 1)
      travel(key + 'Right', -1)
    }
    for (const key of singles) travel(key)
    const jaw = pose({ jawOpen: 0.84 }),
      sealed = pose({ jawOpen: 0.84, mouthClose: 1 })
    let t = 0,
      u = 0
    for (let i = 0; i < jaw.length; i += 3)
      if (
        Math.abs(neutral[i]) < 0.01 &&
        neutral[i + 2] > 0.094 &&
        neutral[i + 1] < -0.04 &&
        neutral[i + 1] > -0.057
      ) {
        t = Math.max(t, Math.abs(jaw[i + 1] - neutral[i + 1]))
        u = Math.max(u, Math.abs(sealed[i + 1] - neutral[i + 1]))
      }
    if (t < 0.01 || u > t * 0.16) throw Error('Seal failed ' + t + ' ' + u)
    const back = pose({ mouthSmileRight: NaN, jawOpen: Infinity })
    if (back.some((v, i) => v !== neutral[i]))
      throw Error('Residual displacement')
  }
  console.log('Control shape, laterality, seal and reset tests passed')
}
