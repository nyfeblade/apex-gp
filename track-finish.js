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

// Lawn, dusty shoulder and concrete drain share a height mesh. Keep
// fine blades out of the drain and break up the edge of the cut grass.
export function grassShoulder(shader, film, blades) {
  shader.uniforms.fibreMap = { value: blades }
  shader.uniforms.lawn = { value: film }
  shader.fragmentShader =
    'uniform sampler2D lawn;uniform sampler2D fibreMap;\n' +
    shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
    vec3 stone=texture2D(map,vMapUv).rgb;
    vec2 track=vMapUv*(3.68/1.18);
    float courseX=abs(track.x)-${edge.toFixed(3)};
    float courseZ=track.y;
    float wall=12.35-abs(track.x);
    vec4 clumps=texture2D(lawn,vec2(track.x*.829,track.y*.337))-.5;
    vec4 bunch=texture2D(lawn,track*2.254)-.5;
    vec4 growth=texture2D(lawn,vec2(track.x*.255,track.y*.081))-.5;
    float lawnEdge=courseX-.088*clumps.r-.049*bunch.a;
    float grass=smoothstep(1.68,1.827,lawnEdge)*smoothstep(.07,.48,wall+.47*clumps.r);
    float stems=texture2D(fibreMap,track.yx*.381).r;
    float seedBed=1.-smoothstep(.37,.68,.49+.49*growth.r+.32*clumps.r+.44*bunch.a+.3*(stems-.566));
    float stripe=smoothstep(-.37,.43,sin(courseX*5.17+.3*growth.r));
    vec3 green=mix(vec3(.065,.112,.033),vec3(.148,.163,.059),seedBed);
    float fibre=texture2D(fibreMap,vec2(track.x*.735+track.y*.186,track.y*.769)).r;
    float stipple=clamp(.294+5.2*stone.g+.29*growth.r+.32*clumps.g+.77*bunch.a+.69*bunch.b+1.273*(fibre-.566)+.82*(stems-.566),.21,2.11);
    green*=stipple*(.868+.224*stripe);
    vec3 dirt=vec3(.89,.673,.443)*stone*(.77+.51*bunch.a+.37*clumps.r);
    float contact=(.45+.55*smoothstep(.0,.51,wall));
    diffuseColor.rgb=mix(dirt,green,grass)*contact;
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

// Distance along each three-strip bay is independent of the sponsor atlas.
// Age varies over a whole bay, while the finer zinc and rubber layers
// continue across its edges. All three use the existing surface wear map.
export function barrierMaterial(mat, kind, film) {
  const advert = kind === 'panel',
    steel = kind === 'steel'
  mat.customProgramCacheKey = () => 'trackside-' + kind
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.patina = { value: film }
    shader.vertexShader =
      'attribute vec2 panelUV; varying vec2 panel;\n' +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
          panel=panelUV;
          ${advert ? '' : steel ? 'vNormalMapUv=vec2(4.68*panel.x,panel.y);' : 'vMapUv=vec2(4.68*panel.x,panel.y)*.27;vNormalMapUv=vMapUv;'}
        `,
      )
    shader.fragmentShader =
      'varying vec2 panel;uniform sampler2D patina;\n' + shader.fragmentShader
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
    float along=4.68*panel.x;
    float y=panel.y;
    float dx=clamp(fwidth(along),.0001,.21);
    float dy=clamp(fwidth(y),.0001,.17);
    float lapM=(fract(panel.x+.5)-.5)*4.68;
    float edgeM=abs(lapM);
    float fade=1.-smoothstep(.008,.054,dx+.43*dy);
    float bay=fract(floor(panel.x)*.76877);
    vec4 stain=texture2D(patina,vec2(along*.319,y*.78))-.5;
    vec4 grain=texture2D(patina,vec2(along,y)*1.92)-.5;
    float line=(1.-smoothstep(.002,.007+dx,edgeM))*min(1.,.014/dx);
    float toe=1.-smoothstep(.012,.28,y+stain.r*.11);
    ${kind === 'concrete' ? concrete : fasteners(steel)}
    ${steel ? zinc : advert ? printed : ''}
    `,
    )
    if (steel) {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <normal_fragment_maps>',
          `// Each bend is rounded over the last few millimetres of
           // the sloping sheet. The actual three-facet profile still
           // supplies the silhouette and casts the barrier shadow.
           float ramp=-.673*(1.-smoothstep(.079,.119,rise))+.578*smoothstep(.169,.209,rise);
           float upDot=dot(normal,viewMatrix[1].xyz);
           float face=upDot<-.28?-.673:(upDot>.28?.578:0.);
           vec2 bendN=vec2(.045*grain.b+.042*stain.g,ramp-face+.034*grain.a+.061*score.g);
           bendN=mix(bendN,vec2(.49,.44)*offset/radius,head*fade);
           normal=normalize(tbn*vec3(bendN,1.));`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
           roughnessFactor=clamp(.449+.22*stain.r+.12*grain.a+.23*rub+.094*toe-.136*head*fade,.28,.76);`,
        )
    }
    if (advert)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
     roughnessFactor=clamp(.345+roughnessFactor,.36,.76);`,
      )
  }
  return mat
}

// The cap's outer 36 cm map to the heights above 1.06. Contact
// shading follows the plates at the bottom of every screen post.
const concrete = `
  float cap=smoothstep(1.057,1.071,y);
  float exposed=1.-smoothstep(.0,.024+dy,abs(y-1.06));
  float foot=length(max(abs(vec2(lapM,y-1.27))-vec2(.129,.107),vec2(0.)));
  float footing=1.-smoothstep(.0,.074,foot);
  float runoff=(1.-smoothstep(.052,.214,edgeM))*(.32+.43*stain.g+.21*grain.g);
  float grit=.91+.33*stain.r+.43*grain.a+.25*grain.r+.16*bay;
  diffuseColor.rgb*=grit*(1.-.51*toe-.24*line-.42*footing*cap-.53*runoff);
  diffuseColor.rgb*=mix(vec3(1.,.945,.88),vec3(1.),cap)*(1.+.15*exposed);
`

// A raised cap, lock washer, hex socket and a narrow contact shadow.
// Filtration turns the subpixel fittings into a single soft impression.
const fasteners = (steel) => `
  float rise=${steel ? 'fract((y-.05)/.31)*.31' : 'y'};
  float radius=${steel ? '.0145' : '.009'};
  vec2 offset=vec2(sign(lapM)*(edgeM-${steel ? '.071' : '.045'}),${steel ? 'rise-(rise>.145?.174:.115)' : 'y-(y>.49?.941:.052)'});
  float r=length(offset);
  float blur=min(radius,.44*(dx+dy));
  float head=1.-smoothstep(radius*.69,radius+blur,r);
  float washer=1.-smoothstep(radius*1.07,radius*1.48+blur,r);
  float seat=1.-smoothstep(radius*1.17,radius*1.78+blur,length(offset+vec2(.0,.37*radius)));
  vec2 hex=abs(offset)/radius;
  float socket=1.-smoothstep(.2,.33+blur/radius,max(hex.y,dot(hex,vec2(.866,.5))));
  float dome=clamp(.38+.34*offset.y/radius-.14*offset.x/radius,.06,.61);
  vec3 hardware=mix(vec3(.11,.13,.145),vec3(.93,.976,1.)*dome,head)*(1.-.84*socket);
  float rubHeight=(y-.367-.075*sin(along*.89)-.012*stain.r);
  vec4 score=texture2D(patina,vec2(y*1.63,along*.19))-.5;
  float stroke=1.-smoothstep(.038,.182,abs(rubHeight)+score.b*.086);
  float rub=stroke*smoothstep(.41,.89,.23*sin(1.47*along)+.26*sin(.717*along)+.42+stain.r)*clamp(.51+1.27*score.g+1.32*score.b,.0,1.);
`

const zinc = `
  float crease=min(rise,.31-rise);
  float collar=1.-smoothstep(.005,.051+dy,crease);
  float drift=clamp(.19+.94*stain.g+.61*stain.r,0.,.78);
  float dirt=clamp(.27*toe+.31*collar+.21*drift+.17*grain.g,0.,.48);
  float splice=(1.-smoothstep(.109,.115+dx,edgeM))*(1.-line);
  float polishing=smoothstep(.5,.97,.5+score.b+.64*grain.r)*smoothstep(.017,.054,crease);
  float glaze=1.018+.37*stain.r+.42*grain.a+.24*grain.g+.23*score.b+.129*bay;
  vec3 sheet=mix(vec3(.94,.977,1.),vec3(.70,.551,.415),dirt);
  diffuseColor.rgb*=sheet*glaze*(1.-dirt)*(1.-.42*collar)*(1.-.52*line-.091*splice+.13*polishing);
  diffuseColor.rgb*=1.-.76*rub;
  diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.72*seat*fade),hardware,washer*fade);
`
const printed = `
  float frame=1.-smoothstep(.003,.024+dy,min(y,.985-y));
  float strip=.984+.062*bay+.093*stain.r+.114*grain.a;
  diffuseColor.rgb*=strip*(1.-.18*toe-.52*line-.19*frame)*(1.-.48*rub);
  diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.65*seat*fade),hardware,washer*fade);
`

// The fence courses are measured in metres. Fade the diamond mesh to
// its mean coverage below a pixel rather than letting repeated knots
// flicker against the sky. More widely spaced steel cables stay visible.
export function catchFence() {
  const mat = new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
  })
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 meshM;\n' +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        '#include <uv_vertex>\nmeshM=uv;',
      )
    shader.fragmentShader =
      'varying vec2 meshM;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      float s=meshM.x, h=meshM.y;
      float u=fract(s);
      float sag=4.*u*(1.-u);
      float x=s*4.68;
      float y=h+.024*sag;
      vec2 net=vec2(x+y,x-y)/.13;
      vec2 box=max(fwidth(net),vec2(.001));
      vec2 knot=abs(fract(net)-.5);
      vec2 wire=1.-smoothstep(vec2(.023)-.51*box,vec2(.033)+.51*box,knot);
      wire*=min(vec2(1.),vec2(.093)/box);
      wire=mix(wire,vec2(.055),smoothstep(.16,.83,box));
      float mesh=wire.x+wire.y-wire.x*wire.y;
      float px=max(.0001,fwidth(y));
      float slot=(fract((y-.102)*2.+.5)-.5)*.5;
      float joint=min(abs(slot),abs(h-.005));
      float strut=(1.-smoothstep(.003,.007+px*.74,joint))*min(1.,.013/px);
      float lace=abs(fract(x/.39+.5)-.5)*.39;
      float clip=(1.-smoothstep(.004,.007+.6*px,lace))*(1.-smoothstep(.009,.014+.7*px,joint))*min(1.,.013/px);
      float glare=clamp(slot*168.+.39,.0,1.);
      float cable=max(clip,strut);
      vec3 strand=mix(vec3(.019,.023,.026),vec3(.054,.062,.067),wire.x);
      diffuseColor.rgb=mix(strand,vec3(.82,.908,1.)*(.016+.05*glare+.044*clip),cable);
      diffuseColor.a=clamp(mesh*.94+cable*(1.-mesh*.94),.0,1.);`,
      )
  }
  return mat
}

// Short, cut grass on the verge. Sink it below the ground before
// individual blades would alias. The mapped turf remains at all distances.
export function vergeFibre(Buff, paint, tile) {
  let seed = 373
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const map = tile(
    paint(1024, 96, (ctx, w, h) => {
      const palette = [
        '#9aae57',
        '#a8b760',
        '#657440',
        '#5c8143',
        '#5a7636',
        '#77883e',
        '#597638',
        '#b8ad62',
        '#769a43',
      ]
      for (let j = 0; j < 630; j++) {
        const x = rand() * w,
          y = h * (0.17 + 0.79 * rand()) * (0.69 + 0.28 * Math.sin(x * 0.084))
        const dx = rand() * 31 - 16 + 7 * Math.sin(x * 0.073)
        const stem = 2.6 + rand() * 3.1
        ctx.fillStyle = palette[Math.floor(rand() * palette.length)]
        ctx.beginPath()
        ctx.moveTo(x, h)
        ctx.lineTo(x + 0.23 * dx, h - y * 0.59)
        ctx.lineTo(x + dx, h - y)
        ctx.lineTo(x + stem, h)
        ctx.closePath()
        ctx.fill()
      }
    }),
  )
  map.wrapT = T.ClampToEdgeWrapping
  map.anisotropy = 2
  const mat = new T.MeshLambertMaterial({
    map,
    side: T.DoubleSide,
    alphaTest: 0.45,
    vertexColors: true,
  })
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace(
        '#include <beginnormal_vertex>',
        'vec3 objectNormal=vec3(0.,1.,0.);',
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        transformed.y-=.11*smoothstep(8.,28.,distance(cameraPosition,position));`,
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <normal_fragment_begin>',
        'vec3 normal=normalize(vNormal);',
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.099,.16,.058),.64);`,
      )
  }
  const buf = new Buff(mat, false)
  const runs = []
  function run(a, b, w, i) {
    const inner = edge + 1.41
    const base = (t, x) => {
      const y = -0.008 - (0.025 * (x - inner)) / (12.6 - inner)
      return a(w(x), y).lerp(b(w(x), y), t)
    }
    const add = (p, q, h, w, col) => {
      const u = rand()
      const top = p.clone(),
        tip = q.clone()
      top.y += h
      tip.y += h * (0.68 + 0.44 * rand())
      buf.quad(p, q, tip, top, col, [u, 0, u + w, 1], 0.87)
    }
    const low = base(0, edge + 1.73 + 0.04 * rand())
    const hi = base(1, edge + 1.73 + 0.04 * rand())
    const back = base(0, 12.18 + 0.08 * rand())
    const far = base(1, 12.18 + 0.08 * rand())
    const key = i >> 4
    let range = runs.at(-1)
    if (!range || range.key !== key) {
      range = { key, box: new T.Box3(), first: buf.ix.length }
      runs.push(range)
    }
    range.box
      .expandByPoint(low)
      .expandByPoint(hi)
      .expandByPoint(back)
      .expandByPoint(far)
    add(back, far, 0.066 + 0.024 * rand(), 1.62, 0xe7e6bb)
    add(low, hi, 0.042 + 0.014 * rand(), 1.5, 0xffffff)
    range.end = buf.ix.length
  }
  // A wrapping value field of short stalks gives the surface texture
  // direction in the gap between the two taller bands.
  const n = 512,
    bytes = new Uint8Array(n * n)
  for (let i = 0; i < bytes.length; i++) bytes[i] = rand() * 144
  for (let j = 0; j < 27000; j++) {
    const x = rand() * n,
      y = rand() * n,
      dx = rand() * 1.82 - 0.79,
      dy = rand() * 1.19 - 0.595
    const shade = 105 * rand() + 150
    for (let k = 0; k < 10; k++) {
      const a = (x + k * dx) & 511,
        b = ((y + k * dy) & 511) * 512
      bytes[b + a] = shade
      bytes[b + ((a + 1) & 511)] = 0.79 * shade
    }
  }
  const blades = tile(new T.DataTexture(bytes, n, n, T.RedFormat))
  blades.magFilter = T.LinearFilter
  blades.minFilter = T.LinearMipmapLinearFilter
  blades.generateMipmaps = true
  blades.anisotropy = 4
  blades.needsUpdate = true
  return {
    blades,
    run,
    finish(scene) {
      const bank = buf.finish(scene)
      if (!bank) return
      bank.name = 'Mown verge'
      bank.receiveShadow = true
      const p = new T.Vector3(),
        g = bank.geometry
      // Keep the one draw, but trim off distant grass for each view.
      bank.onBeforeRender = (_, scene, camera) => {
        p.setFromMatrixPosition(camera.matrixWorld)
        let start = 0,
          end = runs.length - 1
        while (start <= end && runs[start].box.distanceToPoint(p) > 29) start++
        if (start > end) return g.setDrawRange(0, 0)
        while (end > start && runs[end].box.distanceToPoint(p) > 29) end--
        g.setDrawRange(runs[start].first, runs[end].end - runs[start].first)
      }
      bank.onAfterRender = () => g.setDrawRange(0, Infinity)
    },
  }
}
