import * as T from 'three'
const sprint = [
  [0, 0],
  [0, -190],
  [26, -279],
  [139, -355],
  [285, -368],
  [340, -324],
  [332, -266],
  [236, -189],
  [235, -113],
  [316, -63],
  [444, -91],
  [557, -207],
  [643, -237],
  [690, -185],
  [648, -72],
  [552, 58],
  [543, 134],
  [595, 262],
  [554, 350],
  [402, 441],
  [287, 430],
  [219, 333],
  [179, 291],
  [49, 279],
  [0, 213],
  [0, 113],
]

// The long coastal course opens the northern section into a much
// longer flat-out run and brings the back straight inland.
const coast = [
  [0, 0],
  [0, -248],
  [36, -333],
  [176, -370],
  [322, -379],
  [416, -322],
  [394, -224],
  [237, -188],
  [168, -124],
  [189, -57],
  [320, -77],
  [462, -129],
  [566, -224],
  [718, -252],
  [830, -172],
  [891, -11],
  [804, 125],
  [610, 142],
  [468, 49],
  [341, 76],
  [358, 228],
  [320, 364],
  [232, 408],
  [137, 348],
  [54, 323],
  [0, 247],
]
// New courses use survey vertices with rounded approaches between them.
// The common timing line and the straight on both sides keep the pit lane
// aligned with the car physics. Distances below are in design coordinates.
const mistral = [
  [0, 0],
  [0, -258],
  [64, -341],
  [210, -364],
  [413, -306],
  [482, -220],
  [439, -113],
  [305, -57],
  [272, 21],
  [366, 75],
  [480, 36],
  [648, -177],
  [769, -191],
  [840, -85],
  [770, 143],
  [689, 178],
  [604, 151],
  [559, 203],
  [610, 326],
  [526, 423],
  [326, 436],
  [249, 338],
  [164, 291],
  [64, 308],
  [0, 259],
]
const summit = [
  [0, 0],
  [0, -227],
  [58, -317],
  [151, -311],
  [230, -139],
  [306, -124],
  [342, -205],
  [289, -313],
  [362, -380],
  [451, -337],
  [498, -109],
  [567, -85],
  [699, -240],
  [764, -194],
  [733, -79],
  [576, 115],
  [473, 124],
  [385, 6],
  [292, 49],
  [318, 137],
  [579, 228],
  [620, 314],
  [540, 388],
  [389, 373],
  [185, 229],
  [119, 222],
  [72, 287],
  [0, 251],
]
const harbour = [
  [0, 0],
  [0, -298],
  [34, -356],
  [414, -356],
  [492, -337],
  [475, -254],
  [196, -216],
  [154, -168],
  [186, -110],
  [434, -67],
  [502, -107],
  [587, -255],
  [662, -270],
  [693, -220],
  [693, 165],
  [652, 213],
  [306, 43],
  [249, 85],
  [290, 151],
  [570, 281],
  [559, 366],
  [274, 401],
  [192, 360],
  [134, 243],
  [92, 211],
  [31, 243],
  [0, 205],
]

// Sample by distance before smoothing. A Gaussian window rounds a sharp
// survey vertex across both adjoining straights without changing the pitch
// of the timing straight. Wrap at the seam so the tangent stays continuous.
function rounded(vertices, sigma) {
  const lengths = [0]
  vertices.forEach(([x, z], i) => {
    const [a, b] = vertices[(i + 1) % vertices.length]
    lengths.push(lengths[i] + Math.hypot(a - x, b - z))
  })
  const perimeter = lengths[lengths.length - 1],
    samples = Math.ceil(perimeter / 4)
  const ds = perimeter / samples
  let leg = 0
  const poly = Array.from({ length: samples }, (_, i) => {
    const s = i * ds
    while (lengths[leg + 1] < s) leg++
    const k = (s - lengths[leg]) / (lengths[leg + 1] - lengths[leg])
    const [x, z] = vertices[leg],
      [a, b] = vertices[(leg + 1) % vertices.length]
    return [x + (a - x) * k, z + (b - z) * k]
  })
  const radius = Math.ceil((3.5 * sigma) / ds)
  return poly.map((_, i) => {
    let x = 0,
      z = 0,
      mass = 0
    for (let j = -radius; j <= radius; j++) {
      const [a, b] = poly[(i + j + samples) % samples]
      const q = Math.exp(-0.5 * ((j * ds) / sigma) ** 2)
      mass += q
      x += a * q
      z += b * q
    }
    return [x / mass, z / mass]
  })
}
const shapes = [sprint, sprint, coast, mistral, summit, harbour]
export const targets = [0, 5420, 6280, 6840, 4760, 5900]

function make(points, scale, tension) {
  const path = new T.CatmullRomCurve3(
    points.map(([x, z]) => new T.Vector3(x * scale, 0, z * scale)),
    true,
    'catmullrom',
    tension,
  )
  path.arcLengthDivisions = 6000
  return path
}
export function route(id) {
  const shape = id < 3 ? shapes[id] : rounded(shapes[id], [36, 26, 23][id - 3])
  const tension = id < 3 ? 0.48 : 0.5
  const path = make(shape, 1, tension)
  return id ? make(shape, targets[id] / path.getLength(), tension) : path
}
