import * as T from 'three'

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
      uniforms: { rain: { value: data } },
      depthWrite: false,
      depthTest: false,
      vertexShader: `
      // x time, y airflow, z spray intensity, w aspect
      uniform vec4 rain;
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
        float activeDrops=.17+.27*air+.49*rain.z;
        float coverage=smoothstep(-.13,.0,activeDrops-hash(id+83.));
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
  return ({ time, speed, seat, exposure }, aspect, quality) => {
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
 if(wet>.5){
   vec4 bead=texture2D(waterFilm,screenUV);
   if(bead.b>.025){
     vec2 slope=bead.rg*2.-1.;
     vec2 offset=units*slope*.052;
     vec3 shifted=.5*(texture2D(src,v-offset).rgb+texture2D(src,v-offset*.78).rgb);
     vec3 glint=vec3(.49,.59,.68)*(1.-bead.a);
     vec3 colour=mix(shifted*.72,vec3(.23,.264,.31),.13+.12*slope.y)+glint;
     c=mix(c,colour,bead.b*.82);
   }
 }`
