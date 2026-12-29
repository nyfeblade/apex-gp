import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { V, paint, mesh, mix, clamp, PI } from './base.js'
import { colors, swatch, short } from './livery.js'

// Cross-sections in mm, measured in the same car space as the cockpit:
// height, half breadth, leading and trailing edges, lower jaw pinch.
const sections = [
  [593, 92, -120, 182, 0.19],
  [600, 111, -151, 208, 0.18],
  [608, 122, -161, 219, 0.18],
  [621, 129, -164, 224, 0.16],
  [657, 138, -158, 235, 0.13],
  [687, 144, -145, 240, 0.08],
  [703, 146, -138, 241, 0.045],
  [731, 149, -131, 242, 0.026],
  [765, 150, -130, 241, 0],
  [792, 149, -128, 238, 0],
  [811, 146, -121, 234, 0],
  [833, 140, -109, 225, 0],
  [853, 128, -92, 210, 0],
  [871, 110, -70, 192, 0],
  [888, 84, -40, 159, 0],
  [898, 57, -6, 125, 0],
  [904, 32, 23, 94, 0],
  [906, 0, 58, 58, 0],
]
const origin = V(0, 0.75, 0.05)
const local = (x, y, z) => V(x, y, z).multiplyScalar(0.001).sub(origin)
function skin(width, height, point) {
  const pos = [],
    uv = [],
    indices = []
  for (let j = 0; j <= height; j++)
    for (let i = 0; i <= width; i++) {
      const u = i / width,
        v = j / height
      const [p, y] = point(u, v, j)
      pos.push(p.x, p.y, p.z)
      uv.push(1 - u, y ?? v)
      if (i < width && j < height) {
        const a = j * (width + 1) + i,
          b = a + width + 1
        indices.push(a, b, a + 1, b, b + 1, a + 1)
      }
    }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}
function shell(segments) {
  return skin(segments, sections.length - 1, (u, v, j) => {
    const [y, w, f, b, pinch] = sections[j],
      a = (2 * u - 1) * PI,
      front = Math.cos(a)
    return [
      local(
        Math.sin(a) * w * (1 - pinch * Math.max(0, front)),
        y,
        (f + b - (b - f) * front) / 2,
      ),
      (y - 593) / 313,
    ]
  })
}
// A narrow aperture under a brow strip, wrapping into the recessed pivots.
function shield(u, v) {
  const a = (2 * u - 1) * 1.49,
    side = Math.abs(2 * u - 1)
  const low = 711 + 17 * side ** 2 + 18 * side ** 8
  const high = 815 - 10 * side ** 2 - 24 * side ** 8
  const bulge = 5 * Math.sin(v * PI)
  return local(
    (154 + bulge * 0.62 - v * 2) * Math.sin(a),
    low + v * (high - low),
    51 - (195 + bulge - 13 * v) * Math.cos(a),
  )
}
// Keep film highlights smooth at close range, without paying for the
// extra rows of triangles on cars further up the straight.
const shieldMesh = skin(84, 14, (u, v) => [shield(u, v)])
const farGlass = skin(24, 6, (u, v) => [shield(u, v)])
// This map carries the film and printed brow only. All the scenery is
// reflected in the shader, using the selected track or studio environment.
const lens = () =>
  paint(1536, 384, (c) => {
    c.scale(1.5, 1.5)
    const grad = c.createLinearGradient(0, 70, 0, 256)
    for (const [p, col] of [
      [0, '#526685'],
      [0.17, '#b5cde9'],
      [0.52, '#d9e3ef'],
      [0.83, '#c1d5fa'],
      [1, '#7089a3'],
    ])
      grad.addColorStop(p, col)
    c.fillStyle = grad
    c.fillRect(0, 0, 1024, 256)
    const line = (x, y, w, h, col) => {
      c.fillStyle = col
      c.fillRect(x, y, w, h)
    }
    line(0, 0, 1024, 72, '#f3f6f9')
    line(0, 62, 1024, 9, '#10131e')
    line(0, 66, 1024, 1.8, '#60728a')
    line(0, 71, 1024, 3, '#1e2939')
    line(0, 239, 1024, 17, '#0c1119')
    const top = c.createLinearGradient(0, 0, 0, 28)
    top.addColorStop(0, '#010610ba')
    top.addColorStop(1, '#10121c00')
    line(0, 0, 1024, 28, top)
    c.textAlign = 'center'
    c.fillStyle = '#131729'
    c.font = 'italic 1000 53px Arial'
    c.fillText('APEX GP', 512, 51, 295)
    for (const side of [-1, 1]) {
      c.save()
      c.translate(512, 0)
      c.scale(side, 1)
      c.transform(1, 0, -0.32, 1, 9, 0)
      for (const [x, width] of [
        [133, 6],
        [144, 10],
        [159, 16],
      ]) {
        line(x, 24, width, 21, '#14192a')
      }
      line(182, 24, 109, 8, '#151925')
      line(182, 37, 109, 8, '#c3263d')
      line(304, 23, 1, 24, '#343749')
      for (let j = 0; j < 12; j++)
        line(316 + j * 4, 25, 1 + (j % 3) * 0.6, 19 - (j % 4), '#222531')
      c.restore()
      // Edges of the stack of clear films, and the retaining slots.
      c.save()
      if (side === 1) {
        c.translate(1024, 0)
        c.scale(-1, 1)
      }
      for (const [x, y] of [
        [158, 161],
        [240, 161],
      ]) {
        const rim = c.createRadialGradient(x, y, 6, x, y, 26)
        rim.addColorStop(0, '#030610dd')
        rim.addColorStop(0.48, '#020512ad')
        rim.addColorStop(1, '#06091100')
        line(x - 30, y - 30, 60, 60, rim)
      }
      for (let j = 0; j < 3; j++) {
        c.beginPath()
        c.moveTo(513, 79 + j * 3)
        c.lineTo(210 + j * 5, 79 + j * 3)
        c.bezierCurveTo(187, 79, 118, 125, 114 + j * 5, 156)
        c.bezierCurveTo(108, 202, 172, 231 - j * 3, 215, 231 - j * 3)
        c.lineTo(513, 231 - j * 3)
        c.strokeStyle = j ? '#455c7759' : '#131c34b0'
        c.lineWidth = 1.7
        c.stroke()
      }
      c.beginPath()
      c.moveTo(174, 152)
      c.bezierCurveTo(172, 119, 73, 120, 63, 139)
      c.bezierCurveTo(37, 184, 129, 189, 171, 173)
      c.lineTo(202, 164)
      c.closePath()
      c.fillStyle = '#8e97c957'
      c.fill()
      c.strokeStyle = '#222d58cd'
      c.stroke()
      for (let i = 0; i < 6; i++) line(77 + i * 5, 142, 1.7, 28, '#536d91ac')
      c.restore()
    }
  })

// A static cubemap doesn't contain the car itself. For close-ups, trace
// reflected rays against the cockpit hoop, its central post and coaming.
// Work in chassis space so reflections slide over the film as the head turns.
// Reuse the standard PMREM sample. No mirror cameras or extra passes.
function optics(car, map, flow) {
  const glass = new T.MeshStandardMaterial({
    map,
    metalness: 0.94,
    roughness: 0.047,
  })
  const viewToCar = { value: new T.Matrix4() }
  glass.onBeforeRender = (_, scene, camera) => {
    viewToCar.value
      .multiplyMatrices(camera.matrixWorldInverse, car.matrixWorld)
      .invert()
  }
  glass.customProgramCacheKey = () => 'driverOptics'
  glass.onBeforeCompile = (s) => {
    s.uniforms.viewToCar = viewToCar
    s.fragmentShader =
      'uniform mat4 viewToCar;\n' +
      s.fragmentShader
        .replace(
          '#include <metalnessmap_fragment>',
          `
      #include <metalnessmap_fragment>
      // Satin anti-glare strip printed onto a dichroic mirrored shield.
      float area=smoothstep(.047,.069,vMapUv.y)*(1.-smoothstep(.71,.733,vMapUv.y));
      metalnessFactor*=area;
      roughnessFactor=mix(.29,roughnessFactor,area);
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      vec3 ray=mat3(viewToCar)*reflect(-normalize(vViewPosition),normal);
      vec3 origin=(viewToCar*vec4(-vViewPosition,1.)).xyz;
      vec2 radial=origin.xz+vec2(0.,.319);
      float b=dot(radial,ray.xz);
      float a=max(.0001,dot(ray.xz,ray.xz));
      float travel=(sqrt(max(0.,b*b-a*(dot(radial,radial)-.0824)))-b)/a;
      if(radial.y+travel*ray.z>0.) travel=(.284-sign(ray.x)*origin.x)/max(abs(ray.x),.0001);
      vec3 hit=origin+travel*ray;
      // Match the raised hoop and 20 mm post in car.js.
      float lift=.195*(1.-smoothstep(-.26,.29,hit.z));
      float drop=hit.y-.78-lift+.028*smoothstep(.32,.6,-hit.z);
      float span=1.-smoothstep(.08,.27,hit.z);
      float aa=min(.034,.002+fwidth(drop)*.6);
      float hoop=(1.-smoothstep(.032-aa,.032+aa,abs(drop)))*span;
      vec3 post=origin+ray*(.59+origin.z+.18*(.947-origin.y))/max(-ray.z+.18*ray.y,.01);
      float pillar=(1.-smoothstep(.008,.012+min(.02,.5*fwidth(post.x)),abs(post.x)))*step(post.y,.947)*step(ray.z,-.2);
      float deck=1.-smoothstep(.565,.609,hit.y);
      float cabin=max(hoop,max(pillar,deck));
      float edge=1.-clamp(dot(normalize(vViewPosition),normal),0.,1.);
      vec3 filterColor=mix(vec3(.88,.95,1.),vec3(.42,.67,1.2),smoothstep(.01,.27,edge));
      filterColor=mix(filterColor,vec3(1.28,.75,.48),smoothstep(.27,.57,edge));
      float glint=1.-smoothstep(.0,.005+aa,abs(drop-.021));
      glint*=.22+.78*smoothstep(.05,.34,abs(ray.x));
      glint+=.45*(1.-smoothstep(.0,.002+aa,abs(drop+.017)));
      vec3 graphite=vec3(.004,.007,.014)+vec3(.093,.127,.196)*glint*hoop;
      vec3 mirror=(outgoingLight*1.24+vec3(.003,.005,.012))*filterColor;
      mirror=mix(mirror,graphite+.015*mirror,cabin*.98);
      // Grazing light catches the exposed edge on each thin film.
      float edgeY=abs(.394-vMapUv.y)-.262;
      float edgeWidth=max(fwidth(vMapUv.y),.003);
      float rimWidth=max(.0,1.-abs(edgeY)/edgeWidth)*min(1.,.004/edgeWidth);
      mirror+=vec3(.075,.102,.145)*rimWidth*(1.-smoothstep(.22,.31,abs(vMapUv.x-.5)));
      outgoingLight=mix(outgoingLight,mirror,area);
      #include <opaque_fragment>
    `,
        )
    flow?.coat(s)
  }
  return glass
}
function graphic(t, num, hero) {
  const w = hero ? 1536 : 384
  return paint(w, w / 2, (c) => {
    c.scale(w / 1536, w / 1536)
    const accent = [
        '#fff4e7',
        '#ffbe24',
        '#dafa21',
        '#3affdd',
        '#50caff',
        '#d8ff41',
      ][t],
      dark = '#0c101b',
      base = swatch[t],
      white = '#fafaf8'
    c.fillStyle = base
    c.fillRect(0, 0, 1536, 768)
    function decal(col, ...a) {
      c.fillStyle = col
      c.beginPath()
      for (let i = 0; i < a.length; i += 2) c.lineTo(a[i], a[i + 1])
      c.closePath()
      c.fill()
    }
    c.translate(768, 0)
    for (let s of [-1, 1]) {
      c.save()
      c.scale(s, 1)
      decal(dark, 0, 0, 258, 0, 371, 155, 768, 43, 768, 132, 515, 266, 0, 227)
      decal(colors[t], 37, 0, 164, 0, 275, 153, 390, 185, 140, 234)
      decal(accent, 50, 0, 74, 0, 173, 194, 137, 202)
      decal(white, 125, 0, 137, 0, 261, 174, 691, 60, 305, 224)
      decal(colors[t], 0, 158, 301, 209, 768, 74, 768, 275, 0, 234)
      decal(accent, 57, 50, 66, 42, 151, 178, 142, 175)
      decal(white, 0, 192, 356, 245, 768, 150, 768, 190, 380, 299, 0, 244)
      decal(dark, 0, 220, 366, 273, 768, 171, 768, 357, 0, 424)
      decal(accent, 314, 402, 768, 228, 768, 248, 355, 425)
      decal(white, 0, 450, 345, 401, 768, 256, 768, 435, 301, 481, 0, 498)
      decal(base, 0, 448, 362, 408, 768, 285, 768, 379, 277, 478, 0, 507)
      decal(dark, 0, 475, 423, 434, 768, 569, 768, 716, 0, 715)
      decal(accent, 0, 493, 271, 463, 700, 665, 591, 644, 232, 501)
      decal(colors[t], 0, 519, 250, 493, 534, 655, 0, 687)
      decal(white, 0, 642, 291, 617, 561, 667, 768, 625, 768, 723, 0, 723)
      decal(dark, 0, 670, 343, 652, 768, 684, 768, 770, 0, 770)
      c.fillStyle = accent
      c.fillRect(0, 688, 768, 7)
      c.fillStyle = '#2d3039'
      c.fillRect(0, 727, 768, 5)

      c.restore()
      c.save()
      c.translate(s * 524, 335)
      c.rotate(-s * 0.29)
      c.textAlign = 'center'
      c.font = 'italic 1000 127px Arial'
      c.lineJoin = 'round'
      c.lineWidth = 14
      c.strokeStyle = dark
      c.strokeText(num, 0, 42, 165)
      c.fillStyle = white
      c.fillText(num, 0, 42, 165)
      c.restore()
      c.save()
      c.scale(s, 1)
      for (const j of [0, 1, 2, 3]) {
        decal(
          accent,
          553 + j * 16,
          436 - j * 5,
          568 + j * 16,
          421 - j * 5,
          576 + j * 16,
          418 - j * 5,
          561 + j * 16,
          433 - j * 5,
        )
      }
      c.restore()
      c.save()
      c.translate(s * 339, 546)
      c.rotate(0.215 * s)
      c.textAlign = 'center'
      c.fillStyle = dark
      c.beginPath()
      c.roundRect(-99, -27, 198, 55, 10)
      c.fill()
      c.fillStyle = white
      c.font = 'italic bold 31px Arial'
      c.fillText(short[t] + '  /  ' + num, 0, 11, 164)
      c.restore()
    }
    // Roundel on the forward crown. Keep the real car number on
    // the flanks, with a compact team monogram visible from the front.
    c.save()
    c.translate(0, 134)
    c.scale(1, 0.76)
    for (const [r, fill] of [
      [64, dark],
      [60, white],
      [56, dark],
      [49, base],
      [44, dark],
    ]) {
      c.fillStyle = fill
      c.beginPath()
      c.arc(0, 0, r, 0, 2 * PI)
      c.fill()
    }
    c.fillStyle = white
    c.textAlign = 'center'
    c.font = 'italic 1000 39px Arial'
    c.fillText(short[t], 0, 13, 83)
    c.fillStyle = accent
    c.fillRect(-19, 23, 38, 4)
    c.restore()
    // Pinholes in the filter screen, in register with the curved louvers.
    for (const [x, y, w, h, fill] of [
      [-65, 565, 130, 79, '#142037'],
      [-62, 568, 124, 72, '#c5d2e4'],
      [-59, 571, 118, 67, '#080b12'],
    ]) {
      c.beginPath()
      c.fillStyle = fill
      c.roundRect(x, y, w, h, 13)
      c.fill()
    }
    c.fillStyle = '#3e4352'
    for (let y = 577; y < 635; y += 5)
      for (let x = -51; x < 51; x += 6) c.fillRect(x + (y % 2) * 3, y, 2.5, 2.5)
    // Feather the undercut to match shield()'s curved lower edge.
    if (hero) {
      for (let i = -355; i <= 355; i += 2) {
        const side = Math.abs(i / 364)
        const y = ((195 - 17 * side ** 2 - 18 * side ** 8) * 768) / 313
        const shade = c.createLinearGradient(0, y, 0, y + 19)
        shade.addColorStop(0, '#040518c0')
        shade.addColorStop(1, '#05071a00')
        c.fillStyle = shade
        c.fillRect(i, y, 2, 20)
      }
    }
  })
}
// Construction point on the same shell stations used by the enamel.
// Angle follows the UV seam, so vents sit flush through the jaw pinch.
function contour(a, y, out) {
  const j = sections.findIndex((p) => p[0] >= y)
  const low = sections[j - 1],
    high = sections[j],
    u = (y - low[0]) / (high[0] - low[0])
  const [_, w, f, b, pinch] = high.map((x, i) => low[i] + (x - low[i]) * u)
  const c = Math.cos(a)
  return local(
    Math.sin(a) * (w * (1 - pinch * c) + out),
    y,
    (f + b - (b - f + 2 * out) * c) / 2,
  )
}
function fittings() {
  const pieces = []
  function part(geo, p, color, rot = [0, 0, 0]) {
    if (!geo.index)
      geo.setIndex(
        Array.from({ length: geo.attributes.position.count }, (_, i) => i),
      )
    geo.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...rot)))
    geo.translate(p.x, p.y, p.z)
    const col = new T.Color(color),
      cs = new Float32Array(geo.attributes.position.count * 3)
    for (let i = 0; i < cs.length; i += 3) col.toArray(cs, i)
    geo.setAttribute('color', new T.BufferAttribute(cs, 3))
    pieces.push(geo)
  }
  const black = '#070911',
    silver = '#a8acb7'
  const edge = (points, r, col) =>
    part(
      new T.TubeGeometry(
        new T.CatmullRomCurve3(points),
        Math.ceil(points.length * 1.16),
        r,
        6,
        false,
      ),
      V(),
      col,
    )
  // Form the lower gasket on the same pinched jaw stations as the shell.
  const ledge = (radius, height, front, back, amount) =>
    Array.from({ length: 57 }, (_, i) => {
      const a = (i * PI) / 28
      return local(
        radius * Math.sin(a) * (1 - amount * Math.max(0, Math.cos(a))),
        height,
        (front + back - (back - front) * Math.cos(a)) / 2,
      )
    })
  edge(ledge(113, 601, -153, 210, 0.18), 0.0048, black)
  edge(ledge(104, 596, -144, 199, 0.18), 0.0031, '#40424a')
  // Corrugated, inset chin intake. Follow the compound curve of the jaw.
  for (let j = 0; j < 4; j++) {
    const y = 669 - j * 6
    const line = (u, v) =>
      contour(
        (u - 0.5) * 0.442,
        y + v * 3.4,
        1 + v * 2.1 * Math.sin(PI * u) ** 0.6,
      )
    part(
      skin(12, 1, (u, v) => [line(u, v)]),
      V(),
      '#202631',
    )
    edge(
      Array.from({ length: 9 }, (_, i) => line(i / 8, 1)),
      0.00058,
      '#939daa',
    )
  }
  for (const row of [0, 1]) {
    const border = Array.from({ length: 49 }, (_, i) => shield(i / 48, row))
    edge(border, row ? 0.0038 : 0.003, black)
  }
  for (const s of [-1, 1]) {
    const pin = (p, r, d, col, a, n = 24) =>
      part(new T.CylinderGeometry(r, r, d, n), p, col, [0, a, (-s * PI) / 2])
    const bevel = (p, r, t, col, a, n = 26) =>
      part(new T.TorusGeometry(r, t, 5, n), p, col, [0, a + (s * PI) / 2, 0])
    // Turned shoulder, stepped alloy retainer and recessed hex drive.
    const pivot = (x) => local(s * x, 762, 34)
    pin(pivot(151), 0.022, 0.012, black, 0)
    bevel(pivot(157), 0.019, 0.0018, '#293140', 0)
    pin(pivot(158), 0.016, 0.003, '#50596b', 0)
    bevel(pivot(159), 0.015, 0.001, silver, 0)
    pin(pivot(160), 0.012, 0.003, '#131623', 0)
    bevel(pivot(161), 0.0098, 0.001, '#747986', 0)
    pin(pivot(162), 0.0068, 0.002, '#ac9d7e', 0)
    pin(pivot(163), 0.0035, 0.002, black, 0, 6)
    for (let j = 0; j < 6; j++) {
      const a = (j * PI) / 3
      pin(
        local(s * 160, 762 + 13 * Math.sin(a), 34 + 13 * Math.cos(a)),
        0.00125,
        0.0012,
        black,
        0,
        8,
      )
    }
    for (const u of [0.5 + s * 0.265, 0.5 + s * 0.345]) {
      const a = (s * PI) / 2 - (u * 2 - 1) * 1.49,
        p = shield(u, 0.37)
      const along = (d) =>
        p.clone().add(V(s * Math.cos(a) * d, 0, -s * Math.sin(a) * d))
      pin(p, 0.006, 0.006, black, a, 16)
      bevel(along(0.003), 0.0053, 0.00083, '#5c6373', a, 16)
      pin(p, 0.00365, 0.009, silver, a, 14)
      bevel(along(0.0045), 0.0031, 0.0006, '#d4dceb', a, 16)
      pin(along(0.0045), 0.0018, 0.0006, '#202228', a, 6)
    }
    // Chin strap anchor and head-restraint tether eye behind the shield pivot.
    pin(local(s * 137, 682, 117), 0.012, 0.011, black, 0)
    pin(local(s * 143, 682, 117), 0.009, 0.004, silver, 0)
    pin(local(s * 146, 682, 117), 0.005, 0.003, '#3c3e42', 0)
    edge(
      [
        local(s * 145, 682, 118),
        local(s * 139, 681, 139),
        local(s * 124, 677, 161),
        local(s * 100, 669, 188),
      ],
      0.0032,
      black,
    )
    // Moulded carbon scoops and recessed mouths. The lower lip
    // rises out of the surface before the duct tapers into the crown.
    const scoop = (u, v, h = 1) => {
      const arch = Math.pow(Math.sin(PI * u), 0.48)
      return contour(
        s * 0.525 + (u - 0.5) * 0.237 * (1 - v * 0.36),
        831 + v * 31 + 4.8 * h * arch + 3 * (1 - arch),
        0.38 + arch * (9.5 - 10 * v * v) * h,
      )
    }
    part(
      skin(12, 6, (u, v) => [scoop(u, v)]),
      V(),
      '#212634',
    )
    part(
      skin(14, 1, (u, v) => [scoop(u, 0.003 * (1 - v), v)]),
      V(),
      black,
    )
    for (const t of [0, 1]) {
      edge(
        Array.from({ length: 15 }, (_, i) => scoop(i / 14, 0.003 * (1 - t), t)),
        0.00089,
        t ? '#737f8e' : '#151722',
      )
    }
    for (let j = 0; j < 3; j++) {
      const vent = (u, v) => {
        const angle = s * 0.635 + (u - 0.5) * 0.301
        const height =
          650 +
          j * 10 +
          (u - 0.5) * s * 5 +
          v * 5.7 * Math.pow(Math.sin(PI * u), 0.38)
        return contour(angle, height, 0.45 + v * 1.85)
      }
      part(
        skin(14, 1, (u, v) => [vent(u, v)]),
        V(),
        black,
      )
      edge(
        Array.from({ length: 10 }, (_, i) => vent(i / 9, 1)),
        0.00066,
        '#888ea3',
      )
    }
  }
  part(
    new RoundedBoxGeometry(0.035, 0.012, 0.009, 1, 0.0024),
    local(0, 710, -145),
    black,
  )
  part(
    new RoundedBoxGeometry(0.022, 0.006, 0.003, 1, 0.0011),
    local(0, 712, -150),
    '#6a7685',
  )
  for (let j = -2; j <= 2; j++)
    part(
      new T.BoxGeometry(0.0012, 0.004, 0.001),
      local(j * 3.8, 712, -151.5),
      '#c5ced7',
    )
  return mergeGeometries(pieces)
}
let shared
export function racingHelmet(parent, hero, flow) {
  if (!shared) {
    shared = {
      high: shell(88),
      seal: new T.SphereGeometry(1, 26, 12).scale(0.106, 0.064, 0.12),
      padding: new T.MeshStandardMaterial({ color: 0x181922, roughness: 0.88 }),
      low: shell(24),
      fittings: fittings(),
      hardware: new T.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.35,
        metalness: 0.44,
      }),
      film: lens(),
    }
  }
  const group = new T.Group()
  group.position.copy(origin)
  group.name = 'Driver helmet'
  parent.add(group)
  const finish = new T.MeshPhysicalMaterial({
    roughness: 0.218,
    metalness: 0.16,
    clearcoat: 0.88,
    clearcoatRoughness: 0.111,
    envMapIntensity: 0.77,
  })
  if (flow) finish.onBeforeCompile = flow.coat
  const head = mesh(group, shared.high, finish)
  const glass = mesh(group, shieldMesh, optics(parent, shared.film, flow))
  const rig = mesh(group, shared.fittings, shared.hardware)
  head.castShadow = head.receiveShadow = glass.receiveShadow = true
  // Dark, padded neck seal closes the underside when seen from a low camera.
  const seal = mesh(group, shared.seal, shared.padding, V(0, -0.177, 0))
  seal.receiveShadow = true
  rig.receiveShadow = true
  let last = -1,
    labelNumber = -1,
    age = 0
  group.pose = (team, num, p, dt, distance) => {
    if (last !== team || labelNumber !== num) {
      labelNumber = num
      last = team
      finish.map?.dispose()
      finish.map = graphic(team, num, hero)
    }
    glass.geometry = distance > 19 ? farGlass : shieldMesh
    head.geometry = distance > 19 ? shared.low : shared.high
    seal.visible = rig.visible = distance < 16
    age = p ? age + dt : 0
    // Look into the corner, hold against lateral load and let the neck
    // absorb the high-frequency strike as each axle climbs the kerb.
    const load = p?.lateral || 0
    const corner = clamp(
      (p?.frontAngle || 0) * 2.7 + load * 0.0019,
      -0.31,
      0.31,
    )
    const bump = (p?.kerb || 0) * Math.min(1, (p?.v || 0) / 34)
    const jolt = Math.sin((p?.s || 0) * ((2 * PI) / 1.56)) * bump
    const idle =
      p && p.v < 1 && !p.retired ? 0.048 * Math.sin(age * 1.87 + num) : 0
    const settle = p ? Math.min(0.9, dt * 10) : 1
    const r = group.rotation
    r.y = mix(r.y, -corner + idle, settle * 2)
    r.x = mix(
      r.x,
      clamp((p?.a || 0) * 0.0019, -0.069, 0.023) - (p?.retired ? 0.085 : 0),
      settle,
    )
    r.z = mix(r.z, clamp(load * 0.0016 + jolt * 0.027, -0.075, 0.075), settle)
    group.position.y = mix(
      group.position.y,
      origin.y + 0.004 * jolt - 0.004 * Math.abs(r.z),
      settle * 1.6,
    )
    group.position.x = mix(group.position.x, origin.x - r.z * 0.079, settle)
    group.position.z = mix(group.position.z, origin.z + r.x * 0.077, settle)
  }
  return group
}
