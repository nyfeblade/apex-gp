import * as T from 'three'

// Local coordinates are in millimetres. Keep wear, recess shading and the
// fibre direction stable at any lock angle and independent of the camera.
function detail(material, declarations, vertex, fragment) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      declarations +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n' + vertex + '\n',
      )
    shader.fragmentShader = declarations + fragment(shader.fragmentShader)
  }
  material.customProgramCacheKey = () => declarations
  return material
}

// Finish values travel in an otherwise unused pair of texture coordinates.
// Satin buttons, milled adjusters and the softer grips stay in one draw.
export function hardwareFinish() {
  return detail(
    new T.MeshStandardMaterial({
      vertexColors: true,
      envMapIntensity: 0.88,
    }),
    'varying vec2 machining; varying vec3 wheelPoint;\n',
    'machining=uv; wheelPoint=position;',
    (shader) =>
      shader
        .replace(
          '#include <roughnessmap_fragment>',
          `
    float grain=dot(wheelPoint,vec3(.21,1.,.25));
    float toolMarks=cos(grain*10.)*(1.-smoothstep(.05,.38,fwidth(grain)));
    float roughnessFactor=clamp(machining.x+.038*toolMarks,.12,.82);
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
    #include <normal_fragment_maps>
    // Perforations pressed into the rubber grip, staggered across the
    // high spots. Filter the holes before they drop below a pixel.
    vec2 grip=vec2(abs(wheelPoint.x)+wheelPoint.z*.34,wheelPoint.y)*.295;
    vec2 density=fwidth(grip);
    if(machining.x>.64){
      float fade=1.-smoothstep(.31,.79,max(density.x,density.y));
      grip.x+=.5*mod(floor(grip.y),2.);
      float hole=length(fract(grip)-.5);
      float cavity=1.-smoothstep(.08,.235,hole);
      float rim=1.-smoothstep(.0,.08,abs(hole-.23));
      diffuseColor.rgb*=1.+fade*(.21*rim-.75*cavity);
      roughnessFactor=clamp(roughnessFactor+fade*(.18*cavity-.14*rim),.25,.96);
    }
    `,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          'float metalnessFactor=machining.y;',
        )
        .replace(
          '#include <opaque_fragment>',
          `
      // Limit subpixel flashes from polished edges without lowering
      // contrast on the rest of the wheel during a steering movement.
      // Occlusion beneath the curved finger pads. Coordinates follow
      // the wheel even at full lock.
      vec2 padDelta=vec2((abs(wheelPoint.x)-142.)*.95,wheelPoint.y-4.);
      outgoingLight*=mix(.28,1.,smoothstep(31.,58.,length(padDelta)));
      float glare = max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
      outgoingLight /= 1.+.45*max(0.,glare-.36);
      #include <opaque_fragment>
    `,
        ),
  )
}

export function shellFinish(woven) {
  return detail(
    new T.MeshStandardMaterial({
      map: woven,
      color: 0x2c2f36,
      roughness: 0.34,
      metalness: 0.34,
      envMapIntensity: 0.58,
    }),
    'varying vec3 mould;\n',
    'mould=position;',
    (shader) =>
      shader
        .replace(
          '#include <map_fragment>',
          `
    #include <map_fragment>
    float fibre=sampledDiffuseColor.g-.52;
    // Contact shading follows the ring, switch and LCD recesses. The
    // lower encoder and upper two switch banks share the same pitch.
    vec2 p=vec2(abs(mould.x),mould.y);
    vec2 control=vec2(p.y < -25. ? 87. : 91., 49.-30.7*clamp(floor((64.-p.y)/30.7),0.,3.));
    float gap=length(p-control)-12.8;
    vec2 d=vec2(p.x>24.5?49.:0.,-48.);
    gap=min(gap,length(p-d)-21.);
    gap=min(gap,max(p.x-72.,abs(p.y-16.)-44.));
    gap=min(gap,max(p.x-70.,abs(p.y-68.)-6.));
    float seat=mix(.24,1.,smoothstep(-.25,3.4,gap)*.76+smoothstep(0.,9.,gap)*.24);
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
    #include <roughnessmap_fragment>
    roughnessFactor -= fibre*.31;
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
    #include <normal_fragment_maps>
    normal=normalize(normal+.056*vec3(-dFdx(fibre),dFdy(fibre),0.));
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
    // Resin covers the diagonal weave. A shallow skim of reflected
    // light over the tow crowns keeps the fibres distinct in the shade.
    float skim=1.-max(0.,dot(normal,normalize(vViewPosition)));
    outgoingLight*=seat*(1.+.66*fibre);
    outgoingLight+=seat*(.13+.87*skim)*max(fibre,0.)*vec3(.024,.033,.041);
    #include <opaque_fragment>
    `,
        ),
  )
}

// A wash of light skims the outer lip of the optical cover. The actual
// environment is reflected in the glass. Model the subpixel pitch only
// when the lens is close enough to resolve the matrix without aliasing.
export function displayGlass() {
  return detail(
    new T.MeshStandardMaterial({
      color: 0x596a7f,
      roughness: 0.135,
      metalness: 0.93,
      transparent: true,
      opacity: 0.097,
      depthWrite: false,
      envMapIntensity: 0.71,
    }),
    'varying vec2 filmUV;\n',
    'filmUV=uv;',
    (shader) =>
      shader.replace(
        '#include <opaque_fragment>',
        `
    vec2 pitch=filmUV*vec2(320.,188.);
    vec2 footprint=fwidth(pitch);
    float grid=1.-smoothstep(.24,.72,max(footprint.x,footprint.y));
    vec2 lens=abs(filmUV-.5);
    float rim=smoothstep(.463,.502,max(lens.x,lens.y));
    float edge=smoothstep(.489,.5,lens.y);
    vec2 sub=cos(pitch*6.283185);
    vec3 reflection=outgoingLight;
    float fresnel=1.-max(0.,dot(normal,normalize(vViewPosition)));
    diffuseColor.a=.086+.13*rim+.18*edge+.24*fresnel+.08*grid*(.5+.25*(sub.x+sub.y));
    vec2 ar=normalize(vViewPosition).xy;
    float fill=smoothstep(.25,.45,ar.y-.45*ar.x);
    outgoingLight=.85*reflection+(edge*.14+fill*.085)*vec3(.61,.76,.97);
    #include <opaque_fragment>
    `,
      ),
  )
}
