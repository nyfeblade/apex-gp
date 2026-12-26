import { wardrobe, livery } from './suit.js'
import { swatch } from './originals.js'
import * as T from 'three'
import { V, mesh, paint, label, clamp, lerp } from './base.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
const ink = 0x111521,
  rubber = 0x161a21,
  grey = 0x393e4a,
  steel = 0xb4bec8,
  yellow = 0xffc819
const up = V(0, 1, 0)
// A lower jaw, brow and small crown follow a racing helmet profile.
function helmetShell() {
  const rows = [
    [-0.139, 0.093, 0.113, 0.033],
    [-0.132, 0.121, 0.151, 0.033],
    [-0.094, 0.133, 0.164, 0.023],
    [-0.053, 0.135, 0.166, 0.015],
    [-0.016, 0.139, 0.16, 0.005],
    [0.051, 0.135, 0.148, -0.005],
    [0.088, 0.121, 0.129, -0.006],
    [0.117, 0.099, 0.106, -0.006],
    [0.135, 0.074, 0.078, -0.006],
    [0.147, 0.046, 0.05, -0.006],
    [0.152, 0, 0, 0],
  ]
  const pos = [],
    uv = [],
    ind = []
  for (let j = 0; j < rows.length; j++)
    for (let i = 0; i <= 40; i++) {
      const [y, w, d, z] = rows[j],
        a = (i * Math.PI) / 20 - Math.PI / 2
      const k = pos.length / 3
      pos.push(Math.sin(a) * w, y, z + Math.cos(a) * d)
      uv.push(i / 40, (y + 0.139) / 0.291)
      if (i < 40 && j < rows.length - 1)
        ind.push(k, k + 1, k + 41, k + 41, k + 1, k + 42)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(ind)
  g.computeVertexNormals()
  return g
}
const helmet = helmetShell()
// Section rings follow the curvature of the helmet shell. The outside
// edge of the lens lies on a rubber gasket instead of cutting the shell.
function eyeport(lens) {
  const xyz = [],
    uv = [],
    indices = [],
    n = 36,
    m = 9
  for (let j = 0; j <= m; j++)
    for (let i = 0; i <= n; i++) {
      const u = i / n,
        v = j / m
      const a = (u - 0.5) * (lens ? 2.65 : 2.77)
      const side = Math.abs(Math.sin(a))
      const y =
        (v - 0.47) * (lens ? 0.105 : 0.128) * (1 - 0.38 * side ** 3) +
        0.005 * side
      const w = (lens ? 0.145 : 0.1435) - 0.008 * (y / 0.075) ** 2
      const d =
        (lens ? 0.177 : 0.173) - (0.022 * y) / 0.075 - 0.005 * (y / 0.075) ** 2
      const k = xyz.length / 3
      xyz.push(Math.sin(a) * w, y, 0.014 + Math.cos(a) * d)
      uv.push(u, v)
      if (j < m && i < n)
        indices.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}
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
const shield = eyeport(true),
  gasket = eyeport(false),
  boot = racingBoot(false),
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
const cube = new RoundedBoxGeometry(1, 1, 1, 2, 0.085),
  unit = new T.SphereGeometry(1, 22, 15),
  tube = new T.CylinderGeometry(1, 1, 1, 18)
export function teamRig(root, badges, detailed) {
  const tailoring = wardrobe(root, detailed)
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
  const lens = new T.MeshPhysicalMaterial({
    metalness: 0.69,
    clearcoat: 1,
    clearcoatRoughness: 0.075,
    roughness: 0.091,
    envMapIntensity: 1.22,
    map: paint(768, 192, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h)
      for (const [t, col] of [
        [0, '#0c1723'],
        [0.22, '#36567c'],
        [0.43, '#a1b9cc'],
        [0.49, '#637184'],
        [0.57, '#101928'],
        [1, '#040509'],
      ])
        g.addColorStop(t, col)
      c.fillStyle = g
      c.fillRect(0, 0, w, h)
      for (let i = 0; i < 16; i++) {
        c.fillStyle = i % 3 ? '#c3d6fb68' : '#efffffba'
        c.fillRect(i * 48, 31 + 18 * Math.sin(i * 0.32), 35, 4)
        c.fillStyle = '#080c1999'
        c.fillRect(i * 48, 71, 11, (i % 5) * 6 + 21)
      }
      c.fillStyle = '#090d18'
      c.fillRect(0, 0, w, 20)
      c.fillStyle = '#879296'
      c.fillRect(0, 19, w, 2)
      label(c, 'P I T    /    C R E W', 384, 10, 15, '#f1f1f1', 'tall')
    }),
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
  const sets = new Map(),
    o = new T.Object3D(),
    color = new T.Color()
  function put(g, m, col, p, x, y, z, rot) {
    const key = g.id + ':' + m.id
    let list = sets.get(key)
    if (!list) {
      list = new T.InstancedMesh(g, m, g === digit ? 640 : 528)
      list.count = 0
      list.frustumCulled = false
      list.castShadow = m !== shadow
      list.receiveShadow = m !== shadow
      sets.set(key, list)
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
    list.setColorAt(list.count++, color.set(col))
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
    const rot = basis(across, palm, normal.clone().negate())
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
    ball(hand, 0.047, 0.052, 0.028, ink, clothMat, rot)
    // The heel of the glove bridges the rotated palm and the actual sleeve.
    const wrist = vec(hand, out, -0.041)
    ball(wrist, 0.039, 0.044, 0.033, 0x12151c, clothMat, axes(out))
    if (hand.contact > 0.85)
      put(
        floor,
        shadow,
        0xffffff,
        at(0, 0.004, -0.022),
        0.144,
        1,
        0.139,
        axes(normal),
      )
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
    const thumbRoot = at(0.035 * thumb, -0.023, 0)
    const thumbMid = skin(0.049 * thumb, -0.041, 0.015)
    const thumbEnd = skin(0.027 * thumb, -0.064, 0.014)
    bone(thumbRoot, thumbMid, 0.016)
    bone(thumbMid, thumbEnd, 0.014, 0x272d37)
    for (let n = 0; n < 4; n++) {
      const x = (1.5 - n) * thumb * 0.021
      const length = [0.084, 0.091, 0.085, 0.071][n]
      const base = at(x, 0.023, radius ? -0.004 : 0.001)
      const hinge = skin(x, length * 0.52, 0.013)
      const mid = skin(x * 0.99, length * 0.78)
      const pad = skin(x * 0.954, length, 0.01)
      bone(base, hinge, 0.0116, 0x242934)
      if (detailed) {
        bone(hinge, mid, 0.0111, 0x1c222d)
        bone(mid, pad, 0.0104, 0x292f38)
        ball(at(x, 0.023, 0.017), 0.0102, 0.015, 0.009, 0x2f3542, clothMat, rot)
        box(at(x, 0.021, 0.025), 0.012, 0.011, 0.003, 0x484e58, clothMat, rot)
      } else bone(hinge, pad, 0.0111)
    }
    if (!detailed) return
    box(at(0, -0.008, 0.027), 0.049, 0.006, 0.004, 0xc9cfd5, clothMat, rot)
    box(at(0, -0.017, 0.026), 0.046, 0.004, 0.004, accent, clothMat, rot)
    box(at(0, -0.023, 0.024), 0.041, 0.003, 0.003, 0x555c68, clothMat, rot)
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
    put(floor, shadow, 0xffffff, V(x, 0.029, z), 0.95, 1, 1.12, yaw)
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
    ball(collar, 0.112, 0.055, 0.112, ink, clothMat, suit)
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
    put(helmet, kit.shell, 0xffffff, head, 1, 1, 1, face)
    ball(hp(0, -0.129, 0.027), 0.121, 0.022, 0.145, ink, surface, face)
    put(gasket, hard, 0x10121b, head, 1, 1, 1, face)
    put(shield, lens, 0xe8f2ff, head, 1, 1, 1, face)
    box(hp(0, -0.098, 0.184), 0.084, 0.039, 0.015, ink, hard, face)
    if (detailed) {
      box(hp(0, -0.118, 0.181), 0.079, 0.005, 0.013, grey, hard, face)
      box(hp(0, 0.141, 0.042), 0.042, 0.01, 0.027, ink, hard, face)
      box(hp(0, -0.097, 0.192), 0.006, 0.031, 0.004, grey, hard, face)
    }
    for (const i of [-1, 1]) {
      ball(hp(0.139 * i, 0.003, 0.025), 0.008, 0.033, 0.034, ink, hard, face)
      ball(hp(0.146 * i, 0.003, 0.025), 0.004, 0.018, 0.018, steel, hard, face)
      ball(hp(0.151 * i, 0.003, 0.025), 0.003, 0.011, 0.011, rubber, hard, face)
      if (detailed)
        ball(
          hp(0.154 * i, 0.003, 0.025),
          0.002,
          0.005,
          0.005,
          steel,
          hard,
          face,
        )
      if (detailed) {
        for (let k = 0; k < 3; k++)
          box(
            hp(0.022 * i, -0.086 - 0.011 * k, 0.192),
            0.032,
            0.005,
            0.004,
            0x04060a,
            hard,
            face,
          )
        ball(
          hp(0.051 * i, 0.118, 0.058),
          0.026,
          0.014,
          0.039,
          ink,
          surface,
          face,
        )
        box(
          hp(0.052 * i, 0.127, 0.064),
          0.023,
          0.006,
          0.017,
          rubber,
          surface,
          face,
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
        vec(V(heel.x, 0.024, heel.z), toeDir, 0.054),
        0.254,
        1,
        0.409,
        look(toeDir),
      )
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
    rod(pt(0), pt(0.122), 0.034, steel)
    rod(pt(0.01), pt(0.064), 0.04, grey)
    for (let k = 0; k < 6; k++) {
      const a = 0.015 + 0.008 * k
      rod(pt(a), pt(a + 0.0027), 0.041, steel)
    }
    rod(pt(0.096), pt(0.145), 0.058, 0x2a3039)
    rod(pt(0.111), pt(0.117), 0.061, steel)
    rod(pt(0.115), pt(0.311), 0.067, ink)
    rod(pt(0.152), pt(0.254), 0.071, hit ? yellow : team)
    rod(pt(0.228), pt(0.26, -0.156), 0.03, rubber)
    rod(pt(0.256, -0.136), pt(0.26, -0.161), 0.033, grey)
    rod(pt(0.203, -0.053), pt(0.208, -0.096), 0.009, yellow)
    rod(pt(0.287), pt(0.399, 0.01), 0.03, steel)
    rod(pt(0.396, 0.01), pt(0.415, 0.012), 0.036, hit ? 0x30ff84 : yellow)
    for (let k = 0; k < 7; k++) {
      const a = 0.267 + 0.007 * k
      rod(pt(a), pt(a + 0.0035), 0.069, grey)
    }
    rod(pt(0.362), pt(0.39), 0.038, ink)
    for (let n = -1; n <= 1; n += 2) {
      box(pt(0.195, 0.002, n * 0.069), 0.064, 0.025, 0.005, ink)
      for (let j = 0; j < 4; j++)
        box(pt(0.174 + j * 0.014, 0.003, n * 0.072), 0.006, 0.017, 0.005, steel)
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
    tailoring.start(kit)
    index = 0
    time = t
    team = swatch[id]
    accent = detail
    for (const set of sets.values()) set.count = 0
  }
  function end() {
    tailoring.end()
    for (const list of sets.values()) {
      list.instanceMatrix.needsUpdate = true
      list.instanceColor.needsUpdate = true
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
