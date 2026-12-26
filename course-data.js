import { tables } from './course-tables.js'
// Read once at startup, before the fixed-step physics tables are built.
// The browser and the standalone test runner supply the same numeric ID.
export const layout = [1, 2, 3, 4, 5].includes(globalThis.APEX_LAYOUT)
  ? globalThis.APEX_LAYOUT
  : 0
export const { length, curves } = tables[layout]
export const worldScale = length / tables[0].length
export const gridSpacing = layout ? 8 : 7.7
export const edge = layout ? 7.6 : 7.2
export const medals = [
  [62, 70, 90],
  [89, 99, 125],
  [103, 115, 144],
  [101, 112, 140],
  [100, 111, 139],
  [110, 123, 153],
][layout]
export const circuitNames = [
  'Sprint',
  'Grand Prix',
  'Coast',
  'Mistral',
  'Summit',
  'Harbour',
]
export const distances = tables.map((t) => Math.round(t.length / 10) / 100)
const turns = [
  0,
  258,
  422,
  597,
  674,
  829,
  911,
  1144,
  1300,
  1402,
  1468,
  1793,
  1970,
  2250,
  2375,
  2528,
  2681,
  2770,
  tables[0].length,
]
export const apexStations =
  layout >= 3 ? tables[layout].marks.slice(1, -1) : null
export function station(s) {
  if (!layout || s <= 0) return s
  const original = apexStations ? turns : tables[0].marks,
    actual = tables[layout].marks
  const i = original.findIndex((v) => v >= s)
  if (i < 0) return length + s - tables[0].length
  return (
    actual[i - 1] +
    ((s - original[i - 1]) / (original[i] - original[i - 1])) *
      (actual[i] - actual[i - 1])
  )
}
