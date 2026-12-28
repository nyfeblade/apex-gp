import { shutter, exposureShader } from './shutter.js'
import { visorFilm, wetLens } from './rain-optics.js'
import * as T from 'three'
import { V, sun } from './base.js'
export function finish(renderer, raceScene, raceCam) {
  const depth = new T.DepthTexture(1, 1, T.UnsignedIntType)
  const target = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    depthTexture: depth,
    samples: 4,
  })
  const pass = new T.Scene(),
    pCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2)
  let visor
  const shutterState = shutter()
  const u = {
    ...shutterState.uniforms,
    waterFilm: { value: null },
    wet: { value: 0 },
    nearPlane: { value: 0.055 },
    src: { value: target.texture },
    depth: { value: depth },
    dims: { value: new T.Vector2() },
    solar: { value: V() },
    pan: { value: 0 },
    mount: { value: 0 },
    focus: { value: 8 },
    lens: { value: 0 },
    drama: { value: 0 },
    sunny: { value: 0 },
    pixel: { value: 0 },
    strong: { value: 1 },
    taps: { value: 14 },
  }
  const shader = new T.ShaderMaterial({
    uniforms: u,
    depthWrite: false,
    depthTest: false,
    vertexShader:
      'varying vec2 screenUV;void main(){screenUV=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `
 uniform sampler2D src,depth,waterFilm; uniform float wet;
 uniform vec2 dims; uniform vec3 solar; uniform float drama,nearPlane,focus,lens,pan,mount,sunny,pixel,strong,taps;
 varying vec2 screenUV;
 ${exposureShader}
 float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.005837))));}
 // A distant backdrop stays out of focus across object boundaries.
 // Keep nearby actors and props out of the background blur, and tint
 // each tap at its own depth to avoid a sharp silhouette after grading.
 vec3 stageLight(float dist){
   return mix(vec3(1.),vec3(.42,.49,.56),smoothstep(.23,1.4,dist-focus));
 }
 float z(vec2 uv){return nearPlane/(1.+nearPlane/2500.-texture2D(depth,uv).x);}
 vec3 film(vec3 x){
   // Compress bright reflections without bleaching the entire paint
   // colour. Retain a low toe for rubber, suede and unlit carbon weave.
   vec3 y=max(x*.956-vec3(.0052),vec3(.0));
   vec3 result=(y*(2.10*y+.207))/(y*(2.07*y+.872)+.222);
   float bright=max(result.r,max(result.g,result.b));
   return mix(result,vec3(bright),.045*smoothstep(.78,1.,bright));
 }
 void main(){
 // Low keeps the film render target, with only a small edge filter and
 // the colour transform on the road. No depth taps or shutter samples.
 if(taps<1.){
   vec3 center=texture2D(src,screenUV).rgb;
   vec2 stepUV=.5/dims;
   vec3 edge=.25*(texture2D(src,screenUV+stepUV).rgb+
                  texture2D(src,screenUV-stepUV).rgb+
                  texture2D(src,screenUV+vec2(stepUV.x,-stepUV.y)).rgb+
                  texture2D(src,screenUV+vec2(-stepUV.x,stepUV.y)).rgb);
   vec3 diff=abs(edge-center);
   float weight=.6*smoothstep(.03,.21,max(max(diff.r,diff.g),diff.b));
   gl_FragColor=vec4(film(mix(center,edge,weight)),1.);
   #include <colorspace_fragment>
   return;
 }
 vec2 q=screenUV-.5;
 // Small wide-angle lens distortion anchored to the T-camera housing.
 vec2 v=.5+q*(1.+mount*(.14*dot(q,q)-.07));
 float d=z(v),n=hash(gl_FragCoord.xy);
 vec2 units=vec2(dims.y/dims.x,1.);
 vec4 resolved=texture2D(src,v);
 vec3 c=resolved.rgb;
 // Recover local contrast in the source before the shutter integrates
 // it. Bound the correction by the centre luminance to avoid ringing
 // against silhouettes, instrument text or the edge of the sky.
 if(strong>.5 && drama<.5 && d<320.){
   vec2 px=1./dims;
   vec3 neighbours=.25*(texture2D(src,v+vec2(px.x,0.)).rgb+texture2D(src,v-vec2(px.x,0.)).rgb+
                         texture2D(src,v+vec2(0.,px.y)).rgb+texture2D(src,v-vec2(0.,px.y)).rgb);
   vec3 weights=vec3(.2126,.7152,.0722);
   float baseY=dot(c,weights);
   float edge=(baseY-dot(neighbours,weights))/(baseY+.033);
   c*=1.+.43*clamp(edge,-.29,.32)*(1.-smoothstep(.35,.92,abs(edge)));
 }
 vec2 rnd=vec2(cos(n*6.283),sin(n*6.283));
 mat2 golden=mat2(-.73737,-.67549,.67549,-.73737);
 if(d<78.&&strong>.5){
   // Paired taps cancel the slope of a plane and keep the asphalt flat.
   float shade=0.;
   vec2 dir=rnd;
   for(int i=1;i<=6;i++){
     dir=golden*dir;
     float r=min(.045*float(i),.076*d);
     vec2 delta=units*pixel*r*dir/d;
     vec2 s=vec2(d-z(v+delta),d-z(v-delta))/r;
     vec2 near=clamp(s-.14,0.,1.)*(1.-smoothstep(vec2(1.6),vec2(4.),abs(s)));
     float cancel=1.-clamp(abs(s.x+s.y)/max(.01,abs(s.x)+abs(s.y)),.0,1.);
     shade+=(near.x+near.y)*(1.-cancel);
   }
   c*=max(.52,1.-.081*shade);
 }
 vec3 glow=vec3(.0);vec2 dir=rnd;
 float blur=lens*clamp((abs(1.-focus/d)-.24)*1.67,0.,1.);
 if(drama>.5)blur=clamp((abs(1.-focus/d)-.128)*2.06,0.,1.);
 vec2 trail=shutterSpan(v,d,resolved.a);
 float smear=length(trail*dims);
 if(drama>.5)c*=stageLight(d);
 vec3 sum=c;float tot=1.;
 // Keep the same aperture, exposure and shutter span when taps are
 // reduced. Uniform changes avoid compiling a new shader at the cut.
 float stepSize = 14./taps;
 float background=smoothstep(2.42,4.7,abs(d-focus)+4.*smoothstep(.25,.46,length(q)));
 for(int i=1;i<=28;i++){
    if(float(i)>taps)break;
    float tap=(float(i)-.5)*stepSize+.5;
    dir=golden*dir;
    vec2 off=dir*sqrt(tap)*mix(.00182,.00325,drama)*units;
    // Every other sample is enough for broad highlights on the road.
    // Reserve the dense pattern for close-up shots.
    if(lens>.0||i%2==1){
       vec3 s=texture2D(src,v+off).rgb;
       glow+=max(min(s,vec3(5.))-vec3(1.07),vec3(0.))*(lens>.0?1.:2.);
    }
    if(blur>.03||abs(pan)>.0001){
       vec2 uv=v+off*blur;
       uv.x+=pan*background*(tap+n-7.5)/14.;
       float sampleZ=z(uv);
       float w=1.-smoothstep(.22,.49,abs(sampleZ-d)/max(d,1.));
       vec3 sampleColor=min(texture2D(src,uv).rgb,vec3(8.));
       if(drama>.5){
          float farLayer=smoothstep(.14,.42,1.-focus/d);
          w=mix(w,smoothstep(.09,.28,1.-focus/sampleZ),farLayer);
          sampleColor*=stageLight(sampleZ);
       }
       if(abs(pan)>.0001)w=mix(w,smoothstep(2.15,3.,abs(sampleZ-focus)),background);
       sum+=sampleColor*w;tot+=w;
    }else if(smear>.28){
       vec2 uv=v+trail*((tap+n-8.)/14.);
       vec4 hit=texture2D(src,uv);
       float w=1.-smoothstep(.1,.45,abs(hit.a-resolved.a));
       w*=1.-smoothstep(.12,.56,abs(z(uv)-d)/max(1.,d));
       sum+=hit.rgb*w;tot+=w;
    }
 }
 c=sum/tot+glow*(.013*stepSize);
 vec2 g=(solar.xy-v)/units;float l=length(g);
 float lit=smoothstep(600.,1100.,z(clamp(solar.xy,vec2(.002),vec2(.998))));
 c+=vec3(1.,.842,.641)*sunny*lit*(.019/(.044+pow(l,1.98))+.043*exp(-l*3.));
 if(mount>.5){
   // Sub-pixel colour fringe at the edge of the action lens.
   vec2 edge=q*dot(q,q)*.0023;
   c.r=mix(c.r,texture2D(src,v+edge).r,.27);
   c.b=mix(c.b,texture2D(src,v-edge).b,.23);
   c*=vec3(1.03,1.032,1.065);
 }
 ${wetLens}
 c*=1.-(.51+.08*mount)*dot(q,q);
 if(drama>.5){c*=vec3(1.04,1.01,.99)*(1.08-.30*dot(q,q));}
 if(drama>.5){
      c*=mix(vec3(.91,.98,1.09),vec3(1.055,1.01,.975),smoothstep(.015,.38,max(c.r,max(c.g,c.b))));
    }
 c=film(c);
 c=mix(vec3(dot(c,vec3(.23,.68,.09))),c,1.027);
 c+=vec3(.0019,.0024,.0031);
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 gl_FragColor.rgb+=(n-.5)*.012;
 }`,
  })
  pass.add(new T.Mesh(new T.PlaneGeometry(2, 2), shader))
  // Use one output colour space throughout. A switch to direct rendering
  // would force every visible material to link again on a camera cut.
  render.prepare = (objects, shadow) => {
    const previous = renderer.getRenderTarget()
    let materials
    try {
      renderer.setRenderTarget(target)
      materials = renderer.compile(objects, raceCam, raceScene)
      if (shadow) {
        // WebGLShadowMap draws against an empty fog state. Compiling
        // with race fog produces a second program on first contact.
        const fog = raceScene.fog
        try {
          raceScene.fog = null
          for (const m of renderer.compile(shadow, raceCam, raceScene))
            materials.add(m)
        } finally {
          raceScene.fog = fog
        }
      }
    } finally {
      renderer.setRenderTarget(previous)
    }

    // Link status and active attribute/uniform lookups still happen at
    // first draw after compile(). Resolve them in idle slices along with
    // the procedural scrape and smoke textures used only at contact.
    // Three r180 caches these handles per material. Skip stale handles
    // if the renderer restores its WebGL context between slices.
    const cache = renderer.properties
    const programs = new Set(),
      textures = new Set()
    for (const m of materials) {
      const { currentProgram, uniforms } = cache.get(m)
      if (currentProgram?.isReady && currentProgram.getUniforms)
        programs.add(currentProgram)
      for (const map of [
        uniforms?.scarMap?.value,
        uniforms?.field?.value,
        m.map,
        m.bumpMap,
        m.normalMap,
        m.roughnessMap,
        m.alphaMap,
      ])
        if (map?.isTexture && !map.isRenderTargetTexture) textures.add(map)
    }
    function schedule() {
      if (window.requestIdleCallback)
        window.requestIdleCallback(warm, { timeout: 80 })
      else setTimeout(warm, 32)
    }
    function warm() {
      if (
        renderer.properties !== cache ||
        renderer.getContext().isContextLost()
      )
        return
      if (textures.size) {
        const map = textures.values().next().value
        textures.delete(map)
        renderer.initTexture(map)
      } else {
        for (const entry of programs) {
          if (!entry.program) {
            programs.delete(entry)
            continue
          }
          if (!entry.isReady()) continue
          programs.delete(entry)
          entry.getUniforms()
          entry.getAttributes()
          break
        }
      }
      if (textures.size || programs.size) schedule()
    }
    schedule()
  }
  return render
  function render(
    focus,
    velocity = 0,
    quality = 2,
    replay = false,
    playing = false,
    pan = 0,
    mount = false,
    scale = 1,
    shot = null,
    viewportHeight = 1,
    track = null,
  ) {
    const scene = shot?.scene ?? raceScene,
      cam = shot?.camera ?? raceCam
    u.drama.value = shot && !shot.studio ? 1 : 0
    renderer.getDrawingBufferSize(u.dims.value)
    // Render only the pixels in this viewport. Each half gets its own depth,
    // motion blur and lens pass without sampling across the divider.
    u.dims.value.y = Math.max(1, Math.round(u.dims.value.y * viewportHeight))
    let { x: w, y: h } = u.dims.value
    const samples = quality === 2 && scale >= 0.8 ? 4 : 0
    if (samples !== target.samples) {
      target.dispose()
      target.samples = samples
    }
    target.setSize(w, h)
    renderer.setRenderTarget(target)
    renderer.render(scene, cam)
    renderer.setRenderTarget(null)
    if (quality === 0 && playing && !replay) {
      u.taps.value = 0
      renderer.render(pass, pCam)
      return
    }
    const p = V().copy(cam.position).addScaledVector(sun, 1200).project(cam)
    u.solar.value.copy(p).multiplyScalar(0.5).addScalar(0.5)
    u.sunny.value = shot
      ? 0
      : T.MathUtils.smoothstep(
          cam.getWorldDirection(V()).dot(sun),
          0.71,
          0.998,
        ) * 0.68
    u.nearPlane.value = cam.near
    u.focus.value = focus || 8
    u.lens.value = replay ? 0.64 : focus ? 0.84 : 0
    shutterState.measure(cam, velocity, track)
    u.mount.value = mount ? 1 : 0
    u.pan.value = pan
    u.strong.value = quality === 2 ? 1 : 0
    u.taps.value =
      shot && quality > 0 ? 28 : scale < 0.8 ? 8 : scale < 0.95 ? 11 : 14
    u.pixel.value = 0.5 / Math.tan(cam.fov * 0.008726646)
    const rain = mount && !shot && playing && scene.userData.rainLens
    u.wet.value = rain ? 1 : 0
    if (rain) {
      visor ??= visorFilm(renderer)
      u.waterFilm.value = visor(rain, cam.aspect, quality)
    }
    renderer.render(pass, pCam)
  }
}
