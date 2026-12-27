import * as T from 'three'
import { V, sun, road, paint, tile } from './base.js'

// Keep the original day materials intact. Weather shaders are only allocated
// when requested, including a local plane for reflections in standing water.
function wetTrack(dry, projection, texture, shimmer, reflection) {
  const mat = dry.clone()
  mat.normalScale.multiplyScalar(0.55)
  mat.envMapIntensity = 0.42
  mat.customProgramCacheKey = () => 'apex-wet-tarmac-1'
  mat.onBeforeCompile = (s, renderer) => {
    dry.onBeforeCompile(s, renderer)
    Object.assign(s.uniforms, {
      rainMatrix: { value: projection },
      wetImage: texture,
      rainTime: shimmer,
      reflectionAmount: reflection,
    })
    s.vertexShader =
      'varying vec3 worldRoad;\n' +
      s.vertexShader.replace(
        '#include <project_vertex>',
        `
      worldRoad=(modelMatrix*vec4(transformed,1.)).xyz;
      #include <project_vertex>`,
      )
    s.fragmentShader =
      `
      varying vec3 worldRoad;
      uniform float rainTime,reflectionAmount;
      uniform mat4 rainMatrix;
      uniform sampler2D wetImage;
      float rainSeed(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float waterNoise(vec2 x){
        vec2 b=floor(x),a=fract(x);a=a*a*(3.-2.*a);
        return mix(mix(rainSeed(b),rainSeed(b+vec2(1,0)),a.x),mix(rainSeed(b+vec2(0,1)),rainSeed(b+1.),a.x),a.y);
      }
      vec2 drops(vec2 p){
        vec2 b=floor(p),a=fract(p)-.5;
        float h=rainSeed(b);
        a+=vec2(.23*sin(h*69.),.21*cos(h*92.));
        float ft=fract(h+rainTime*2.28);
        float radius=length(a);
        float ripple=radius-ft*.26;
        return a*12.*exp(-abs(ripple)*39.)*cos(ripple*89.)*(1.-ft)*smoothstep(.07,.68,h);
      }
    ` + s.fragmentShader
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <metalnessmap_fragment>',
        `
      #include <metalnessmap_fragment>
      float filmNoise=.75*waterNoise(worldRoad.xz*.41)+.25*waterNoise(worldRoad.xz*2.34);
      float pool=smoothstep(.27,.81,filmNoise)*(1.-.66*build);
      float depthRain=distance(worldRoad,cameraPosition);
      diffuseColor.rgb*=vec3(.42,.45,.48)*(1.-pool*.43);
      roughnessFactor=mix(.44,.195,pool);
      metalnessFactor=.055;
    `,
      )
      .replace(
        '#include <opaque_fragment>',
        `
      vec3 away=normalize(cameraPosition-worldRoad);
      float fresnel=pow(1.-abs(away.y),3.);
      vec4 reflected=rainMatrix*vec4(worldRoad,1.);
      vec2 uvWater=.5+.5*reflected.xy/max(.01,reflected.w);
      float border=min(min(uvWater.x,uvWater.y),min(1.-uvWater.x,1.-uvWater.y));
      vec2 chop=texture2D(raceN,vMapUv*.47).xy-.5;
      vec2 speck=vec2(0.);
      if(depthRain<12.){
        vec2 rainUV=mat2(.866,.5,-.5,.866)*worldRoad.xz;
        speck=(drops(rainUV*4.75)+drops(worldRoad.xz*6.)*.62)*(1.-smoothstep(3.,12.,depthRain));
      }
      vec2 wiggle=(chop+speck*.11)*vec2(.027,.089);
      uvWater=clamp(uvWater+wiggle*(1.45-pool),.002,.998);
      float blade=.012-.008*pool;
      vec3 colourWet=texture2D(wetImage,uvWater).rgb*.42;
      colourWet+=.29*texture2D(wetImage,uvWater+vec2(0.,blade)).rgb;
      colourWet+=.29*texture2D(wetImage,uvWater-vec2(0.,blade)).rgb;
      float valid=reflectionAmount*smoothstep(0.,.055,border)*(1.-smoothstep(24.,62.,depthRain));
      vec3 waterSky=vec3(.245,.31,.375);
      vec3 mirrorColour=mix(waterSky,colourWet,valid);
      float film=clamp((.08+.48*fresnel)*(.58+pool*.68),.04,.61);
      outgoingLight=mix(outgoingLight,mirrorColour,film)+length(speck)*.021;
      #include <opaque_fragment>
    `,
      )
  }
  return mat
}

// Reproject the scene into a small texture about the local tangent. Oblique
// near clipping excludes objects underneath the road on banks and hills.
function glass(scene, renderer, hidden) {
  // Preserve the last valid reflection per driver so the slower reflection
  // pass can run at its own cadence, even when the cars are far apart.
  const views = [0, 1].map((i) => ({
    target: new T.WebGLRenderTarget(512, 288, { type: T.HalfFloatType }),
    projection: new T.Matrix4(),
    last: -1,
    fov: 0,
    aspect: 0,
  }))
  const texture = { value: views[0].target.texture }
  const cam = new T.PerspectiveCamera(),
    matrix = new T.Matrix4(),
    plane = new T.Plane()
  const clip = new T.Vector4(),
    corner = new T.Vector4(),
    dir = V(),
    eye = V()
  const amount = { value: 0 }
  function render(source, frame, time, quality) {
    if (quality < 2) {
      amount.value = 0
      return
    }
    const view = views[frame?.local && frame.player.seat === 1 ? 1 : 0]
    const { target, projection } = view
    texture.value = target.texture
    if (
      Math.abs(time - view.last) < 0.038 &&
      amount.value &&
      Math.abs(view.fov - source.fov) < 1.5 &&
      view.aspect === source.aspect
    ) {
      matrix.copy(projection)
      return
    }
    const ref = road(frame?.player?.s ?? -166)
    const { p, u } = ref
    plane.setFromNormalAndCoplanarPoint(u, p)
    const height = plane.distanceToPoint(source.position)
    if (height < 0.18 || height > 14) {
      amount.value = 0
      return
    }
    source.updateWorldMatrix(true, false)
    source.getWorldDirection(dir).reflect(u)
    cam.position.copy(source.position).addScaledVector(u, -2 * height)
    cam.up.set(0, 1, 0).applyQuaternion(source.quaternion).reflect(u)
    cam.lookAt(eye.copy(cam.position).add(dir))
    cam.updateMatrixWorld()
    cam.projectionMatrix.copy(source.projectionMatrix)
    matrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    plane.applyMatrix4(cam.matrixWorldInverse)
    clip.set(...plane.normal.toArray(), plane.constant)
    const pmat = cam.projectionMatrix.elements
    corner.set(
      (Math.sign(clip.x) + pmat[8]) / pmat[0],
      (Math.sign(clip.y) + pmat[9]) / pmat[5],
      -1,
      (1 + pmat[10]) / pmat[14],
    )
    clip.multiplyScalar(2 / clip.dot(corner))
    pmat[2] = clip.x
    pmat[6] = clip.y
    pmat[10] = clip.z + 1
    pmat[14] = clip.w
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    const save = renderer.getRenderTarget(),
      shadows = renderer.shadowMap.autoUpdate
    const active = hidden.filter((o) => o.visible)
    try {
      for (const object of active) object.visible = false
      renderer.shadowMap.autoUpdate = false
      renderer.setRenderTarget(target)
      renderer.render(scene, cam)
      amount.value = 1
      view.last = time
      view.fov = source.fov
      view.aspect = source.aspect
      projection.copy(matrix)
    } finally {
      renderer.setRenderTarget(save)
      renderer.shadowMap.autoUpdate = shadows
      for (const object of active) object.visible = true
    }
  }
  return { render, matrix, texture, amount }
}

function showers(scene) {
  let seed = 728
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const seeds = [],
    count = 15800
  for (let i = 0; i < count; i++) {
    const a = rand(),
      b = rand(),
      c = rand()
    seeds.push(a, b, c, 0, a, b, c, 1)
  }
  const cloud = new T.BufferGeometry()
  cloud.setAttribute(
    'position',
    new T.InterleavedBufferAttribute(
      new T.InterleavedBuffer(new Float32Array(seeds), 4),
      3,
      0,
    ),
  )
  cloud.setAttribute(
    'end',
    new T.InterleavedBufferAttribute(cloud.attributes.position.data, 1, 3),
  )
  const uniforms = {
    clock: { value: 0 },
    ground: { value: 0 },
    motion: { value: V() },
  }
  const lines = new T.LineSegments(
    cloud,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `uniform float clock,ground;uniform vec3 motion;attribute float end;varying float opacity;
    void main(){
      float seed=position.x*144.;
      vec3 wind=vec3(-2.25+cos(seed)*.37,-11.-4.*position.z,1.43);
      vec3 span=vec3(36.,16.,36.);
      vec3 d=mod(position*span+wind*clock-cameraPosition+span*.5,span)-span*.5;
      vec3 drop=cameraPosition+d;
      float distanceRain=length(d);
      opacity=(.16+.15*position.x)*(.25+.75*end)
        *smoothstep(.85,2.2,distanceRain)*(1.-smoothstep(8.,17.,distanceRain))
        *smoothstep(ground,ground+.26,drop.y);
      drop+=(.5-end)*(wind-motion)*(.006+.007*position.y);
      gl_Position=projectionMatrix*viewMatrix*vec4(drop,1.);
    }`,
      fragmentShader: `varying float opacity;void main(){
      gl_FragColor=vec4(.72,.82,.91,opacity);
      #include <colorspace_fragment>
    }`,
    }),
  )
  lines.frustumCulled = false
  lines.renderOrder = 3
  scene.add(lines)
  // Two sheets of atomized water from each rear tyre. The plume expands
  // along the wake and falls off quickly at low speeds.
  const geo = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1))
  const trailSeeds = new Float32Array(32 * 70 * 4)
  for (let i = 0; i < trailSeeds.length; i++) trailSeeds[i] = rand()
  const positions = new T.InstancedBufferAttribute(
    new Float32Array(trailSeeds.length),
    4,
  ).setUsage(T.DynamicDrawUsage)
  const wakes = new T.InstancedBufferAttribute(
    new Float32Array(trailSeeds.length),
    4,
  ).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('spray', new T.InstancedBufferAttribute(trailSeeds, 4))
  geo.setAttribute('source', positions)
  geo.setAttribute('wake', wakes)
  // Several overlapping scales of turbulence break up the sheet into mist.
  const turbulence = tile(
    paint(
      256,
      256,
      (c, w, h) => {
        const pix = c.createImageData(w, h)
        for (let size = 8; size <= 256; size *= 2) {
          const field = Array.from({ length: size * size }, rand)
          const at = (x, y) => field[(y % size) * size + (x % size)]
          for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) {
              const u = (x * size) / w,
                v = (y * size) / h,
                i = Math.floor(u),
                j = Math.floor(v)
              const a = u - i,
                b = v - j
              const n =
                (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) +
                (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b
              const k = 4 * (y * w + x)
              pix.data[k] += n * 56 * (1.15 - size / 512)
              pix.data[k + 3] = 255
            }
        }
        c.putImageData(pix, 0, 0)
      },
      true,
    ),
  )
  uniforms.mistNoise = { value: turbulence }
  const spray = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      vertexShader: `
      attribute vec4 spray,source,wake;
      uniform float clock;
      varying vec2 local;varying vec2 cloudUV;
      varying float strength;
      void main(){
        float age=fract(spray.x+clock*(1.24+spray.y*.41));
        float speed=source.w;
        vec3 pos=source.xyz;
        pos+=wake.xyz*(1.77+speed*age*(.20+.28*spray.z));
        float spread=.8+(spray.y-.58)*age*4.87;
        pos+=vec3(-wake.z,0.,wake.x)*sign(wake.w)*spread;
        pos.y+=.21+age*(.54+spray.w*2.05)*min(1.,speed/39.);
        float size=(.51+age*(2.2+spray.y*3.1));
        vec4 projected=viewMatrix*vec4(pos,1.);
        projected.xy+=position.xy*size*vec2(.84,1.12);
        gl_Position=projectionMatrix*projected;
        local=position.xy*2.;
        cloudUV=position.xy*.61+spray.zw*2.+vec2(.11*age,.62*age);
        strength=.142*abs(wake.w)*smoothstep(3.,54.,speed)*(1.-age*age)*smoothstep(.6,3.5,-projected.z);
      }`,
      fragmentShader: `
      varying vec2 local;varying vec2 cloudUV;uniform sampler2D mistNoise;varying float strength;
      void main(){
        float d=dot(local,local);
        if(d>1.)discard;
        float density=smoothstep(.36,.81,texture2D(mistNoise,cloudUV).r);
        float a=(1.-smoothstep(0.,1.,d))*strength*(.26+1.05*density);
        gl_FragColor=vec4(.59,.64,.71,a);
        #include <colorspace_fragment>
      }`,
    }),
  )
  spray.frustumCulled = false
  spray.renderOrder = 2
  scene.add(spray)
  const motion = [0, 1].map(() => ({ prior: V(), velocity: V(), time: -1 }))
  const speed = V()
  function animate(cam, r, time, dt, quality) {
    const state = motion[r?.local && r.player.seat === 1 ? 1 : 0]
    const { prior } = state
    if (time !== state.time) {
      speed.subVectors(cam.position, prior)
      if (dt > 0 && speed.length() < dt * 115) speed.divideScalar(dt)
      else speed.set(0, 0, 0)
      state.velocity.lerp(speed, 0.51)
      prior.copy(cam.position)
      state.time = time
    }
    uniforms.motion.value.copy(state.velocity)
    uniforms.clock.value = time
    uniforms.ground.value = road(r?.player?.s ?? 0).p.y
    cloud.setDrawRange(0, [6000, 10500, count][quality] * 2)
    const particles = [34, 50, 70][quality]
    let n = 0
    for (const c of r?.cars || []) {
      if (c.cleared || c.finish || c.v < 4) continue
      const { p, f, u } = road(c.s, c.x)
      if (p.distanceToSquared(cam.position) > 118 * 118) continue
      f.negate().applyAxisAngle(
        u,
        -(c.angle || 0) - (c.slip || 0) - (c.rotation || 0),
      )
      // Wake sign selects the tyre. Its magnitude normalizes the spray
      // density across particle budgets.
      for (let j = 0; j < particles && n < positions.count; j++) {
        positions.setXYZW(n, p.x, p.y, p.z, c.v)
        wakes.setXYZW(n++, f.x, f.y, f.z, (j % 2 ? 1 : -1) * (30 / particles))
      }
    }
    geo.instanceCount = n
    positions.needsUpdate = wakes.needsUpdate = true
  }
  return { lines, spray, animate }
}
function atmosphere(day, storm) {
  const m = day.clone()
  m.uniforms = day.uniforms
  const grade = storm
    ? `
    float haze=smoothstep(.025,.33,angle);
    float grey=dot(field,vec3(.28,.57,.15));
    float deck=dot(cloud,vec3(.28,.57,.15));
    vec3 front=mix(vec3(.315,.371,.429),vec3(.063,.088,.12),smoothstep(.43,.83,altitude));
    float layering=clamp(.48+.94*(grey-.5)+.86*(deck-.6),.08,.91);
    col=mix(vec3(.29,.34,.392),front*(.65+.84*layering),haze);
    col=mix(col,field*vec3(.53,.59,.69),.32*(1.-haze));
  `
    : `
    vec3 evening=mix(vec3(1.28,.56,.257),vec3(.445,.247,.243),smoothstep(.034,.29,d.y));
    evening=mix(evening,vec3(.046,.103,.224),smoothstep(.18,.82,d.y));
    float detail=dot(field,vec3(.28,.57,.15))+.57*dot(cloud,vec3(.28,.57,.15));
    col=evening*(.53+.66*detail)+field*vec3(.245,.185,.17);
    col=mix(field*vec3(1.41,.88,.78)+vec3(.14,.079,.046),col,smoothstep(.065,.206,d.y));
    col+=vec3(1.,.472,.115)*(.018/(.003+dist*dist)+.37*exp(-dist*3.1));
    col+=vec3(11.,8.2,3.7)*(1.-smoothstep(.013,.016,dist));
  `
  m.fragmentShader = m.fragmentShader.replace(
    'gl_FragColor=vec4(col,1.);',
    grade + '\n gl_FragColor=vec4(col,1.);',
  )
  return m
}

export function weather(
  scene,
  renderer,
  { key, fill, bounce, farSun },
  tex,
  eyes,
) {
  const lights = [key, farSun, fill, bounce]
  const day = {
    farPosition: farSun.position.clone(),
    source: sun.clone(),
    light: lights.map((m) => [m.color.clone(), m.intensity]),
    ground: fill.groundColor.clone(),
    density: scene.fog.density,
    fog: scene.fog.color.clone(),
    probe: scene.environmentIntensity,
    ev: renderer.toneMappingExposure,
  }
  const sky = [],
    roads = [],
    stripes = [],
    ocean = []
  scene.traverse((o) => {
    const m = o.material
    if (!m) return
    if (m.uniforms?.pano && m.uniforms?.sun) sky.push([o, m])
    else if (m.uniforms?.time && m.uniforms?.sun) ocean.push([o, m])
    else if (m.map === tex.road && m.normalMap === tex.bump) roads.push([o, m])
    else if (m.map === tex.pits && m.normalMap === tex.bump)
      stripes.push([o, m])
  })
  let active = 0,
    water = null,
    rain = null
  const pulse = { value: 0 }
  // Clear coats, visor and metal should reflect the selected sky. Reuse
  // one cubemap and rebuild only on a weather change. The static shadow
  // map must also be captured without cars, rain or the pit crews.
  const scenery = new Set(scene.children)
  function capture() {
    const hidden = scene.children.filter((o) => o.visible && !scenery.has(o))
    const domes = sky.map(([o]) => o.position.clone())
    const follow = key.shadow.autoUpdate
    const focus = key.target.position.clone()
    const source = key.position.clone()
    try {
      for (const o of hidden) o.visible = false
      for (const [o] of sky) o.position.copy(eyes.position)
      if (water) water.amount.value = 0
      key.shadow.autoUpdate = false
      key.shadow.needsUpdate = farSun.shadow.needsUpdate = true
      key.target.position.copy(eyes.position)
      key.position.copy(eyes.position).addScaledVector(sun, 73)
      scene.environment = null
      eyes.update(renderer, scene)
    } finally {
      scene.environment = eyes.renderTarget.texture
      key.target.position.copy(focus)
      key.position.copy(source)
      key.shadow.autoUpdate = follow
      key.shadow.needsUpdate = true
      for (const [i, [o]] of sky.entries()) o.position.copy(domes[i])
      for (const o of hidden) o.visible = true
    }
  }
  capture()
  function configure(mode) {
    const storm = mode === 2
    active = mode
    if (storm && !water) {
      rain = showers(scene)
      water = glass(scene, renderer, [
        ...roads.map(([o]) => o),
        ...stripes.map(([o]) => o),
        rain.spray,
        rain.lines,
      ])
      for (const record of roads)
        record[2] = wetTrack(
          record[1],
          water.matrix,
          water.texture,
          pulse,
          water.amount,
        )
      for (const record of stripes) {
        const m = (record[2] = record[1].clone())
        m.onBeforeCompile = record[1].onBeforeCompile
        m.normalScale.multiplyScalar(0.44)
        m.roughness = 0.32
        m.color.multiplyScalar(0.75)
      }
    }
    if (rain) rain.spray.visible = rain.lines.visible = storm
    for (const record of [...roads, ...stripes])
      record[0].material = record[storm ? 2 : 1]
    for (const record of sky) {
      record[1 + mode] ??= atmosphere(record[1], storm)
      record[0].material = record[1 + mode]
    }
    for (const record of ocean) {
      if (!record[1 + mode]) {
        const m = (record[1 + mode] = record[1].clone())
        m.uniforms = record[1].uniforms
        const adjust = storm
          ? 'gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.18,.23,.30),.79);'
          : 'gl_FragColor.rgb=gl_FragColor.rgb*.62+vec3(.28,.112,.043);'
        m.fragmentShader = m.fragmentShader.replace(
          '#include <tonemapping_fragment>',
          adjust + '\n #include <tonemapping_fragment>',
        )
      }
      record[0].material = record[1 + mode]
    }
    if (!mode) {
      sun.copy(day.source)
      fill.groundColor.copy(day.ground)
      scene.environmentIntensity = day.probe
      renderer.toneMappingExposure = day.ev
      scene.fog.density = day.density
      scene.fog.color.copy(day.fog)
      for (let [i, l] of lights.entries()) {
        l.color.copy(day.light[i][0])
        l.intensity = day.light[i][1]
      }
    } else {
      // Shorten the rain sun vector so the clear-day lens flare stays off.
      if (storm) sun.set(0.16, 0.49, 0.19)
      else sun.set(-0.292, 0.174, -1).normalize()
      const lamps = storm
        ? [
            [0xbad8ff, 0.54],
            [0xdbe8ff, 0.66],
            [0xcad8ed, 1.46],
            [0xd3e3f5, 0.32],
          ]
        : [
            [0xffb875, 2.56],
            [0xffb463, 2.83],
            [0xd3d4ff, 0.99],
            [0xffbf9c, 0.54],
          ]
      lights.forEach((l, i) => {
        l.color.set(lamps[i][0])
        l.intensity = lamps[i][1]
      })
      fill.groundColor.set(storm ? 0x93a0a8 : 0xf4ba99)
      scene.environmentIntensity = storm ? 0.51 : 0.58
      renderer.toneMappingExposure = storm ? 0.96 : 0.98
      scene.fog.density = storm ? 0.0054 : 0.00248
      scene.fog.color.set(storm ? 0x969fae : 0xfac195)
    }
    key.position.copy(key.target.position).addScaledVector(sun, 73)
    if (!mode) farSun.position.copy(day.farPosition)
    else
      farSun.position
        .copy(farSun.target.position)
        .addScaledVector(sun, 1100 / sun.length())
    capture()
  }
  function update(mode, cam, r, time, dt, quality = 2) {
    mode = mode === 2 || mode === 1 ? mode : 0
    if (mode !== active) configure(mode)
    if (mode !== 2) return
    pulse.value = time
    rain.animate(cam, r, time, dt, quality)
    water.render(cam, r, time, quality)
  }
  return { update }
}
