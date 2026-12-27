import * as T from 'three'
import { sun } from './base.js'

// A torn laminate with a lifted outer skin, darker interior and broken
// edge. Shear and stretch instances independently along the fibre direction.
function laminate() {
  const border = [
    [-0.55, -0.13, -0.04],
    [-0.29, -0.12, -0.01],
    [-0.45, -0.28, -0.04],
    [0.15, -0.41, -0.01],
    [0.33, -0.24, 0.08],
    [0.49, 0.27, 0.22],
    [0.25, 0.21, 0.09],
    [0.31, 0.35, 0.07],
    [-0.29, 0.41, -0.03],
    [-0.33, 0.09, -0.04],
  ]
  const vertices = [],
    tint = []
  function vertex(i, top, shade) {
    const [x, y, z] = border[i]
    vertices.push(x, y, z + (top ? 0.023 : -0.023))
    tint.push(shade, shade, shade)
  }
  const count = border.length
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count
    for (const top of [true, false]) {
      const tone = top ? 1 : 0.27
      vertices.push(0, 0, top ? 0.043 : -0.003)
      tint.push(tone, tone, tone)
      vertex(top ? i : j, top, tone * (i % 3 === 0 ? 0.48 : 0.85))
      vertex(top ? j : i, top, tone * 0.74)
    }
    const tone = i % 2 ? 0.1 : 0.32
    vertex(i, false, tone)
    vertex(j, false, tone)
    vertex(j, true, 0.55)
    vertex(j, true, 0.55)
    vertex(i, true, 0.55)
    vertex(i, false, tone)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
  geo.computeVertexNormals()
  return geo
}

function occlusion() {
  // y scale is free on a horizontal quad. Use it for optical density.
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    vertexShader: `
      varying vec2 v;
      varying float density;
      void main(){
        v=2.*uv-1.;
        density=instanceMatrix[1].y;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 v;
      varying float density;
      void main(){
        float a=max(0.,1.-dot(v,v));
        gl_FragColor=vec4(.006,.005,.009,density*a*a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}

function mist() {
  // Orient each puff in camera space but calculate the bottom falloff
  // in world space. The light stays fixed as the replay camera moves.
  return new T.ShaderMaterial({
    uniforms: { sun: { value: sun } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform vec3 sun;
      varying vec2 v;
      varying vec3 tint;
      varying vec3 light;
      varying vec3 params;
      varying float ground;
      void main(){
        vec4 p=modelViewMatrix*instanceMatrix[3];
        vec2 a=instanceMatrix[0].xy;
        mat2 rot=mat2(a.x,a.y,-a.y,a.x);
        vec2 offset=rot*position.xy*vec2(1.22,1.);
        v=uv*2.-1.;
        ground=(instanceMatrix[2].x+dot(offset,viewMatrix[1].xy))/max(.05,length(a));
        params=vec3(instanceMatrix[2].y,instanceMatrix[2].z*smoothstep(.25,2.,-p.z),instanceMatrix[1].z);
        light=(viewMatrix*vec4(sun,0.)).xyz;
        float backlight=pow(max(0.,dot(normalize(p.xyz),light)),5.);
        tint=instanceColor*(.88+.48*backlight);
        p.xy+=offset;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      varying vec2 v;
      varying vec3 tint;
      varying vec3 light;
      varying vec3 params;
      varying float ground;
      float hash(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float n(vec2 p){
        vec2 f=fract(p),i=floor(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
      }
      void main(){
        float r=dot(v,v);
        if(r>=1.||ground<=0.)discard;
        vec2 p=v*2.95+vec2(params.x,params.x*.31);
        float t=params.z;
        float a=n(p+vec2(.2,-.3)*t);
        float b=n(p*2.21+a+vec2(-.2,.57)*t);
        float c=n(p*5.8+b-t*.21);
        float cloud=.43*a+.29*b+.18*c+.10*n(p*14.+a);
        float border=1.-smoothstep(.07,1.,r+.83*(.52-cloud));
        float density=border*smoothstep(.0,.15,ground)*(1.-r*r);
        float lit=.50+.51*cloud+.24*smoothstep(.03,.59,ground)+.09*light.z;
        gl_FragColor=vec4(tint*lit,params.y*density*(.36+1.21*cloud));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}

function hotMetal() {
  // A single camera-facing ribbon carries a hot core, a cooling tail
  // and its much softer halo. A foreshortened spark becomes a small bead.
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    toneMapped: false,
    vertexShader: `
      varying vec2 v;
      varying vec3 tint;
      varying float aspect;
      void main(){
        vec4 p=modelViewMatrix*instanceMatrix[3];
        vec3 d=mat3(modelViewMatrix)*instanceMatrix[2].xyz;
        vec2 path=d.xy-d.z*p.xy/min(-.01,p.z);
        float l=length(path);
        vec2 dir=l>.0001?path/l:vec2(1.,0.);
        float width=instanceMatrix[0].x;
        float size=max(width,-p.z*.00072);
        float radius=5.3*size;
        aspect=l/radius;
        v=vec2(position.x*(aspect+2.),position.y*2.);
        p.xy+=(v.x*dir+v.y*vec2(-dir.y,dir.x))*radius;
        tint=instanceColor*width/size*smoothstep(.32,1.,-p.z);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      varying vec2 v;
      varying vec3 tint;
      varying float aspect;
      void main(){
        float end=max(0.,abs(v.x)-aspect*.5);
        float r2=end*end+v.y*v.y;
        float head=clamp(v.x/max(.01,aspect)+.56,.0,1.);
        float heat=.09+.91*head;
        float core=exp2(-r2*(112.-68.*heat));
        float halo=exp2(-r2*6.);
        vec3 rgb=tint*heat*(core*vec3(1.,.57+.43*head,.24+.76*head)+halo*vec3(.064,.026,.008));
        gl_FragColor=vec4(rgb,1.);
        #include <colorspace_fragment>
      }`,
  })
}

// All four batches survive replay seeks. Only instance data is transient.
export function impactLayers(scene, max) {
  function batch(geo, mat, n, order = 0, color = false) {
    const o = new T.InstancedMesh(geo, mat, n)
    if (color) {
      o.setColorAt(0, new T.Color())
      o.instanceColor.setUsage(T.DynamicDrawUsage)
    }
    o.count = 0
    o.frustumCulled = false
    o.renderOrder = order
    scene.add(o)
    o.instanceMatrix.setUsage(T.DynamicDrawUsage)
    return o
  }
  const shards = batch(
    laminate(),
    new T.MeshStandardMaterial({
      metalness: 0.18,
      roughness: 0.49,
      vertexColors: true,
    }),
    max,
    0,
    true,
  )
  shards.castShadow = shards.receiveShadow = true
  const shadows = batch(
    new T.PlaneGeometry().rotateX(-Math.PI / 2),
    occlusion(),
    max + 48,
  )
  const clouds = batch(new T.PlaneGeometry(), mist(), 192, 7, true)
  const span = batch(new T.PlaneGeometry(), hotMetal(), 1100, 9, true)
  return { shards, shadows, clouds, span }
}
