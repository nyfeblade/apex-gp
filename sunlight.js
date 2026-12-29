import {
  ShaderChunk,
  ShaderLib,
  DepthTexture,
  LinearFilter,
  LessEqualCompare,
  WebGLRenderTarget,
  RedFormat,
} from 'three'
import { V, length, point, sun } from './base.js'

// Fit the static map in the light's own coordinates. A fixed square both
// missed parts of the longer courses and wasted texels above the horizon.
const samples = Array.from({ length: 384 }, (_, i) => point((length * i) / 384))
const up = V(0, 1, 0),
  across = V(),
  vertical = V(),
  along = V()
function axes() {
  along.copy(sun).normalize()
  across.crossVectors(up, along).normalize()
  vertical.crossVectors(along, across)
}

export function fitBackdrop(light) {
  axes()
  const focus = light.target.position
  let left = Infinity,
    right = -Infinity,
    bottom = Infinity,
    top = -Infinity,
    front = -Infinity,
    back = Infinity
  const v = V()
  for (const p of samples) {
    v.subVectors(p, focus)
    const x = v.dot(across),
      y = v.dot(vertical),
      z = v.dot(along)
    left = Math.min(left, x)
    right = Math.max(right, x)
    bottom = Math.min(bottom, y)
    top = Math.max(top, y)
    front = Math.max(front, z)
    back = Math.min(back, z)
  }
  const distance = front + 230
  light.position.copy(focus).addScaledVector(along, distance)
  Object.assign(light.shadow.camera, {
    left: left - 84,
    right: right + 84,
    top: top + 85,
    bottom: bottom - 48,
    near: 1,
    far: distance - back + 125,
  })
  light.shadow.camera.updateProjectionMatrix()
}

// Anchor shadow texels to the ground. Movement smaller than a texel
// shouldn't change which side of a thin suspension rod they sample.
export function followSun(light, p) {
  axes()
  const { camera, mapSize } = light.shadow
  const aim = light.target.position.copy(p)
  const snap = (a, step) => {
    const value = p.dot(a)
    aim.addScaledVector(a, Math.round(value / step) * step - value)
  }
  snap(across, (camera.right - camera.left) / mapSize.x)
  snap(vertical, (camera.top - camera.bottom) / mapSize.y)
  light.position.copy(aim).addScaledVector(along, 148)
}

// A 3x3 box at a fractional texel covers four texels per axis, with
// weights [1-f, 1, 1, f]. Combine adjacent pairs using the GPU's filtered
// depth comparison. Four bilinear lookups preserve all sixteen samples.
const stockShadows = ShaderChunk.shadowmap_pars_fragment
function depthAtlas(light) {
  const { shadow } = light
  const { x, y } = shadow.mapSize
  const depthTexture = new DepthTexture(x, y)
  depthTexture.minFilter = depthTexture.magFilter = LinearFilter
  depthTexture.compareFunction = LessEqualCompare
  shadow.map = new WebGLRenderTarget(x, y, { format: RedFormat, depthTexture })
  shadow.camera.updateProjectionMatrix()
  return depthTexture
}

function filteredSun(key, farSun) {
  const maps = [depthAtlas(key), depthAtlas(farSun)]
  // ShaderLib clones uniform arrays for each new material. The elements
  // stay bound to the two persistent render targets across weather changes.
  for (const { uniforms } of Object.values(ShaderLib))
    if (uniforms.directionalShadowMap) uniforms.circuitDepth = { value: maps }
  ShaderChunk.shadowmap_pars_fragment =
    stockShadows +
    `
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS == 2 && NUM_DIR_LIGHTS == 3
    uniform highp sampler2DShadow circuitDepth[2];
    float sunPCF(highp sampler2DShadow atlas, DirectionalLightShadow light, vec4 projected){
      vec3 p=projected.xyz/projected.w;
      p.z+=light.shadowBias;
      if(p.z>1.||any(greaterThan(abs(p.xy-.5),vec2(.5)))) return 1.;
      vec2 texel=1./light.shadowMapSize;
      vec2 f=fract(p.xy*light.shadowMapSize+.5);
      vec2 a=2.-f, b=1.+f;
      vec2 lo=p.xy+(-1.+1./a-f)*texel;
      vec2 hi=p.xy+(1.+f/b-f)*texel;
      float shade=
        a.x*a.y*texture(atlas,vec3(lo,p.z))+
        b.x*a.y*texture(atlas,vec3(hi.x,lo.y,p.z))+
        a.x*b.y*texture(atlas,vec3(lo.x,hi.y,p.z))+
        b.x*b.y*texture(atlas,vec3(hi,p.z));
      return mix(1.,shade/9.,light.shadowIntensity);
    }
  #endif
  `
}

// The track is the only scene with two shadow casters and a third
// directional fill. Shadow-casting lights are sorted first by Three, in
// insertion order. Treat the two sun lights as one source, using the
// moving map near each player and the static one outside its border.
// Limit the substitution to this exact rig: the stock shader is preserved
// for studio, story and unshadowed passes. Install before shader warm-up.
const stockLighting = ShaderChunk.lights_fragment_begin
export function circuitSun(key, farSun) {
  filteredSun(key, farSun)
  // The pit spotlight stays in the rig to avoid relinking all materials
  // when a crew becomes active. Skip its BRDF while it is switched off.
  const lamp = 'spotLight = spotLights[ i ];'
  const lit = stockLighting.indexOf(lamp)
  const close = stockLighting.indexOf('#pragma unroll_loop_end', lit)
  const endLamp = stockLighting.lastIndexOf('}', close)
  if (lit < 0 || close < 0 || endLamp < lit)
    throw Error('Spotlight shader changed')
  const chunk =
    stockLighting.slice(0, lit + lamp.length) +
    '\n if(any(notEqual(spotLight.color,vec3(0.)))) {' +
    stockLighting.slice(lit + lamp.length, endLamp) +
    '}\n' +
    stockLighting.slice(endLamp)
  const declaration = chunk.indexOf('DirectionalLight directionalLight;')
  const start = chunk.indexOf('#pragma unroll_loop_start', declaration)
  const end =
    chunk.indexOf('#pragma unroll_loop_end', start) +
    '#pragma unroll_loop_end'.length
  if (declaration < 0 || start < 0 || end <= start)
    throw Error('Directional lighting shader changed')
  const sample = (i) => `
    directionalLightShadow=directionalLightShadows[${i}];
    visibility+=weight*sunPCF(circuitDepth[${i}],directionalLightShadow,vDirectionalShadowCoord[${i}]);`
  const direct =
    'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );'
  ShaderChunk.lights_fragment_begin =
    chunk.slice(0, start) +
    `
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS == 2 && NUM_DIR_LIGHTS == 3
    directionalLight=directionalLights[0];
    directionalLight.color+=directionalLights[1].color;
    getDirectionalLightInfo(directionalLight,directLight);
    if(receiveShadow) {
      vec3 local=vDirectionalShadowCoord[0].xyz/vDirectionalShadowCoord[0].w;
      vec2 border=abs(local.xy-.5);
      float outer=smoothstep(.33,.493,max(border.x,border.y));
      if(local.z<0.||local.z>1.)outer=1.;
      float visibility=0.;
      if(outer<1.){
        float weight=1.-outer;
        ${sample(0)}
      }
      if(outer>0.){
        float weight=outer;
        ${sample(1)}
      }
      directLight.color*=visibility;
    }
    ${direct}
    getDirectionalLightInfo(directionalLights[2],directLight);
    ${direct}
  #else
    ${chunk.slice(start, end)}
  #endif
  ` +
    chunk.slice(end)
}
