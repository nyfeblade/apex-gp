// The three classified drivers share the pit crew's suit, helmet, glove
// and two-bone rig. Their hands follow the cup handles in local metres.
import * as T from 'three'
import { V, clamp, label, mesh, paint, trackPts } from './base.js'
import { circuitNames, layout } from './course-data.js'
import { teamRig } from './crew.js'
import { colors, short } from './livery.js'

const accents = [0xffdf61, 0xffc116, 0x50d9f3, 0xf9fafc, 0x91d4ff, 0xd9ed4e]
const metals = [0xffc766, 0xd4e3f5, 0xdf8650]
const heights = [0.76, 0.55, 0.4]
const PI = Math.PI
const ease = T.MathUtils.smootherstep
const steel = (color, roughness = 0.27, metalness = 0.89) =>
  new T.MeshStandardMaterial({ color, roughness, metalness })
function panel(root, mat, w, h, d, x, y, z) {
  const obj = mesh(root, new T.BoxGeometry(w, h, d), mat, V(x, y, z))
  obj.receiveShadow = true
  return obj
}
const lit = (color) => new T.MeshBasicMaterial({ color })

function mediaWall() {
  return paint(2048, 1024, (c, w, h) => {
    const grad = c.createLinearGradient(0, 0, w, h)
    grad.addColorStop(0, '#112b51')
    grad.addColorStop(0.31, '#091425')
    grad.addColorStop(0.6, '#151b31')
    grad.addColorStop(1, '#421321')
    c.fillStyle = grad
    c.fillRect(0, 0, w, h)
    c.save()
    c.transform(1, 0, -0.59, 1, 0, 0)
    for (let i = 0; i < 17; i++) {
      c.fillStyle = i % 2 ? '#04040e36' : '#e6efff06'
      c.fillRect(i * 169, 0, 114, h)
    }
    c.restore()
    // The circuit silhouette follows the selected route, including the
    // alternate layouts. Repeat at the edges of the presentation wall.
    const xp = trackPts.map((a) => a[0]),
      zp = trackPts.map((a) => a[1])
    const sx = Math.min(...xp),
      sz = Math.min(...zp)
    const k = 502 / Math.max(Math.max(...xp) - sx, Math.max(...zp) - sz)
    for (const x of [90, 1450]) {
      c.beginPath()
      for (const [dx, dz] of trackPts)
        c.lineTo(x + (dx - sx) * k, 134 + (dz - sz) * k)
      c.closePath()
      c.lineJoin = 'round'
      c.strokeStyle = '#e2ebff1b'
      c.lineWidth = 13
      c.stroke()
    }
    label(c, 'APEX', 930, 226, 134, 'white', 'barlow', 345)
    label(c, 'GP', 1179, 226, 134, '#ff2445', 'barlow', 161)
    c.letterSpacing = '5px'
    label(
      c,
      'RIVIERA   /   ' + circuitNames[layout].toUpperCase(),
      1024,
      332,
      47,
      '#e3ebff',
      'tall',
      636,
    )
    c.letterSpacing = '0px'
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 9; j++) {
        const x = 30 + j * 260 - (i % 2) * 130,
          y = 436 + i * 92
        switch ((j + i) % 3) {
          case 0:
            label(c, 'APEX GP', x, y, 40, '#9dabc6', 'barlow', 166)
            break
          case 1:
            label(c, 'V E L O C E', x, y, 34, '#7489ae', 'barlow', 154)
            break
          case 2:
            label(c, 'RIVIERA', x, y, 37, '#9cb4da', 'cond', 161)
        }
      }
    for (let j = 0; j < h; j += 4) {
      c.fillStyle = '#0102081c'
      c.fillRect(0, j, w, 1)
    }
  })
}

function stage(scene, compact) {
  // Broad white softboxes and strips for curved chrome and cup edges.
  const sky = paint(512, 256, (c, w, h) => {
    const grad = c.createLinearGradient(0, 0, 0, h)
    grad.addColorStop(0, '#bdcadc')
    grad.addColorStop(0.41, '#313957')
    grad.addColorStop(0.57, '#0c1119')
    grad.addColorStop(1, '#6c707e')
    c.fillStyle = grad
    c.fillRect(0, 0, w, h)
    for (const x of [15, 102, 165, 241, 365, 472]) {
      c.fillStyle = '#fff'
      c.fillRect(x, 48, x % 2 ? 7 : 27, 81)
      c.fillRect(x + 32, 55, 2, 103)
    }
    c.fillStyle = '#a5d0ff'
    c.fillRect(0, 81, w, 7)
  })
  sky.mapping = T.EquirectangularReflectionMapping
  scene.environment = sky
  scene.environmentIntensity = 1.18
  scene.background = new T.Color(0x071020)
  const key = new T.DirectionalLight(0xffecce, 2.25)
  key.position.set(-2, 6, 4)
  key.target.position.set(0, 1.35, 0)
  Object.assign(key.shadow.camera, {
    left: -3.6,
    right: 3.6,
    top: 3.1,
    bottom: -3.2,
    near: 0.2,
    far: 14,
  })
  key.shadow.mapSize.set(compact ? 512 : 1024, compact ? 512 : 1024)
  key.shadow.bias = -0.00017
  key.shadow.normalBias = 0.002
  key.castShadow = true
  const edge = new T.DirectionalLight(0xafdeff, 4.55)
  edge.position.set(2.8, 2.3, -3)
  const flash = new T.DirectionalLight(0xf3f8ff, 0)
  scene.add(
    key,
    key.target,
    edge,
    flash,
    new T.HemisphereLight(0xccdeff, 0x9698c0, 0.6),
  )
  const glow = new T.SpriteMaterial({
    blending: T.AdditiveBlending,
    depthWrite: false,
    map: paint(128, 128, (c) => {
      const g = c.createRadialGradient(64, 64, 1, 64, 64, 64)
      g.addColorStop(0, '#e0f6ff')
      g.addColorStop(0.14, '#6fc5ff73')
      g.addColorStop(0.44, '#398ff437')
      g.addColorStop(1, '#2551ae00')
      c.fillStyle = g
      c.fillRect(0, 0, 128, 128)
    }),
  })
  const dark = steel(0x151b28, 0.41, 0.52)
  const chrome = steel(0xa0b2cf)
  const band = lit(new T.Color(1.9, 2.7, 4.4))
  const red = lit(new T.Color(3.45, 0.024, 0.039))
  const wall = mesh(
    scene,
    new T.PlaneGeometry(11, 5.5),
    new T.MeshStandardMaterial({
      map: mediaWall(),
      roughness: 0.92,
      metalness: 0,
    }),
    V(0, 2.68, -1.42),
  )
  wall.receiveShadow = true
  panel(scene, dark, 18, 0.15, 9, 0, -0.077, 1)
  for (const sign of [-1, 1]) {
    panel(scene, dark, 0.43, 6, 0.38, sign * 3.69, 2.83, -1.16)
    for (let j = 0; j < 3; j++) {
      const x = sign * (3.47 + j * 0.128)
      panel(scene, chrome, 0.034, 5.8, 0.042, x, 2.7, -0.95)
      panel(scene, j === 1 ? red : band, 0.025, 5.6, 0.043, x, 2.7, -0.943)
    }
    panel(scene, dark, 0.92, 0.3, 0.54, sign * 2.91, 0.15, -0.71)
    for (let i = 0; i < 5; i++) {
      const x = sign * (2.55 + i * 0.17)
      const lens = mesh(
        scene,
        new T.CylinderGeometry(0.061, 0.068, 0.2, 16),
        chrome,
        V(x, 0.26, -0.62),
      )
      lens.rotation.x = 1.2
      mesh(scene, new T.SphereGeometry(0.049, 10, 7), band, V(x, 0.302, -0.524))
      const lamp = new T.Sprite(glow)
      lamp.position.set(x, 0.325, -0.465)
      lamp.scale.set(0.86, 1.07, 1)
      scene.add(lamp)
    }
  }
  for (const z of [1, 1.38]) {
    panel(scene, chrome, 14, 0.013, 0.074, 0, 0.005, z)
    panel(scene, z > 1 ? red : band, 14, 0.016, 0.035, 0, 0.01, z)
  }
  panel(scene, red, 10, 0.055, 0.05, 0, 0.33, -1.38)
  panel(scene, band, 10, 0.037, 0.05, 0, 0.45, -1.38)
  return flash
}

function trophy(root, place) {
  const metal = steel(metals[place], 0.151, 0.92)
  metal.envMapIntensity = 2.2
  const dark = steel(0x121729, 0.195, 0.6)
  const cup = new T.Group()
  root.add(cup)
  // Spun fluted bowl, a hollow rim, stepped stem and a weighted foot.
  const spin = (profile, mat) => {
    const geo = new T.LatheGeometry(
      profile.map(([x, y]) => new T.Vector2(x, y)),
      48,
    )
    const part = mesh(cup, geo, mat, V())
    part.castShadow = true
  }
  spin(
    [
      [0, -0.128],
      [0.084, -0.128],
      [0.084, -0.116],
      [0.081, -0.113],
      [0.077, -0.069],
      [0.068, -0.06],
      [0, -0.06],
    ],
    dark,
  )
  spin(
    [
      [0.077, -0.107],
      [0.081, -0.106],
      [0.081, -0.089],
      [0.077, -0.088],
    ],
    metal,
  )
  spin(
    [
      [0.073, -0.062],
      [0.076, -0.054],
      [0.071, -0.049],
      [0.049, -0.044],
      [0.028, -0.025],
      [0.026, -0.004],
      [0.044, 0.012],
      [0.069, 0.022],
      [0.098, 0.049],
      [0.114, 0.092],
      [0.119, 0.146],
      [0.133, 0.164],
      [0.134, 0.172],
      [0.128, 0.176],
      [0.111, 0.15],
      [0.105, 0.095],
      [0.086, 0.054],
      [0.032, 0.023],
      [0, 0.022],
    ],
    metal,
  )
  for (const sign of [-1, 1]) {
    const bend = new T.CatmullRomCurve3([
      V(sign * 0.068, 0.021, 0),
      V(sign * 0.151, -0.041, 0),
      V(sign * 0.185, -0.035, 0),
      V(sign * 0.19, 0.067, 0),
      V(sign * 0.18, 0.133, 0),
      V(sign * 0.116, 0.118, 0),
    ])
    mesh(
      cup,
      new T.TubeGeometry(bend, 28, 0.012, 10, false),
      metal,
      V(),
    ).castShadow = true
  }
  cup.scale.setScalar(place ? 0.82 : 1)
  return cup
}

function driver(scene, factory, place, compact) {
  const h = heights[place],
    x = [0, -1.64, 1.64][place]
  const base = steel(0x111928, 0.33, 0.49)
  panel(scene, base, 1.63, h, 1.54, x, h * 0.5, 0)
  panel(scene, steel(metals[place]), 1.63, 0.031, 1.547, x, h - 0.036, 0)
  const strip = lit(0xffffff)
  panel(scene, strip, 1.62, 0.022, 1.55, x, 0.05, 0)
  const face = lit(0xffffff)
  const header = mesh(
    scene,
    new T.PlaneGeometry(1.5, h - 0.12),
    face,
    V(x, h / 2, 0.772),
  )
  header.renderOrder = 1
  const root = new T.Group()
  scene.add(root)
  root.position.set(x, h, 0)
  const rig = teamRig(root, factory.badges, !compact)
  const cup = trophy(root, place)
  const side = place === 1 ? -1 : 1
  const boots = [V(-0.164, 0, 0.044 * side), V(0.164, 0, -0.044 * side)]
  let id = 0
  function assign(car) {
    id = car.team
    strip.color.set(colors[id]).multiplyScalar(2.8)
    face.map?.dispose()
    const height = Math.round((h - 0.12) * 512)
    face.map = paint(768, height, (c, w, h) => {
      c.fillStyle = '#0b101c'
      c.fillRect(0, 0, w, h)
      c.save()
      c.transform(1, 0, -0.34, 1, 0, 0)
      for (let i = 0; i < 7; i++) {
        c.fillStyle = '#ffffff0d'
        c.fillRect(60 * i, 0, 33, h)
      }
      c.restore()
      label(
        c,
        String(place + 1),
        186,
        h * 0.5,
        h * 0.97,
        new T.Color(metals[place]).getStyle(),
        'barlow',
        190,
      )
      c.fillStyle = colors[id]
      c.fillRect(325, h * 0.23, 9, h * 0.54)
      label(
        c,
        short[id] + '   ' + car.num,
        522,
        h * 0.48,
        Math.min(98, h * 0.57),
        'white',
        'cond',
        294,
      )
    })
    face.needsUpdate = true
  }
  function move(time) {
    const t = time % 16
    const phase = time + place * 1.62
    const action = t + place * 1.28
    const sway = 0.033 * Math.sin(phase * 1.72)
    const bounce = 0.011 * Math.sin(phase * 3.11)
    const lift = place
      ? 0
      : ease(t, 1.01, 2.43) -
        ease(t, 4.83, 6.76) +
        (ease(t, 9.68, 11.14) - ease(t, 13.22, 15.26))
    const wave = place
      ? ease(action, 2.87, 4.13) -
        ease(action, 5.75, 7.14) +
        ease(action, 10.7, 11.74) -
        ease(action, 14.1, 15.72)
      : 0
    const yaw = place
      ? -0.198 * side + 0.107 * Math.cos(phase * 1.23)
      : 0.21 * Math.sin(phase * 1.21)
    const f = V(Math.sin(yaw), 0, Math.cos(yaw))
    const scale = cup.scale.x
    const tilt = 0.065 * Math.sin(phase * 3.15)
    cup.rotation.set(-0.07 + 0.024 * Math.cos(phase * 3.8), yaw, tilt, 'YXZ')
    // Extend the arms forward until the base clears the visor. Only
    // bring the cup back over the helmet at the very top of the lift.
    const raised = 1.23 + 0.8 * lift
    cup.position.set(
      sway + (place ? side * 0.18 : 0),
      raised + bounce + (0.047 - 0.028 * lift) * Math.sin(phase * 2.39),
      place ? 0.36 : 0.456 - 0.235 * lift ** 6,
    )
    const hands = [-1, 1].map((sign) => {
      if (place && sign !== side) {
        // Lift the forearm in an arc outside the helmet, palm to the crowd.
        const arc = Math.sin(PI * wave)
        const hand = V(
          sway +
            sign * (0.35 + 0.32 * arc + 0.052 * wave * Math.sin(phase * 7.6)),
          0.887 + wave * 1.047 + bounce,
          0.126 + arc * 0.136 + 0.083 * wave,
        )
        hand.normal = V(sign * (1 - wave), 0, -0.19 - wave)
        hand.fingers = V(
          sign * (arc + 0.25 * wave * Math.sin(phase * 7.6)),
          2 * wave - 1,
          arc,
        )
        hand.flat = wave > 0.5
        return hand
      }
      const hand = V(sign * 0.189, 0.044, 0)
        .multiplyScalar(scale)
        .applyQuaternion(cup.quaternion)
        .add(cup.position)
      hand.handle = {
        normal: V(sign, 0, -0.18).applyQuaternion(cup.quaternion),
        axis: V(0, 1, 0).applyQuaternion(cup.quaternion),
        radius: 0.012 * scale,
      }
      return hand
    })
    rig.begin(colors[id], accents[id], phase, id)
    const winner = place ? ease(t, 0.72, 1.71) - ease(t, 3.1, 4.38) : 0
    rig.mechanic(sway, 0, f, 0.031, 0.897 + bounce, hands, false, {
      focus: V(
        -2 * winner * side + (1 - winner) * Math.sin(phase * 2.2),
        1.47 + 0.4 * lift + 0.26 * Math.cos(phase * 2.21),
        3.23 - 1.68 * winner,
      ),
      boots,
      twist: yaw * 0.26,
    })
    rig.end()
  }
  return { move, assign }
}

function confetti(scene, compact) {
  const count = compact ? 190 : 560
  const batch = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshStandardMaterial({
      side: T.DoubleSide,
      roughness: 0.38,
      metalness: 0.38,
    }),
    count,
  )
  scene.add(batch)
  batch.frustumCulled = false
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const color = new T.Color(),
    o = new T.Object3D()
  let seed = 1241
  const roll = () =>
    ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const pieces = Array.from({ length: count }, (_, i) => {
    batch.setColorAt(
      i,
      color.set([0xffd983, 0xffb92b, 0xff1534, 0xd3f4ff, 0xffffff][i % 5]),
    )
    return [
      roll() * 4,
      roll() * 6.6 - 3.3,
      roll() * 2.8 - 1.06,
      roll() * PI * 2,
      roll() + 0.7,
    ]
  })
  return (t) => {
    for (let i = 0; i < count; i++) {
      const [end, x, z, phase, spin] = pieces[i]
      const age = (t - end - 1.51) % 4
      const y = 4.52 - 1.25 * age + 0.096 * Math.sin(phase + age * spin * 5)
      const s = age < 0 ? 0 : 0.037 * spin * ease(y, 0.07, 0.57)
      o.position.set(
        x + 0.23 * Math.sin(phase + age * 3.18),
        y,
        z + 0.15 * Math.sin(age * 4 + phase),
      )
      o.rotation.set(phase + age * spin * 8, age * 12, phase + age * spin * 2)
      o.scale.set(s, s * 0.415, 1)
      o.updateMatrix()
      batch.setMatrixAt(i, o.matrix)
    }
    batch.instanceMatrix.needsUpdate = true
  }
}

export function createPodium(renderer, factory, options, post) {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(31, 1, 0.18, 2500)
  const shot = { scene, camera, studio: true }
  const compact =
    options.quality === 0 || matchMedia('(pointer:coarse)').matches
  const flash = stage(scene, compact)
  const people = [0, 1, 2].map((place) =>
    driver(scene, factory, place, compact),
  )
  const shower = confetti(scene, compact)
  let time = 0,
    active = false
  return {
    start(r) {
      time = 0
      active = true
      const classified = r.finishTable?.() ?? r.order
      people.forEach((actor, i) => actor.assign(classified[i]))
    },
    draw(dt) {
      if (!active) return
      time += clamp(dt, 0, 0.06)
      for (const actor of people) actor.move(time)
      shower(time)
      const burst = Math.floor(time / 1.73)
      const phase = time % 1.73
      flash.position.set(burst % 2 ? -4 : 4, 1.8, 5)
      flash.intensity = phase < 0.3 ? 0.84 * Math.exp(-phase * 20) : 0
      const aspect = renderer.domElement.width / renderer.domElement.height
      const reveal = ease(time, 0.15, 3.05)
      camera.aspect = aspect
      camera.fov = 31
      camera.updateProjectionMatrix()
      camera.position.set(
        1.06 * Math.cos(time * 0.453),
        1.28 + 0.31 * Math.sin(time * 0.32),
        Math.max(4.1 + 3.86 * reveal, (2.9 + 7.33 * reveal) / aspect) +
          0.18 * Math.sin(time * 1.13),
      )
      camera.lookAt(0, 2.16 - 0.64 * reveal, 0)
      post(0, 0, options.quality, false, false, 0, false, 1, shot)
    },
    close() {
      active = false
    },
  }
}
