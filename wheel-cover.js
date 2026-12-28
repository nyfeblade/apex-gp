// The track uses a common rain casing on all three wear grades. Keep the
// S/M/H stamp, team disc and asset provenance when changing the tyre wall.
import { PI, TAU, label } from './base.js'

export function rimDetails(c, arc, compound) {
  // Centred on the 1024-square mould. The retainer itself is 3D hardware.
  const surface = c.createRadialGradient(0, 0, 67, 0, 0, 181)
  surface.addColorStop(0, '#06070b')
  surface.addColorStop(0.23, '#22262e')
  surface.addColorStop(0.42, '#151820')
  surface.addColorStop(0.87, '#23262d')
  surface.addColorStop(1, '#101116')
  arc(123, 99, surface)
  for (const r of [84, 116, 148, 162, 277, 309]) {
    arc(r, 2, '#060708')
    arc(r + 2, 1, '#656973')
  }
  for (let j = 0; j < 18; j++) {
    c.save()
    c.rotate((TAU * j) / 18)
    // Draw the leading lip and a recessed carbon back surface.
    c.beginPath()
    c.moveTo(-17, -144)
    c.lineTo(9, -144)
    c.lineTo(13, -139)
    c.lineTo(-7, -126)
    c.lineTo(-14, -126)
    c.closePath()
    c.fillStyle = '#08090c'
    c.fill()
    c.strokeStyle = '#353740'
    c.lineWidth = 1
    c.stroke()
    c.fillStyle = '#60636c'
    c.fillRect(-14, -146, 23, 1.45)
    c.fillStyle = '#303239'
    c.fillRect(-13, -141, 15, 2)
    if (j % 3 === 0) {
      c.fillStyle = '#07080b'
      c.beginPath()
      c.arc(0, -102, 7, 0, TAU)
      c.fill()
      c.fillStyle = '#565a61'
      c.fillRect(-4, -106, 8, 7)
      c.fillStyle = '#090909'
      c.fillRect(-2, -104, 4, 3)
    }
    c.restore()
  }
  arc(445, 5.5, compound)
  arc(452, 1.5, '#8d8d9561')
  arc(461, 1.6, '#050606')
  for (let j = 0; j < 4; j++) {
    const a = PI * 0.25 + PI * 0.5 * j
    c.save()
    c.rotate(a)
    for (let i = 0; i < 5; i++) {
      arc(401, 14, '#4c4d53', -1.496 + i * 0.012, -1.492 + i * 0.012)
      arc(401, 14, '#4c4d53', -1.652 - i * 0.012, -1.648 - i * 0.012)
    }
    label(c, j % 2 ? 'B72 418' : 'TUBELESS', 0, -383, 12, '#686969')
    // Diamond mould index, centred between the shoulder ribs.
    c.fillStyle = '#595c5e'
    c.beginPath()
    c.moveTo(-19, -369)
    c.lineTo(0, -373)
    c.lineTo(19, -369)
    c.lineTo(0, -365)
    c.fill()
    c.restore()
  }
}
export function coatDisc(m, wetFilm) {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.wetFilm = wetFilm
    shader.fragmentShader =
      'uniform float wetFilm;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
       #include <map_fragment>
       vec2 plate=vMapUv-.5;
       float radius=length(plate);
       float cover=1.-smoothstep(.292,.318,radius);
       float labelArea=smoothstep(.344,.36,radius);
       // The compound colour on the crown becomes a marine blue rain band.
       float power=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b));
       // Keep the quadrant inspection panels and batch numbers neutral.
       float checkPanel=abs(abs(plate.x)-abs(plate.y));
       float printMask=max(smoothstep(.056,.074,checkPanel),smoothstep(.418,.43,radius));
       float blue=wetFilm*labelArea*printMask*smoothstep(.062,.24,power);
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.034,.384,1.11)*power,blue);
       // Two-by-two twill on the cover fades as soon as it is subpixel.
       vec2 loom=plate*172.;
       vec2 weave=sin(vec2(loom.x+loom.y,loom.y-loom.x)*3.14159);
       float yarn=weave.x*weave.y*(1.-smoothstep(.24,.7,fwidth(loom.x)+fwidth(loom.y)));
       diffuseColor.rgb*=1.+cover*yarn*.36;
       // Finish the ring at the rim lock with the turned edges of the
       // fastener seats. Soften with the radial screen-space footprint.
       float beadPx=fwidth(radius);
       float recess = abs(radius-.272);
       float insert=(1.-smoothstep(.001,.003+beadPx,recess))*
         (1.-smoothstep(.003,.012,beadPx));
       diffuseColor.rgb+=vec3(.064,.058,.052)*insert;
       // The metal lock ring and the printed sidewall sit proud of
       // the casing. The same atlas contains the motion-blurred print.
       float ink=smoothstep(.086,.68,power)*labelArea;
       float relief=(.27*insert+.14*ink)*(1.-smoothstep(.002,.008,beadPx));
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
       #include <roughnessmap_fragment>
       roughnessFactor=mix(.493-.116*ink,.326-.1*yarn,cover)-wetFilm*.041-.149*insert;
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
       #include <normal_fragment_maps>
       normal=normalize(normal-vec3(dFdx(relief),dFdy(relief),0.));
      `,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
       #include <metalnessmap_fragment>
       metalnessFactor=mix(.045,.306,cover);
      `,
        )
  }
}
