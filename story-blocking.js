import { footfalls, samplePath } from './story-walk.js'
import { clamp } from './base.js'

// One metre per unit. The garage door is on the left, the car behind
// the actors. Paths have absolute time stamps so a seek works mid-step.
const path = (...rows) => rows.map(([t, x, z, yaw]) => ({ t, x, z, yaw }))
const ease = (x) => {
  x = clamp(x, 0, 1)
  return x * x * (3 - 2 * x)
}
const ramp = (t, a, b) => ease((t - a) / (b - a))
export const windowAt = (t, inAt, end, d = 0.46) =>
  ramp(t, inAt, inAt + d) * (1 - ramp(t, end - d, end))

export function direction(script, chapter, phase, duration) {
  const [first, second, third, fourth] = script
  const a = first.at,
    b = second?.at,
    c = third?.at,
    d = fourth?.at
  let mara,
    nico,
    cart = [3.38, 2.42],
    prop = 'none',
    inspect,
    grip,
    show,
    radio,
    tap,
    cuff
  if (phase === 'debrief') {
    const driver = first.who === 'nico'
    const end = duration - 0.65,
      side = driver ? 1 : -1
    const walk = path(
      [0, side * 2.12, 0.02, -side * 1.08],
      [end * 0.8, side * 0.64, 0.86, -side * 0.83],
      [end, side * 0.59, 0.92, -side * 0.31],
    )
    mara = driver ? path([0, -1.6, 0.24, 0.7]) : walk
    nico = driver ? walk : path([0, 1.6, 0.17, -0.9])
    if (!driver) radio = [0, Math.min(end, 1.95)]
    else cuff = [0.37, end]
  } else if (phase === 'ending') {
    mara = path(
      [0, -2.42, 0.04, 1.09],
      [2.35, -0.83, 0.75, 0.72],
      [2.94, -0.83, 0.75, 0.36],
      [b, -0.83, 0.75, 0.36],
      [b + 1.02, -0.83, 0.75, 1.06],
    )
    nico = path(
      [0, 2.62, -0.08, -1.13],
      [1.1, 2.62, -0.08, -1.13],
      [b + 0.18, 0.77, 0.88, -0.56],
      [duration, 0.77, 0.88, -0.44],
    )
    cuff = [0.75, b - 0.31]
    tap = [0.33, 2.09]
  } else
    switch (chapter) {
      case 0: // The call. Mara walks in from the pit lane. Nico joins her.
        mara = path(
          [0, -4.13, 0.04, 1.31],
          [3.68, -0.99, 0.82, 1.09],
          [4.41, -0.99, 0.82, 0.42],
          [7.07, -0.99, 0.82, 0.42],
          [8.03, -0.99, 0.82, 1.24],
          [9.43, -0.99, 0.82, 1.24],
          [10.55, -0.99, 0.82, 0.24],
          [14, -0.99, 0.82, 0.24],
          [16.07, -0.65, 2.14, 0.26],
          [17.03, -0.65, 2.14, 0.47],
        )
        nico = path(
          [0, 3.27, -0.1, -1.2],
          [4.05, 3.27, -0.1, -1.2],
          [6.93, 1.49, 0.49, -1.21],
          [8.96, 1.49, 0.49, -1.21],
          [9.61, 1.49, 0.49, -1.01],
          [11.76, 0.44, 1.2, -0.68],
          [12.52, 0.44, 1.2, 0.02],
          [15.37, 0.44, 1.2, 0.02],
          [16.68, 0.44, 1.2, -1.09],
        )
        cart = [0.63, 1.82]
        prop = 'boots'
        grip = [11.6, 14.62]
        tap = [0.24, 2.1]
        show = [9.48, 11.98]
        break
      case 1: // Work down the garage to the fresh set.
        mara = path(
          [0, -2.72, 0.6, 1.32],
          [2.9, -0.83, 1.04, 0.65],
          [4.14, -0.83, 1.04, 1.18],
          [7.83, -0.83, 1.04, 1.18],
          [9.5, -0.19, 1.61, 0.59],
        )
        nico = path(
          [0, 0.28, 0.18, 0.51],
          [3.5, 0.28, 0.18, 0.51],
          [4.48, 0.28, 0.18, -0.63],
          [6.29, 0.28, 0.18, -0.63],
          [7.74, 0.28, 0.18, 1.05],
          [10.47, 2.28, 1.25, 1.04],
          [11.52, 2.28, 1.25, -0.17],
          [duration, 2.28, 1.25, -0.43],
        )
        cart = [1.62, 1.63]
        prop = 'soft'
        inspect = [d - 0.86, d + 2.33]
        tap = [0.22, 1.69]
        radio = [c - 0.63, c + 1.43]
        cuff = [2.25, 4.33]
        break
      case 2: // Rain test. Mara gets a call and shows Nico the recording.
        mara = path(
          [0, -3.25, 0.09, 1.2],
          [1.55, -3.25, 0.09, 1.2],
          [b + 0.97, -0.62, 0.82, 1.12],
          [c + 1, -0.62, 0.82, 1.12],
          [c + 2.28, -0.62, 0.82, 0.15],
          [d + 1, -0.52, 2.18, 0.14],
        )
        nico = path(
          [0, 2.7, -0.04, -1.06],
          [2.85, 0.68, 1.01, -0.81],
          [b + 0.42, 0.68, 1.01, -1.36],
          [c + 0.41, 0.68, 1.01, -1.56],
          [d - 0.21, 0.68, 1.01, -0.41],
        )
        radio = [b - 1.14, b + 1.48]
        show = [b + 1.67, c + 1.07]
        tap = [d - 0.95, d + 0.59]
        cuff = [0.1, 2.38]
        break
      case 3: // Both channels. Nico paces away and turns back.
        mara = path(
          [0, -0.64, 0.49, 0.87],
          [4.34, -0.64, 0.49, 0.87],
          [5.81, -0.17, 0.89, 1.07],
          [c + 0.19, -0.17, 0.89, 1.08],
          [d - 0.11, -0.17, 0.89, -0.07],
          [d + 1.48, -0.46, 2.21, -0.01],
        )
        nico = path(
          [0, 2.96, 1.12, -1.59],
          [3.41, 0.69, 0.93, -1.62],
          [6.83, 0.69, 0.93, -1.62],
          [8.63, 0.69, 0.93, 0.91],
          [10.56, 1.97, 1.91, 0.92],
          [11.94, 1.97, 1.91, -0.75],
        )
        tap = [1.15, 3.7]
        show = [b - 0.21, b + 3.3]
        radio = [d - 0.98, d + 1.51]
        break
      case 4: // Pit priority, by the tyre trolley.
        mara = path(
          [0, -3.68, 0.04, 1.1],
          [4.22, -0.65, 1.28, 1.24],
          [6.24, -0.65, 1.28, 0.56],
          [c, -0.65, 1.28, 0.56],
          [d - 0.12, -0.65, 1.28, 1.09],
          [d + 1.28, -0.65, 1.28, 0.38],
        )
        nico = path(
          [0, 1.19, 0.86, -0.63],
          [b + 0.18, 1.19, 0.86, -0.63],
          [c - 0.15, 1.19, 0.86, 0.07],
          [d + 0.88, 1.57, 2.39, 0.19],
          [d + 1.89, 1.57, 2.39, -0.87],
        )
        cart = [0.47, 1.16]
        prop = 'medium'
        inspect = [0.58, b - 0.16]
        radio = [b - 1.31, b + 0.69]
        show = [d + 0.43, d + 3.09]
        break
      case 5: // A call coming off the radio. A half-hearted tug on the team badge.
        mara = path(
          [0, -3.8, 0.86, 1.22],
          [3.52, -1.08, 1.76, 1.14],
          [4.41, -1.08, 1.76, 0.58],
          [c - 0.8, -1.08, 1.76, 0.58],
          [c + 1.08, -0.29, 2.36, 0.72],
        )
        nico = path(
          [0, 2.67, 0.01, -1.14],
          [2.96, 2.67, 0.01, -1.14],
          [b + 0.28, 0.83, 1.23, -0.84],
          [c + 0.34, 0.83, 1.23, -1.05],
        )
        radio = [0.03, 2.97]
        cuff = [b + 0.63, b + 3.49]
        tap = [c - 0.66, c + 1.49]
        break
      case 6:
        mara = path(
          [0, -1.74, 0.1, 0.67],
          [3.1, -0.67, 1.73, 0.54],
          [b + 1.07, -0.67, 1.73, 1.55],
          [c + 1, -0.67, 1.73, 0.43],
        )
        nico = path(
          [0, 3.31, 0.89, -1.32],
          [1.31, 3.31, 0.89, -1.32],
          [b + 1.11, 0.97, 1.37, -1.28],
          [c + 0.29, 0.97, 1.37, -0.51],
          [d - 0.88, 0.97, 1.37, -0.19],
          [d + 1.29, 0.72, 2.68, -0.31],
        )
        tap = [0, 1.93]
        show = [c + 0.2, c + 2.75]
        cuff = [0.26, 2.28]
        break
      case 7: // A last walk out of the garage together.
        mara = path(
          [0, -3.16, -0.09, 1.24],
          [1.25, -3.16, -0.09, 1.24],
          [b + 0.32, -0.85, 0.91, 1.09],
          [c - 0.33, -0.85, 0.91, 0.38],
          [c + 1.21, -0.85, 0.91, 1.18],
          [d - 0.51, -0.85, 0.91, 0.08],
          [d + 1.86, -0.77, 2.64, 0.04],
        )
        nico = path(
          [0, 2.83, 0.07, -1.12],
          [3.4, 0.83, 0.91, -1.03],
          [b + 1.39, 0.83, 0.91, -1.32],
          [c - 0.46, 0.83, 0.91, 0.05],
          [d - 0.16, 0.76, 2.42, -0.29],
          [d + 1, 0.76, 2.42, -0.96],
        )
        radio = [1.74, b + 0.15]
        tap = [b + 0.49, b + 2.12]
        cuff = [0.84, 3.44]
        break
    }
  const sounds = []
  const add = (t, kind, pan = 0, gain = 1) => {
    if (t >= 0 && t < duration) sounds.push({ t, kind, pan, gain })
  }
  for (const route of [mara, nico]) {
    const driver = route === nico
    for (const t of footfalls(route, driver)) {
      const p = samplePath(route, t, driver)
      add(
        t,
        'step',
        clamp(p.x * 0.16, -0.6, 0.6),
        (driver ? 0.68 : 0.6) * (1 - Math.min(0.36, 0.071 * Math.abs(p.x))),
      )
    }
  }
  if (grip) {
    add(grip[0] + 0.23, 'lift', 0.22)
    add(grip[1], 'place', 0.17)
  }
  if (tap) add(tap[0] + 0.83, 'tap', -0.23)
  if (show) add(show[0] + 0.29, 'brush', -0.28, 0.72)
  if (radio) add(radio[0] + 0.5, 'radio', -0.2)
  if (cuff) add(cuff[0] + 0.49, 'brush', 0.2)
  if (inspect) add(inspect[0] + 0.63, 'brush', 0.24)
  return {
    mara,
    nico,
    cart,
    prop,
    grip,
    inspect,
    tap,
    show,
    radio,
    cuff,
    sounds,
  }
}
export function actionAt(plan, t) {
  const block = plan.block
  const weight = (key, edge = 0.45) =>
    block[key] ? windowAt(t, ...block[key], edge) : 0
  const tap = weight('tap'),
    show = weight('show', 0.58),
    radio = weight('radio'),
    inspect = weight('inspect', 0.59),
    cuff = weight('cuff', 0.52)
  const touch = tap
    ? windowAt(t, block.tap[0] + 0.55, block.tap[0] + 1.12, 0.26)
    : 0
  const carry = block.grip
    ? 1 - ramp(t, block.grip[1] + 0.09, block.grip[1] + 0.64)
    : 0
  const lift = block.grip ? ramp(t, block.grip[0], block.grip[0] + 1.12) : 0
  const place = block.grip ? ramp(t, block.grip[1] - 1.07, block.grip[1]) : 0
  return { tap, touch, show, radio, inspect, cuff, carry, lift, place, block }
}
