import assert from 'node:assert/strict'
import fs from 'node:fs'
import { inflateRawSync } from 'node:zlib'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { MeshBVH } from 'three-mesh-bvh'
import { transfer } from './wing-service.js'
import { support, wheelTeam } from './stop-motion.js'
import { V } from './base.js'
import { ease as E } from './pit.js'
// Run from the Apex GP source folder with node wing-check.mjs
const { raw, nodes } = JSON.parse(
  inflateRawSync(fs.readFileSync('media/car.dat')),
)
const bytes = (t) => Uint8Array.from(Buffer.from(t, 'base64')).buffer
const models = []
for (const [name, [a, , , d, f]] of Object.entries(raw)) {
  if (!name.startsWith('Wing')) continue
  const g = new T.BufferGeometry()
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      Float32Array.from(new Int16Array(bytes(a)), (n) => n * 0.0001),
      3,
    ),
  )
  g.setIndex(
    new T.BufferAttribute(
      f === 2 ? new Uint16Array(bytes(d)) : new Uint32Array(bytes(d)),
      1,
    ),
  )
  const [x, y, z] = nodes[name.split('_')[0]] || [0, 0, 0]
  models.push(g.translate(x, y + 0.004, z))
}
// Include the joining plate and mounting tabs in the clearance sweep.
import { cradle } from './wing-contact.js'
cradle(
  {
    box(p, x, y, z) {
      models.push(
        new T.BoxGeometry(x, y, z)
          .translate(p.x, p.y, p.z)
          .deleteAttribute('normal')
          .deleteAttribute('uv'),
      )
    },
    rod(a, b, r) {
      this.box(a, r * 2, r * 2, a.distanceTo(b) * 2)
    },
  },
  V(0, 0.004, 0),
)
const mesh = new MeshBVH(mergeGeometries(models))
const up = V(0, 1, 0)
const rr = (x) => +x.toFixed(3),
  pr = (p) => p.toArray().map(rr).join(' ')
const sample = (a, b, n) =>
  Array.from({ length: n }, (_, i) => a.clone().lerp(b, i / (n - 1)))
// Reconstruction from the live service rig's hips, boot targets, palms
// and rods. The crew clearances use swept capsule approximations of limbs.
// Actual OpenWeld geometry is used for wing/wing and wing/shaft tests.
let t, broken
const score = {}
function report(k, g, what = '') {
  if (g > 0.04) return
  if (!score[k]) score[k] = { gap: Infinity, first: Infinity, last: -Infinity }
  const v = score[k]
  if (g < v.gap) Object.assign(v, { gap: g, when: rr(t), what, broken })
  if (g <= 0) {
    v.first = Math.min(v.first, rr(t))
    v.last = Math.max(v.last, rr(t))
  }
}
const distance = (a, b) =>
  Math.min(
    ...a.pts.map((p) =>
      b.line.closestPointToPoint(p, true, new T.Vector3()).distanceTo(p),
    ),
  ) -
  a.r -
  b.r
function act(x, z, f, lean, h, hands, kneel, { boots }) {
  const r = V(f.z, 0, -f.x),
    hip = V(x, h, z),
    chest = hip
      .clone()
      .addScaledVector(f, lean)
      .addScaledVector(up, Math.sqrt(0.536 ** 2 - lean ** 2))
  const segs = []
  const add = (type, a, b, r) =>
    segs.push({ type, a, b, r, pts: sample(a, b, 8), line: new T.Line3(a, b) })
  add('torso', hip, chest, 0.165)
  const top = chest.clone().addScaledVector(f, 0.17).addScaledVector(up, 0.135)
  add('head', top, top.clone().addScaledVector(up, 0.03), 0.162)
  for (const [i, p] of boots.entries()) {
    const k = i ? 1 : -1
    const a = p.clone().addScaledVector(up, 0.073)
    add(
      'boot',
      a.clone().addScaledVector(f, -0.02),
      a.clone().addScaledVector(f, 0.121),
      0.07,
    )
    const b = hip.clone().addScaledVector(r, k * 0.1)
    const knee = b
      .clone()
      .lerp(a, 0.5)
      .addScaledVector(
        f,
        Math.sqrt(Math.max(0.002, 0.43 ** 2 - 0.25 * b.distanceToSquared(a))),
      )
      .addScaledVector(r, k * 0.055)
    add('thigh', b, knee, 0.082)
    add('leg', knee, a, 0.064)
    const d = chest.clone().addScaledVector(r, k * 0.169)
    add('arm', d, hands[i], 0.063)
  }
  return segs
}
for (broken of [0, 1, 2, 3])
  for (let i = -90; i <= 744; i++) {
    t = i / 120
    const lift = E(t, 0.04, 0.265) * (1 - E(t, 4.96, 5.12)) * 0.105
    const bodies = [],
      tools = []
    const rig = {
      mechanic(...args) {
        bodies.push(act(...args))
      },
      rod(a, b, r) {
        tools.push({
          type: 'rod' + tools.length,
          a,
          b,
          r,
          line: new T.Line3(a, b),
          pts: sample(a, b, 16),
        })
      },
      box() {},
      gun() {
        return [V(), V()]
      },
    }
    support(rig, -1, t, 5.38, lift, 1)
    for (const s of [-1, 1])
      wheelTeam(
        { ...rig, rod() {} },
        {
          front: true,
          s,
          old: { unit: new T.Group() },
          fresh: { unit: new T.Group() },
          real: new T.Group(),
        },
        t,
        lift,
      )
    const { taken, fresh } = transfer(rig, t, lift, broken)
    const actors = {
      jack: bodies[0],
      tyreL: bodies[3],
      tyreR: bodies[6],
      left: bodies[8],
      right: bodies[9],
    }
    if (bodies.length === 11) actors.old = bodies[10]
    for (const who of ['left', 'right', 'old']) {
      if (!actors[who]) continue
      for (const a of actors[who]) {
        if (a.type === 'boot' || a.type === 'leg' || a.type === 'thigh')
          for (const tool of tools) {
            if (tool.a.z > -2.9) continue
            report(
              who + '.' + a.type + '-jack',
              distance(a, tool),
              [pr(a.a), tool.type, pr(tool.a)].join('/'),
            )
          }
        for (const [name, p] of Object.entries(actors)) {
          if (
            name === who ||
            (who === 'old' && (name === 'left' || name === 'right')) ||
            (who === 'right' && name === 'left')
          )
            continue
          for (const b of p) {
            if (
              Math.abs(a.a.z - b.a.z) > 1.15 ||
              Math.abs(a.a.x - b.a.x) > 1.15
            )
              continue
            report(
              who + '-' + name,
              distance(a, b),
              [a.type, b.type, pr(a.a), pr(b.a)].join('/'),
            )
          }
        }
      }
    }
    if (broken === 0 && t < 4.72) {
      for (const [key, off] of [
        ['old', taken],
        ['fresh', fresh],
      ]) {
        off.y += lift
        const check = (s, b) => {
          if (
            b.a.z > off.z - 1.9 ||
            b.a.z < off.z - 3.5 ||
            Math.abs(b.a.x - off.x) > 1.6
          )
            return
          for (const p of b.pts) {
            const q = mesh.closestPointToPoint(
              p.clone().sub(off),
              {},
              0,
              b.r + 0.14,
            )
            if (q)
              report(
                key + 'Wing-' + s,
                q.distance - b.r,
                [b.type, pr(p)].join('/'),
              )
          }
        }
        for (const tool of tools) check('jacksteel', tool)
        for (const [name, p] of Object.entries(actors)) {
          if (
            (key === 'old' && name === 'old') ||
            (key === 'fresh' && (name === 'left' || name === 'right'))
          )
            continue
          for (const b of p) check(name, b)
        }
      }
      if (
        mesh.intersectsGeometry(
          mesh.geometry,
          new T.Matrix4().makeTranslation(
            ...taken.clone().sub(fresh).toArray(),
          ),
        )
      )
        report('Wings', -0.001)
    }
  }
let fast = {},
  ext = {},
  actor
for (broken of [0, 1, 2, 3]) {
  let prev = {}
  const rig = {
    mechanic(x, z, f, lean, h, hands, kneel, { boots }) {
      for (const [i, p] of [...boots, ...hands, V(x, h, z)].entries()) {
        const k = actor + ' ' + i
        const speed = prev[k] ? p.distanceTo(prev[k]) * 120 : 0
        if (speed > (fast[k]?.speed || 0)) fast[k] = { speed, t, broken }
        prev[k] = p
      }
      for (const [i, p] of boots.entries()) {
        const k = actor + ' ' + i
        const L = p
          .clone()
          .add(V(0, 0.094, 0))
          .distanceTo(V(x + (i ? 0.1 : -0.1), h, z))
        if (L > (ext[k]?.L || 0)) ext[k] = { L, t, broken }
      }
      actor++
    },
  }
  for (let n = 0; n < 756; n++) {
    t = n / 120
    actor = 0
    transfer(rig, t, E(t, 0.04, 0.265) * (1 - E(t, 4.96, 5.12)) * 0.105, broken)
  }
}

const peak = Math.max(...Object.values(fast).map((v) => v.speed))
const extension = Math.max(...Object.values(ext).map((v) => v.L))
assert(peak < 10)
assert(extension < 0.91)
for (const [k, v] of Object.entries(score))
  assert(v.gap > 0, k + ' ' + JSON.stringify(v))
console.log(
  'All four damage masks at 120 Hz, peak motion',
  rr(peak),
  'm/s. Jack clearances in mm for removed and replacement wings',
  ...['oldWing-jacksteel', 'freshWing-jacksteel'].map((k) =>
    rr((score[k]?.gap ?? 0.04) * 1000),
  ),
)
