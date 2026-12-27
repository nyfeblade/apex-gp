import * as T from 'three'

// Three banks in the existing rear assembly. Draw the light scattered
// back through spray as one camera-facing mesh, with ordinary depth testing.
// The same mesh is picked up by the planar reflection in the wet asphalt.
const vertexShader = `
  attribute vec2 lensCorner;
  attribute float centre;
  uniform float wake;
  varying vec2 uvLamp;
  varying float energy;
  varying float middle;
  void main(){
    vec4 view=modelViewMatrix*vec4(position,1.);
    float distanceToLamp=length(view.xyz);
    float face=dot(normalize(modelViewMatrix[2].xyz),normalize(-view.xyz));
    // Project the source slightly in front of its own sealed cover.
    view.xyz-=normalize(view.xyz)*.018;
    float cone=smoothstep(.22,.91,face);
    float mist=smoothstep(2.,19.,distanceToLamp);
    float falloff=1.-smoothstep(39.,96.,distanceToLamp);
    float extent=.47+mist*.72+wake*.36;
    view.xy+=lensCorner*extent*mix(.76,1.,centre);
    uvLamp=lensCorner;
    middle=centre;
    energy=cone*falloff*(.48+.13*wake+.36*mist);
    gl_Position=projectionMatrix*view;
  }`
const fragmentShader = `
  uniform float pulse;
  varying float energy;
  varying float middle;
  varying vec2 uvLamp;
  void main(){
    vec2 uv=uvLamp;
    float halo=dot(uv,uv);
    uv.x*=mix(2.,1.08,middle);
    float core=dot(uv,uv);
    float fall=exp(-core*108.)*.47+exp(-halo*14.)*.18;
    float flare=exp(-460.*uv.y*uv.y-5.*uv.x*uv.x)*.041;
    vec3 glow=vec3(1.,.015,.003)*(fall+flare);
    glow+=vec3(1.,.09,.018)*exp(-core*492.)*.92;
    gl_FragColor=vec4(glow*(pulse*energy),0.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

export function rainSignal(car, wing, tail, number) {
  const central = car.children.find((o) => o.material === tail)
  const bars = wing.children.find((o) => o.material === tail)
  const material = tail.clone()
  central.material = bars.material = material
  const phase = (number * 0.618034) % 1
  let batch
  function setup() {
    const g = new T.BufferGeometry()
    const p = new T.BufferAttribute(new Float32Array(36), 3)
    const uv = [],
      source = [],
      index = []
    for (let i = 0; i < 3; i++) {
      const j = i * 4
      index.push(j, j + 1, j + 2, j, j + 2, j + 3)
      uv.push(-1, -1, 1, -1, 1, 1, -1, 1)
      source.push(...Array(4).fill(i === 0 ? 1 : 0))
    }
    g.setAttribute('position', p)
    g.setAttribute('lensCorner', new T.Float32BufferAttribute(uv, 2))
    g.setAttribute('centre', new T.Float32BufferAttribute(source, 1))
    g.setIndex(index)
    g.boundingSphere = new T.Sphere(new T.Vector3(0, 0.54, 2.5), 1.96)
    const uniforms = { pulse: { value: 1 }, wake: { value: 0 } }
    const m = new T.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneFactor,
    })
    const o = new T.Mesh(g, m)
    o.renderOrder = 4
    o.name = 'Rain lamp scatter'
    car.add(o)
    const center = new T.Vector3()
    const bounds = new T.Box3(),
      sample = new T.Vector3()
    function mount(bank, light, from, to) {
      bounds.makeEmpty()
      const points = light.geometry.attributes.position
      for (let j = from; j < to; j++)
        bounds.expandByPoint(sample.fromBufferAttribute(points, j))
      bounds.getCenter(center)
      center.z = bounds.max.z
      center.applyMatrix4(light.matrix)
      if (bank > 0) center.applyMatrix4(wing.matrix)
      for (let i = 0; i < 4; i++)
        p.setXYZ(i + 4 * bank, center.x, center.y, center.z)
    }
    let shifted = true
    return {
      o,
      uniforms,
      place(damaged) {
        g.setDrawRange(0, wing.visible ? 18 : 6)
        if (shifted || damaged) {
          central.updateMatrix()
          bars.updateMatrix()
          wing.updateMatrix()
          mount(0, central, 0, central.geometry.attributes.position.count)
          const half = bars.geometry.attributes.position.count / 2
          mount(1, bars, 0, half)
          mount(2, bars, half, half * 2)
          p.needsUpdate = true
          shifted = damaged
        }
      },
    }
  }
  function dim(on, level) {
    const power = on ? 0.085 + level * 4.1 : tail.emissiveIntensity
    // A contact can substitute a scuffed material for either glass.
    central.material.emissiveIntensity = bars.material.emissiveIntensity = power
  }
  return function update(wet, speed, driver, elapsed) {
    const active = wet && !!driver
    if (!active) {
      if (batch) batch.o.visible = false
      dim(false, 0)
      return
    }
    batch ??= setup()
    const t = ((elapsed || 0) * 2.25 + phase) % 1
    const pulse = 1 - T.MathUtils.smoothstep(Math.abs(t - 0.5), 0.176, 0.339)
    dim(true, pulse)
    batch.o.visible = pulse > 0.002
    batch.uniforms.pulse.value = pulse
    batch.uniforms.wake.value = T.MathUtils.smoothstep(speed, 6, 58)
    batch.place(!!driver.strikes)
  }
}
