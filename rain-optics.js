import * as T from 'three'

// A tear-off belongs to one driver, including in split-screen. Measuring
// deposits by distance keeps an idle car or a paused view clean.
const films = new WeakMap()
export function visorState(player, time) {
  let film = films.get(player)
  if (!film || time < film.time) {
    film = { state: new T.Vector4(), origin: 0, peeled: -20 }
    films.set(player, film)
  }
  film.time = time
  const dirt = Math.max(0, (player.s || 0) - film.origin)
  const leds = T.MathUtils.smoothstep(player.rpm || 0, 9200, 12300)
  const age = time - film.peeled
  return film.state.set(
    age,
    1 - Math.exp(-dirt / 6500),
    leds,
    1 + (age < 0.55 ? film.old : 0),
  )
}
export function tearOff(player, time) {
  if (!player || visorState(player, time).x < 0.9) return false
  const film = films.get(player)
  film.old = film.state.y
  film.peeled = time
  film.origin = player.s || 0
  return true
}

// Render only drop footprints into one small normal map. The scene image
// itself stays in the existing post target. The two seats can reuse the
// same texture because each viewport is composed before drawing the next.
export function visorFilm(renderer) {
  const target = new T.WebGLRenderTarget(1024, 576, { depthBuffer: false })
  const room = new T.Scene()
  // Clear to neutral slope, no coverage, and inverted highlight. The
  // default opaque clear alpha then stays dark under bilinear filtering.
  room.background = new T.Color(0.5, 0.5, 0)
  const eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2)
  const data = new T.Vector4()
  const geo = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1))
  const mesh = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms: { rain: { value: data }, rainRate: { value: 1 } },
      depthWrite: false,
      depthTest: false,
      vertexShader: `
      // x time, y airflow, z spray intensity, w aspect
      uniform vec4 rain;
      uniform float rainRate;
      varying vec2 local,axis;
      varying vec3 film;
      float hash(float x){
        vec3 p=fract(vec3(x)*vec3(.1031,.103,.0973));
        p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }
      void main(){
        float id=float(gl_InstanceID)+1.;
        float seed=hash(id);
        float size=hash(3.*id+.3);
        float phase=rain.x*(.35+1.08*seed)+hash(id+4.2);
        float key=floor(phase)+id*31.;
        float age=fract(phase);
        vec2 origin=vec2(hash(key),hash(key+4.1))-.5;
        float air=rain.y;
        float rolling=smoothstep(.24+.41*seed,.99,age);
        float motion=rolling*rolling*size;
        // Drops cling, then shear up and around the curved visor.
        axis=vec2(origin.x*2.46+(seed-.49)*.13,mix(-.65,.48+origin.y*.64,air));
        axis=length(axis)>.01?normalize(axis):vec2(0.,1.);
        vec2 travel=axis*motion*(.045+.41*air)*size;
        vec2 centre=origin+travel*vec2(1./rain.w,1.);
        // Leave the apex and wheel instruments legible.
        float clearLine=smoothstep(.10,.34,length(vec2(centre.x*1.52,max(0.,centre.y))));
        float activeDrops=(.17+.27*air)*rainRate+.49*rain.z;
        float coverage=smoothstep(.0,.075,activeDrops-hash(id+83.));
        coverage*=mix(.14,1.,clearLine)*smoothstep(.0,.048,age)*(1.-smoothstep(.79,1.,age));
        float radius=(.0024+.0114*pow(size,5.))*(.63+.54*sqrt(age))*mix(.57,1.,clearLine);
        if(coverage<.002)radius=0.;
        float tail=motion*(1.52+7.9*air);
        local=vec2(position.x*2.7,1.36+(uv.y-1.)*(2.8+tail));
        vec2 shift=axis*local.y+vec2(axis.y,-axis.x)*local.x;
        gl_Position=vec4(2.*(centre+shift*radius*vec2(1./rain.w,1.)),0.,1.);
        film=vec3(tail,coverage,seed);
      }
    `,
      fragmentShader: `
      varying vec2 local,axis;
      varying vec3 film;
      void main(){
        // The head beads up with a thin, irregular trailing rivulet.
        float tail=film.x;
        float z=max(0.,-local.y);
        float u=clamp(z/(.01+tail),0.,1.);
        float x=local.x+.16*sin(z*2.7+film.z*6.)*u;
        float y=local.y+min(z,tail);
        float width=1.-.78*smoothstep(.0,1.6,min(z,tail));
        width+=.042*sin(4.*local.y+film.z*37.);
        vec2 slope=vec2(x/width,y*1.12);
        float rad=length(slope);
        if(rad>1.14)discard;
        float shape=(1.-smoothstep(.31,1.13,rad))*film.y*(1.-.57*u);
        vec2 normal=axis*slope.y+vec2(axis.y,-axis.x)*slope.x;
        vec2 light=normal-vec2(-.26,.56);
        float glint=.81*exp(-14.*dot(light,light))+.065*smoothstep(.55,.96,rad);
        gl_FragColor=vec4(normal*.45+.5,shape,1.-glint);
      }
    `,
    }),
  )
  mesh.frustumCulled = false
  room.add(mesh)
  return ({ time, speed, seat, exposure, intensity = 1 }, aspect, quality) => {
    mesh.material.uniforms.rainRate.value = intensity
    data.set(
      time + seat * 47.76,
      T.MathUtils.smoothstep(speed, 1, 53),
      exposure,
      aspect,
    )
    geo.instanceCount = quality === 2 ? 1400 : 780
    renderer.setRenderTarget(target)
    renderer.render(room, eye)
    renderer.setRenderTarget(null)
    return target.texture
  }
}

// Refract the rendered world through the bead normals. Sample UVs are
// viewport-local, including when another driver's view is on screen.
export const wetLens = `
 float filmCover=1.;
 if(visorState.w>.5){
   float age=visorState.x;
   float remaining=1.;
   if(age<.55) {
     // The exposed edge bows and peels to the side, carrying the old
     // water and grime with it. Brief refraction at the fold only.
     float edgeUV=screenUV.x+.31*q.y+.27*q.y*q.y+.018*sin(q.y*6.+age*9.);
     float curl=edgeUV-1.46*smoothstep(.0,.55,age)+.21;
     remaining=smoothstep(-.012,.012,curl);
     float fold=1.-smoothstep(.0,.026,abs(curl));
     if(fold>.0){
       vec3 flexed=texture2D(src,v+units*vec2(.056,.024)*fold).rgb;
       float edge=1.-smoothstep(.0,.003,abs(curl-.007));
       c=mix(c,flexed,.44*fold)+vec3(.133,.158,.175)*(fold*fold+1.4*edge);
     }
   }
   filmCover=max(remaining*(1.-step(.55,age)),smoothstep(.48,1.81,age));
   if(strong>.5){
     float rim=dot(q,q);
     c*=vec3(1.,1.,1.005)-vec3(.167,.119,.066)*rim;
     // Broad internal reflection of the shift lights and the sky along
     // the edge of the curved shield. Keep the apex optically clear.
     float flank=smoothstep(.275,.49,abs(q.x));
     float shine=max(0.,1.-abs(q.y-.39+.32*q.x*q.x)*9.);
     float arcs=abs(q.y+.39-.86*q.x*q.x);
     vec3 backlight=mix(vec3(.021,.56,.32),vec3(.77,.085,.037),visorState.z);
     c+=flank*(vec3(.061,.083,.128)*shine +
          backlight*(.043*visorState.z)*max(.0,1.-arcs*19.));
     float build=visorState.y+(visorState.w-1.)*remaining;
     if(build>.005){
        vec2 cell=q/units*32.;
        vec2 site=floor(cell);
        float seed=hash(site);
        float stray=smoothstep(seed,seed+.06,build*.19);
        vec2 centre=.25+.5*vec2(hash(site+8.),hash(site+12.));
        vec2 offset=fract(cell)-centre;
        offset.y+=offset.x*.49;
        float radius=length(offset*vec2(1.,1.52));
        float stain=1.-smoothstep(.0,.09+.07*hash(site+3.),radius);
        float area=smoothstep(.12,.39,length(q));
        c=mix(c,vec3(.056,.045,.039),stray*stain*area*.53);
     }
   }
 }
 if(wet>.5){
   vec4 bead=texture2D(waterFilm,screenUV);
   if(bead.b>.025){
     vec2 slope=bead.rg*2.-1.;
     vec2 offset=units*slope*.052;
     vec3 shifted=.5*(texture2D(src,v-offset).rgb+texture2D(src,v-offset*.78).rgb);
     vec3 glint=vec3(.49,.59,.68)*(1.-bead.a);
     vec3 colour=mix(shifted*.72,vec3(.23,.264,.31),.13+.12*slope.y)+glint;
     c=mix(c,colour,bead.b*.82*filmCover);
   }
 }`
