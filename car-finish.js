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
  outgoingLight *= (1.-fibre*.79*scoop) * mix(1.,.19,recess) * (1.+.61*twill);
  outgoingLight /= 1.+(tray*5.1+fibre*(.76+2.94*face))*peak;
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
      fabric.fill(value, i, i + 3)
      fabric[i + 3] = 255
      for (let k = 0; k < 4; k++) {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
        flakes[i + k] = seed >>> 24
      }
    }
  const cloth = repeat(fabric, size)
  cloth.repeat.set(34, 34)
  const pearl = repeat(flakes, size)
  return {
    carbon(m) {
      m.map = cloth
      m.color.setHex(0x1e232b)
      m.roughness = 0.363
      m.metalness = 0.41
      m.specularIntensity = 0.46
      m.envMapIntensity = 0.55
      m.clearcoat = 0.058
      m.clearcoatRoughness = 0.196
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
          'varying vec3 carbonPoint;\n' +
          shader.fragmentShader
            .replace(
              '#include <map_fragment>',
              `
            // The undertray spans long triangles. Shade inside the overhang
            // per pixel so the unoccluded corners cannot light the whole panel.
            float tray=(1.-smoothstep(.119,.164,carbonPoint.y)) *
               smoothstep(-1.15,-.7,carbonPoint.z) * (1.-smoothstep(1.28,1.77,carbonPoint.z));
            float recess=tray*(1.-smoothstep(.55,.98,abs(carbonPoint.x)));
            float twill = texture2D(map,vMapUv).r - .46;
            diffuseColor.rgb *= .79 + 1.24*twill;
          `,
            )
            .replace(
              '#include <roughnessmap_fragment>',
              `
            #include <roughnessmap_fragment>
            roughnessFactor += .213*tray-.226*twill;
          `,
            )
            .replace(
              '#include <normal_fragment_maps>',
              `
            #include <normal_fragment_maps>
            normal=normalize(normal+.033*vec3(-dFdx(twill),dFdy(twill),0.));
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
      m.metalness = halo ? 0.32 : 0.35
      m.roughness = halo ? 0.295 : 0.254
      m.specularIntensity = 0.78
      m.clearcoat = halo ? 0.67 : 0.91
      m.clearcoatRoughness = halo ? 0.199 : 0.126
      m.envMapIntensity = halo ? 0.95 : 1.32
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
          'varying vec3 mould; uniform sampler2D pearlGrain; uniform vec4 seam;\n' +
          shader.fragmentShader
            .replace(
              '#include <color_fragment>',
              `
            #include <color_fragment>
            vec4 grain=texture2D(pearlGrain,(mould.xz+mould.y*vec2(.764,.573))*4.)-.5;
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
            diffuseColor.rgb=mix(diffuseColor.rgb*(1.+.074*grain.b), vec3(.27,.3,.34), stud*pin);
            diffuseColor.rgb*=1.-.86*channel;
          `,
            )
            .replace(
              '#include <roughnessmap_fragment>',
              `
            #include <roughnessmap_fragment>
            roughnessFactor+=.038*grain.w+.27*channel;
          `,
            )
            .replace(
              '#include <clearcoat_normal_fragment_maps>',
              `
            #include <clearcoat_normal_fragment_maps>
            #ifdef USE_CLEARCOAT
              clearcoatNormal=normalize(clearcoatNormal+vec3(grain.rg*.015,0.));
            #endif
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
      }
    },
  }
}
