import { length } from './course-data.js'
import { fitBackdrop, followSun } from './sunlight.js'
import * as T from 'three'
import { V, sun, road, paint, tile } from './base.js'

// Keep the original day materials intact. Weather shaders are only allocated
// when requested, including a local plane for reflections in standing water.
function wetTrack(dry, projection, texture, shimmer, reflection, moisture) {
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
      moisture,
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
      uniform vec3 moisture;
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
      float depthRain=distance(worldRoad,cameraPosition);
      float pool=0.,damp=0.;
      if(moisture.x>0.){
        float filmNoise=.75*waterNoise(worldRoad.xz*.41)+.25*waterNoise(worldRoad.xz*2.34);
        pool=smoothstep(.27,.81,filmNoise)*(1.-.66*build);
        float swept=1.-smoothstep(1.,3.35,abs(racepath));
        // The same low spots used by the simulation in footprint().
        float phaseM=trackM*${((2 * Math.PI) / length).toFixed(11)};
        float drainage=smoothstep(.45,1.,sin(phaseM*37.+x*.41)*cos(phaseM*19.));
        float standing=clamp(moisture.x*(.96+.28*drainage-moisture.y*swept),0.,1.);
        pool=mix(pool,1.,drainage*.62);
        damp=clamp(standing*(1.2+pool*.31),.0,1.);
        pool*=smoothstep(.12,.67,standing);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.42,.45,.49)*(1.-pool*.43),damp);
        roughnessFactor=mix(roughnessFactor,mix(.44,.195,pool),damp);
        metalnessFactor=mix(metalnessFactor,.055,damp);
      }
    `,
      )
      .replace(
        '#include <opaque_fragment>',
        `
      if(moisture.x>0.||moisture.z>.02){
        vec3 away=normalize(cameraPosition-worldRoad);
        float fresnel=pow(1.-abs(away.y),3.);
        vec4 reflected=rainMatrix*vec4(worldRoad,1.);
        vec2 uvWater=.5+.5*reflected.xy/max(.01,reflected.w);
        float border=min(min(uvWater.x,uvWater.y),min(1.-uvWater.x,1.-uvWater.y));
        vec2 chop=texture2D(raceN,vMapUv*.47).xy-.5;
        vec2 speck=vec2(0.);
        if(depthRain<12. && moisture.z>.02){
          vec2 rainUV=mat2(.866,.5,-.5,.866)*worldRoad.xz;
          speck=moisture.z*(drops(rainUV*4.75)+drops(worldRoad.xz*6.)*.62)*(1.-smoothstep(3.,12.,depthRain));
        }
        vec2 wiggle=(chop+speck*.11)*vec2(.027,.089);
        uvWater=clamp(uvWater+wiggle*(1.45-pool),.002,.998);
        float blade=.012-.008*pool;
        vec3 waterSky=vec3(.245,.31,.375);
        vec3 mirrorColour=waterSky;
        if(reflectionAmount>0.){
          vec3 colourWet=texture2D(wetImage,uvWater).rgb*.42;
          colourWet+=.29*texture2D(wetImage,uvWater+vec2(0.,blade)).rgb;
          colourWet+=.29*texture2D(wetImage,uvWater-vec2(0.,blade)).rgb;
          float valid=reflectionAmount*smoothstep(0.,.055,border)*(1.-smoothstep(24.,62.,depthRain));
          mirrorColour=mix(waterSky,colourWet,valid);
        }
        float film=clamp((.08+.48*fresnel)*(.58+pool*.68),.04,.61);
        outgoingLight=mix(outgoingLight,mirrorColour,film*damp)+length(speck)*.021;
      }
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
      Math.abs(time - view.last) <
        (scene.userData.renderScale < 0.91 ? 0.068 : 0.038) &&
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
      scene.userData.wetPass = true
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

// The low, directional sheets are separate from the billows. The contact
// patches are the same four OpenWeld stations used by the suspension. A
// wheel throws a fan along the surface and a second one up the tread.
// The diffuser entrains the water between the rear wheels.
function roosterTails(group, uniforms) {
  const geo = new T.InstancedBufferGeometry().copy(
    new T.PlaneGeometry(1, 1, 17, 2),
  )
  const lane = () =>
    new T.InstancedBufferAttribute(
      new Float32Array(32 * 4),
      4,
      false,
      14,
    ).setUsage(T.DynamicDrawUsage)
  const source = lane(),
    direction = lane()
  geo.setAttribute('source', source)
  geo.setAttribute('direction', direction)
  const mesh = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      vertexShader: `
      attribute vec4 source,direction;
      uniform float clock;
      varying vec2 strip;
      varying vec3 params;
      varying float opacity;
      void main(){
        // One per-car station is repeated for all 14 strips using
        // the instance divisor. Both wheels have a distinct flow phase.
        int index=gl_InstanceID%14;
        float side=index%2==0?-1.:1.;
        bool front=index<6;
        bool centre=index>=12;
        int layer=(index/2)%3;
        vec3 aft=direction.xyz;
        vec3 across=normalize(vec3(aft.z,0.,-aft.x));
        vec3 up=cross(aft,across);
        float flow=smoothstep(3.,49.,source.w);
        float seed=direction.w+float(index)*.372;
        float u=uv.x, v=uv.y*2.-1.;
        float reach=(front?1.97:4.62)*(.18+.64*clamp(source.w/63.,0.,1.));
        float trail=u*reach;
        float turn=clock*(2.9+fract(21.18*seed)*.79);
        float wobble=sin(21.*seed+trail*1.27-turn)*.011+.002*cos(trail*6.-turn*1.8);
        float width=mix(.119,.29+u*.13,u);
        float spread=layer==1?.18:.126;
        float lift=(layer==1?.07:.21)*(front?.88:1.);
        float lateral=layer==0?.14:(layer==1?.82:.55);
        float height=layer==0?.87:(layer==1?.16:.58);
        float x=(front?.835:.808)+.055+trail*(spread+wobble);
        float y=.041+trail*lift*(1.-.33*u);
        x+=v*width*lateral*1.65;
        y+=v*height*(.067+trail*.238);
        if(centre){
          x=.254+.17*trail+v*(.31+.18*trail);
          y=.144+trail*(.23+wobble)+v*(.1+trail*.149);
        }
        float z=(front?-1.721:(centre?2.34:1.804))+.098+trail;
        vec3 p=source.xyz+aft*z+across*x*side+up*y;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        strip=vec2(u,v);
        params=vec3(seed,turn,y);
        opacity=flow*(front?.65:1.)*(centre?.46:1.);
      }
    `,
      fragmentShader: `
      uniform sampler2D mistNoise;
      varying vec2 strip;
      varying vec3 params;
      varying float opacity;
      void main(){
        float u=strip.x,v=strip.y;
        float f=params.x, t=params.y;
        vec2 uv=vec2(u-.69*t,v+.085*sin(f*33.+t-u*6.));
        float sheet=texture2D(mistNoise,uv*vec2(.71,.41)+f).r;
        float thread=texture2D(mistNoise,uv*vec2(.72,1.54)+f).r;
        vec2 eddy=texture2D(mistNoise,uv*vec2(1.63,.88)-f).rg;
        float fine=eddy.g;
        float fineEdge=1.-smoothstep(.0,.99,abs(v)+(.55-sheet)*.83);
        float jet=.18+.72*smoothstep(.37,.81,thread)+1.15*smoothstep(.50,.79,fine);
        jet*=.56+.68*smoothstep(.28,.66,eddy.r);
        float fade=(1.-smoothstep(.14,1.,u))*smoothstep(.0,.079,u);
        float height=smoothstep(.003,.049,params.z);
        float weight=opacity*fade*height*fineEdge*jet*(.052+.148*sheet);
        gl_FragColor=vec4(mix(vec3(.38,.43,.48),vec3(.81,.87,.94),thread),weight);
        #include <colorspace_fragment>
      }
    `,
    }),
  )

  mesh.frustumCulled = false
  mesh.renderOrder = 1
  group.add(mesh)
  return {
    car(i, p, f, v, id) {
      source.setXYZW(i, p.x, p.y, p.z, v)
      direction.setXYZW(i, f.x, f.y, f.z, id * 0.721)
    },
    commit(n) {
      geo.instanceCount = n * 14
      source.needsUpdate = direction.needsUpdate = true
    },
  }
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
      opacity=(.13+.14*position.x)*(.25+.75*end)
        *smoothstep(.85,2.2,distanceRain)*(1.-smoothstep(8.,17.,distanceRain))
        *smoothstep(ground,ground+.26,drop.y);
      drop+=(.5-end)*(wind-motion)*(.0039+.0047*position.y);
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
  const identities = new T.InstancedBufferAttribute(
    new Float32Array(trailSeeds.length),
    4,
  ).setUsage(T.DynamicDrawUsage)
  const positions = new T.InstancedBufferAttribute(
    new Float32Array(trailSeeds.length),
    4,
  ).setUsage(T.DynamicDrawUsage)
  const wakes = new T.InstancedBufferAttribute(
    new Float32Array(trailSeeds.length),
    4,
  ).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('spray', identities)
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
        for (let i = 1; i < pix.data.length; i += 4) pix.data[i] = rand() * 255
        c.putImageData(pix, 0, 0)
      },
      true,
    ),
  )
  turbulence.anisotropy = 2
  uniforms.mistNoise = { value: turbulence }
  const spray = new T.Group()
  const fans = roosterTails(spray, uniforms)
  const mist = new T.Mesh(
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
      varying vec2 local,cloudUV;
      varying float strength,elevation,sourceGlow;
      void main(){
        float age=fract(spray.x+clock*(1.37+spray.y*.35));
        float speed=source.w;
        float flow=smoothstep(3.,50.,speed);
        float trail=age*speed*(.17+.29*spray.z);
        vec3 pos=source.xyz+wake.xyz*(2.19+trail);
        float width=.77+age*(spray.y-.52)*4.96+.075*sin(36.*spray.w+trail);
        pos+=vec3(-wake.z,0.,wake.x)*sign(wake.w)*width;
        float height=.23+flow*age*(.59+spray.w*2.9);
        pos.y+=height;
        float size=.58+age*(2.1+spray.y*3.48);
        vec4 projected=viewMatrix*vec4(pos,1.);
        vec2 offset=position.xy*size*vec2(1.15,1.06);
        projected.xy+=offset;
        gl_Position=projectionMatrix*projected;
        local=position.xy*2.;
        elevation=height+offset.y;
        cloudUV=position.xy*.54+spray.zw*2.+vec2(.093*age,.31*age);
        strength=.12*abs(wake.w)*flow*smoothstep(.0,.019,age)
          *(1.-smoothstep(.35,1.,age))*smoothstep(.92,3.8,-projected.z);
        // A plume can fill the viewport as the driver passes through it.
        // All four vertices share depth and fade. Cull zero-alpha quads
        // before they can shade or blend any samples.
        if(strength==0.) gl_Position=vec4(2.,2.,2.,1.);
        sourceGlow=exp(-.65*trail)*max(0.,1.-abs(width)*.68);
      }`,
      fragmentShader: `
      varying vec2 local,cloudUV;
      varying float strength,elevation,sourceGlow;
      uniform sampler2D mistNoise;
      void main(){
        float d=dot(local,local);
        if(d>1.||elevation<0.)discard;
        vec2 n=texture2D(mistNoise,cloudUV).rg;
        float density=smoothstep(.24,.75,n.r+.16*(n.g-.5));
        float a=(1.-smoothstep(.02,1.,d))*strength*(.32+1.01*density);
        a*=smoothstep(.0,.23,elevation);
        vec3 col=mix(vec3(.356,.40,.45),vec3(.624,.692,.782),density);
        col+=vec3(.44,-.024,-.035)*sourceGlow;
        gl_FragColor=vec4(col,a);
        #include <colorspace_fragment>
      }`,
    }),
  )
  mist.frustumCulled = false
  mist.renderOrder = 2
  spray.add(mist)
  scene.add(spray)
  const lens = { time: 0, speed: 0, seat: 0, exposure: 0 }
  const tangent = V()
  const motion = [0, 1].map(() => ({ prior: V(), velocity: V(), time: -1 }))
  const speed = V()
  function animate(cam, r, time, dt, quality, intensity, water) {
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
    cloud.setDrawRange(
      0,
      Math.round([6000, 10500, count][quality] * intensity) * 2,
    )
    lines.visible = intensity > 0.003
    spray.visible = water > 0.035
    const particles = [34, 50, 70][quality]
    let n = 0,
      close = 0,
      exposure = 0
    if (spray.visible)
      for (const c of r?.cars || []) {
        if (c.cleared || c.finish || c.v < 4 || n + particles > positions.count)
          continue
        const { p, f, u } = road(c.s, c.x)
        const distance = p.distanceToSquared(cam.position)
        if (distance > 118 * 118) continue
        f.negate().applyAxisAngle(
          u,
          -(c.angle || 0) - (c.slip || 0) - (c.rotation || 0),
        )
        const filmSpeed =
          c.v * Math.min(1, Math.sqrt((c.water ?? water) * 1.28))
        if (filmSpeed < 4) continue
        if (distance < 61 * 61 && close < 32)
          fans.car(close++, p, f, filmSpeed, c.id ?? 0)
        if (c !== r.player && distance < 38 * 38) {
          const dx = p.x - cam.position.x,
            dz = p.z - cam.position.z
          const rear = -(dx * f.x + dz * f.z),
            side = Math.abs(dx * f.z - dz * f.x)
          if (rear > 0)
            exposure = Math.max(
              exposure,
              (1 - T.MathUtils.smoothstep(rear, 6, 36)) *
                (1 - T.MathUtils.smoothstep(side, 1, 2.75 + rear * 0.075)),
            )
        }
        // Match the car's seed across split-screen, culling and replay
        // cuts. Follow the recent arc of road, not just the nose angle.
        const start = ((c.id ?? 0) % 32) * 70 * 4
        identities.array.set(
          trailSeeds.subarray(start, start + particles * 4),
          n * 4,
        )
        const behind = road(c.s - 13, c.x)
          .p.sub(p)
          .multiplyScalar(1 / 13)
        // Wake sign selects the tyre. Its magnitude normalizes the spray
        // density across particle budgets.
        for (let j = 0; j < particles; j++) {
          positions.setXYZW(n, p.x, p.y, p.z, filmSpeed)
          tangent.lerpVectors(
            f,
            behind,
            0.41 + trailSeeds[start + j * 4 + 2] * 0.56,
          )
          wakes.setXYZW(
            n++,
            tangent.x,
            tangent.y,
            tangent.z,
            (j % 2 ? 1 : -1) * (30 / particles),
          )
        }
      }
    fans.commit(close)
    lens.time = time
    lens.speed = r?.player?.v || 0
    lens.seat = r?.player?.seat || 0
    lens.exposure = exposure
    lens.intensity = intensity
    scene.userData.rainLens =
      intensity > 0.02 || exposure * water > 0.09 ? lens : null
    geo.instanceCount = n
    if (n) {
      for (const attribute of [identities, positions, wakes]) {
        attribute.clearUpdateRanges()
        attribute.addUpdateRange(0, n * 4)
        attribute.needsUpdate = true
      }
    }
  }
  return { lines, spray, animate }
}
function atmosphere(day, storm, cover) {
  const m = day.clone()
  m.uniforms = day.uniforms
  const grade = storm
    ? `
    vec3 brightDay=col;
    float haze=smoothstep(.025,.33,angle);
    float grey=dot(field,vec3(.28,.57,.15));
    float deck=dot(cloud,vec3(.28,.57,.15));
    vec3 front=mix(vec3(.315,.371,.429),vec3(.063,.088,.12),smoothstep(.43,.83,altitude));
    float layering=clamp(.48+.94*(grey-.5)+.86*(deck-.6),.08,.91);
    col=mix(vec3(.29,.34,.392),front*(.65+.84*layering),haze);
    col=mix(col,field*vec3(.53,.59,.69),.32*(1.-haze));
    // The leading edge of the cloud bank advances across the circuit
    // before the first shower and recedes while the surface dries.
    float boundary=.36+.21*d.x-.19*d.z+.21*deck;
    col=mix(brightDay,col,smoothstep(boundary-.25,boundary+.25,stormCover));
  `
    : `
    // Set through the lower pass beside the summit. Sample below the
    // daylight glare when forming the sunset silhouette.
    field=textureLod(pano,vec2(skyUV.x+.124,clamp(.053+angle*.854,0.,.45)),.46).rgb;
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
  if (storm) {
    m.uniforms.stormCover = cover
    m.fragmentShader = 'uniform float stormCover;\n' + m.fragmentShader
  }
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
  const pulse = { value: 0 },
    cover = { value: 1 },
    moisture = { value: V(1, 0, 1) }
  const rainColour = new T.Color(0x969fae),
    overcast = new T.Color(0xbad8ff)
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
      fitBackdrop(farSun)
      followSun(key, eyes.position)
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
    const storm = mode >= 2
    cover.value = mode === 3 ? 0.19 : 1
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
          moisture,
        )
      for (const record of stripes) {
        const m = (record[2] = record[1].clone())
        m.onBeforeCompile = record[1].onBeforeCompile
        m.normalScale.multiplyScalar(0.44)
        m.roughness = 0.32
        m.color.multiplyScalar(0.75)
      }
    }
    if (!storm) scene.userData.rainLens = null
    if (rain) rain.spray.visible = rain.lines.visible = storm
    for (const record of [...roads, ...stripes])
      record[0].material = record[storm ? 2 : 1]
    for (const record of sky) {
      record[1 + mode] ??= atmosphere(record[1], storm, cover)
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
    if (mode === 2)
      for (const [, dry, wet] of stripes) {
        wet.roughness = 0.32
        wet.color.copy(dry.color).multiplyScalar(0.75)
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
      if (mode === 3) sun.copy(day.source)
      else if (storm) sun.set(0.16, 0.49, 0.19)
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
    followSun(key, key.target.position.clone())
    capture()
  }
  function update(mode, cam, r, time, dt, quality = 2) {
    mode = mode === 3 || mode === 2 || mode === 1 ? mode : 0
    if (mode !== active) configure(mode)
    scene.userData.wetPass = false
    scene.userData.shotFrame = r
    const variable = mode === 3
    const waterLevel = variable ? r?.wetness || 0 : +(mode === 2)
    const intensity = variable ? r?.rain || 0 : +(mode === 2)
    const deposit = (r?.rubber || 0) * (1 - 0.78 * waterLevel)
    for (const [, mat] of roads)
      if (mat.userData.rubber) mat.userData.rubber.value = deposit
    scene.userData.sunPower = mode === 2 ? 0 : 1
    if (mode < 2) return
    pulse.value = time
    moisture.value.set(waterLevel, variable ? r?.dryLine || 0 : 0, intensity)
    if (variable) {
      const t = (((r?.elapsed || 0) % 386) + 386) % 386
      const front =
        T.MathUtils.smoothstep(t, 6, 64) *
        (1 - T.MathUtils.smoothstep(t, 115, 182))
      const cloud = (cover.value = 0.18 + 0.82 * front)
      scene.userData.sunPower = 1 - front
      for (let i = 0; i < 4; i++) {
        const l = lights[i],
          saved = day.light[i]
        l.intensity = T.MathUtils.lerp(
          saved[1],
          [0.54, 0.66, 1.46, 0.32][i],
          cloud,
        )
        l.color.copy(saved[0]).lerp(overcast, cloud)
      }
      scene.environmentIntensity = day.probe - 0.18 * cloud
      scene.fog.color.copy(day.fog).lerp(rainColour, cloud)
      scene.fog.density =
        day.density + 0.0037 * (0.21 * cloud + 0.79 * intensity)
      for (const [, dry, wet] of stripes) {
        wet.roughness = T.MathUtils.lerp(dry.roughness, 0.32, waterLevel)
        wet.color.copy(dry.color).multiplyScalar(1 - 0.25 * waterLevel)
      }
    }
    rain.animate(cam, r, time, dt, quality, intensity, waterLevel)
    water.render(cam, r, time, waterLevel > 0.045 ? quality : 0)
  }
  function prepareRain(post) {
    if (!rain) return
    // Shader variants for the first shower are hidden on a dry start.
    post.prepare(rain.spray)
    post.prepare(rain.lines)
  }
  return { update, prepareRain }
}
