// Both finishes are sampled in mould space and travel with their panel.
// Use a deterministic, mipmapped texture for the fine structure. Interference
// in distant views would turn the fibres into moving stripes.
import * as T from 'three'

function repeat(bytes, size) {
  const tex = new T.DataTexture(bytes, size, size)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.anisotropy = 6
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}

// Keep exposed resin dark off-axis. Soften the wide sky image on a
// horizontal foil without dulling the thin highlight along its return edge.
// Independently attenuate the inside of each radiator duct. The source
// geometry already includes the skylight occlusion of the surrounding rim.
export const resin = `
  float incidence=abs(dot(normal,normalize(vViewPosition)));
  float face=smoothstep(.06,.57,incidence);
  float scoop = smoothstep(.33,.39,abs(carbonPoint.x)) *
         (1.-smoothstep(.75,.8,abs(carbonPoint.x))) *
         smoothstep(.36,.40,carbonPoint.y)*(1.-smoothstep(.54,.56,carbonPoint.y)) *
         smoothstep(-.61,-.52,carbonPoint.z)*(1.-smoothstep(-.41,-.38,carbonPoint.z));
  float peak = max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
  outgoingLight *= (1.-fibre*.79*scoop) * mix(1.,.19,recess) * (1.+.73*twill);
  outgoingLight /= 1.+(tray*6.4+fibre*(.53+3.3*face))*peak;
`

export function coatings() {
  const size = 128
  const fabric = new Uint8Array(size * size * 4)
  const flakes = new Uint8Array(size * size * 4)
  let seed = 607
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (x + y * size) * 4
      // Two over, two under. A bundle arches over the crossing fibres.
      const row = ((x >> 4) + (y >> 4)) & 3
      const warp = row < 2
      const u = (((warp ? x : y) & 15) + 0.5) / 16
      const v = ((row & 1) + (((warp ? y : x) & 15) + 0.5) / 16) / 2
      const shine =
        Math.sin(Math.PI * u) ** 0.68 * Math.sin(Math.PI * v) ** 0.32
      const strand = Math.cos(10 * Math.PI * u)
      const value = 32 + (warp ? 178 : 115) * shine + 19 * strand
      // Pack the slopes of each curved bundle beside its brightness.
      // Opposite slopes cancel in the mip chain as a car moves away.
      const across = Math.cos(Math.PI * u) * 105 + 21 * strand
      const along = Math.cos(Math.PI * v) * 43
      fabric[i] = value
      fabric[i + 1] = Math.round(127.5 + (warp ? across : along))
      fabric[i + 2] = Math.round(127.5 + (warp ? along : across))
      fabric[i + 3] = warp ? 255 : 0
      for (let k = 0; k < 4; k++) {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
        flakes[i + k] = seed >>> 24
      }
    }
  const cloth = repeat(fabric, size)
  cloth.repeat.set(30, 30)
  cloth.rotation = Math.PI / 8
  const pearl = repeat(flakes, size)
  return {
    carbon(m) {
      m.map = cloth
      m.color.setHex(0x1e232b)
      m.roughness = 0.326
      m.metalness = 0.32
      m.specularIntensity = 0.36
      m.envMapIntensity = 0.54
      m.clearcoat = 0.112
      m.clearcoatRoughness = 0.148
      m.onBeforeCompile = (shader) => {
        shader.vertexShader =
          'varying vec3 carbonPoint;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            `
          #include <begin_vertex>
          carbonPoint = position;
        `,
          )
        shader.fragmentShader =
          'varying vec3 carbonPoint; uniform mat3 normalMatrix;\n' +
          shader.fragmentShader
            .replace(
              '#include <map_fragment>',
              `
            // The undertray spans long triangles. Shade inside the overhang
            // per pixel so the unoccluded corners cannot light the whole panel.
            float tray=(1.-smoothstep(.119,.164,carbonPoint.y)) *
               smoothstep(-1.15,-.7,carbonPoint.z) * (1.-smoothstep(1.28,1.77,carbonPoint.z));
            float recess=tray*(1.-smoothstep(.55,.98,abs(carbonPoint.x)));
            vec4 tow = texture2D(map,vMapUv);
            vec3 eye = normalize(vViewPosition)*normalMatrix;
            float direction = eye.x*eye.x-eye.z*eye.z;
            float twill = tow.r-.46 + .18*direction*(tow.a-.5);
            diffuseColor.rgb *= max(.18,.79+1.22*twill);
          `,
            )
            .replace(
              '#include <roughnessmap_fragment>',
              `
            #include <roughnessmap_fragment>
            roughnessFactor += .213*tray-.205*twill;
          `,
            )
            .replace(
              '#include <normal_fragment_maps>',
              `
            #include <normal_fragment_maps>
            // Rotate from the bias cut back to the chassis UV axes.
            vec2 tilt = mat2(.924,.383,-.383,.924)*(tow.gb-.5);
            normal = normalize(normal - normalMatrix *
              vec3(tilt, .47*tilt.x+tilt.y) * .109);
          `,
            )
            .replace(
              '#include <aomap_fragment>',
              `
            #include <aomap_fragment>
            // Suppress broad skylight inside the loaded floor and ducts.
            float cavity = mix(.31,1.,smoothstep(.06,.87,vColor.r));
            reflectedLight.indirectSpecular *= cavity;
            clearcoatSpecularIndirect *= cavity;
          `,
            )
            .replace(
              '#include <opaque_fragment>',
              `
            float fibre=1.;
            ${resin}
            #include <opaque_fragment>
          `,
            )
      }
    },
    induction(m, color) {
      // The roll-hoop surround shares a batch with black interior hardware.
      // Keep the inside dark and pick up live livery changes on the fairing.
      m.onBeforeCompile = (shader) => {
        shader.uniforms.fairing = { value: color }
        shader.vertexShader =
          'varying float inlet;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            `
         #include <begin_vertex>
         inlet=position.z>.18 && position.z<.314 && position.y>.765 &&
          position.y<1.045 && abs(position.x)<.168 && (position.z<.29 || position.y<1.02 || abs(position.x)>.021) ? 1. : 0.;
        `,
          )
        shader.fragmentShader =
          'varying float inlet; uniform vec3 fairing;\n' +
          shader.fragmentShader
            .replace(
              '#include <color_fragment>',
              `
           diffuseColor.rgb=mix(diffuseColor.rgb,fairing,inlet);
           #include <color_fragment>
          `,
            )
            .replace(
              '#include <roughnessmap_fragment>',
              `
           #include <roughnessmap_fragment>
           roughnessFactor-=inlet*.115;
          `,
            )
      }
    },
    paint(m, part, flow) {
      const halo = part === 'Halo'
      m.metalness = halo ? 0.32 : 0.39
      m.roughness = halo ? 0.275 : 0.217
      m.specularIntensity = 0.78
      m.clearcoat = halo ? 0.67 : 0.91
      m.clearcoatRoughness = halo ? 0.183 : 0.094
      m.envMapIntensity = halo ? 0.95 : 1.26
      m.customProgramCacheKey = () => (flow.field ? 'live-body' : 'field-body')
      // Station offsets, rake of the first joint, and fastener height.
      const seam = new T.Vector4(
        ...({
          Nose: [-1.746, -1.237, 0.02, 0.389],
          Cowl: [0.39, 1.505, -0.148, 0.823],
          Pontoon: [-0.35, 0.764, -0.149, 0.386],
          Side: [0.146, 8, 0.16, 0.512],
        }[part] ?? [8, 8, 0, 8]),
      )
      m.onBeforeCompile = (shader) => {
        shader.uniforms.pearlGrain = { value: pearl }
        shader.uniforms.fouling = flow.dirt
        shader.uniforms.seam = { value: seam }
        shader.vertexShader =
          'varying vec3 mould;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            `
          #include <begin_vertex>
          mould=position;
        `,
          )
        shader.fragmentShader =
          'varying vec3 mould; uniform sampler2D pearlGrain; uniform vec4 seam;uniform float fouling;\n' +
          shader.fragmentShader
            .replace(
              '#include <color_fragment>',
              `
            #include <color_fragment>
            // Independent scales for metallic pigment and the gently
            // rippled lacquer. Both stay fixed to the mould under rotation.
            vec2 sheet=mould.xz+mould.y*vec2(.764,.573);
            vec4 grain=texture2D(pearlGrain,sheet*4.)-.5;
            vec3 peel=texture2D(pearlGrain,sheet*.81).rgb-.5;
            float chroma=max3(diffuseColor.rgb)-min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b));
            float pigment=smoothstep(.04,.46,chroma);
            vec2 joint=vec2(mould.z-seam.x-seam.z*(mould.y-seam.w),mould.z-seam.y);
            float dist=abs(joint.x)<abs(joint.y)?joint.x:joint.y;
            float pixel=max(.00032,fwidth(dist));
            float line=(1.-smoothstep(.00065,.00143+pixel,abs(dist)))*min(1.,.0027/pixel);
            float lip=(1.-smoothstep(.00025,.0009+pixel,abs(dist-.0017)))*min(1.,.00155/pixel);
            float socket=length(vec2(joint.x+.013,mould.y-seam.w));
            float aa=max(.0003,fwidth(socket));
            float ring=1.-smoothstep(.005,.006+aa,socket);
            float stud=1.-smoothstep(.003,.004+aa,socket);
            float insert=1.-smoothstep(.001,.00134+aa,socket);
            float pin=min(1.,.006/aa)*smoothstep(.071,.101,abs(mould.x));
            float channel=max(line,pin*(ring-stud+insert));
            diffuseColor.rgb=mix(diffuseColor.rgb*(1.+.12*grain.b), vec3(.27,.3,.34), stud*pin);
            diffuseColor.rgb*=1.-.86*channel;
            float grime=0.;
            if(fouling>.001 && vViewPosition.z<22.) {
              // Dark flecks thrown from the front tyres along the sidepod,
              // fine dust against the nose and streaks in the low channels.
              float path=abs(mould.x)-.73+.096*mould.z;
              float spray=smoothstep(-1.51,-.43,mould.z)*(1.-smoothstep(.08,.37,abs(path)));
              float lower=1.-smoothstep(.15,.58,mould.y);
              float frontal=1.-smoothstep(-2.52,-.96,mould.z);
              vec2 flowUV=vec2(mould.x*1.37+.54*mould.y+.17*mould.z,mould.z);
              vec3 smear=texture2D(pearlGrain,flowUV*vec2(1.61,.24)).rgb;
              float streak=smear.r*smear.g*.83+.12*peel.g;
              float flake=smoothstep(.29,.488,peel.r+.39*grain.r);
              float dose=.081+.43*lower+.3*frontal+.57*spray;
              grime=clamp(fouling*dose*(.22+1.22*streak+1.42*flake),.0,.91);
              diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.047,.04,.035),grime);
            }
          `,
            )
            .replace(
              '#include <metalnessmap_fragment>',
              `
            #include <metalnessmap_fragment>
            // Printed whites and dark vinyl have less metallic flake.
            metalnessFactor*=.58+pigment*(.42+.1*grain.b);
            metalnessFactor=mix(metalnessFactor,.83,stud*pin);
          `,
            )
            .replace(
              '#include <roughnessmap_fragment>',
              `
            #include <roughnessmap_fragment>
            roughnessFactor+=.059*grain.w+.27*channel+.035*(1.-pigment)+.32*grime;
          `,
            )
            .replace(
              '#include <clearcoat_normal_fragment_maps>',
              `
            #include <clearcoat_normal_fragment_maps>
            #ifdef USE_CLEARCOAT
              vec3 ripple=normalMatrix*(peel*.019+grain.rgb*.012);
              clearcoatNormal=normalize(clearcoatNormal+ripple);
            #endif
          `,
            )
            .replace(
              '#include <aomap_fragment>',
              `
            #include <aomap_fragment>
            // Baked sky visibility was only applied to the pigment. Keep
            // the reflected sky out of shadowed inlets and overlapping skins.
            float skyVisibility=mix(.23,1.,smoothstep(.05,.86,vColor.r));
            reflectedLight.indirectSpecular*=skyVisibility;
            clearcoatSpecularIndirect*=skyVisibility*(1.-.85*grime);
            clearcoatSpecularDirect*=1.-.85*grime;
          `,
            )
            .replace(
              '#include <opaque_fragment>',
              `
            outgoingLight=outgoingLight*(1.-.82*channel)+.049*lip;
            #include <opaque_fragment>
          `,
            )
        flow.coat(shader)
        flow.field?.coat(shader)
      }
    },
  }
}
