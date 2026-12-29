import * as T from 'three'

// One 24 cm square of rain. Intersecting caps coalesce instead of adding
// their heights. Wrap across both axes before filtering to avoid tile seams.
function makeDrops() {
  const n = 512,
    mask = n - 1
  const height = new Float32Array(n * n)
  let seed = 25713
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  function cap(x0, y0, r, stretch, lean) {
    const ry = r * stretch
    for (let y = Math.ceil(y0 - ry); y <= y0 + ry; y++) {
      const v = (y - y0) / ry
      const radius = r * (0.99 + 0.18 * v)
      const x1 = x0 + lean * v
      for (let x = Math.ceil(x1 - radius); x <= x1 + radius; x++) {
        const u = (x - x1) / radius
        const q = 1 - u * u - v * v
        if (q <= 0) continue
        const i = (y & mask) * n + (x & mask)
        height[i] = Math.max(height[i], Math.sqrt(q) * r * 0.81)
      }
    }
  }
  for (let i = 0; i < 3300; i++) {
    const x = n * rand(),
      y = n * rand(),
      r = 0.6 + 3.91 * rand() ** 4
    const long = rand() < 0.073 ? 1 + rand() * 4 : 1 + rand() * 0.45
    cap(x, y, r, long, (rand() - 0.5) * 0.52 * r)
    if (long > 1.6)
      for (let j = 1; j < 4; j++)
        cap(
          x + (rand() - 0.5) * r * 0.91,
          y - r * (long + 1.54 * j),
          r * (0.68 - j * 0.15),
          1.7,
          0,
        )
  }
  const out = new Uint8ClampedArray(n * n * 4)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x
      const dx =
        height[y * n + ((x - 1) & mask)] - height[y * n + ((x + 1) & mask)]
      const dy = height[(i - n) & (n * n - 1)] - height[(i + n) & (n * n - 1)]
      const k = 127 / Math.hypot(dx, dy, 1.6)
      out[4 * i] = 128 + dx * k
      out[4 * i + 1] = 128 + dy * k
      out[4 * i + 2] = height[i] * 207
      out[4 * i + 3] = height[i] * 50
    }
  const tex = new T.DataTexture(new Uint8Array(out.buffer), n, n)
  tex.name = 'Rain on lacquer'
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}
let shared
export function rainTexture() {
  return (shared ??= makeDrops())
}
const declarations = `
  varying vec3 shellPoint;
  varying vec3 shellNormal;
  uniform mat3 normalMatrix;
  uniform sampler2D showerMap;
  uniform vec3 runoff;
  uniform float damp;
`
const sample = `
  float sheen=damp*smoothstep(-.52,.37,shellNormal.y);
  float glimmer=0.;
  float drops=0.;
  diffuseColor.rgb*=1.-.05*sheen;
  roughnessFactor*=1.-.205*sheen;
  if(damp>.5 && vViewPosition.z<4.5) {
    // Project across seams in the mould, not across seams in the artwork.
    // The principal axis along a car is +Z from nose to exhaust.
    vec3 n2=shellNormal*shellNormal;
    vec3 w=n2*n2;
    w/=max(.00001,w.x+w.y+w.z);
    vec3 q=shellPoint*4.13+vec3(runoff.z,.47,.93);
    vec4 top=texture2D(showerMap,q.xz);
    vec4 flank=texture2D(showerMap,q.yz);
    vec4 faceDrop=texture2D(showerMap,vec2(q.x,-q.y));
    vec3 gradTop=vec3(top.r,128./255.,top.g)-vec3(128./255.);
    vec3 gradSide=vec3(128./255.,flank.rg)-vec3(128./255.);
    vec3 gradFace=vec3(faceDrop.r-128./255.,128./255.-faceDrop.g,0.);
    vec3 slope=(gradTop*w.y+gradSide*w.x+gradFace*w.z)*2.;
    vec2 lens=top.ba*w.y+flank.ba*w.x+faceDrop.ba*w.z;
    // A second, elongated population drains aft under aerodynamic load.
    // Distance is recorded in replay, so a reverse seek restores the film.
    float swept=q.z*.153-runoff.y;
    vec4 over=texture2D(showerMap,vec2(q.x*1.31,swept));
    vec4 downSide=texture2D(showerMap,vec2(q.y*1.31,swept+.37));
    vec4 flow=mix(over,downSide,w.x);
    float wind=runoff.x*(1.-w.z);
    vec2 run=flow.rg*2.-256./255.;
    slope=mix(slope, vec3(run.x*(1.-w.x),run.x*w.x,.18*run.y),.79*wind);
    lens=mix(lens,flow.ba,.83*wind);
    float nearField=1.-smoothstep(.92,4.2,length(vViewPosition));
    vec3 wetNormal=normalMatrix*slope;
    wetNormal-=normal*dot(wetNormal,normal);
    drops=sheen*nearField*lens.x;
    vec3 dropNormal=normalize(normal+wetNormal*(.87*sheen*nearField));
    float edgeDrop=clamp(length(wetNormal),.0,1.)*nearField;
    vec3 skyDir=mat3(viewMatrix)*vec3(-.345,.913,.211);
    glimmer=sheen*edgeDrop*(.024+.48*max(0.,dot(wetNormal,skyDir)))*(1.-.33*wind);
    float caustic=max(0.,lens.y-.44)*drops;
    diffuseColor.rgb*=1.-.33*drops+.43*caustic;
    #ifdef USE_CLEARCOAT
      clearcoatNormal=normalize(clearcoatNormal+dropNormal-normal);
      normal=normalize(mix(normal,dropNormal,.43));
    #else
      normal=dropNormal;
    #endif
  }
`
export function rainSkin() {
  const damp = { value: 0 },
    showerMap = { value: null }
  function wet(on) {
    damp.value = +on
    if (on && !showerMap.value) showerMap.value = rainTexture()
  }
  function car(seed, field) {
    const dirt = { value: 0 }
    const runoff = { value: new T.Vector3(0, 0, (seed * 0.618034) % 1) }
    function update(speed, driver) {
      const v = runoff.value
      v.x = T.MathUtils.smoothstep(Math.abs(speed), 0.3, 52)
      v.y = ((driver?.s || 0) * 0.009) % 1
      // Unwrapped distance includes earlier laps and can be scrubbed
      // backwards during a replay. Tyre changes leave bodywork dirty.
      dirt.value = 1 - Math.exp(-Math.max(0, driver?.s || 0) / 11000)
      if (!driver) field?.reset()
    }
    function coat(shader) {
      Object.assign(shader.uniforms, { runoff, showerMap, damp })
      shader.vertexShader =
        'varying vec3 shellPoint; varying vec3 shellNormal;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nshellPoint=position; shellNormal=normal;',
        )
      shader.fragmentShader =
        declarations +
        shader.fragmentShader
          .replace(
            '#include <lights_physical_fragment>',
            sample + '\n#include <lights_physical_fragment>',
          )
          .replace(
            '#include <opaque_fragment>',
            `
       outgoingLight+=glimmer*(vec3(.32,.39,.49)+outgoingLight*.34);
       #include <opaque_fragment>`,
          )
    }
    return { update, coat, dirt, field }
  }
  return {
    car,
    wet,
    get active() {
      return damp.value > 0
    },
  }
}
