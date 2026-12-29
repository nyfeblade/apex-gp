import * as T from 'three'

// The HDR canvas has an unused alpha channel. Mark the opaque surfaces of
// cars in that same draw, including the dashboard and the mirrors. Alpha on
// the final canvas stays opaque. A separate velocity buffer would duplicate
// every draw and the geometry of both drivers in split screen.
let installed = false
function mark(m) {
  if (!m || m.defines?.APEX_CAR) return
  if (m.transparent) {
    // Blend the LCD, labels and glass normally in RGB. These overlays
    // don't write depth. Keep the coverage of the same surface as depth,
    // otherwise the text moves with the road behind the dashboard.
    if (!m.depthWrite && m.blending === T.NormalBlending) {
      m.blending = T.CustomBlending
      m.blendSrc = m.premultipliedAlpha ? T.OneFactor : T.SrcAlphaFactor
      m.blendDst = T.OneMinusSrcAlphaFactor
      m.blendSrcAlpha = T.ZeroFactor
      m.blendDstAlpha = T.OneFactor
    }
    return
  }
  m.defines = { ...m.defines, APEX_CAR: 1 }
}
export function vehicleMask(root) {
  if (!installed) {
    T.ShaderChunk.opaque_fragment += `
      #if defined(OPAQUE) && defined(APEX_CAR)
        gl_FragColor.a = 0.;
      #endif
    `
    installed = true
  }
  root.traverse(({ material }) => {
    if (Array.isArray(material)) material.forEach(mark)
    else mark(material)
  })
}

const count = 12
function list(make) {
  return Array.from({ length: count }, make)
}
function history() {
  return {
    clock: -1,
    view: -1,
    aspect: 0,
    fov: 0,
    previous: new T.Matrix4(),
    position: new T.Vector3(),
    rotation: new T.Quaternion(),
    rig: list(() => ({ actor: null, world: new T.Matrix4() })),
  }
}

// Transform positions in the current camera's local frame straight into the
// previous frame's clip space. Doing the matrix products in double precision
// avoids subtracting large world positions in the fragment shader.
export function shutter() {
  const road = new T.Matrix4(),
    motion = list(() => new T.Matrix4())
  const centres = list(() => new T.Vector3()),
    axes = list(() => new T.Vector3())
  const modelView = new T.Matrix4(),
    delta = new T.Vector3(),
    extent = new T.Vector2()
  const uniforms = {
    travel: { value: road },
    movement: { value: motion },
    centres: { value: centres },
    axes: { value: axes },
    lensSize: { value: extent },
    exposure: { value: 0 },
    vehicles: { value: 0 },
  }
  const sources = []
  function measure(camera, speed, track) {
    uniforms.exposure.value = 0
    uniforms.vehicles.value = 0
    if (!track || speed <= 0) {
      if (track) sources[track.slot] = null
      else sources.length = 0
      return
    }
    const { view, slot, time, actors } = track
    const h = (sources[slot] ??= history())
    const dt = time - h.clock
    const valid =
      h.view === view &&
      camera.aspect === h.aspect &&
      Math.abs(camera.fov - h.fov) < 2 &&
      dt > 0 &&
      dt <= 0.1 &&
      camera.position.distanceTo(h.position) < 0.68 + 110 * dt &&
      camera.quaternion.angleTo(h.rotation) < 0.24
    const f = camera.projectionMatrix.elements
    extent.set(2 / f[0], 2 / f[5])
    if (valid) {
      // A short sports shutter. Account for real elapsed simulation time
      // independently of the 30, 60 or 120 Hz output cadence.
      uniforms.exposure.value =
        T.MathUtils.smoothstep(speed, 0, 0.22) * Math.min(0.9, 0.0042 / dt)
      road.multiplyMatrices(h.previous, camera.matrixWorld)
    }
    let n = 0
    for (let i = 0; i < count; i++) {
      const actor = actors[i],
        last = h.rig[i]
      if (!actor?.root.visible) {
        last.actor = null
        continue
      }
      const world = actor.car.matrixWorld
      modelView.multiplyMatrices(camera.matrixWorldInverse, world)
      centres[n].set(0, 0.46, -0.08).applyMatrix4(modelView)
      axes[n].setFromMatrixColumn(modelView, 2).normalize()
      // A single car can jump on recovery or reappear at a pit exit.
      const a = world.elements,
        b = last.world.elements
      delta.set(a[12] - b[12], a[13] - b[13], a[14] - b[14])
      // The ellipsoid tested below has a maximum radius of 4.35 m.
      // A centre farther behind the eye cannot win a visible pixel.
      if (centres[n].z > 4.36) {
        last.world.copy(world)
        last.actor = actor
        continue
      }
      if (valid && last.actor === actor && delta.length() < 0.68 + 110 * dt) {
        motion[n]
          .multiplyMatrices(h.previous, last.world)
          .multiply(modelView.invert())
      } else motion[n].copy(camera.projectionMatrix)
      last.world.copy(world)
      last.actor = actor
      n++
    }
    uniforms.vehicles.value = n
    h.clock = time
    h.view = view
    h.aspect = camera.aspect
    h.fov = camera.fov
    h.previous.multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    )
    h.position.copy(camera.position)
    h.rotation.copy(camera.quaternion)
  }
  return { uniforms, measure }
}

export const exposureShader = `
 uniform mat4 travel, movement[${count}];
 uniform vec3 centres[${count}],axes[${count}];
 uniform int vehicles;
 uniform float exposure;
 uniform vec2 lensSize;

 vec2 shutterSpan(vec2 uv,float d,float coverage){
    if(exposure<=0.) return vec2(0.);
    vec3 viewPoint=vec3((uv-.5)*lensSize,-1.)*d;
    vec4 old=travel*vec4(viewPoint,1.);
    if(coverage<.5){
       // Only car pixels do this lookup. Measure along and across a long,
       // narrow open-wheel chassis so cars running abreast stay distinct.
       int id=0;
       float best=2.3;
       for(int i=0;i<${count};i++){
         if(i>=vehicles)break;
         vec3 dp=viewPoint-centres[i];
         float along=dot(dp,axes[i]);
         float metric=dot(dp,dp)-.878*along*along;
         if(metric<best){id=i;best=metric;}
       }
       if(best>=2.3)return vec2(0.);
       old=movement[id]*vec4(viewPoint,1.);
    }
    if(old.w<=.1)return vec2(0.);
    vec2 drift=(.5*old.xy/old.w+.5-uv)*exposure;
    // Limit the exposure across cuts, contact jolts and very close walls.
    vec2 size=drift*dims/dims.y;
    drift*=inversesqrt(1.+dot(size,size)*1681.);
    return drift*smoothstep(.39,1.25,length(drift*dims));
 }
`
