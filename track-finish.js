// Circuit paint and rubber are anchored to track coordinates. They hold
// their scale across different track lengths and during replay seeks.
import * as T from 'three'
import { edge } from './course-data.js'

// Apply wear in the material so it follows both the lighting and the
// changing slope of each kerb block. Includes the white lines in the pit.
export function roadPaint(shader) {
  shader.vertexShader =
    'attribute vec3 finishZone; varying vec3 zone;\n' +
    shader.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
    zone=finishZone;`,
    )
  shader.fragmentShader = 'varying vec3 zone;\n' + shader.fragmentShader
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <map_fragment>',
      `
  vec3 stone=texture2D(map,vMapUv).rgb;
  diffuseColor.rgb*=stone;
  float courseX=abs(vMapUv.x*3.68)-${edge.toFixed(3)};
  float courseZ=vMapUv.y*3.68;
  float pickup=0.;
  float wear=0.;
  if(zone.x>.5){
    // Tyre film from cars clipping the inside of a bend, air gaps at
    // the ends of cast slabs and embedded grit in the white paint.
    float scaleFade=1.-smoothstep(.013,.085,fwidth(courseX));
    float slow=sin(.437*courseZ+sin(courseZ*.61)*.37);
    float groove=courseX+.064*slow+.055*sin(courseZ*.929);
    vec2 grain=texture2D(map,vec2(groove*1.42,courseZ*.054)).rg;
    float grit=texture2D(map,vMapUv*5.32).g;
    float ridge=texture2D(map,vec2(groove*.29,courseZ*.007)).r;
    float contact=1.-smoothstep(.13,.89,abs(groove-.49-.16*slow));
    float traffic=.44+.56*zone.z;
    float deposit=clamp(1.38-grain.y*12.-ridge*5.,.22,1.);
    float footprint=.22+.78*contact;
    pickup=footprint*traffic*deposit*(.53+.22*slow);
    wear=footprint*traffic*(1.-smoothstep(.016,.042,mix(grit,grain.x,.38)))*scaleFade;
    vec3 binder=vec3(.154,.137,.124)*clamp(stone.g*18.,.27,1.6);
    diffuseColor.rgb=mix(diffuseColor.rgb,binder,.84*wear);
    diffuseColor.rgb*=1.-pickup;
    if(zone.x>1.5&&zone.x<2.5){
      float seam=min(zone.y,1.-zone.y)*1.56;
      float footprintZ=clamp(fwidth(zone.y)*1.55,.001,1.);
      float join=1.-smoothstep(.002,.011+footprintZ,seam);
      diffuseColor.rgb*=1.-join*min(.68,.009/footprintZ);
      // Thin scoring follows the three grooves on the raised face.
      float ribs=abs(fract((courseX-.76)*3.83)-.5);
      float grooves=(1.-smoothstep(.014,.045,ribs))*smoothstep(.67,.73,courseX)*(1.-smoothstep(1.18,1.22,courseX));
      diffuseColor.rgb*=1.-grooves*.34*scaleFade;
      float corner=1.-smoothstep(0.,.07,abs(courseX-1.207));
      float chipped=corner*(1.-smoothstep(.025,.083,grit))*scaleFade;
      diffuseColor.rgb=mix(diffuseColor.rgb,binder,.82*chipped);
    }else if(zone.x>2.5){
      float edgeGrime=smoothstep(3.42,4.88,courseX);
      diffuseColor.rgb*=1.-.29*edgeGrime;
    }
  }
  `,
    )
    .replace(
      '#include <roughnessmap_fragment>',
      `
    #include <roughnessmap_fragment>
    roughnessFactor=clamp(roughnessFactor+.18*wear-.14*pickup,.2,.86);`,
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
