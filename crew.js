import { shell, vents, collarRing, finishKit } from './pit-finish.js'
import { gloves } from './pit-gloves.js'
import {
  helmet,
  shield,
  gasket,
  socket as wrenchSocket,
  housing,
  muffler,
  hinge,
  opticalCoating,
  toolFinish,
  alloy,
} from './pit-hardware.js'
import { wardrobe, livery } from './suit.js'
import { swatch } from './livery.js'
import * as T from 'three'
import { V, paint, clamp, lerp, updateBatch } from './base.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
const ink = 0x111521,
  rubber = 0x161a21,
  grey = 0x393e4a,
  steel = 0xb4bec8,
  yellow = 0xffc819
const up = V(0, 1, 0)
// A curved toe, narrow midfoot, padded heel and shaped outsole.
function racingBoot(sole) {
  const rows = sole
    ? [
        [-0.092, 0.064, 0.121, 0.053],
        [-0.085, 0.068, 0.133, 0.054],
        [-0.068, 0.069, 0.135, 0.054],
        [-0.063, 0.068, 0.134, 0.054],
      ]
    : [
        [-0.067, 0.067, 0.134, 0.054],
        [-0.054, 0.069, 0.136, 0.054],
        [-0.033, 0.067, 0.135, 0.054],
        [-0.014, 0.063, 0.125, 0.044],
        [0.008, 0.062, 0.092, 0.012],
        [0.035, 0.063, 0.076, -0.005],
        [0.052, 0.062, 0.072, -0.006],
        [0.076, 0.058, 0.065, -0.008],
        [0.086, 0.052, 0.057, -0.008],
      ]
  const xyz = [],
    ind = [],
    uv = []
  const n = 24
  for (let j = 0; j < rows.length; j++)
    for (let i = 0; i <= n; i++) {
      const [y, w, d, z] = rows[j],
        a = (i * Math.PI * 2) / n
      const p = Math.cos(a),
        q = Math.sin(a)
      const zz = z + Math.sign(p) * Math.abs(p) ** 0.78 * d
      const k = xyz.length / 3
      xyz.push(
        Math.sign(q) *
          Math.abs(q) ** 0.84 *
          w *
          (1 -
            0.1 * Math.cos(2 * a) -
            0.12 * Math.exp(-((zz - 0.021) ** 2) / 0.0015)),
        y + Math.max(0, zz - 0.125) ** 2 * 3.2,
        zz,
      )
      uv.push(i / n, j / (rows.length - 1))
      if (i < n && j < rows.length - 1)
        ind.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1)
      if (j === 0 && i > 1 && i < n) ind.push(0, i + 1, i)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(ind)
  g.computeVertexNormals()
  return g
}
const boot = racingBoot(false),
  sole = racingBoot(true)
function soleHeight(angle) {
  const vertices = sole.attributes.position
  const sn = Math.sin(angle),
    cs = Math.cos(angle)
  let h = 0
  for (let i = 0; i < vertices.count; i++)
    h = Math.max(h, vertices.getZ(i) * sn - vertices.getY(i) * cs)
  return h
}
const digit = new T.CapsuleGeometry(1, 1, 3, 6)
const cube = new RoundedBoxGeometry(1, 1, 1, 1, 0.105),
  unit = new T.SphereGeometry(1, 16, 11),
  tube = new T.CylinderGeometry(1, 1, 1, 18)
export function teamRig(root, badges, detailed) {
  const tailoring = wardrobe(root, detailed)
  const fingers = detailed ? gloves(root) : null
  let kit
  const surface = new T.MeshStandardMaterial({ roughness: 0.59 })
  const clothMat = new T.MeshStandardMaterial({ roughness: 0.86 })
  const upper = new T.MeshStandardMaterial({
    roughness: 0.74,
    map: paint(512, 256, (c, w, h) => {
      c.fillStyle = '#161925'
      c.fillRect(0, 0, w, h)
      c.fillStyle = '#323542'
      c.fillRect(0, 0, w, 54)
      c.fillRect(0, 179, w, 61)
      c.fillStyle = '#545968'
      c.fillRect(0, 46, w, 6)
      c.fillStyle = '#090b11'
      c.fillRect(0, 10, w, 27)
      for (const a of [0, w]) {
        c.save()
        c.translate(a, 0)
        if (a) c.scale(-1, 1)
        c.fillStyle = '#bac1c6'
        c.beginPath()
        c.moveTo(51, 158)
        c.lineTo(147, 83)
        c.lineTo(206, 87)
        c.lineTo(126, 119)
        c.lineTo(78, 167)
        c.fill()
        c.fillStyle = '#050610'
        c.fillRect(112, 204, 101, 24)
        for (let j = 0; j < 9; j++) c.fillRect(86 + j * 8, 185, 4, 5)
        c.restore()
      }
    }),
  })
  const hard = new T.MeshStandardMaterial({ roughness: 0.23, metalness: 0.51 })
  const finish = detailed ? finishKit() : null
  const lens = finish?.lens || opticalCoating()
  const machined = alloy(),
    enclosure = toolFinish()
  const led = new T.MeshBasicMaterial({ toneMapped: false })
  const accentMetal = new T.MeshStandardMaterial({
    roughness: 0.314,
    metalness: 0.33,
  })
  const contactMaterial = new T.MeshStandardMaterial({
    roughness: 0.56,
    metalness: 0.11,
  })
  const shadow = new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    map: paint(64, 64, (c) => {
      const g = c.createRadialGradient(32, 32, 3, 32, 32, 32)
      g.addColorStop(0, '#070714bd')
      g.addColorStop(1, '#0b0d1a00')
      c.fillStyle = g
      c.fillRect(0, 0, 64, 64)
    }),
  })
  const floor = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const sets = [],
    byGeometry = new Map(),
    inks = new Map(),
    o = new T.Object3D(),
    color = new T.Color()
  function put(g, m, col, p, x, y, z, rot) {
    let materials = byGeometry.get(g)
    if (!materials) byGeometry.set(g, (materials = new Map()))
    let list = materials.get(m)
    if (!list) {
      list = new T.InstancedMesh(g, m, g === digit ? 640 : 528)
      list.instanceMatrix.setUsage(T.DynamicDrawUsage)
      list.setColorAt(0, color)
      list.instanceColor.setUsage(T.DynamicDrawUsage)
      list.count = 0
      list.frustumCulled = false
      list.castShadow = m !== shadow
      list.receiveShadow = m !== shadow
      materials.set(m, list)
      sets.push(list)
      root.add(list)
    }
    o.position.copy(p)
    o.scale.set(x, y, z)
    if (rot) o.quaternion.copy(rot)
    else o.quaternion.identity()
    o.updateMatrix()
    if (list.count >= list.instanceMatrix.count)
      throw new Error('crew batch overflow')
    list.setMatrixAt(list.count, o.matrix)
    // Thousands of small details reuse the same sRGB paint swatches.
    let linear = inks.get(col)
    if (!linear) {
      linear = typeof col === 'number' ? new T.Color(col) : color.set(col)
      if (linear !== color) inks.set(col, linear)
    }
    list.setColorAt(list.count++, linear)
  }
  const vec = (p, d, dist) => p.clone().addScaledVector(d, dist)
  const mean = (a, b, t = 0.5) => a.clone().lerp(b, t)
  const axes = (d) =>
    new T.Quaternion().setFromUnitVectors(up, d.clone().normalize())
  const look = (f, pitch = 0) =>
    new T.Quaternion().setFromEuler(
      new T.Euler(pitch, Math.atan2(f.x, f.z), 0, 'YXZ'),
    )
  const ball = (p, x, y, z, col, m = surface, q) =>
    put(unit, m, col, p, x, y, z, q)
  const rod = (a, b, r, col, m = hard) =>
    put(tube, m, col, mean(a, b), r, a.distanceTo(b), r, axes(b.clone().sub(a)))
  const band = (a, b, t, r, w, col, m = surface) =>
    rod(mean(a, b, t - w), mean(a, b, t + w), r, col, m)
  const box = (p, x, y, z, col, m = hard, q) => put(cube, m, col, p, x, y, z, q)
  // A two-bone solve keeps the hands on the tools and tire shoulders.
  function joint(a, b, bend, len) {
    const axis = b.clone().sub(a),
      span = axis.length()
    axis.normalize()
    const perp = bend.clone().addScaledVector(axis, -bend.dot(axis)).normalize()
    return vec(
      mean(a, b),
      perp,
      Math.sqrt(Math.max(0.002, len * len - span * span * 0.25)),
    )
  }
  let team, accent, time, index
  const basis = (x, y, z) =>
    new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z))
  const tangent = (v, n, backup) => {
    const p = v.clone().addScaledVector(n, -v.dot(n))
    if (p.lengthSq() < 1e-6) p.copy(backup).addScaledVector(n, -backup.dot(n))
    return p.normalize()
  }
  // Handles are specified on the axis. Solve the arm to the palm outside
  // that cylinder, while preserving the exact contact frame for each finger.
  function contact(hand, front) {
    const handle = hand.handle
    if (!handle) return hand
    const n = handle.normal.clone().normalize()
    const p = vec(hand, n, handle.radius + 0.026)
    p.handle = handle
    p.normal = n
    p.fingers = handle.fingers || handle.axis.clone().cross(n)
    if (!handle.fingers && p.fingers.dot(front) < 0) p.fingers.negate()
    return p
  }
  const glove = (elbow, hand, side, r) => {
    const out = hand.clone().sub(elbow).normalize()
    const normal = hand.normal?.clone().normalize() || tangent(up, out, r)
    const palm = tangent(hand.fingers || out, normal, r)
    const across = normal.clone().cross(palm).normalize()
    const at = (x, y, z) => vec(vec(vec(hand, across, x), palm, y), normal, z)
    // Handedness follows the local palm frame throughout wrist rotation.
    // Testing against the body axis could flip the thumb at a quarter-turn.
    const thumb = -side
    const handle = hand.handle
    const radius = handle?.radius
    const curl = clamp(hand.contact ?? 1, 0, 1)
    const bone = (a, b, w, col = ink) => {
      const delta = b.clone().sub(a)
      put(
        digit,
        clothMat,
        col,
        mean(a, b),
        w,
        (delta.length() + w * 1.6) / 3,
        w,
        axes(delta),
      )
    }
    if (!detailed)
      ball(
        hand,
        0.047,
        0.052,
        0.028,
        ink,
        clothMat,
        basis(across, palm, normal.clone().negate()),
      )
    // The heel of the glove bridges the rotated palm and the actual sleeve.
    const wrist = vec(hand, out, -0.041)
    ball(wrist, 0.039, 0.044, 0.033, 0x12151c, clothMat, axes(out))
    if (hand.contact > 0.85 || radius)
      put(
        floor,
        shadow,
        0xffffff,
        at(0, 0.004, radius ? -0.024 : -0.023),
        0.163,
        1,
        radius ? 0.079 : 0.152,
        basis(across, normal, palm),
      )
    if (hand.flat && hand.contact > 0.9) {
      // The far edge of the glove leaves the tangent plane at the bent
      // knuckles. Place a second pool of occlusion under the finger pads.
      put(
        floor,
        shadow,
        0xffffff,
        at(0, 0.064, -0.023),
        0.165,
        1,
        0.139,
        basis(across, normal, palm),
      )
    }
    if (radius && detailed) {
      // A second, small shadow follows the fingertips around the crown
      // of the wheel gun or jack. It stays tangential to the handle.
      const a = 0.057 / (radius + 0.009)
      const nz = normal
        .clone()
        .multiplyScalar(Math.cos(a))
        .addScaledVector(palm, Math.sin(a))
      put(
        floor,
        shadow,
        0xffffff,
        at(
          0,
          Math.sin(a) * (radius + 0.002),
          Math.cos(a) * (radius + 0.002) - radius - 0.026,
        ),
        0.143,
        1,
        0.054,
        basis(across, nz, across.clone().cross(nz)),
      )
    }
    // All dimensions below are in metres. Roll the finger pads around
    // cylindrical tools or the rounded shoulder of the carried tyre.
    const skin = (x, d, w = 0.011) => {
      if (radius) {
        const a = d / (radius + w)
        return at(
          x,
          Math.sin(a) * (radius + w),
          Math.cos(a) * (radius + w) - radius - 0.026,
        )
      }
      const shoulder = hand.shoulder ?? 0.095
      const arc = Math.max(0, d - shoulder + 0.016)
      const a = arc / 0.035
      const y = d + curl * (0.035 * Math.sin(a) - arc)
      return at(
        x,
        y,
        lerp(
          0.012 * Math.sin(d * 32),
          -0.028 + w + 0.035 * (Math.cos(a) - 1),
          curl,
        ),
      )
    }
    if (fingers)
      return fingers.glove(at, skin, across, thumb, wrist, radius, hand.flat)
    const thumbRoot = at(0.035 * thumb, -0.023, 0)
    const thumbMid = skin(0.049 * thumb, hand.flat ? 0 : -0.041, 0.015)
    const thumbEnd = hand.flat
      ? skin(0.07 * thumb, 0.03, 0.014)
      : skin(0.027 * thumb, -0.064, 0.014)
    bone(thumbRoot, thumbMid, 0.016)
    bone(thumbMid, thumbEnd, 0.014, 0x272d37)
    for (let n = 0; n < 4; n++) {
      const x = (1.5 - n) * thumb * 0.021
      const length = [0.084, 0.091, 0.085, 0.071][n]
      const base = at(x, 0.023, radius ? -0.004 : 0.001)
      const hinge = skin(x, length * 0.52, 0.013)
      const pad = skin(x * 0.954, length, 0.01)
      bone(base, hinge, 0.0116, 0x242934)
      bone(hinge, pad, 0.0111)
    }
  }
  function mechanic(x, z, f, lean, height, hands, kneel = false, pose = {}) {
    hands = hands.map((h) => contact(h, f))
    const phase = ++index * 1.732
    const scale = 1 + 0.055 * Math.sin(phase * 2.1)
    const bulk = 1 + 0.093 * Math.cos(phase)
    const focus = pose.focus || mean(...hands)
    const breathe =
      Math.sin(phase + time * 3.3) * 0.007 +
      0.013 * Math.sin(phase * 0.43 + time * 4.14)
    const weight = (pose.boots?.[0].y || 0) - (pose.boots?.[1].y || 0)
    const drive = clamp(weight * 1.11, -0.067, 0.067)
    const r = V(f.z, 0, -f.x),
      hip = V(x, height + breathe, z).addScaledVector(r, drive)
    const yaw = look(f)
    const axis = (a, b, c) => vec(vec(hip, r, a), f, c).add(V(0, b, 0))
    const twist =
      (pose.twist || 0) +
      0.052 * Math.sin(phase * 0.7 + time * 3.6) -
      drive * 0.53
    const across = r.clone().applyAxisAngle(up, twist)
    const length = 0.536 * scale
    const chest = axis(
      0.016 * Math.sin(phase) + twist * 0.105,
      Math.sqrt(Math.max(0.014, length * length - lean * lean)),
      lean,
    )
    // Solve to the grip first. Rotate the trunk toward the farther wrist
    // when the mechanic is reaching past the face of the wheel.
    for (let pass = 0; pass < 2; pass++) {
      for (let i of [-1, 1]) {
        const from = vec(chest, across, 0.178 * i * bulk),
          to = hands[i < 0 ? 0 : 1]
        const reach = from.distanceTo(to) - 0.625 * scale
        if (reach > 0)
          chest.addScaledVector(to.clone().sub(from).normalize(), reach * 0.96)
      }
    }
    const back = chest.clone().sub(hip).normalize(),
      front = across.clone().cross(back).normalize()
    const suit = basis(back.clone().cross(front).normalize(), back, front)
    put(floor, shadow, 0xffffff, V(x, 0.022, z), 1.13, 1, 1.25, yaw)
    const base = vec(hip, back, -0.104)
    const collar = vec(chest, back, 0.085)
    tailoring.dress(
      0,
      base,
      vec(mean(hip, chest, 0.42), front, -0.024),
      collar,
      across,
      bulk,
      phase,
    )
    ball(hip, 0.172 * bulk, 0.118, 0.117, team, clothMat, suit)
    if (finish)
      put(collarRing, finish.wrap, 0xffffff, collar, bulk, 1, bulk, suit)
    else ball(collar, 0.112, 0.055, 0.112, ink, clothMat, suit)
    const head = vec(vec(collar, back, 0.077), f, 0.051).addScaledVector(
      up,
      0.063,
    )
    rod(chest, head, 0.084, ink, clothMat)
    const view = focus.clone().sub(head)
    const pitch = clamp(
      Math.atan2(-view.y, Math.hypot(view.x, view.z)) * 0.81,
      -0.13,
      1.29,
    )
    const glance = clamp(Math.atan2(view.dot(r), view.dot(f)), -1.03, 1.03)
    const face = look(f.clone().applyAxisAngle(up, glance), pitch)
    face.multiply(
      new T.Quaternion().setFromAxisAngle(
        V(0, 0, 1),
        0.044 * Math.sin(phase + time * 2.1) - 0.09 * twist,
      ),
    )
    const hp = (a, b, c) => head.clone().add(V(a, b, c).applyQuaternion(face))
    put(finish ? shell : helmet, kit.shell, 0xffffff, head, 1, 1, 1, face)
    // Zip guard and padded collar. Keep all fasteners in the torso frame
    // so that the belt sits below the ribs when the crew leans forward.
    const worn = (x, y, z) => hip.clone().add(V(x, y, z).applyQuaternion(suit))
    if (detailed) {
      const width = 0.128 * bulk
      box(
        worn(0, 0.109, width),
        0.063,
        0.042,
        0.014,
        0x151d26,
        contactMaterial,
        suit,
      )
      box(
        worn(0, 0.108, width + 0.009),
        0.044,
        0.026,
        0.006,
        grey,
        machined,
        suit,
      )
      box(
        worn(-0.009, 0.108, width + 0.013),
        0.012,
        0.025,
        0.005,
        accent,
        accentMetal,
        suit,
      )
      // Belt radio on the wheel-gun and jack operators. The short lead
      // runs from the helmet socket through the shoulder and down the back.
      if (kneel || index === 13 || index === 15) {
        const pack = (x, y, z) => worn(x + 0.069, y + 0.117, z - 0.133 * bulk)
        box(pack(0, 0, 0), 0.083, 0.128, 0.055, ink, contactMaterial, suit)
        box(
          pack(0, -0.006, -0.028),
          0.071,
          0.092,
          0.009,
          0x1f242d,
          contactMaterial,
          suit,
        )
        box(
          pack(0, -0.015, -0.033),
          0.073,
          0.014,
          0.004,
          accent,
          contactMaterial,
          suit,
        )
        for (let j = 0; j < 4; j++)
          box(
            pack(0, 0.026 - 0.008 * j, -0.034),
            0.046,
            0.003,
            0.003,
            0x05070b,
            contactMaterial,
            suit,
          )
        rod(
          pack(-0.027, 0.059, 0),
          pack(-0.027, 0.079, 0),
          0.007,
          grey,
          machined,
        )
        rod(
          pack(0.024, 0.052, 0),
          pack(0.024, 0.135, 0),
          0.005,
          ink,
          contactMaterial,
        )
        const lead = new T.CatmullRomCurve3([
          pack(-0.027, 0.077, 0),
          worn(0.047, 0.24, -0.159 * bulk),
          worn(0.106, 0.365, -0.155 * bulk),
          worn(0.119, 0.49, -0.157 * bulk),
          vec(vec(collar, front, -0.145), across, 0.089),
          hp(0.081, -0.065, -0.128),
          hp(0.068, -0.065, -0.097),
        ]).getPoints(18)
        for (let j = 1; j < lead.length; j++)
          rod(lead[j - 1], lead[j], 0.0048, 0x0b0d13, contactMaterial)
        box(
          worn(0.116, 0.427, -0.15 * bulk),
          0.03,
          0.023,
          0.026,
          ink,
          contactMaterial,
          suit,
        )
      }
    }

    ball(hp(0, -0.105, 0.016), 0.112, 0.033, 0.138, ink, surface, face)
    put(gasket, contactMaterial, 0x080912, head, 1, 1, 1, face)
    put(
      shield,
      lens,
      [0xf3f8ff, 0xffe1bb, 0xb7efff, 0xc3d2ff, 0xd8fff9][index % 5],
      head,
      1,
      1,
      1,
      face,
    )
    if (finish) put(vents, finish.trim, 0x434d5b, head, 1, 1, 1, face)
    else {
      box(
        hp(0, -0.098, 0.189),
        0.076,
        0.039,
        0.012,
        0x070810,
        contactMaterial,
        face,
      )
      box(hp(0, -0.099, 0.196), 0.006, 0.036, 0.002, grey, hard, face)
    }
    for (const i of [-1, 1]) {
      const pivot = hp(0.137 * i, 0.002, 0.027)
      const pin = face.clone().multiply(axes(V(i, 0, 0)))
      put(hinge, contactMaterial, 0x111521, pivot, 1, 1, 1, pin)
      put(
        tube,
        machined,
        steel,
        hp(0.151 * i, 0.002, 0.027),
        0.014,
        0.004,
        0.014,
        pin,
      )
      put(
        tube,
        hard,
        rubber,
        hp(0.154 * i, 0.002, 0.027),
        0.009,
        0.003,
        0.009,
        pin,
      )
      if (detailed) {
        box(hp(0.156 * i, 0.002, 0.027), 0.002, 0.009, 0.002, steel, hard, face)
        // Split visor tear-off post and two snap rivets by the jaw line.
        const post = face.clone().multiply(axes(V(i * 0.74, 0.03, 0.67)))
        put(
          tube,
          hard,
          steel,
          hp(0.112 * i, 0.006, 0.119),
          0.006,
          0.012,
          0.006,
          post,
        )
        put(
          tube,
          hard,
          ink,
          hp(0.117 * i, 0.006, 0.124),
          0.004,
          0.004,
          0.004,
          post,
        )
        put(
          tube,
          hard,
          steel,
          hp(0.131 * i, -0.066, 0.034),
          0.006,
          0.004,
          0.006,
          pin,
        )
      }
      const seat = axis(0.099 * i, 0, 0),
        heel =
          pose.boots?.[i < 0 ? 0 : 1] ||
          V(x, 0, z)
            .addScaledVector(r, i * 0.193)
            .addScaledVector(f, i * 0.13)
      const toeDir = f.clone().applyAxisAngle(up, i * 0.169),
        shoe = look(toeDir)
      const planted = kneel && i === -1
      // Both the shoe and the shin end at the same ankle. Derive height
      // from the sole's contact patch, including when kneeling on the toe.
      const angle = planted ? 0.82 : clamp(heel.y * 1.8, 0, 0.15)
      if (angle)
        shoe.multiply(new T.Quaternion().setFromAxisAngle(V(1, 0, 0), angle))
      const ankle = vec(
        heel,
        up,
        soleHeight(angle) + 0.003 - (planted ? heel.y : 0),
      )
      const knee = planted
        ? pose.knee
        : joint(seat, ankle, vec(f, r, i * 0.49), 0.429 * scale)
      if (planted)
        put(
          floor,
          shadow,
          0xffffff,
          V(knee.x, 0.034, knee.z),
          0.38,
          1,
          0.43,
          yaw,
        )
      tailoring.dress(2, seat, knee, ankle, r, bulk, phase + i)
      put(
        floor,
        shadow,
        0xffffff,
        vec(V(heel.x, 0.018, heel.z), toeDir, planted ? 0.127 : 0.054),
        0.293,
        1,
        planted ? 0.28 : 0.451,
        look(toeDir),
      )
      if (detailed && !planted && heel.y < 0.06) {
        const contactSize = 1 - T.MathUtils.smoothstep(heel.y, 0, 0.06)
        put(
          floor,
          shadow,
          0xffffff,
          vec(V(heel.x, 0.005, heel.z), toeDir, 0.042),
          0.226 * contactSize,
          1,
          0.399 * contactSize,
          look(toeDir),
        )
      }
      const local = (a, b, c) =>
        ankle.clone().add(V(a, b, c).applyQuaternion(shoe))
      put(sole, surface, 0x08090e, ankle, 1, 1, 1, shoe)
      put(boot, upper, 0xffffff, ankle, 1, 1, 1, shoe)
      if (detailed) {
        for (let n = 0; n < 5; n++) {
          const dir = n % 2 ? 1 : -1
          rod(
            local(0.033 * dir, 0.02 - n * 0.008, 0.067 + n * 0.015),
            local(-0.033 * dir, 0.012 - n * 0.008, 0.081 + n * 0.015),
            0.0032,
            0x414854,
            clothMat,
          )
        }
        box(
          local(0, 0.033, -0.077),
          0.055,
          0.036,
          0.009,
          0x0f141c,
          contactMaterial,
          shoe,
        )
        box(
          local(0, 0.032, -0.082),
          0.036,
          0.009,
          0.003,
          accent,
          contactMaterial,
          shoe,
        )
        box(local(0, 0.052, 0.059), 0.093, 0.021, 0.006, ink, clothMat, shoe)
        box(local(0, 0.055, 0.065), 0.044, 0.006, 0.004, accent, clothMat, shoe)
      }
      const hand = hands[i < 0 ? 0 : 1]
      const shoulder = vec(chest, across, i * 0.169 * bulk)
      const rotation = clamp((hand.y - shoulder.y) * 0.105, -0.038, 0.052)
      shoulder.addScaledVector(back, rotation).addScaledVector(front, 0.014)
      const elbow = joint(
        shoulder,
        hand,
        vec(V(0, -1, 0), across, i * (kneel ? 1.45 : 0.84)),
        0.326 * scale,
      )
      const cuff = vec(hand, elbow.clone().sub(hand).normalize(), 0.059)

      tailoring.dress(1, shoulder, elbow, cuff, across, bulk, phase - i)
      band(elbow, hand, 0.868, 0.045, 0.077, ink, clothMat)
      band(elbow, hand, 0.837, 0.048, 0.015, 0x404553, clothMat)
      if (detailed) band(elbow, hand, 0.843, 0.0484, 0.005, accent, clothMat)
      glove(elbow, hand, i, r)
    }
  }
  function gun(side, x, y, z, hit) {
    const pt = (a, b = 0, c = 0) => V(side * (x + a), y + b, z + c)
    const barrel = axes(V(side, 0, 0))
    put(wrenchSocket, machined, 0xffffff, pt(0), 1, 1, 1, barrel)
    // Annular recesses on the machined drive socket catch the light as
    // it leaves the nut. The tip stays at the gun's original origin.
    if (detailed)
      for (let i = 0; i < 5; i++) {
        const a = 0.017 + i * 0.009
        rod(pt(a), pt(a + 0.003), 0.0407, grey, contactMaterial)
      }
    put(housing, enclosure, 0xffffff, pt(0), 1, 1, 1, barrel)
    put(muffler, machined, 0xe0e5ee, pt(0), 1, 1, 1, barrel)
    rod(pt(0.071), pt(0.08), 0.033, 0x171d24)
    rod(pt(0.081), pt(0.084), 0.033, 0xe4b451, accentMetal)
    rod(pt(0.108), pt(0.111), 0.061, 0xa5aeb7, machined)
    rod(pt(0.144), pt(0.151), 0.0725, team, accentMetal)
    rod(pt(0.241), pt(0.253), 0.0746, team, accentMetal)
    rod(pt(0.256), pt(0.258), 0.0705, 0xb7bec5, machined)
    // Fasteners around the front gearbox and the finned exhaust.
    for (let k = 0; k < 8; k++) {
      const theta = (2 * Math.PI * k) / 8
      const screw = V(0, Math.cos(theta), Math.sin(theta))
      const rot = axes(screw)
      put(
        tube,
        machined,
        steel,
        vec(pt(0.127), screw, 0.063),
        0.0045,
        0.004,
        0.0045,
        rot,
      )
      put(
        tube,
        hard,
        ink,
        vec(pt(0.127), screw, 0.0655),
        0.0023,
        0.001,
        0.0023,
        rot,
      )
    }
    rod(pt(0.228), pt(0.26, -0.156), 0.03, rubber)
    rod(pt(0.256, -0.136), pt(0.26, -0.161), 0.033, grey)
    rod(pt(0.203, -0.053), pt(0.208, -0.096), 0.009, yellow)
    rod(pt(0.35), pt(0.376), 0.037, 0x20242e)
    rod(pt(0.375), pt(0.383), 0.039, team, accentMetal)
    rod(pt(0.391), pt(0.41), 0.037, 0x191c24)
    rod(pt(0.401), pt(0.405), 0.038, hit ? 0x44fc7a : 0xff9c12, led)
    rod(pt(0.41), pt(0.415), 0.026, 0x0a0c10)
    for (const n of [-1, 1]) {
      // Tool status readout mounted on the tangential flat of the housing.
      box(
        pt(0.196, 0.001, 0.071 * n),
        0.075,
        0.032,
        0.006,
        0x242d37,
        contactMaterial,
      )
      box(
        pt(0.196, 0.001, 0.074 * n),
        0.063,
        0.025,
        0.004,
        0x06080c,
        contactMaterial,
      )
      for (let j = 0; j < 6; j++) {
        const pos = 0.173 + j * 0.009
        box(
          pt(pos, 0.005, 0.0765 * n),
          0.006,
          0.007,
          0.0015,
          hit || j < 3 ? (hit ? 0x53eaaa : 0xffba39) : 0x272c33,
          led,
        )
        box(pt(pos, -0.005, 0.0765 * n), 0.005, 0.002, 0.0015, 0xcaced2, hard)
      }
      for (const d of [-1, 1])
        put(
          tube,
          machined,
          steel,
          pt(0.196 + 0.034 * d, 0.001, 0.074 * n),
          0.002,
          0.002,
          0.002,
          axes(V(0, 0, n)),
        )
    }
    // Positive coupler engagement, flexible strain relief and a continuous
    // hose loop outside the kneeling leg. Its top is fixed to the reel.
    const socket = pt(0.26, -0.157)
    rod(socket, pt(0.266, -0.189), 0.019, steel)
    rod(pt(0.263, -0.177), pt(0.269, -0.204), 0.017, yellow)
    rod(pt(0.268, -0.198), pt(0.274, -0.225), 0.016, rubber)
    const rail = Math.sign(z) * 2.08
    const top = V(side * 2.17, 2.907, rail)
    box(V(top.x, 2.99, rail), 0.16, 0.165, 0.18, grey)
    rod(top, V(top.x, 2.81, rail), 0.032, steel)
    rod(V(top.x, 2.84, rail), V(top.x, 2.79, rail), 0.026, yellow)
    const low = Math.max(0.044, y - 0.295)
    const cable = new T.CatmullRomCurve3([
      pt(0.273, -0.219),
      pt(0.295, -0.254),
      V(side * (x + 0.426), low, z - side * 0.093),
      V(side * (x + 0.6), 0.049, z - side * 0.34),
      V(side * 2.29, 0.076, z - side * 0.468),
      V(side * 2.628, 0.36, z - side * 0.49),
      V(side * 2.641, 1.052, z - side * 0.41),
      V(side * 2.36, 1.99, rail + 0.03),
      V(top.x, 2.51, rail),
      V(top.x, 2.811, rail),
    ])
    const list = cable.getPoints(45)
    for (let j = 1; j < list.length; j++) {
      const a = list[j - 1],
        b = list[j]
      rod(a, vec(b, b.clone().sub(a).normalize(), 0.002), 0.012, ink)
    }
    const brace = pt(0.175)
    brace.handle = {
      radius: 0.071,
      axis: V(side, 0, 0),
      normal: V(0, 0.67, side * 0.742).normalize(),
      fingers: V(0, 0.742, -side * 0.67),
    }
    // The trigger hand wraps the tilted pistol grip, index nearest the barrel.
    const grip = pt(0.25, -0.106)
    grip.handle = {
      radius: 0.03,
      axis: V(0.032 * side, -0.156, 0).normalize(),
      normal: V(0, 0, -side),
      fingers: V(-0.156 * side, -0.032, 0),
    }
    return [brace, grip]
  }
  function begin(col, detail, t, id) {
    kit = livery(id, detail, badges)
    if (finish) kit = finish.coat(kit)
    tailoring.start(kit)
    fingers?.begin()
    index = 0
    time = t
    team = swatch[id]
    accent = detail
    for (const set of sets) set.count = 0
  }
  function end() {
    tailoring.end()
    fingers?.end()
    for (const list of sets) {
      updateBatch(list.instanceMatrix, list.count)
      updateBatch(list.instanceColor, list.count)
    }
  }
  const treadShadow = (p) => {
    const k = clamp(1.2 - (p.y - 0.36) * 2, 0.32, 1)
    put(floor, shadow, 0xffffff, V(p.x, 0.031, p.z), 0.76, 1, 0.93)
    put(
      floor,
      shadow,
      0xffffff,
      V(p.x, 0.032, p.z),
      0.34 + 0.14 * k,
      1,
      0.33 + 0.12 * k,
    )
  }
  return { mechanic, gun, box, rod, ball, begin, end, treadShadow }
}
