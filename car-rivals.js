// A field of cars shares the clean moulds. Punctures, broken wings,
// suspension articulation and impact deformation still get private buffers.
import * as T from 'three'
import { resin } from './car-finish.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { gripPads, racingSleeves } from './drivers-arms.js'
import { mesh, clamp } from './base.js'

// Merge the unlettered pieces by mechanical assembly. Pack finish data
// alongside the occlusion colour so an alloy axle, the painted air box
// and the carbon tray can share a draw without sharing a surface.
export function rivalBatches(parts, finishes, vinyl, near) {
  const batches = {},
    layers = []
  for (const [key, g] of Object.entries(parts)) {
    const [assembly, type] = key.split('_')
    if (near && (type === 'Hands' || type === 'Yoke')) continue
    if (vinyl[type] || type === 'Rubber' || type === 'Tail') {
      layers.push([key, assembly, type, g])
      continue
    }
    const material = finishes[type]
    const carbon = type === 'Carbon' || type === 'Aero' || type === 'CarbonEdge'
    const geo = g.clone(),
      { position: p, color: c } = geo.attributes
    const spec = new Uint8Array(p.count * 3)
    for (let i = 0; i < p.count; i++) {
      const x = Math.abs(p.getX(i)),
        y = p.getY(i),
        z = p.getZ(i)
      const inlet =
        type === 'Ink' &&
        z > 0.18 &&
        z < 0.314 &&
        y > 0.765 &&
        y < 1.045 &&
        x < 0.168 &&
        (z < 0.29 || y < 1.02 || x > 0.021)
      const lacquer = type === 'Scarlet' || inlet
      const surface = lacquer ? finishes.Scarlet : material
      spec[3 * i] = Math.round(surface.roughness * 255)
      spec[3 * i + 1] = Math.round(surface.metalness * 255)
      spec[3 * i + 2] = lacquer ? 255 : carbon ? 127 : 0
      if (!lacquer) {
        const col = material.color,
          v = c.getX(i)
        c.setXYZ(i, v * col.r, v * col.g, v * col.b)
      }
    }
    geo.setAttribute('finish', new T.BufferAttribute(spec, 3, true))
    ;(batches[assembly] ??= []).push(geo)
  }
  for (const [name, list] of Object.entries(batches))
    layers.push([name, name, null, mergeGeometries(list)])
  return new Map(layers.map(([key, name, type, g]) => [key, { name, type, g }]))
}

export function chassisMaterial(team, carbon) {
  const m = new T.MeshStandardMaterial({
    vertexColors: true,
    map: carbon.map,
    envMapIntensity: 0.84,
  })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.teamColour = { value: new T.Color(team) }
    shader.vertexShader =
      'attribute vec3 finish; varying vec3 trim; varying vec3 carbonPoint;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      trim=finish;
      carbonPoint=position;
    `,
      )
    shader.fragmentShader =
      'varying vec3 trim; varying vec3 carbonPoint; uniform vec3 teamColour;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        float fibre = step(.25,trim.z)-step(.75,trim.z);
        float twill = fibre*(texture2D(map,vMapUv).r-.46);
        float tray=fibre*(1.-smoothstep(.119,.164,carbonPoint.y)) *
             smoothstep(-1.15,-.7,carbonPoint.z)*(1.-smoothstep(1.28,1.77,carbonPoint.z));
        float recess=tray*(1.-smoothstep(.55,.98,abs(carbonPoint.x)));
        diffuseColor.rgb=mix(vec3(1.-.21*fibre+1.24*twill),teamColour,step(.75,trim.z));
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor*(trim.x+.213*tray-.226*twill),.12,1.);
      `,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
        float metalnessFactor=trim.y;
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        ${resin}
        #include <opaque_fragment>
      `,
        )
  }
  return m
}

// Exterior cockpit. Millimetre coordinates use the same column rake,
// wrist anchor and grip centres as the player's instruments.
function cockpitGeometry(vacant) {
  const pieces = [],
    lining = []
  const shadow = 0x101219,
    graphite = 0x222732,
    bolt = 0x676d79
  function part(g, color, x, y, z, group = pieces) {
    if (g.index) g = g.toNonIndexed()
    g.translate(x, y, z)
    const c = new T.Color(color)
    const data = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < data.length; i += 3) c.toArray(data, i)
    g.setAttribute('color', new T.BufferAttribute(data, 3))
    group.push(g)
  }
  const box = (x, y, z, w, h, d, r, col, group) =>
    part(new RoundedBoxGeometry(w, h, d, 1, r), col, x, y, z, group)
  const disc = (x, y, z, r, d, col) =>
    part(new T.CylinderGeometry(r, r, d, 9).rotateX(Math.PI / 2), col, x, y, z)
  box(0, 0, 0, 210, 144, 34, 8, graphite)
  box(0, 13, 18, 140, 86, 6, 3, shadow)
  box(0, 13, 21, 133, 78, 1, 0.5, 0x0a1524)
  box(0, 65, 18, 146, 10, 6, 3, shadow)
  for (let j = -6; j <= 6; j++)
    disc(j * 10, 65, 22, 3, 2, j < 0 ? 0x39c489 : j < 4 ? 0xbc2832 : 0x493ca2)
  for (const s of [-1, 1]) {
    box(145 * s, 0, 2, 36, 135, 45, 15, shadow)
    box(116 * s, 29, -35, 43, 22, 7, 3, graphite)
    for (const h of [-1, 1]) {
      box(119 * s, 55 * h, 0, 66, 33, 32, 8, graphite)
      disc(94 * s, 53 * h, -17, 4, 2, bolt)
    }
    for (let i = 0; i < 4; i++)
      disc(
        s * 88,
        46 - 28 * i,
        20,
        9,
        7,
        [0xcb2435, 0x229ace, 0xeeb338, 0x34b888][i],
      )
    disc(s * 44, -46, 22, 16, 13, bolt)
    disc(s * 44, -46, 26, 14, 9, shadow)
    box(232 * s, 474, -193, 43, 251, 564, 17, graphite, lining)
    box(224 * s, 573, -192, 35, 58, 532, 12, shadow, lining)
  }
  disc(0, -45, 20, 15, 13, shadow)
  if (!vacant) pieces.push(gripPads().toNonIndexed())
  box(0, 336, -201, 457, 67, 564, 18, shadow, lining)
  box(0, 492, -512, 475, 214, 81, 25, shadow, lining)
  box(0, 473, 64, 334, 175, 219, 58, 0x14161d, lining)
  part(
    new T.CylinderGeometry(28, 33, 104, 15).rotateX(Math.PI / 2 - 0.275),
    graphite,
    0,
    632,
    -455,
    lining,
  )
  return { rim: mergeGeometries(pieces), lining: mergeGeometries(lining) }
}

const wheels = new Map()
export function rivalDriver(car, team, badges, number, vacant = false) {
  // The car on stands in the garage has no driver. Fingertips are
  // attached to the rim in the racing model, so use a bare rim here.
  if (!wheels.has(vacant)) wheels.set(vacant, cockpitGeometry(vacant))
  const wheel = wheels.get(vacant)
  const root = new T.Group(),
    mount = new T.Group()
  root.scale.setScalar(0.001)
  car.add(root)
  root.add(mount)
  mount.position.set(0, 619, -397)
  mount.rotation.x = -0.275
  const material = (wheel.material ??= new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.58,
    metalness: 0.19,
  }))
  const pivot = mesh(mount, wheel.rim, material)
  pivot.name = 'Race steering'
  pivot.castShadow = pivot.receiveShadow = true
  mesh(root, wheel.lining, material).receiveShadow = true
  const pose = vacant ? null : racingSleeves(mount, team, badges, number)
  return (p, angle, distance) => {
    root.visible = distance <= 26
    if (!root.visible) return
    const turn =
      (1 - T.MathUtils.smoothstep(distance, 10, 16)) *
      clamp(
        Number.isFinite(p?.wheelAngle) ? p.wheelAngle : angle * 7.5,
        -1.94,
        1.94,
      )
    pivot.rotation.z = turn
    pose?.(turn)
  }
}
