import * as T from 'three'
import { visitSites } from './acoustics.js'
import { swatch } from './livery.js'

// One panoramic strip per player. Project the footprints that also feed
// wall echoes. A column stores roof elevation, facade distance, material
// and edge coverage. The ordinary filtered sky supplies everything else.
// Nearby cars need parallax over the whole nose, so intersect those
// separately in the moving coordinate system of the receiving chassis.
const count = 256
const circle = count / (Math.PI * 2)
export function paddock() {
  const row = new Uint8ClampedArray(count * 4)
  const map = new T.DataTexture(new Uint8Array(row.buffer), count, 1)
  map.name = 'Trackside skyline'
  map.wrapS = T.RepeatWrapping
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  const live = { value: 0 }
  const traffic = [new T.Vector4(), new T.Vector4()]
  const paint = [new T.Color(), new T.Color()]
  const local = new T.Quaternion()
  const centre = new T.Vector3()
  let x0 = Infinity,
    z0 = Infinity

  function project(x, z, radius, kind) {
    const dx = x - x0,
      dz = z - z0
    const d2 = dx * dx + dz * dz
    if (d2 > 123 * 123) return
    const d = Math.sqrt(d2)
    const dist = Math.max(4, d - radius * 0.72)
    const height =
      kind === 2 ? 12 : kind === 1 ? 10 : Math.min(47, radius * 1.93)
    const h = Math.round((255 * height) / Math.hypot(height, dist))
    const centre = Math.atan2(dx, dz) * circle - 0.5
    const span = Math.asin(Math.min(0.99, radius / Math.max(d, 0.1))) * circle
    const light = 255 * (1 - T.MathUtils.smoothstep(d, 42, 123))
    for (
      let i = Math.floor(centre - span);
      i <= Math.ceil(centre + span);
      i++
    ) {
      const k = (i & (count - 1)) * 4
      const weight =
        light * T.MathUtils.smoothstep(span - Math.abs(i - centre), -0.86, 0.86)
      if (weight * h <= row[k] * row[k + 3]) continue
      row[k] = h
      row[k + 1] = dist * 2
      row[k + 2] = kind * 127
      row[k + 3] = weight
    }
  }

  function update(race, actors, enabled, p = race.player) {
    const self = actors[p.id]?.root
    live.value = 0
    if (!enabled || !self) return
    const pos = self.position
    if (Math.abs(pos.x - x0) + Math.abs(pos.z - z0) > 0.065) {
      x0 = pos.x
      z0 = pos.z
      row.fill(0)
      visitSites(x0, z0, project)
      map.needsUpdate = true
    }
    // Reflect the two closest liveries, including in a mixed local grid.
    let best = 225,
      next = 225,
      a,
      b
    for (const c of race.cars) {
      const actor = actors[c.id]
      if (c === p || !actor?.root.visible) continue
      const d = pos.distanceToSquared(actor.root.position)
      if (d < best) {
        b = a
        next = best
        a = actor
        best = d
      } else if (d < next) {
        b = actor
        next = d
      }
    }
    local.copy(self.quaternion).invert()
    for (let i = 0; i < 2; i++) {
      const o = i ? b : a
      if (!o) {
        traffic[i].w = 0
        continue
      }
      centre.subVectors(o.root.position, pos).applyQuaternion(local)
      const fade = 1 - T.MathUtils.smoothstep(i ? next : best, 45, 225)
      traffic[i].set(centre.x, centre.y + 0.44, centre.z, fade)
      paint[i].set(swatch[o.team])
    }
    live.value = 1
  }
  function coat(s) {
    Object.assign(s.uniforms, {
      scenery: { value: map },
      closeCars: { value: traffic },
      closePaint: { value: paint },
      onCircuit: live,
    })
    s.fragmentShader =
      `uniform sampler2D scenery;
       uniform float onCircuit;
       uniform vec4 closeCars[2];
       uniform vec3 closePaint[2];\n` +
      s.fragmentShader.replace(
        '#include <aomap_fragment>',
        `#include <aomap_fragment>
        #ifdef USE_CLEARCOAT
        if(onCircuit>.5 && vViewPosition.z<13.){
          vec3 bounce = reflect(-normalize(vViewPosition),clearcoatNormal);
          vec3 rayWorld = bounce*mat3(viewMatrix);
          float elevation=rayWorld.y;
          vec3 localLight=vec3(0.);
          float covered=0.;
          if(elevation>-.07) {
            float azimuth=atan(rayWorld.x,rayWorld.z)*.15915494;
            vec4 building=texture2D(scenery,vec2(azimuth,.5));
            float height=elevation*building.g*128./max(.38,length(rayWorld.xz));
            float terrace=.5+.5*cos(1.91*height);
            float roof=1.-smoothstep(building.r-.052,building.r+.052,elevation);
            covered=building.a*roof*smoothstep(-.07,.012,elevation);
            vec3 plaster=mix(vec3(.31,.42,.55),vec3(.94,.87,.74),terrace);
            vec3 stand=mix(vec3(.14,.145,.17),vec3(.8,.55,.36),terrace);
            float stadium=1.-smoothstep(.02,.32,abs(building.b-.5));
            localLight=mix(plaster,stand,stadium)*(.94-.43*damp);
          }
          // A rounded silhouette for the cockpit and sidepods. The
          // dark lower flank and tyre ends keep the hue on the paint.
          vec3 rayCar=bounce*normalMatrix;
          for(int i=1;i>=0;i--){
            if(closeCars[i].w<.001)continue;
            vec3 axis=vec3(1.09,2.19,.383);
            vec3 centre=(closeCars[i].xyz-mould)*axis;
            vec3 path=normalize(rayCar*axis);
            float travel=dot(centre,path);
            vec3 point=travel*path-centre;
            float radius=dot(point,point);
            float vehicle=closeCars[i].w*smoothstep(.0,.93,travel)*(1.-smoothstep(.24,1.62,radius));
            float flank=1.-smoothstep(.5,.96,abs(point.z));
            vec3 tint=.019+closePaint[i]*flank*smoothstep(-.7,.25,point.y)*2.4;
            localLight=mix(localLight,tint,vehicle);
            covered+=vehicle*(1.-covered);
          }
          float visibility=covered*(.87-.47*channel)*(1.-smoothstep(8.,13.,vViewPosition.z));
          vec3 response=EnvironmentBRDF(geometryClearcoatNormal,geometryViewDir,
              material.clearcoatF0,material.clearcoatF90,material.clearcoatRoughness);
          clearcoatSpecularIndirect=mix(clearcoatSpecularIndirect,response*localLight,visibility);
          reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,
             localLight*(.051+diffuseColor.rgb*.31),visibility*.64);
        }
        #endif`,
      )
  }
  return {
    update,
    coat,
    reset() {
      live.value = 0
    },
  }
}
