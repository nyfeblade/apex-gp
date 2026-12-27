// Circuit paint and rubber are anchored to track coordinates. They hold
// their scale across different track lengths and during replay seeks.
import * as T from 'three'
import { edge, worldScale } from './course-data.js'

// Recessed slot drains follow the inside edge of the service strip.
// Fade the bars to their average metal coverage below a pixel in width.
const gutter = `
  float channelX=courseX-1.56;
  float channel=abs(channelX);
  float pixelM=min(.13,fwidth(courseX));
  float pixelZ=min(1.,fwidth(courseZ));
  float concrete=1.-smoothstep(.137,.153+pixelM,channel);
  float drainZ=abs(fract(courseZ*.08333+.23)-.5)*12.;
  float apron=1.-smoothstep(.51,.53+pixelZ,drainZ);
  float slot=1.-smoothstep(.089,.103+pixelM,channel);
  float bars=smoothstep(.244,.382,abs(fract(courseZ*24.)-.5));
  bars=mix(bars,.39,smoothstep(.007,.023,pixelZ));
  float ribs=1.-smoothstep(.006,.013+pixelM,channel);
  float joint=abs(fract(courseZ*.5)-.5)*2.;
  float scored=(1.-smoothstep(.003,.012+pixelZ,joint))*min(1.,.029/max(.002,pixelZ));
  vec3 stoneColour=vec3(.235,.222,.206)*clamp(.45+stone.g*6.45,.41,1.19)*(1.-.51*scored);
  float cover=mix(.018,.132,max(ribs,bars));
  float frame=smoothstep(.078,.119+pixelM,channel);
  vec3 metalColour=vec3(.916,.96,1.)*mix(cover,.162,frame)*clamp(.59+stone.g*5.5,.52,1.13);
  vec3 gutterColour=mix(stoneColour,metalColour,apron*max(slot,1.-frame));
  diffuseColor.rgb=mix(diffuseColor.rgb,gutterColour,concrete*(1.-smoothstep(.07,.29,pixelM)));
`

export function grassShoulder(shader) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <map_fragment>',
    `
    vec3 stone=texture2D(map,vMapUv).rgb;
    vec2 track=vMapUv*(3.68/1.18);
    float courseX=abs(track.x)-${edge.toFixed(3)};
    float courseZ=track.y;
    float fold=texture2D(map,track*.076).r;
    float clumps=texture2D(map,track*.873).r;
    float strip=smoothstep(-.24,.23,sin(track.y*.95+track.x*.27));
    float seedBed=smoothstep(.141,.237,fold+.32*(clumps-.154));
    float wall=12.35-abs(track.x);
    float lawn=smoothstep(1.57,2.06,courseX+.91*clumps)*smoothstep(.1,.63,wall+.83*clumps);
    vec3 grass=stone*mix(vec3(.436,.988,.71),vec3(.794,.87,.62),seedBed);
    grass*=(.82+.126*strip+1.91*(clumps-.145));
    vec3 dirt=stone*vec3(.87,.63,.48);
    diffuseColor.rgb=mix(dirt,grass,lawn)*(.44+.56*smoothstep(.0,.53,wall));
    ${gutter}
    `,
  )
}

// Apply wear in the material so it follows both the lighting and the
// changing slope of each kerb block. Includes the white lines in the pit.
export function roadPaint(shader, film) {
  shader.uniforms.surfaceWear = { value: film }
  shader.vertexShader =
    'attribute vec3 finishZone; varying vec3 zone;\n' +
    shader.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
    zone=finishZone;`,
    )
  shader.fragmentShader =
    'varying vec3 zone;uniform sampler2D surfaceWear;\n' + shader.fragmentShader
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <map_fragment>', '')
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
  vec3 stone=texture2D(map,vMapUv).rgb;
  float courseX=abs(vMapUv.x*3.68)-${edge.toFixed(3)};
  float courseZ=vMapUv.y*3.68;
  float pixelS=clamp(fwidth(courseZ),.001,1.);
  float pixelX=clamp(fwidth(courseX),.0005,.16);
  float scaleFade=1.-smoothstep(.018,.079,pixelX);
  float pickup=0.;
  float wear=0.;
  float relief=1.;
  vec2 bevel=vec2(0.);
  vec4 grit=texture2D(surfaceWear,vMapUv*4.9);
  vec4 wash=texture2D(surfaceWear,vec2(.239*courseX+.46,.029*courseZ));
  vec4 dirt=texture2D(surfaceWear,vec2(.63*courseX+.011*courseZ+.093*wash.r,.185*courseZ));
  float chips=1.-smoothstep(.292,.404,.49*grit.a+.34*dirt.a+.17*dirt.r);
  float lightLevel=diffuse.r*.0625;
  vec3 binder=vec3(.148,.129,.109)*clamp(.57+stone.g*8.,.55,1.35)*lightLevel;
  vec3 fleck=stone*vec3(1.03,1.,.95);
  diffuseColor.rgb*=mix(vec3(.049),fleck,.58)*(.84+.224*wash.r+.106*grit.a);

  if(zone.x<.5&&zone.z>.5){
    // Repeated standing starts scrub the paint off the timing line.
    float path=abs((courseX+${edge.toFixed(3)})-2.9);
    float tread=1.-smoothstep(.17,.72,abs(path-.816));
    float film=clamp(.61+.76*(wash.g-.5)+1.28*(dirt.b-.5),.05,1.);
    wear=chips*(.53+.38*tread);
    pickup=.066+.37*tread*film;
    binder=vec3(.056,.053,.051)*lightLevel;
  }
  if(zone.x>.5){
    // Running wide carries rubber over the crest and through the
    // service strip. Let the fine striations follow the same arc.
    float sweep=1.01*sin(courseZ*.128)+.63*sin(courseZ*.072)+.26*sin(courseZ*.331);
    float arc=courseX-.12*(wash.r-.5)-sweep;
    vec4 drag=texture2D(surfaceWear,vec2(.731*arc,.062*courseZ));
    float trace=1.-smoothstep(.104,.217,abs(abs(arc-.91)-.832));
    float streak=clamp(.49+.77*(wash.r-.5)+1.2*(drag.g-.5)+.85*(drag.b-.5),0.,1.);
    float traffic=.29+.71*max(0.,zone.z);
    float groove=courseX-.165*sweep+.16*(wash.r-.5);
    float footprint=1.-smoothstep(.093,.82,abs(groove-.59));
    float contact=clamp(.52+.43*(dirt.g-.5)+.71*(dirt.b-.5)+.59*(wash.g-.5)+1.41*(wash.b-.5),.04,1.);
    float smear=(.15+.47*footprint)*traffic*contact;
    float straying=.18+.26*max(0.,zone.z);
    if(zone.x>2.5&&(zone.z>=0.||vColor.g>.4)) straying=.36;
    float accumulate=trace*streak*straying;
    pickup=smear+accumulate;
    wear=(.24+.68*traffic*footprint)*chips;
    if(zone.x<1.5){
      // The edge stripe tapers to worn asphalt at either shoulder.
      float margin=min(abs(courseX),abs(courseX-.19));
      float edgeWear=1.-smoothstep(.0,.011+.024*dirt.a,margin);
      wear=max(wear,edgeWear*(.16+.81*chips)*scaleFade);
      binder=vec3(.065,.064,.066)*lightLevel;
      relief*=1.-.27*edgeWear*scaleFade;
    }else if(zone.x<2.5){
      float seam=min(zone.y,1.-zone.y)*1.56;
      float join=(1.-smoothstep(.003,.013+pixelS,seam))*min(.85,.016/pixelS);
      float slab=courseZ-zone.y*1.56;
      float corner=min(min(abs(courseX-.53),abs(courseX-1.185)),abs(courseX-1.25));
      float spall=1.-smoothstep(.003,.021+.061*(1.-dirt.r),min(seam,corner));
      float fracture=1.-smoothstep(.29,.52,.31*dirt.r+.22*dirt.a+.26*grit.a+.21*wash.r);
      wear=max(wear,spall*fracture*scaleFade);
      // Tilt the surface normal down into the cast joints and ribs.
      float notch=courseX-(courseX>.945?1.059:.83);
      float ribs=abs(notch);
      float score=(1.-smoothstep(.002,.013+pixelX,ribs))*min(.41,.005/pixelX);
      bevel.x=-.43*score*clamp(notch*197.,-1.,1.)*sign(vMapUv.x);
      bevel.y=.29*join*sign(zone.y-.5);
      float curbShade=smoothstep(1.192,1.251,courseX);
      relief*=(1.-.81*join)*(1.-score)*(1.-.17*curbShade);
      relief*=1.+.065*sin(slab*5.17)*cos(slab*.661);
      pickup+=.066*spall;
    }else{
      // Adhesion varies on the porous, textured run-off coating.
      float edgeGrime=smoothstep(3.63,4.98,courseX)*(1.-smoothstep(5.0,6.1,courseX));
      relief*=1.-.39*edgeGrime;
      relief*=.73+.36*wash.r+.19*wash.g;
      if(zone.z>=0.){
        float raised=clamp(.67+.61*dirt.a+.15*grit.a,.7,1.29);
        relief*=raised;
        wear+=.31*chips*(1.-wear);
      }else if(vColor.g<.4){
        // Concrete service apron beside the fast lane. Leave a pair of
        // dark tyre tracks between the dividing stripes.
        float lateral=vMapUv.x*3.68;
        float lane=abs(lateral-13.39-.28*(wash.r-.5));
        float tracks=1.-smoothstep(.09,.35,abs(lane-.816));
        float bay=smoothstep(15.5,15.64,lateral);
        // Signed pit station in the existing tiled UV coordinates.
        float lap=${(810 * 3.68 * worldScale).toFixed(3)};
        float along=courseZ-step(.5*lap,courseZ)*lap;
        float joint=abs(fract(along/4.6+.31)-.5)*4.6;
        float apron=1.-smoothstep(119.,151.,abs(along));
        float cut=(1.-smoothstep(.003,.015+pixelS,joint))*min(.77,.019/pixelS);
        relief*=1.-.49*cut*bay*apron;
        relief*=.93+.12*bay;
        pickup+=apron*(tracks*contact*.43+.11*(1.-smoothstep(.83,1.37,lane)));
      }
    }
  }
  diffuseColor.rgb=mix(diffuseColor.rgb,binder,wear);
  diffuseColor.rgb*=relief*(1.-min(.85,pickup));
  if(zone.x>2.5&&zone.z>=0.){
    ${gutter}
  }
  `,
    )
    .replace(
      '#include <normal_fragment_maps>',
      T.ShaderChunk.normal_fragment_maps.replace(
        'mapN.xy *= normalScale;',
        'mapN.xy=normalScale*(mapN.xy*(.83+.43*wear-.19*pickup)+bevel);',
      ),
    )
    .replace(
      '#include <roughnessmap_fragment>',
      `
    #include <roughnessmap_fragment>
    roughnessFactor=clamp(roughnessFactor+.14*wear-.088*pickup+.093*(wash.r-.5)+.067*(grit.a-.5),.2,.86);`,
    )
}

// A worn pair of shoulder bands, a feathered release and rubber grains
// at the edges. Scale the profile across an entire lock-up.
export function scrubTexture() {
  const w = 96,
    h = 512,
    pixels = new Uint8Array(w * h)
  let seed = 5081
  const rand = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const feather = (x) => T.MathUtils.smoothstep(x, 0, 1)
  for (let j = 0; j < h; j++) {
    const z = j / h,
      press = feather(z * 7) * (1 - feather((z - 0.55) * 2.23)),
      chatter =
        0.86 +
        0.085 * Math.sin(35 * z) +
        0.06 * Math.cos(z * 94) +
        0.08 * rand()
    for (let i = 0; i < w; i++) {
      const x = i / w + 0.018 * Math.sin(z * 8),
        a = Math.abs(x - 0.5),
        edge = feather((0.49 - a) * 9),
        band =
          0.53 +
          0.32 * feather((a - 0.12) * 4) +
          0.044 * Math.cos(x * 190) +
          0.08 * Math.sin(x * 85)
      pixels[j * w + i] =
        255 * press * edge * band * chatter * (0.62 + 0.37 * rand())
    }
  }
  const m = new T.DataTexture(pixels, w, h, T.RedFormat)
  m.magFilter = T.LinearFilter
  m.minFilter = T.LinearMipmapLinearFilter
  m.generateMipmaps = true
  m.anisotropy = 8
  m.needsUpdate = true
  return m
}

// Trackside barriers use the distance along each panel, independent of
// the sponsor atlas. Derivative filtering keeps bolt heads from sparkling.
export function barrierMaterial(mat, advert) {
  mat.customProgramCacheKey = () =>
    advert ? 'retaining-panels' : 'armco-steel'
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute vec2 panelUV; varying vec2 panel;\n' +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
      panel=panelUV;`,
      )
    shader.fragmentShader = 'varying vec2 panel;\n' + shader.fragmentShader
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
    float along=panel.x;
    float heightM=panel.y;
    float pixelM=clamp(fwidth(along),.001,.14);
    float pixelH=clamp(fwidth(heightM),.001,.14);
    float jointDist=abs(fract(along+.5)-.5)*4.68;
    float vertical=${advert ? 'heightM' : 'fract((heightM-.05)/.31)'};
    float sidelap=1.-smoothstep(.004,.012+pixelM*3.,jointDist);
    float boltX=jointDist-${advert ? '.046' : '.078'};
    float boltY=(min(vertical,1.-vertical)-${advert ? '.057' : '.33'})*${advert ? '1.' : '.31'};
    float bolt=length(vec2(boltX,boltY));
    float head=${advert ? '.0085' : '.0195'};
    float fade=1.-smoothstep(.002,.025,pixelM+.6*pixelH);
    float nut=1.-smoothstep(head*.68,head+pixelM,bolt);
    float recess=1.-smoothstep(head,head*1.34+pixelM,bolt);
    float grime=(1.-smoothstep(.0,.18,heightM));
    float seed=fract(sin(floor(along)*11.872+0.256)*383.48);
    float skips=sin(24.*heightM+6.*along)+.36*sin(89.*heightM-3.*along);
    float mark=exp(-pow(abs(heightM-.354-.047*sin(along*7.)-.012*skips)*13.,2.));
    float smudge=mark*smoothstep(.76,.93,seed)*smoothstep(.4,.82,cos(5.7*along+1.25)+.12*skips);
    float horizontal=1.-smoothstep(0.,.036+pixelH,min(vertical,1.-vertical));
    diffuseColor.rgb*=.955+.065*seed-.31*grime-.46*smudge-.28*sidelap*min(1.,.016/pixelM)-.28*horizontal;
    diffuseColor.rgb*=1.-.72*recess*fade;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.23+.18*clamp(boltY/head,-1.,1.)),nut*fade);
    `,
    )
    if (advert)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
     roughnessFactor=clamp(.345+roughnessFactor,.36,.76);`,
      )
  }
  return mat
}
